import { ABOVE_MAX, activeFilter, geometry, masked, maskOf, ownTransform, readScene, type DisplayList, type Extent, type MaskPainter } from './scene-reader';
import type { Sources } from './found';
import { EVERYWHERE, intersects, type Rect, type SceneRoot } from './types';

/**
 * Promoted layers: content that moves by itself under fixed glass, drawn apart from the page.
 *
 * Fixed glass keeps the page as a ring of tiles in its worker and moves them by sending scroll
 * offsets, never pixels. Content that moves on its own broke that: an endless marquee of photos
 * under a full-width bar damaged the tiles under the glass on every frame, and each was read and
 * painted again (every photo and its blurred copy) and uploaded, about 2.6 MB a tile, on the main
 * thread, at the page's frame rate at best.
 *
 * So an element moved or faded only by a long-running animation (`transform`, `translate`,
 * `rotate`, `scale`, `opacity`: a marquee, a spinner, a pulsing glow) is promoted, as a browser
 * promotes such an element to a compositor layer:
 * - Fixed glass leaves it out of its tiles (`skip`), which then stay valid while it moves.
 * - Its subtree is read once, as it is at that moment, and painted lazily in chunks of 512 CSS
 *   pixels that are uploaded to the worker once each.
 * - Each animation frame reads its transform and opacity (one computed style, no layout), and each
 *   view the scroll sampler sends carries the layer's matrix, extrapolated to the sample's time
 *   from the last two frames, and its opacity: the worker composes the chunks over the tiles at
 *   that matrix and opacity and refracts the result. The content is read without the element's
 *   own opacity, which the worker applies to it as one image, as CSS's group opacity does. A
 *   marquee then costs the main thread a style read a frame, and the glass follows it at the
 *   sampler's rate (twice a page frame), as the browser's compositor moves the original.
 *
 * Only what can be drawn over the tiles without changing the picture is promoted: no transformed
 * or filtered (an identity transform or a `blur(0px)`, left by a finished entrance animation,
 * doesn't count) or blended ancestor (a mask is no reason: the worker fades the layer with it),
 * no rounded clip, no live source or fixed content inside,
 * no running animation inside, and nothing the page paints after it overlapping where it is
 * (checked against each read of the page, and on every frame as it moves). A change inside
 * the element, a new animation inside it, or the end of its animations demotes it.
 *
 * Short ones (`brief`: a logo swapping, a card coming in, a script moving something by its inline
 * style) become layers too, but only under the glass or next to it, and nothing is painted ahead for
 * them. A swap used to repaint its part of the tiles on every frame it took, a blur among them read
 * back from the canvas; now its content is painted once going and once coming. `blur()` is the one
 * filter a layer follows: the worker blurs its picture.
 */
export interface PromotedLayer {
  element: HTMLElement;
  /** Changes whenever the content is read again; chunks of an older read are dropped. */
  id: number;
  /** The subtree, in scene coordinates as it was when read. */
  list: DisplayList;
  /** Where the subtree paints, in scene coordinates when read. */
  extent: Rect;
  /** The ancestors' overflow clip, in scene coordinates, and their combined opacity. */
  clip: Rect;
  alpha: number;
  /** The masks of the elements around it, all of whose content shows through them, and where, in scene coordinates. */
  mask?: { rect: Rect; paint: MaskPainter[] };
  /**
   * The latest transforms from scene coordinates when read to scene coordinates now, newest last,
   * with their animation timeline times (the clock `performance.now()` uses), and the element's
   * own opacity then (the content is read without it).
   */
  samples: LayerSample[];
  /** What the page paints after the element inside its clip, from the last read of the page. */
  above: Rect[];
  /** The untransformed box's transform origin in scene coordinates, and its size. */
  anchor: { x: number; y: number };
  width: number;
  height: number;
  /** The transform when the content was read, inverted, and how much that one enlarged. */
  inverse: DOMMatrix;
  scale: number;
  /** Over soon, or moved by a script that may stop at any time. */
  brief: boolean;
  /** Its own blur is left out of the content and applied by the worker. Without it, `filter` is in there. */
  blurs: boolean;
  filter: string;
  /** Its inline style but for what a layer follows, and its box in the layout, when read. */
  style: string;
  box: string;
}
export interface LayerSample {
  t: number;
  m: DOMMatrix;
  o: number;
  /** The radius of the element's own blur, in its own pixels. */
  b: number;
}
/** What fixed glass needs from its scene's promoted layers. */
export interface SceneLayers {
  /** Elements fixed glass leaves out of its tiles. */
  readonly skip: ReadonlySet<Element>;
  /** Promoted layers, in paint (document) order. */
  layers(): readonly PromotedLayer[];
}
export interface PromotionCounters {
  promotions: number;
  demotions: Record<string, number>;
  /** Animated elements that otherwise qualified but weren't promoted, by cause. */
  refusals: Record<string, number>;
  sceneReads: number;
  readMs: number;
}

// What a layer can do as the worker composes it: move it and fade it.
const MOVING = new Set(['transform', 'translate', 'rotate', 'scale', 'opacity']);
// Inline properties that change nothing by themselves.
const QUIET = /^(will-change|transition.*|animation.*|pointer-events|cursor)$/;
const KEYFRAME_META = new Set(['offset', 'computedOffset', 'easing', 'composite']);
// Animations with less left than this are `brief`.
const LONG_MS = 1500;
// With less left than this they aren't worth a layer.
const SHORT_MS = 100;
// A script moves an element when it has restyled it on this many frames, none this long after another.
const DRIVEN_FRAMES = 4;
const DRIVEN_MS = 100;
// After a demotion, the element isn't promoted again for this long, doubling with each further
// demotion up to 16 times as long: a pulsing glow the page paints its content over is covered
// every time, and each promotion and demotion repaints every fixed tile.
const REFUSE_MS = 4000;
const CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];

const timelineTime = () => {
  const t = document.timeline?.currentTime;
  return typeof t === 'number' ? t : performance.now();
};
const parse = (v: string) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 0);

const opacityOf = (s: CSSStyleDeclaration) => {
  const o = parseFloat(s.opacity);
  return Number.isFinite(o) ? Math.max(0, Math.min(1, o)) : 1;
};
/** The radius of a filter that is a single blur (0 for none), or undefined for any other. */
function blurOf(filter: string | undefined) {
  if (!filter || filter === 'none') return 0;
  const radius = /^blur\(\s*(?:([\d.e+-]+)(?:px)?)?\s*\)$/.exec(filter);
  return radius ? parse(radius[1] ?? '0') : undefined;
}
/** `el`'s inline style without what a layer follows. */
function fixedStyle(el: HTMLElement) {
  const { style } = el;
  let out = '';
  for (let i = 0; i < style.length; i++) {
    const name = style[i];
    if (MOVING.has(name) || QUIET.test(name)) continue;
    const value = style.getPropertyValue(name);
    if (name !== 'filter' || blurOf(value) === undefined) out += `${name}:${value};`;
  }
  return out;
}
const boxOf = (el: HTMLElement) => `${el.offsetLeft},${el.offsetTop},${el.offsetWidth},${el.offsetHeight}`;
/**
 * Whether the style transforms its element at all. An identity transform doesn't: HeroUI's and
 * Tailwind's entrance animations fill forwards and leave `matrix(1, 0, 0, 1, 0, 0)` behind.
 */
function transforms(s: CSSStyleDeclaration) {
  const set = (v: string, none: RegExp) => !!v && v !== 'none' && !none.test(v);
  if (set(s.translate, /^0(px)?( 0(px)?){0,2}$/) || set(s.rotate, /^0(deg)?$/) || set(s.scale, /^1( 1){0,2}$/)) return true;
  if (!s.transform || s.transform === 'none') return false;
  try {
    return !new DOMMatrixReadOnly(s.transform).isIdentity;
  } catch {
    return true;
  }
}
/** The element's own transform now, the identity without one, or undefined when it isn't 2D. */
function transformOf(el: HTMLElement, s = getComputedStyle(el)) {
  if ([s.translate, s.rotate, s.scale, s.transform].every((p) => !p || p === 'none')) return new DOMMatrix();
  return ownTransform(s, el.offsetWidth, el.offsetHeight) ?? undefined;
}
/** The bounding box of `r` under `m`. */
export function mapRect(m: DOMMatrixReadOnly, r: Rect): Rect {
  const xs: number[] = [],
    ys: number[] = [];
  for (const [x, y] of [
    [r.x, r.y],
    [r.x + r.width, r.y],
    [r.x, r.y + r.height],
    [r.x + r.width, r.y + r.height],
  ]) {
    xs.push(m.a * x + m.c * y + m.e);
    ys.push(m.b * x + m.d * y + m.f);
  }
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}
const meet = (a: Rect, b: Rect): Rect => {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(0, Math.min(a.x + a.width, b.x + b.width) - x),
    height: Math.max(0, Math.min(a.y + a.height, b.y + b.height) - y),
  };
};
// Blur tails reach a little past where they're visible; overlaps this small don't count.
const shrink = (r: Rect, d: number): Rect => ({ x: r.x + d, y: r.y + d, width: r.width - 2 * d, height: r.height - 2 * d });

/**
 * A scene's promoted layers. `changed` is told whenever the set of layers or a layer's content
 * changes (fixed glass then repaints the tiles it covers and drops old chunks). `extents` gives the
 * scene's known subtree extents for page reads, so checking a candidate reads only around it.
 */
export function promotedLayers(
  root: SceneRoot,
  sources: Sources,
  counters: PromotionCounters,
  changed: (elements: Element[]) => void,
  extents?: () => ReadonlyMap<Element, Extent>,
) {
  const element = root instanceof Document ? root.documentElement : root;
  const byElement = new Map<Element, PromotedLayer>();
  const skip = new Set<Element>();
  const refused = new WeakMap<Element, number>();
  const demotedTimes = new WeakMap<Element, number>();
  const undrawnEffects = new WeakMap<KeyframeEffect, boolean>();
  // Parents of elements with too much painted after them to check: their siblings have too.
  const crowded = new WeakMap<Element, number>();
  const driven = new WeakMap<Element, { frames: number; at: number; style: string }>();
  let ordered: PromotedLayer[] = [],
    nextId = 0;
  const reorder = () => {
    ordered = [...byElement.values()].sort((a, b) =>
      a.element.compareDocumentPosition(b.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
  };

  /**
   * Whether an animation moves a pseudo-element by `transform`: the reader leaves those out, so there
   * is nothing of it in the glass to follow (a sheen sweeping across a bar kept the bar from being
   * a layer, and its tiles repainted 30 times a second).
   */
  function undrawn(effect: KeyframeEffect | null) {
    if (!effect?.pseudoElement) return false;
    let known = undrawnEffects.get(effect);
    if (known === undefined)
      undrawnEffects.set(effect, (known = effect.getKeyframes().some((k) => k.transform && k.transform !== 'none')));
    return known;
  }
  /** Whether a script keeps moving `el` by its inline style. */
  const isDriven = (el: Element) => {
    const run = driven.get(el);
    return !!run && run.frames >= DRIVEN_FRAMES && performance.now() - run.at < DRIVEN_MS;
  };
  /** What the last call of `animationsRule` found: how it moves, when nothing rules it out. */
  let brief = false,
    blurs = false;
  /** Why `el`'s running animations rule it out, or '' when they don't. */
  function animationsRule(el: HTMLElement): string {
    const now = el.getAnimations().filter((a) => a.playState === 'running' && a.timeline === document.timeline);
    brief = blurs = false;
    if (!now.length && !isDriven(el)) return 'idle';
    for (const a of el.getAnimations({ subtree: true })) {
      const effect = a.effect as KeyframeEffect | null;
      if (a.playState === 'running' && (effect?.target !== el || effect.pseudoElement) && !undrawn(effect))
        return 'inner animation';
    }
    if (isDriven(el)) {
      brief = true;
      blurs = !!el.style.filter;
    }
    let left = 0;
    for (const a of now) {
      const effect = a.effect as KeyframeEffect | null;
      if (!effect) return 'effect';
      const frames = effect.getKeyframes();
      const props =
        typeof CSSTransition === 'function' && a instanceof CSSTransition
          ? [a.transitionProperty]
          : frames.flatMap((k) => Object.keys(k).filter((key) => !KEYFRAME_META.has(key)));
      if (props.some((p) => !MOVING.has(p) && p !== 'filter')) return 'property';
      if (props.includes('filter')) {
        if (frames.some((k) => blurOf(k.filter as string | undefined) === undefined)) return 'filter';
        blurs = true;
      }
      const timing = effect.getComputedTiming();
      const end = Number(timing.endTime),
        local = Number(timing.localTime ?? 0),
        rate = Math.abs(a.playbackRate) || 1;
      left = Math.max(left, (end - local) / rate);
    }
    if (now.length && left < SHORT_MS && !brief) return 'short';
    if (now.length && left < LONG_MS) brief = true;
    return '';
  }
  /** The ancestors' clip and opacity, or why they rule the element out. */
  function ancestry(el: HTMLElement): Pick<PromotedLayer, 'clip' | 'alpha' | 'mask'> | string {
    const world = geometry(root);
    const masks: MaskPainter[] = [];
    let clip = EVERYWHERE,
      within = EVERYWHERE,
      alpha = 1;
    for (let a = el.parentElement; a; a = a.parentElement) {
      const s = getComputedStyle(a);
      const top = a === document.documentElement || a === document.body || a === element;
      if (
        transforms(s) ||
        activeFilter(s.filter) ||
        [s.perspective, s.backdropFilter, s.clipPath].some((v) => v && v !== 'none') ||
        (s.mixBlendMode && s.mixBlendMode !== 'normal')
      )
        return 'ancestor';
      if (s.position === 'fixed' || s.position === 'sticky') return 'ancestor position';
      alpha *= Number.isFinite(parseFloat(s.opacity)) ? parseFloat(s.opacity) : 1;
      if (!top && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) {
        if (CORNERS.some((corner) => parse(s.getPropertyValue(`border-${corner}-radius`)) > 0)) return 'rounded clip';
        const r = a.getBoundingClientRect();
        clip = meet(clip, { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height });
      }
      const r = a.getBoundingClientRect(),
        box = { x: r.left - world.x, y: r.top - world.y, width: r.width, height: r.height };
      const mask = maskOf(s, box);
      if (mask) {
        masks.push(mask);
        // (Nothing shows outside a masked box.)
        within = meet(within, box);
      }
      if (a === element) break;
    }
    if (!masks.length) return { clip, alpha };
    if (!(within.width > 0 && within.height > 0)) return 'ancestor';
    return { clip: meet(clip, within), alpha, mask: { rect: within, paint: masks } };
  }
  /**
   * Read the element afresh: its content, box and ancestry. Returns why it can't be a layer, or the
   * layer (a new id: its chunks are painted again).
   */
  function read(el: HTMLElement, held?: PromotedLayer): PromotedLayer | string {
    const s = getComputedStyle(el);
    // (After `animationsRule`, or again.)
    const short = held ? held.brief : brief,
      blurred = held ? held.blurs || (blurOf(s.filter) !== undefined && s.filter !== held.filter) : blurs;
    const b = blurred ? blurOf(s.filter) : 0;
    if (b === undefined) return 'filter';
    // (CSS masks an element after its filter, the worker blurs what's masked already.)
    if (blurred && masked(s)) return 'filter';
    if (s.display === 'contents' || s.display === 'none') return 'box';
    if (s.position === 'fixed' || s.position === 'sticky') return 'position';
    const family = ancestry(el);
    if (typeof family === 'string') return family;
    const own = transformOf(el, s);
    if (!own) return 'transform';
    // The untransformed box, from the bounding box's center: center = O + M·(size/2 − O) + T.
    const world = geometry(root);
    const r = el.getBoundingClientRect(),
      width = el.offsetWidth,
      height = el.offsetHeight;
    const [ox = 0, oy = 0] = s.transformOrigin.split(' ').map(parseFloat);
    const v = own.transformPoint(new DOMPoint(width / 2 - ox, height / 2 - oy));
    const anchor = { x: r.left - world.x + r.width / 2 - v.x, y: r.top - world.y + r.height / 2 - v.y };
    if (![anchor.x, anchor.y, ox, oy].every(Number.isFinite)) return 'transform';
    const placed = new DOMMatrix().translate(anchor.x, anchor.y).multiply(own).translate(-anchor.x, -anchor.y);
    const list = readScene(root, EVERYWHERE, sources, { only: el, ownOpacity: false, ownFilter: !blurred });
    if (list.live.size || list.scrollSensitive || !list.extent) return 'content';
    let inverse: DOMMatrix;
    try {
      inverse = placed.inverse();
    } catch {
      return 'transform';
    }
    if (![inverse.a, inverse.d, inverse.e, inverse.f].every(Number.isFinite)) return 'transform';
    return {
      element: el,
      id: ++nextId,
      list,
      extent: list.extent,
      clip: family.clip,
      alpha: family.alpha,
      mask: family.mask,
      samples: [{ t: timelineTime(), m: new DOMMatrix(), o: opacityOf(s), b }],
      above: held?.above ?? [],
      anchor,
      width,
      height,
      inverse,
      scale: Math.sqrt(Math.abs(own.a * own.d - own.b * own.c)) || 1,
      brief: short,
      blurs: blurred,
      filter: s.filter,
      style: fixedStyle(el),
      box: boxOf(el),
    };
  }
  function covered(layer: PromotedLayer) {
    if (!layer.above.length) return false;
    const { m, b, o } = layer.samples[layer.samples.length - 1];
    // (Boxes that paint nothing cover nothing. A blur's tail is faint, and more so in what's fading.)
    const reach = 1.5 * b * layer.scale * Math.min(1, 2 * o);
    const shown = meet(shrink(mapRect(m, layer.list.painted ?? layer.extent), -reach), layer.clip);
    if (shown.width <= 0 || shown.height <= 0) return false;
    return layer.above.some((r) => intersects(shrink(r, 3), shown));
  }
  /** Keep `el` from being promoted for a while, longer each time. */
  function backOff(el: Element) {
    const times = (demotedTimes.get(el) ?? 0) + 1;
    demotedTimes.set(el, times);
    refused.set(el, performance.now() + REFUSE_MS * 2 ** Math.min(times - 1, 4));
  }
  function demote(el: Element, reason: string) {
    const layer = byElement.get(el);
    if (!layer) return;
    byElement.delete(el);
    skip.delete(el);
    // (One that has only finished can be a layer again at once.)
    if (!layer.brief || reason !== 'ended') backOff(el);
    // More painted after it than a layer is checked against, which won't change soon. Eight spokes
    // of a spinner were each promoted and demoted for it every few seconds, two page reads a time.
    if (reason === 'reader' && el.parentElement) crowded.set(el.parentElement, performance.now() + REFUSE_MS * 16);
    counters.demotions[reason] = (counters.demotions[reason] ?? 0) + 1;
    reorder();
    changed([el]);
  }
  /**
   * What the page paints over a candidate, from a read around it: why it can't be a layer, or ''.
   * Promoting an element the page paints over (a pulsing glow under a card) and finding out from
   * the next read of the page repainted its tiles twice, once without it and once with it again.
   */
  function overlaps(layer: PromotedLayer): string {
    const area = meet(layer.extent, layer.clip);
    if (area.width <= 0 || area.height <= 0) return '';
    const started = performance.now();
    const known = extents?.();
    const probe = readScene(root, area, sources, {
      skipFixed: true,
      promoted: new Set([...skip, layer.element]),
      // A copy: with one more layer left out, the ancestors' extents read here aren't the page's.
      extents: known && new Map(known),
    });
    counters.readMs += performance.now() - started;
    counters.sceneReads++;
    const info = probe.promoted?.get(layer.element);
    if (!info) return '';
    if (!info.ok) return 'reader';
    layer.above = info.above;
    return covered(layer) ? 'covered' : '';
  }
  function refuse(el: Element, reason: string) {
    counters.refusals[reason] = (counters.refusals[reason] ?? 0) + 1;
    if (reason === 'covered') backOff(el);
    else refused.set(el, performance.now() + REFUSE_MS);
  }

  return {
    skip: skip as ReadonlySet<Element>,
    layers: () => ordered,
    size: () => byElement.size,
    has: (el: Element) => byElement.has(el),
    /**
     * Promote `el` if it qualifies: only for a while, only when it's `near` the glass. Returns whether it
     * is a layer now.
     */
    consider(el: Element, near: boolean) {
      if (byElement.has(el)) return true;
      const now = performance.now();
      if (!(el instanceof HTMLElement) || (refused.get(el) ?? 0) > now) return false;
      if (el.parentElement && (crowded.get(el.parentElement) ?? 0) > now) return false;
      const rule = animationsRule(el);
      if (rule || (brief && !near)) return false;
      // (A script that moves the whole page: too much to paint for something that may stop.)
      if (brief && el.offsetWidth * el.offsetHeight > 1.5 * innerWidth * innerHeight) return false;
      const layer = read(el);
      const why = typeof layer === 'string' ? layer : overlaps(layer);
      if (typeof layer === 'string' || why) {
        refuse(el, why);
        return false;
      }
      byElement.set(el, layer);
      skip.add(el);
      counters.promotions++;
      reorder();
      changed([el]);
      return true;
    },
    /**
     * Follow `el` for this animation frame: read its transform. `running` false (paused) holds it
     * still. Returns false if it was demoted.
     */
    measure(el: Element, running: boolean) {
      const layer = byElement.get(el);
      if (!layer) return false;
      const last = layer.samples[layer.samples.length - 1];
      const t = timelineTime();
      if (running && animationsRule(layer.element) === 'inner animation') {
        demote(el, 'inner animation');
        return false;
      }
      const s = getComputedStyle(layer.element);
      const own = transformOf(layer.element, s);
      if (!own) {
        demote(el, 'transform');
        return false;
      }
      const b = layer.blurs ? blurOf(s.filter) : 0;
      if (b === undefined) {
        demote(el, 'filter');
        return false;
      }
      // Laid out elsewhere, or its filter is a blur that moves after all: read it again.
      if (boxOf(layer.element) !== layer.box || (!layer.blurs && s.filter !== layer.filter)) {
        this.refresh(el);
        return byElement.has(el);
      }
      const { x, y } = layer.anchor;
      const m = new DOMMatrix().translate(x, y).multiply(own).translate(-x, -y).multiply(layer.inverse);
      const o = opacityOf(s);
      // Paused, it stays right there: nothing is carried on past it.
      if (!running) layer.samples = [{ t, m, o, b }];
      else if (t > last.t) layer.samples = [last, { t, m, o, b }];
      else layer.samples[layer.samples.length - 1] = { t, m, o, b };
      if (covered(layer)) {
        demote(el, 'covered');
        return false;
      }
      return true;
    },
    /** `el`'s animations are gone (finished or canceled). */
    ended(el: Element) {
      demote(el, 'ended');
    },
    /** Elements whose animations should be looked at again (promoted ones not being followed). */
    elements: () => [...byElement.keys()],
    /** Whether `el` still has a time-based animation, running or paused, or a script moves it. */
    animated(el: Element) {
      return (
        isDriven(el) ||
        el
          .getAnimations()
          .some((a) => (a.playState === 'running' || a.playState === 'paused') && a.timeline === document.timeline)
      );
    },
    driven: isDriven,
    /**
     * `el`'s inline style changed. True when a layer follows that by itself. Otherwise the change is one
     * like any other, but one that comes on every frame makes `el` a candidate (`driven`).
     */
    restyled(el: Element) {
      if (!(el instanceof HTMLElement)) return false;
      const now = performance.now(),
        style = fixedStyle(el),
        run = driven.get(el);
      if (!run || now - run.at >= DRIVEN_MS || run.style !== style) driven.set(el, { frames: 1, at: now, style });
      else {
        if (now - run.at > 2) run.frames++;
        run.at = now;
      }
      const layer = byElement.get(el);
      return !!layer && layer.style === style;
    },
    /**
     * What a read of the page painted over each layer. A read of one `area` (a tile) replaces only
     * what lies there. Demotions wait for the read to finish.
     */
    fromRead(list: DisplayList, area?: Rect) {
      if (!list.promoted) return;
      for (const [el, info] of list.promoted) {
        const layer = byElement.get(el);
        if (!layer) continue;
        if (!info.ok) queueMicrotask(() => demote(el, 'reader'));
        else {
          layer.above = area ? [...layer.above.filter((r) => !intersects(r, area)), ...info.above] : info.above;
          if (layer.above.length > ABOVE_MAX) queueMicrotask(() => demote(el, 'reader'));
          else if (covered(layer)) queueMicrotask(() => demote(el, 'covered'));
        }
      }
    },
    /** A DOM change: demote layers it touched inside; re-read ancestry for ones it touched above. */
    touched(targets: Iterable<Node>) {
      if (!byElement.size) return;
      const stale = new Set<Element>();
      for (const node of targets)
        for (const el of byElement.keys()) {
          if (el === node || el.contains(node)) {
            queueMicrotask(() => demote(el, 'mutation'));
          } else if (node.contains(el)) stale.add(el);
        }
      for (const el of stale) this.refresh(el);
    },
    /**
     * Read again the layer `node` is inside (an image in it loaded), keeping it promoted. Returns
     * whether there was one.
     */
    refreshInside(node: Node) {
      for (const el of byElement.keys())
        if (el.contains(node)) {
          this.refresh(el);
          return true;
        }
      return false;
    },
    /** Read layers again (all, or one): after a full invalidation, layout or content may have moved. */
    refresh(only?: Element) {
      let any = false;
      for (const [el, layer] of [...byElement]) {
        if (only && el !== only) continue;
        const next = read(layer.element, layer);
        if (typeof next === 'string') {
          demote(el, next);
          continue;
        }
        byElement.set(el, next);
        any = true;
      }
      if (any) {
        reorder();
        changed([]);
      }
    },
    dispose() {
      byElement.clear();
      skip.clear();
      ordered = [];
    },
  };
}
export type PromotedLayers = ReturnType<typeof promotedLayers>;
