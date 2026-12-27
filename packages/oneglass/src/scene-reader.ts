import { covered } from './motion';
import { pictureFor, picturesMissed } from './pictures';
import { intersects, type Rect, type SceneRoot, type SourceElement } from './types';

export type PaintContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Painter = (ctx: PaintContext) => void;

/**
 * A display list item. Leaf items carry a vertical extent in scene coordinates so a tile
 * renderer can cull them. Group items (`push`/`pop`) always run to keep save/restore balanced.
 * Text is measured lazily, the first time a tile that intersects its block is rasterized.
 */
export type Op =
  // `left`/`right`, when known, let a raster skip paint beside its area as well as above and below.
  | { kind: 'draw'; top: number; bottom: number; left?: number; right?: number; paint: Painter }
  | { kind: 'text'; top: number; bottom: number; expand(): Op[]; ops?: Op[] }
  | { kind: 'push'; paint: Painter }
  | { kind: 'pop' }
  // A filtered element draws into a layer of its own, filtered as a whole when it's composited.
  // `rect` is where its paint can land on the page (its box, grown by the filter's reach): a tile
  // that misses it skips the whole layer, and one that meets it filters only that region.
  | {
      kind: 'layer';
      filter: string;
      top: number;
      bottom: number;
      rect: Rect;
      /** Inside something rotated or scaled, where `rect` isn't quite where it lands. */
      turned?: boolean;
      /** Painted into the layer with `source-in` before it's composited: a `background-clip: text` fill. */
      mask?: Painter;
    }
  | { kind: 'unlayer' };

/** Without a clip that's all the page paints after it in the area read: a few hundred boxes and paragraphs. */
export const ABOVE_MAX = 512;
const inside = (b: Rect, area: Rect) =>
  b.x >= area.x && b.y >= area.y && b.x + b.width <= area.x + area.width && b.y + b.height <= area.y + area.height;
/**
 * Small enough to be painted apart for glass on the page. An app whose whole shell is fixed isn't a bar:
 * all of it would be painted again for each change inside.
 */
export const compact = (b: { width: number; height: number }) => b.width * b.height <= (innerWidth * innerHeight) / 2;
export interface DisplayList {
  ops: Op[];
  measurements: number;
  /** A visible fixed or sticky element moves relative to the scene while it scrolls. */
  scrollSensitive: boolean;
  /**
   * Where the visible fixed and sticky elements were as the list was read, inside its area or not, with
   * all that's in each: a sheet's holder has no height of its own.
   */
  stuck: Rect[];
  /** With `ReadOptions.apart`: the bars left out, in document order. */
  bars: Element[];
  live: Set<SourceElement>;
  /** Scene-space boxes of registered live sources, used for partial invalidation. */
  liveBoxes: Map<SourceElement, Rect>;
  /**
   * Each element of `ReadOptions.promoted` the read met, with what it painted after that element
   * inside the element's clip (scene-space rects, at most `ABOVE_MAX`), and `ok: false` when the element
   * can't be drawn apart from the rest (inside a transformed or filtered ancestor, or past that).
   */
  promoted?: Map<Element, { above: Rect[]; ok: boolean }>;
  /** With `ReadOptions.only`: where something is really painted, without the boxes that paint nothing. */
  painted?: Rect;
  /** With `ReadOptions.only`: where that subtree paints, in scene space. */
  extent?: Rect;
  /**
   * With `ReadOptions.on` and `laid`: the glass left out, `on` included, each with how many ops come
   * before it, where it is, and the clip around it.
   */
  glass?: { host: Element; at: number; rect: Rect; clip?: Rect }[];
}
export interface ReadOptions {
  /** Omit `position: fixed` subtrees. A resident document texture cannot represent them. */
  skipFixed?: boolean;
  /** Records the scene-space box of every element the read visits, for damage tracking. */
  boxes?: Map<Element, Rect>;
  /**
   * Where each subtree paints (`Extent`), recorded by a read and used by the next read of the same
   * content to skip subtrees that miss its area. Valid only while the layout is unchanged apart
   * from scrolling: the caller starts a new map when content changes. Keep one map per root and
   * `skipFixed` setting.
   */
  extents?: Map<Element, Extent>;
  /**
   * Elements drawn as promoted layers of their own (content that moves by a long-running transform
   * animation, see `promotedLayers`): left out of this read and reported in `DisplayList.promoted`.
   */
  promoted?: ReadonlySet<Element>;
  /**
   * Read only this element's subtree, with no ground beneath it: a promoted layer's content, in scene
   * space as it is now. Its text is measured during the read, since the element moves afterwards.
   */
  only?: Element;
  /**
   * With `only`: false reads the element as if it were fully opaque, for a promoted layer that
   * applies the element's opacity itself as it composites (it may be animating).
   */
  ownOpacity?: boolean;
  /** With `only`: false likewise leaves out the element's own `filter`, a blur the layer applies. */
  ownFilter?: boolean;
  /**
   * With `only`: the glass and excluded elements around a lens that look through to what it sits
   * on (see `beneath`). They are read, glass included, where other glass is skipped.
   */
  through?: ReadonlySet<Element>;
  /**
   * The dialog or popover the lens is in (see `overlay`). It lies over everything else, glass
   * included, so other glass is read as it shows instead of being skipped.
   */
  over?: Element;
  /**
   * With `through`: the glass the renderer lays under this list itself. Neither its picture nor what
   * lies beneath it is in the list.
   */
  on?: Element;
  /**
   * With `on`: whether the renderer lays this glass too. It's named in `DisplayList.glass` instead of
   * being painted, as `on` is, and what lies under `on` stays in the list (see `strata`).
   */
  laid?(host: Element): boolean;
  /** With `through`: the element holding the lens. What is stacked over it isn't behind the glass. */
  below?: Element;
  /**
   * Leave out bars (fixed and sticky elements stacked over the page by a positive `z-index`) and name
   * them in `DisplayList.bars`: they're painted apart, since they don't move with the page (`barLayers`).
   */
  apart?: boolean;
}

/**
 * What a lens sits on when that isn't the page: a control's moving thumb inside glass or an element
 * the scene leaves out (a card, a dialog, a segmented control's own track), or any lens among the
 * content of a dialog or popover (a field, a button). `top` is the outermost of what's around it,
 * `through` all of them on the way, with any glass laid behind the content as a sibling
 * (`.lg-panel-glass`), and `holder` the thumb or the lens itself. A lens anywhere else sees the
 * page, as glass doesn't refract the glass around it.
 */
export function beneath(host: Element) {
  const marked = '[data-glass-lens],[data-glass-exclude]';
  const inside = host.parentElement?.closest(marked);
  if (!inside?.hasAttribute('data-glass-exclude')) return undefined;
  // A panel in the top layer lies over whatever its button is in, so nothing further out counts.
  const overlaid = (el: Element) => el.matches('[popover],dialog');
  const panel = overlaid(inside),
    holder = panel ? host : inside;
  const through = new Set<Element>();
  let top: Element | undefined;
  for (let el = panel ? inside : holder.parentElement?.closest(marked); el; el = el.parentElement?.closest(marked)) {
    through.add(el);
    top = el;
    if (overlaid(el)) break;
  }
  if (!top) return undefined;
  let behind = false;
  for (let el: Element | null = holder; el && el !== top; el = el.parentElement)
    for (let before = el.previousElementSibling; before; before = before.previousElementSibling)
      if (before.hasAttribute('data-glass-lens')) {
        through.add(before);
        behind = true;
      }
  // The panel's own glass has none behind it: it sees the page.
  return panel && !behind ? undefined : { holder, top, through };
}

/**
 * A list read with `ReadOptions.laid`, in the layers the renderer needs around the glass it lays: what's
 * under the panel's glass (`on`), what's on it, and what's on the glass there (the label of a field).
 * Groups are in all three, so each keeps the clips and opacity around its paint.
 */
export function strata(list: DisplayList, on: Element): DisplayList[] {
  const glass = list.glass ?? [],
    from = glass.find(({ host }) => host === on)?.at ?? 0,
    fields = glass.filter(({ host }) => host !== on);
  const layers: Op[][] = [[], [], []];
  list.ops.forEach((op, i) => {
    if (op.kind !== 'draw' && op.kind !== 'text') return layers.forEach((ops) => ops.push(op));
    const { left = -Infinity, right = Infinity } = op.kind === 'draw' ? op : {};
    const covers = ({ at, rect }: { at: number; rect: Rect }) =>
      at <= i && op.top < rect.y + rect.height && op.bottom > rect.y && left < rect.x + rect.width && right > rect.x;
    layers[i < from ? 0 : fields.some(covers) ? 2 : 1].push(op);
  });
  return layers.map((ops) => ({ ...list, ops }));
}

/** Whether a transform only moves and scales: then an element's box on the page is all there is to it. */
const upright = (m: DOMMatrixReadOnly) => m.a > 0 && m.d > 0 && Math.abs(m.b) < 1e-4 && Math.abs(m.c) < 1e-4;

/** The top-layer element a lens is in, if any: a dialog, or a menu's or select's popover. */
export const overlay = (host: Element) => host.parentElement?.closest('[popover],dialog') ?? undefined;

/**
 * Where a subtree can paint, in scene space: a rect, `false` for nowhere (hidden or excluded), or
 * `null` when it moves with the scroll (it holds fixed or sticky content) and is always walked.
 */
export type Extent = Rect | null | false;
const joinExtent = (a: Extent, b: Extent): Extent => {
  if (a === null || b === null) return null;
  if (a === false) return b;
  if (b === false) return a;
  const x = Math.min(a.x, b.x),
    y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
};

/**
 * Sticky (or fixed) elements that carry a fixed lens. They move with that glass, not with the page,
 * so fixed glass leaves them out of the document it reads, as it does fixed elements.
 */
export const glassCarriers = new WeakSet<Element>();

export function isPageRoot(root: SceneRoot): root is Document | HTMLBodyElement | HTMLHtmlElement {
  return root instanceof Document || root === document.body || root === document.documentElement;
}
export function geometry(root: SceneRoot) {
  if (isPageRoot(root))
    return {
      x: -window.scrollX,
      y: -window.scrollY,
      clip: { x: 0, y: 0, width: document.documentElement.clientWidth, height: window.innerHeight },
    };
  const rect = root.getBoundingClientRect(),
    x = rect.left + root.clientLeft,
    y = rect.top + root.clientTop;
  return {
    x: x - root.scrollLeft,
    y: y - root.scrollTop,
    clip: { x, y, width: root.clientWidth, height: root.clientHeight },
  };
}
type Corners = { x: number; y: number }[];
/**
 * Resolve the four corner radii (top-left, top-right, bottom-right, bottom-left) of a border box.
 * Percentages refer to the box's width horizontally and its height vertically, so
 * `border-radius: 50%` is an ellipse. Overlapping radii are scaled down together, as in CSS.
 */
function cornerRadii(s: CSSStyleDeclaration, b: Rect): Corners | undefined {
  const values = [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius];
  if (values.every((v) => !v || parseFloat(v) === 0)) return;
  const corners = values.map((v) => {
    const [h, w = h] = (v || '0').trim().split(/\s+/);
    return { x: Math.max(0, length(h, b.width) || 0), y: Math.max(0, length(w, b.height) || 0) };
  });
  const [tl, tr, br, bl] = corners;
  const fit = (span: number, a: number, c: number) => (a + c > span ? span / (a + c) : 1);
  const f = Math.min(
    fit(b.width, tl.x, tr.x),
    fit(b.width, bl.x, br.x),
    fit(b.height, tl.y, bl.y),
    fit(b.height, tr.y, br.y),
  );
  return corners.map((c) => ({ x: c.x * f, y: c.y * f }));
}
function inset(corners: Corners | undefined, d: number): Corners | undefined {
  return corners?.map((c) => ({ x: Math.max(0, c.x - d), y: Math.max(0, c.y - d) }));
}
function rounded(ctx: PaintContext, b: Rect, corners: Corners | undefined) {
  ctx.beginPath();
  boxPath(ctx, b, corners);
}
/** Add a box to the current path, for shapes with holes. */
function boxPath(ctx: PaintContext, b: Rect, corners: Corners | undefined) {
  if (corners) ctx.roundRect(b.x, b.y, b.width, b.height, corners);
  else ctx.rect(b.x, b.y, b.width, b.height);
}
function opaqueColor(color: string) {
  return !!color && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)';
}

/** Split on a separator that is not nested inside parentheses. */
function splitTop(value: string, separator = ',') {
  const parts: string[] = [];
  let depth = 0,
    start = 0;
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === separator && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}
function length(token: string, basis: number) {
  const n = parseFloat(token);
  if (!Number.isFinite(n)) return NaN;
  if (token.endsWith('%')) return (n / 100) * basis;
  return n;
}
interface Stop {
  color: string;
  at?: number;
}
function parseStops(args: string[], basis: number): Stop[] {
  const stops: Stop[] = [];
  for (const arg of args) {
    let color: string, rest: string;
    const call = /^[a-z-]+\(/i.exec(arg);
    if (call) {
      let depth = 0,
        end = 0;
      for (let i = 0; i < arg.length; i++) {
        if (arg[i] === '(') depth++;
        else if (arg[i] === ')' && --depth === 0) {
          end = i + 1;
          break;
        }
      }
      color = arg.slice(0, end);
      rest = arg.slice(end);
    } else {
      const [first, ...others] = arg.split(/\s+/);
      color = first;
      rest = others.join(' ');
    }
    // A bare length is a color-transition hint; ignore it.
    if (/^-?[\d.]/.test(color)) continue;
    const positions = rest.trim() ? rest.trim().split(/\s+/).map((t) => length(t, basis)) : [];
    if (!positions.length) stops.push({ color });
    for (const at of positions) stops.push({ color, at });
  }
  if (!stops.length) return stops;
  stops[0].at ??= 0;
  stops[stops.length - 1].at ??= basis;
  // Distribute unpositioned stops and keep positions monotonic, as CSS does.
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].at === undefined) {
      let j = i;
      while (stops[j].at === undefined) j++;
      const from = stops[i - 1].at!,
        to = stops[j].at!;
      for (let k = i; k < j; k++) stops[k].at = from + ((to - from) * (k - i + 1)) / (j - i + 1);
    }
    stops[i].at = Math.max(stops[i].at!, stops[i - 1].at!);
  }
  return clearStops(stops);
}
const channels = (color: string) => {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(color);
  if (!m) return;
  const alpha = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return { rgb: `${m[1]}, ${m[2]}, ${m[3]}`, alpha };
};
/**
 * CSS interpolates gradients in premultiplied color, so a fade to `transparent` (computed as
 * rgba(0, 0, 0, 0)) keeps its hue all the way out. Canvas gradients don't: they pass through gray.
 * Give each fully transparent stop its neighbors' color at zero alpha, split in two where the
 * neighbors differ.
 */
function clearStops(stops: Stop[]): Stop[] {
  const out: Stop[] = [];
  const visible = (i: number, step: number) => {
    for (let j = i + step; j >= 0 && j < stops.length; j += step) {
      const c = channels(stops[j].color);
      if (c && c.alpha > 0) return c.rgb;
    }
  };
  stops.forEach((stop, i) => {
    const c = channels(stop.color);
    if (!c || c.alpha > 0) return out.push(stop);
    const before = visible(i, -1),
      after = visible(i, 1);
    if (before) out.push({ color: `rgba(${before}, 0)`, at: stop.at });
    if (after && after !== before) out.push({ color: `rgba(${after}, 0)`, at: stop.at });
    if (!before && !after) out.push(stop);
  });
  return out;
}
function applyStops(gradient: CanvasGradient, stops: Stop[], basis: number, repeating: boolean) {
  if (!repeating || stops.length < 2) {
    for (const s of stops) gradient.addColorStop(Math.max(0, Math.min(1, s.at! / basis)), s.color);
    return;
  }
  const first = stops[0].at!,
    period = stops[stops.length - 1].at! - first;
  if (period <= 0.5) return applyStops(gradient, stops, basis, false);
  const startCycle = Math.floor(-first / period) - 1;
  let added = 0;
  for (let cycle = startCycle; added < 512; cycle++) {
    const offset = cycle * period;
    if (first + offset > basis) break;
    for (const s of stops) {
      const at = s.at! + offset;
      if (at >= -period && at <= basis + period) {
        gradient.addColorStop(Math.max(0, Math.min(1, at / basis)), s.color);
        added++;
      }
    }
  }
}
function linearGradient(ctx: PaintContext, inner: string, b: Rect, repeating: boolean) {
  const args = splitTop(inner);
  let angle = Math.PI;
  const head = args[0];
  const unit = /^(-?[\d.]+)(deg|rad|turn|grad)$/.exec(head);
  if (unit) {
    const n = +unit[1];
    angle =
      unit[2] === 'deg'
        ? (n * Math.PI) / 180
        : unit[2] === 'turn'
          ? n * 2 * Math.PI
          : unit[2] === 'grad'
            ? (n * Math.PI) / 200
            : n;
    args.shift();
  } else if (head.startsWith('to ')) {
    const words = head.slice(3).split(/\s+/);
    const sx = words.includes('right') ? 1 : words.includes('left') ? -1 : 0;
    const sy = words.includes('bottom') ? 1 : words.includes('top') ? -1 : 0;
    angle =
      sx && sy
        ? Math.atan2(sx * b.height, -sy * b.width)
        : sx
          ? (sx * Math.PI) / 2
          : sy < 0
            ? 0
            : Math.PI;
    args.shift();
  }
  const dx = Math.sin(angle),
    dy = -Math.cos(angle);
  const span = Math.abs(b.width * dx) + Math.abs(b.height * dy);
  if (span <= 0) return;
  const cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  const stops = parseStops(args, span);
  if (stops.length < 1) return;
  const gradient = ctx.createLinearGradient(
    cx - (dx * span) / 2,
    cy - (dy * span) / 2,
    cx + (dx * span) / 2,
    cy + (dy * span) / 2,
  );
  applyStops(gradient, stops, span, repeating);
  ctx.fillStyle = gradient;
  ctx.fillRect(b.x, b.y, b.width, b.height);
}
function radialGradient(ctx: PaintContext, inner: string, b: Rect, repeating: boolean) {
  const args = splitTop(inner);
  let shape = 'ellipse',
    size = 'farthest-corner',
    explicit: number[] = [],
    cx = b.width / 2,
    cy = b.height / 2;
  if (/^(circle|ellipse|closest|farthest|at\s|-?[\d.]+(px|%|em))/.test(args[0])) {
    const prelude = args.shift()!;
    const [shapePart, at] = prelude.split(/\s*\bat\b\s*/);
    for (const token of shapePart.split(/\s+/).filter(Boolean)) {
      if (token === 'circle' || token === 'ellipse') shape = token;
      else if (/^(closest|farthest)-/.test(token)) size = token;
      else explicit.push(length(token, explicit.length ? b.height : b.width));
    }
    if (explicit.length === 1 && !/ellipse/.test(shapePart)) shape = 'circle';
    if (at) {
      const words = at.split(/\s+/).filter(Boolean);
      const place = (word: string, span: number) =>
        word === 'left' || word === 'top'
          ? 0
          : word === 'right' || word === 'bottom'
            ? span
            : word === 'center'
              ? span / 2
              : length(word, span);
      let [first, second] = words;
      if (first === 'top' || first === 'bottom') [first, second] = [second ?? 'center', first];
      cx = place(first ?? 'center', b.width);
      cy = place(second ?? 'center', b.height);
    }
  }
  const sideX = [cx, b.width - cx].map(Math.abs),
    sideY = [cy, b.height - cy].map(Math.abs);
  let rx: number, ry: number;
  if (explicit.length) {
    rx = explicit[0];
    ry = explicit[1] ?? explicit[0];
  } else if (shape === 'circle') {
    const corners = [
      Math.hypot(cx, cy),
      Math.hypot(b.width - cx, cy),
      Math.hypot(cx, b.height - cy),
      Math.hypot(b.width - cx, b.height - cy),
    ];
    const r =
      size === 'closest-side'
        ? Math.min(...sideX, ...sideY)
        : size === 'farthest-side'
          ? Math.max(...sideX, ...sideY)
          : size === 'closest-corner'
            ? Math.min(...corners)
            : Math.max(...corners);
    rx = ry = r;
  } else {
    const closest = size.startsWith('closest');
    rx = closest ? Math.min(...sideX) : Math.max(...sideX);
    ry = closest ? Math.min(...sideY) : Math.max(...sideY);
    if (size.endsWith('corner')) {
      rx *= Math.SQRT2;
      ry *= Math.SQRT2;
    }
  }
  if (!(rx > 0) || !(ry > 0)) return;
  const stops = parseStops(args, rx);
  if (!stops.length) return;
  ctx.save();
  ctx.translate(b.x + cx, b.y + cy);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  applyStops(gradient, stops, rx, repeating);
  ctx.fillStyle = gradient;
  const k = rx / ry;
  ctx.fillRect(-cx, -cy * k, b.width, b.height * k);
  ctx.restore();
}
// A tiled, axis-aligned hard stop with a transparent tail (a ruled pattern).

/** A conic gradient: CSS starts at the top and turns clockwise; the canvas starts at the right. */
function conicGradient(ctx: PaintContext, inner: string, b: Rect, repeating: boolean) {
  if (!('createConicGradient' in ctx)) return;
  const args = splitTop(inner);
  let from = 0,
    cx = b.x + b.width / 2,
    cy = b.y + b.height / 2;
  const head = args[0];
  if (/^(from|at)\b/.test(head)) {
    const turn = /from\s+(-?[\d.]+)(deg|turn|rad|grad)/.exec(head);
    if (turn) from = angleTurns(+turn[1], turn[2]);
    const at = /at\s+(.+)$/.exec(head);
    if (at) {
      const [x, y = 'center'] = at[1].trim().split(/\s+/);
      cx = b.x + positionToken(x, b.width);
      cy = b.y + positionToken(y, b.height);
    }
    args.shift();
  }
  // Angle stop positions in degrees, for the length parser (percentages are of the full turn).
  const stops = parseStops(
    args.map((arg) =>
      arg.replace(/(-?[\d.]+)(deg|turn|rad|grad)\b/g, (_, n, unit) => `${angleTurns(+n, unit) * 360}px`),
    ),
    360,
  );
  if (!stops.length) return;
  const gradient = ctx.createConicGradient(from * 2 * Math.PI - Math.PI / 2, cx, cy);
  applyStops(gradient, stops, 360, repeating);
  ctx.fillStyle = gradient;
  ctx.fillRect(b.x, b.y, b.width, b.height);
}
function angleTurns(n: number, unit: string) {
  return unit === 'deg' ? n / 360 : unit === 'rad' ? n / (2 * Math.PI) : unit === 'grad' ? n / 400 : n;
}
function positionToken(token: string, span: number) {
  const words: Record<string, number> = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
  return token in words ? words[token] * span : lengthPercentage(token, span);
}

/**
 * An element's own 2D transform: the individual `translate`, `rotate` and `scale` properties, then
 * `transform`, as CSS composes them. Null for none, or for a 3D transform (drawn untransformed).
 */
/**
 * A computed length-percentage in px against `basis`: `12px`, `-50%`, or a `calc()` sum of those
 * (`calc(-50% + 8px)`, as Tailwind's translate utilities compute). NaN for anything else.
 */
function lengthIn(value: string, basis: number): number {
  const term = (t: string) => {
    const n = parseFloat(t);
    return t.trim().endsWith('%') ? (n / 100) * basis : /px\s*$|^\s*-?[\d.]+\s*$/.test(t) ? n : NaN;
  };
  const calc = /^calc\((.*)\)$/.exec(value.trim());
  if (!calc) return term(value);
  // A flat sum of terms: `a + b - c`.
  const parts = calc[1].split(/\s+([+-])\s+/);
  let total = term(parts[0]);
  for (let i = 1; i + 1 < parts.length; i += 2) total += (parts[i] === '-' ? -1 : 1) * term(parts[i + 1]);
  return total;
}
/** A scale factor as computed: `1.05` or `105%`. */
const factor = (value: string) => (value.trim().endsWith('%') ? parseFloat(value) / 100 : parseFloat(value));
/**
 * An element's own 2D transform from `translate`, `rotate`, `scale` and `transform`, with
 * percentages against its border box (`width` × `height`). Null for none, for 3D, and for anything
 * that doesn't resolve to finite numbers: the subtree is then drawn at its bounding box. Parsing
 * `translate: calc(-50% + 8px)` as a number once gave NaN, which reached a matrix's z terms and
 * threw on every read ("is2D … but the input matrix is a 3d matrix").
 */
export function ownTransform(s: CSSStyleDeclaration, width: number, height: number): DOMMatrix | null {
  const parts = [s.translate, s.rotate, s.scale, s.transform];
  if (parts.every((p) => !p || p === 'none')) return null;
  let m = new DOMMatrix();
  if (s.translate && s.translate !== 'none') {
    // Split on spaces outside parentheses: `calc(-50% + 8px) 0px`.
    const values = s.translate.match(/(?:calc\([^)]*\)|[^\s])+/g) ?? [];
    const x = lengthIn(values[0] ?? '0', width),
      y = lengthIn(values[1] ?? '0', height);
    if (values[2] && lengthIn(values[2], 0) !== 0) return null;
    m = m.translate(x, y);
  }
  if (s.rotate && s.rotate !== 'none') {
    const angle = /(-?[\d.]+)(deg|rad|turn|grad)\s*$/.exec(s.rotate);
    // Only a rotation about z (the plain form) is 2D.
    if (!angle || /^\s*(x|y)\b|^\s*-?[\d.]+\s+-?[\d.]+\s+-?[\d.]+\s/.test(s.rotate)) return null;
    m = m.rotate(angleTurns(+angle[1], angle[2]) * 360);
  }
  if (s.scale && s.scale !== 'none') {
    const [x = 1, y = x, z = 1] = s.scale.trim().split(/\s+/).map(factor);
    if (z !== 1) return null;
    m = m.scale(x, y);
  }
  if (s.transform && s.transform !== 'none') {
    const own = new DOMMatrix(s.transform);
    if (!own.is2D) return null;
    m = m.multiply(own);
  }
  const finite = [m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite);
  return m.is2D && finite ? m : null;
}

/** Box shadows, as `box-shadow` computes them: `color x y blur spread [inset]`. */
interface Shadow {
  inset: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
}
function parseShadows(value: string): Shadow[] {
  if (!value || value === 'none') return [];
  const shadows: Shadow[] = [];
  for (const layer of splitTop(value)) {
    const color = /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/i.exec(layer)?.[0] ?? 'black';
    const rest = layer.replace(color, ' ');
    const [x = 0, y = 0, blur = 0, spread = 0] = (rest.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    if (opaqueColor(color)) shadows.push({ inset: /\binset\b/.test(rest), x, y, blur, spread, color });
  }
  return shadows;
}
/** How far a box's outer shadows reach past it. */
function shadowReach(shadows: Shadow[]) {
  let reach = 0;
  for (const s of shadows)
    if (!s.inset) reach = Math.max(reach, Math.abs(s.x) + s.blur + s.spread, Math.abs(s.y) + s.blur + s.spread);
  return reach;
}
const grow = (b: Rect, d: number): Rect => ({ x: b.x - d, y: b.y - d, width: b.width + 2 * d, height: b.height + 2 * d });
const expandCorners = (corners: Corners | undefined, d: number) =>
  corners?.map((c) => ({ x: Math.max(0, c.x + d), y: Math.max(0, c.y + d) }));
// Shapes are drawn this far away and their shadows offset back, so only the shadow lands.
const AWAY = 32768;
/**
 * One shadow of a box, unclipped. Canvas shadow blur and offsets ignore the transform, so they are
 * scaled (and turned) to the canvas's pixels here.
 */
function castShadow(ctx: PaintContext, s: Shadow, b: Rect, r: Corners | undefined) {
  const m = ctx.getTransform(),
    x = s.x + AWAY;
  ctx.shadowColor = s.color;
  ctx.shadowBlur = s.blur * Math.hypot(m.a, m.b);
  ctx.shadowOffsetX = x * m.a + s.y * m.c;
  ctx.shadowOffsetY = x * m.b + s.y * m.d;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  const shape = (d: number) => ({ x: b.x - d - AWAY, y: b.y - d, width: b.width + 2 * d, height: b.height + 2 * d });
  if (s.inset) {
    // A frame around the box with the (shrunken) box as its hole: its shadow falls inward.
    const big = Math.max(b.width, b.height) + s.blur * 2 + Math.abs(s.x) + Math.abs(s.y) + 64;
    const outer = shape(big);
    ctx.rect(outer.x, outer.y, outer.width, outer.height);
    boxPath(ctx, shape(-s.spread), expandCorners(r, -s.spread));
    ctx.fill('evenodd');
  } else {
    rounded(ctx, shape(s.spread), expandCorners(r, s.spread));
    ctx.fill();
  }
}
/** Shadows blurred by more than this many canvas pixels are painted small and scaled up. */
const SOFT_SHADOW = 16;
/**
 * Soft shadows, painted once at about 4 pixels per standard deviation and kept: scaled up, they're the
 * same to within a level. Safari blurs a shadow on the CPU at full size in the canvases that are kept in
 * memory (`paintInto`). A sheet's own shadow, 50 px wide, took 28 ms there on a Mac, in the first frame
 * of every menu opened over the sheet, and several times that on an iPhone. Keyed by what decides the
 * pixels; the least recently used of 64 goes first.
 */
const softShadows = new Map<string, AnyCanvas>();
function softShadow(ctx: PaintContext, s: Shadow, b: Rect, r: Corners | undefined) {
  const res = SOFT_SHADOW / 2 / s.blur;
  // All of an outer shadow (to three standard deviations), or what an inset one shows in its box.
  const region = s.inset ? b : grow(b, Math.max(0, s.spread) + 1.5 * s.blur + Math.max(Math.abs(s.x), Math.abs(s.y)));
  const width = Math.ceil(region.width * res),
    height = Math.ceil(region.height * res);
  if (!(width > 0 && height > 0) || width * height > 1e6) return false;
  const key = [s.inset, s.x, s.y, s.blur, s.spread, s.color, b.width, b.height, JSON.stringify(r)].join('|');
  let kept = softShadows.get(key);
  if (kept) softShadows.delete(key);
  else {
    kept = newCanvas(width, height);
    const small = kept.getContext('2d', { willReadFrequently: true }) as PaintContext;
    small.setTransform(res, 0, 0, res, -region.x * res, -region.y * res);
    castShadow(small, s, b, r);
    if (softShadows.size >= 64) softShadows.delete(softShadows.keys().next().value!);
  }
  softShadows.set(key, kept);
  ctx.drawImage(kept, region.x, region.y, width / res, height / res);
  return true;
}
/**
 * Shadows as CSS draws them. Outer ones sit beneath the box and are clipped out of it (they don't
 * show through a translucent background); inset ones fall inside the padding box.
 */
function shadowPainter(shadows: Shadow[], b: Rect, r: Corners | undefined, inset: boolean): Painter | undefined {
  const layers = shadows.filter((s) => s.inset === inset);
  if (!layers.length) return;
  return (ctx) => {
    const m = ctx.getTransform(),
      scale = Math.hypot(m.a, m.b);
    // CSS paints the first shadow on top.
    for (let i = layers.length - 1; i >= 0; i--) {
      const s = layers[i];
      ctx.save();
      ctx.beginPath();
      if (inset) rounded(ctx, b, r);
      else {
        ctx.rect(b.x - AWAY / 2, b.y - AWAY / 2, b.width + AWAY, b.height + AWAY);
        boxPath(ctx, b, r);
      }
      ctx.clip('evenodd');
      if (!(s.blur * scale > SOFT_SHADOW && softShadow(ctx, s, b, r))) castShadow(ctx, s, b, r);
      ctx.restore();
    }
  };
}

/** Background images by URL, loaded once per page; listeners hear when one becomes drawable. */
const images = new Map<string, HTMLImageElement | null>();
const imageListeners = new Set<() => void>();
/** Call `listener` whenever a CSS background image the reader asked for finishes loading. */
export function onImageLoad(listener: () => void) {
  imageListeners.add(listener);
  return () => void imageListeners.delete(listener);
}
function backgroundImage(url: string): HTMLImageElement | undefined {
  // SVG images can taint the canvas in WebKit, as for <img>.
  if (/\.svg(\?|#|$)/i.test(url) || url.startsWith('data:image/svg')) return;
  let image = images.get(url);
  if (image === undefined) {
    image = new Image();
    // Another origin's image is drawable only with CORS; without it, it fails to load and is left out.
    if (!/^(data|blob):/.test(url) && new URL(url, location.href).origin !== location.origin)
      image.crossOrigin = 'anonymous';
    image.decoding = 'async';
    const img = image;
    img.onload = () => imageListeners.forEach((listener) => listener());
    img.onerror = () => images.set(url, null);
    img.src = url;
    images.set(url, img);
  }
  return image && image.complete && image.naturalWidth ? image : undefined;
}

function stripeLayer(layer: string, size: number[] | undefined, b: Rect): Painter | undefined {
  const m =
    /^linear-gradient\((?:(to (?:right|bottom)|90deg|180deg),\s*)?(rgba?\([^)]*\)|#[\da-f]+)\s+([\d.]+)px,\s*(?:transparent|rgba\(0, 0, 0, 0\))\s+([\d.]+)px\)$/i.exec(
      layer,
    );
  if (!m || !size) return;
  const [, direction, color, thickness, end] = m,
    horizontal = direction === 'to right' || direction === '90deg';
  const period = size[horizontal ? 0 : 1] ?? size[0];
  if (!Number.isFinite(period) || period < 1 || +thickness !== +end) return;
  return (ctx) => {
    ctx.fillStyle = color;
    for (let pos = 0; pos < (horizontal ? b.width : b.height); pos += period) {
      if (horizontal) ctx.fillRect(Math.round(b.x) + pos, b.y, Math.min(+thickness, b.width - pos), b.height);
      else ctx.fillRect(b.x, Math.round(b.y) + pos, b.width, Math.min(+thickness, b.height - pos));
    }
  };
}
/** A length-percentage as CSS computes it (`10px`, `50%`, `calc(100% - 10px)`), against `span`. */
function lengthPercentage(value: string | undefined, span: number) {
  if (!value) return 0;
  let total = 0;
  for (const [, sign, number, unit] of value.matchAll(/([+-]?)\s*(-?[\d.]+)(%|px)/g))
    total += (sign === '-' ? -1 : 1) * (unit === '%' ? (+number / 100) * span : +number);
  return total;
}
interface LayerTiling {
  /** One tile, in page coordinates: where the layer's image is first drawn. */
  tile: Rect;
  repeatX: boolean;
  repeatY: boolean;
}
/**
 * Where a gradient layer is drawn: `background-size`, `-position` and `-repeat` for layer `i`. A
 * gradient has no intrinsic size, so `auto`, `cover` and `contain` fill the box.
 */
function layerTiling(
  style: CSSStyleDeclaration,
  i: number,
  b: Rect,
  intrinsic?: { width: number; height: number },
): LayerTiling {
  const pick = (list: string[]) => list[i % list.length];
  const size = pick(splitTop(style.backgroundSize || 'auto')).split(/\s+/);
  const sized = (token: string | undefined, span: number) =>
    !token || token === 'auto' || token === 'cover' || token === 'contain' ? span : lengthPercentage(token, span);
  let width = Math.max(0, sized(size[0], b.width)),
    height = Math.max(0, sized(size[1], b.height));
  // An image has a size of its own: `auto` keeps it (or its ratio), `cover` and `contain` scale it.
  if (intrinsic && intrinsic.width > 0 && intrinsic.height > 0) {
    const { width: iw, height: ih } = intrinsic;
    if (size[0] === 'cover' || size[0] === 'contain') {
      const scale = (size[0] === 'cover' ? Math.max : Math.min)(b.width / iw, b.height / ih);
      width = iw * scale;
      height = ih * scale;
    } else {
      const w = size[0] && size[0] !== 'auto' ? lengthPercentage(size[0], b.width) : undefined;
      const h = size[1] && size[1] !== 'auto' ? lengthPercentage(size[1], b.height) : undefined;
      width = w ?? (h !== undefined ? (h * iw) / ih : iw);
      height = h ?? (w !== undefined ? (w * ih) / iw : ih);
    }
  }
  const x = lengthPercentage(pick(splitTop(style.backgroundPositionX || '0%')), b.width - width),
    y = lengthPercentage(pick(splitTop(style.backgroundPositionY || '0%')), b.height - height);
  const repeat = pick(splitTop(style.backgroundRepeat || 'repeat')).split(/\s+/);
  const [rx, ry] =
    repeat[0] === 'repeat-x'
      ? ['repeat', 'no-repeat']
      : repeat[0] === 'repeat-y'
        ? ['no-repeat', 'repeat']
        : [repeat[0], repeat[1] ?? repeat[0]];
  return {
    tile: { x: b.x + x, y: b.y + y, width, height },
    // `space` and `round` adjust the spacing or size of repeats; drawn as plain repeats.
    repeatX: rx !== 'no-repeat',
    repeatY: ry !== 'no-repeat',
  };
}
/** The part of `b` the canvas can show, or all of it where the canvas is turned or skewed. */
function shownPart(ctx: PaintContext, b: Rect): Rect {
  const m = ctx.getTransform();
  if (m.b || m.c || !(m.a > 0) || !(m.d > 0)) return b;
  const x = Math.max(b.x, -m.e / m.a),
    y = Math.max(b.y, -m.f / m.d);
  return {
    x,
    y,
    width: Math.max(0, Math.min(b.x + b.width, (ctx.canvas.width - m.e) / m.a) - x),
    height: Math.max(0, Math.min(b.y + b.height, (ctx.canvas.height - m.f) / m.d) - y),
  };
}
/** Call `paint` for every tile of a layer that shows in the box. The caller clips to the box. */
function eachTile(ctx: PaintContext, { tile, repeatX, repeatY }: LayerTiling, box: Rect, paint: (rect: Rect) => void) {
  const { width: w, height: h } = tile;
  if (w < 0.5 || h < 0.5) return;
  const b = shownPart(ctx, box);
  if (!b.width || !b.height) return;
  const x0 = repeatX ? tile.x + Math.floor((b.x - tile.x) / w) * w : tile.x,
    y0 = repeatY ? tile.y + Math.floor((b.y - tile.y) / h) * h : tile.y;
  const x1 = repeatX ? b.x + b.width : x0 + w,
    y1 = repeatY ? b.y + b.height : y0 + h;
  // Tiny tiles over a large box: past this many, the layer is drawn once rather than stall a frame.
  if (((x1 - x0) / w) * ((y1 - y0) / h) > 4096) return paint(tile);
  for (let y = y0; y < y1; y += h)
    for (let x = x0; x < x1; x += w)
      if (x + w > b.x && y + h > b.y && x < b.x + b.width && y < b.y + b.height) paint({ x, y, width: w, height: h });
}
/** One tile of a repeated gradient, by what decides its pixels. */
const gradientTiles = new Map<string, AnyCanvas>();
/**
 * Draw a repeated gradient as a canvas pattern of one tile, or return false where that wouldn't match
 * the tile drawn over and over: turned canvases, and tiles that aren't whole pixels. A dot grid
 * behind a page's first screen is some 2,700 gradients, and took 7 ms of every 9 ms repaint.
 */
function drawPattern(
  ctx: PaintContext,
  key: string,
  { tile, repeatX, repeatY }: LayerTiling,
  box: Rect,
  paint: (rect: Rect) => Painter,
) {
  const m = ctx.getTransform();
  if (m.b || m.c || !(m.a > 0) || !(m.d > 0)) return false;
  const width = Math.round(tile.width * m.a),
    height = Math.round(tile.height * m.d);
  if (width < 1 || height < 1 || width * height > 512 * 512) return false;
  if (Math.abs(width - tile.width * m.a) > 0.02 || Math.abs(height - tile.height * m.d) > 0.02) return false;
  const area = shownPart(ctx, box);
  // Few enough to draw one by one.
  if (area.width * area.height < tile.width * tile.height * 4) return false;
  const name = `${key}|${tile.width}|${tile.height}|${width}|${height}`;
  let picture = gradientTiles.get(name);
  if (picture) gradientTiles.delete(name);
  else {
    picture = newCanvas(width, height);
    const pctx = picture.getContext('2d') as PaintContext;
    pctx.setTransform(width / tile.width, 0, 0, height / tile.height, 0, 0);
    paint({ x: 0, y: 0, width: tile.width, height: tile.height })(pctx);
    if (gradientTiles.size >= 64) gradientTiles.delete(gradientTiles.keys().next().value!);
  }
  gradientTiles.set(name, picture);
  const pattern = ctx.createPattern(picture, repeatX ? (repeatY ? 'repeat' : 'repeat-x') : repeatY ? 'repeat-y' : 'no-repeat');
  if (!pattern) return false;
  // On whole pixels, so the tile isn't resampled.
  const x = Math.round(tile.x * m.a + m.e),
    y = Math.round(tile.y * m.d + m.f);
  pattern.setTransform(new DOMMatrix([1 / m.a, 0, 0, 1 / m.d, (x - m.e) / m.a, (y - m.f) / m.d]));
  ctx.fillStyle = pattern;
  ctx.fillRect(area.x, area.y, area.width, area.height);
  return true;
}
function imagePainter(style: CSSStyleDeclaration, b: Rect): Painter | undefined {
  const image = style.backgroundImage;
  if (!image || image === 'none') return;
  const layers = splitTop(image);
  const sizes = splitTop(style.backgroundSize).map((s) => s.split(/\s+/).map(parseFloat));
  const painters: Painter[] = [];
  layers.forEach((layer, i) => {
    const tiling = layerTiling(style, i, b);
    const whole =
      tiling.tile.x === b.x && tiling.tile.y === b.y && tiling.tile.width === b.width && tiling.tile.height === b.height;
    // The ruled-pattern fast path tiles from the box's origin.
    const stripe = tiling.tile.x === b.x && tiling.tile.y === b.y ? stripeLayer(layer, sizes[i] ?? sizes[0], b) : undefined;
    if (stripe) {
      painters.push(stripe);
      return;
    }
    const url = /^url\((['"]?)(.*)\1\)$/.exec(layer)?.[2];
    if (url) {
      painters.push((ctx) => {
        const image = backgroundImage(url);
        if (!image) return;
        const tiles = layerTiling(style, i, b, { width: image.naturalWidth, height: image.naturalHeight });
        eachTile(ctx, tiles, b, (rect) => {
          const picture = pictureFor(image, rect.width * scaleOf(ctx));
          if (picture) ctx.drawImage(picture, rect.x, rect.y, rect.width, rect.height);
        });
      });
      // Start loading now, so the image is likelier to be ready when the tile is painted.
      backgroundImage(url);
      return;
    }
    const m = /^(repeating-)?(linear|radial|conic)-gradient\(([\s\S]*)\)$/.exec(layer);
    if (!m) return;
    const [, repeating, type, inner] = m;
    const paint = (rect: Rect) => (ctx: PaintContext) => {
      if (type === 'linear') linearGradient(ctx, inner, rect, !!repeating);
      else if (type === 'conic') conicGradient(ctx, inner, rect, !!repeating);
      else radialGradient(ctx, inner, rect, !!repeating);
    };
    painters.push((ctx) => {
      try {
        if (whole) paint(b)(ctx);
        else if (!drawPattern(ctx, layer, tiling, b, paint)) eachTile(ctx, tiling, b, (rect) => paint(rect)(ctx));
      } catch {
        /* An unparseable color stops this layer only. */
      }
    });
  });
  if (!painters.length) return;
  // CSS paints the first layer on top.
  return (ctx) => {
    for (let i = painters.length - 1; i >= 0; i--) painters[i](ctx);
  };
}
/** The current frame of each video, copied once and reused by every lens until the frame changes. */
const videoFrames = new WeakMap<HTMLVideoElement, { time: number; canvas: HTMLCanvasElement | OffscreenCanvas }>();
function videoFrame(video: HTMLVideoElement, width: number, height: number) {
  let cached = videoFrames.get(video);
  if (cached && cached.time === video.currentTime && cached.canvas.width === width && cached.canvas.height === height)
    return cached.canvas;
  if (!cached) {
    const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
    cached = { time: NaN, canvas };
    videoFrames.set(video, cached);
  }
  const { canvas } = cached;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  (canvas.getContext('2d') as PaintContext).drawImage(video, 0, 0, width, height);
  cached.time = video.currentTime;
  return canvas;
}
/** Canvas pixels per unit the context draws in, across. */
const scaleOf = (ctx: PaintContext) => {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
};
function drawMedia(
  ctx: PaintContext,
  element: HTMLImageElement | SourceElement,
  b: Rect,
  fit: string,
  position: string,
) {
  const w =
    element instanceof HTMLImageElement
      ? element.naturalWidth
      : element instanceof HTMLVideoElement
        ? element.videoWidth
        : element.width;
  const h =
    element instanceof HTMLImageElement
      ? element.naturalHeight
      : element instanceof HTMLVideoElement
        ? element.videoHeight
        : element.height;
  if (!w || !h || (element instanceof HTMLVideoElement && element.readyState < 2)) return;
  // Canvas drawing follows the same origin rules as the subsequent WebGL upload.
  const url = element instanceof HTMLCanvasElement ? '' : element.currentSrc;
  if (
    url &&
    !url.startsWith('data:') &&
    !url.startsWith('blob:') &&
    new URL(url, location.href).origin !== location.origin &&
    !(element as HTMLImageElement | HTMLVideoElement).crossOrigin
  )
    return;
  if (/\.svg(\?|#|$)/i.test(url) || url.startsWith('data:image/svg')) return; // can taint in WebKit
  // Every lens over a playing video draws the same frame. Reading a frame back from the video is
  // the costly part (in WebKit especially), so it's read once per frame and shared.
  const ratio = fit === 'cover' ? Math.max(b.width / w, b.height / h) : Math.min(b.width / w, b.height / h);
  const scale = fit === 'none' ? 1 : fit === 'scale-down' ? Math.min(1, ratio) : ratio;
  const dw = fit === 'fill' ? b.width : w * scale,
    dh = fit === 'fill' ? b.height : h * scale;
  const image =
    element instanceof HTMLVideoElement
      ? videoFrame(element, w, h)
      : element instanceof HTMLImageElement
        ? pictureFor(element, dw * scaleOf(ctx))
        : element;
  if (!image) return;
  const parts = position.split(' ');
  const offset = (s: string, space: number) =>
    s.endsWith('%') ? (parseFloat(s) / 100) * space : parseFloat(s) || 0;
  ctx.drawImage(
    image,
    b.x + offset(parts[0] || '50%', b.width - dw),
    b.y + offset(parts[1] || '50%', b.height - dh),
    dw,
    dh,
  );
}

/**
 * Filtered images, drawn once with their filter and kept: an `<img>` with a CSS filter and nothing
 * else of its own to paint is blitted from here on every raster instead of going through a filter
 * layer each time. A photo wall with a blurred copy of every photo (a glow) behind it repainted 82
 * blur layers per raster; with the rows animating under glass, that was every frame (about 12 fps
 * in desktop WebKit, where each blur is done on read-back pixels). Keyed by source, filter,
 * size, fit, corners and resolution, which a blur lowers (`filterResolution`). The least recently
 * used of 256 entries goes first.
 */
const filteredImages = new Map<string, HTMLCanvasElement | OffscreenCanvas>();
const newCanvas = (width: number, height: number) =>
  typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(width, height)
    : Object.assign(document.createElement('canvas'), { width, height });
function filteredImage(
  ctx: PaintContext,
  img: HTMLImageElement,
  box: Rect,
  corners: Corners | undefined,
  fit: string,
  position: string,
  filter: string,
) {
  if (!img.complete || !img.naturalWidth) return;
  const m = ctx.getTransform(),
    scale = Math.hypot(m.a, m.b) || 1;
  const res = filterResolution(filter, scale);
  const reach = filterReach(filter);
  // Keyed by what decides the pixels, not by the element: a carousel repeats each photo, and every
  // copy shares one filtered bitmap.
  const key = [img.currentSrc, filter, box.width, box.height, res.toFixed(3), fit, position, JSON.stringify(corners)].join('|');
  let cached = filteredImages.get(key),
    waiting = false;
  if (cached) {
    filteredImages.delete(key);
  } else {
    const width = Math.max(1, Math.ceil((box.width + 2 * reach) * res)),
      height = Math.max(1, Math.ceil((box.height + 2 * reach) * res));
    const plain = newCanvas(width, height),
      pctx = plain.getContext('2d') as PaintContext;
    pctx.setTransform(res, 0, 0, res, (reach - box.x) * res, (reach - box.y) * res);
    rounded(pctx, box, corners);
    pctx.clip();
    const due = picturesMissed();
    drawMedia(pctx, img, box, fit, position);
    // Not to be kept without its picture, which is on its way (`pictures.ts`).
    waiting = picturesMissed() !== due;
    cached = newCanvas(width, height);
    const cctx = cached.getContext('2d') as PaintContext;
    if (canvasFilters()) {
      cctx.filter = filter.replace(/(-?[\d.]+)px/g, (_, n) => `${+n * res}px`);
      cctx.drawImage(plain, 0, 0);
    } else cctx.drawImage(applyFilter(plain, filter, res, { x: 0, y: 0, width, height }), 0, 0, width, height, 0, 0, width, height);
    if (filteredImages.size >= 256) filteredImages.delete(filteredImages.keys().next().value!);
  }
  if (!waiting) filteredImages.set(key, cached);
  ctx.drawImage(cached, box.x - reach, box.y - reach, box.width + 2 * reach, box.height + 2 * reach);
}

/** A basic SVG shape as a canvas path, in its own user units; undefined for anything else. */
function shapePath(el: SVGElement, tag: string): Path2D | undefined {
  const path = new Path2D();
  const len = (v: SVGAnimatedLength) => v.baseVal.value;
  if (tag === 'path') return new Path2D(el.getAttribute('d') ?? '');
  if (tag === 'rect') {
    const r = el as SVGRectElement;
    const x = len(r.x),
      y = len(r.y),
      w = len(r.width),
      h = len(r.height);
    let rx = len(r.rx),
      ry = len(r.ry);
    // An unset radius takes the other's value.
    if (!r.hasAttribute('rx') && !getComputedStyle(r).rx?.match(/\d/)) rx = ry;
    if (!r.hasAttribute('ry') && !getComputedStyle(r).ry?.match(/\d/)) ry = rx;
    rx = Math.min(rx, w / 2);
    ry = Math.min(ry, h / 2);
    if (w <= 0 || h <= 0) return undefined;
    if (!rx || !ry) path.rect(x, y, w, h);
    else {
      path.moveTo(x + rx, y);
      path.lineTo(x + w - rx, y);
      path.ellipse(x + w - rx, y + ry, rx, ry, 0, -Math.PI / 2, 0);
      path.lineTo(x + w, y + h - ry);
      path.ellipse(x + w - rx, y + h - ry, rx, ry, 0, 0, Math.PI / 2);
      path.lineTo(x + rx, y + h);
      path.ellipse(x + rx, y + h - ry, rx, ry, 0, Math.PI / 2, Math.PI);
      path.lineTo(x, y + ry);
      path.ellipse(x + rx, y + ry, rx, ry, 0, Math.PI, (Math.PI * 3) / 2);
      path.closePath();
    }
    return path;
  }
  if (tag === 'circle') {
    const c = el as SVGCircleElement;
    path.arc(len(c.cx), len(c.cy), len(c.r), 0, Math.PI * 2);
    return path;
  }
  if (tag === 'ellipse') {
    const e = el as SVGEllipseElement;
    path.ellipse(len(e.cx), len(e.cy), len(e.rx), len(e.ry), 0, 0, Math.PI * 2);
    return path;
  }
  if (tag === 'line') {
    const l = el as SVGLineElement;
    path.moveTo(len(l.x1), len(l.y1));
    path.lineTo(len(l.x2), len(l.y2));
    return path;
  }
  if (tag === 'polyline' || tag === 'polygon') {
    const points = (el as SVGPolylineElement).points;
    for (let i = 0; i < points.numberOfItems; i++) {
      const p = points.getItem(i);
      if (i) path.lineTo(p.x, p.y);
      else path.moveTo(p.x, p.y);
    }
    if (tag === 'polygon') path.closePath();
    return path;
  }
  return undefined;
}
/** An SVG paint (`fill`, `stroke`) as a canvas color, or undefined for none and for paint servers. */
const svgPaint = (value: string) =>
  !value || value === 'none' || value.startsWith('url(') || !opaqueColor(value) ? undefined : value;
// Subtrees that don't render where they sit, and content the reader doesn't draw.
const SVG_SKIP =
  /^(defs|clippath|mask|symbol|marker|pattern|lineargradient|radialgradient|filter|style|script|title|desc|metadata|text|foreignobject|image|use|switch)$/;

export function readScene(
  root: SceneRoot,
  area: Rect,
  registered: ReadonlySet<SourceElement>,
  options: ReadOptions = {},
): DisplayList {
  const origin = geometry(root),
    range = document.createRange();
  const list: DisplayList = {
    ops: [],
    measurements: 0,
    scrollSensitive: false,
    stuck: [],
    bars: [],
    live: new Set(),
    liveBoxes: new Map(),
  };
  const ops = list.ops;
  const local = (b: DOMRect, o: { x: number; y: number } = origin): Rect => ({
    x: b.left - o.x,
    y: b.top - o.y,
    width: b.width,
    height: b.height,
  });
  // How far paint inside the current filtered element can spread past its boxes (a blur's reach),
  // so each op still lands in every tile it touches.
  let spill = 0;
  // Inside an element with `background-clip: text`: transparent text is drawn, as the mask.
  let clipText = 0;
  // Inside elements drawn as one image (translucent or filtered): what's in them can't be drawn apart.
  let grouped = 0;
  // `b` is where the paint goes, in the current frame; `cull` is where it lands on the page.
  /**
   * Promoted elements the read has passed, with their clips: whatever paints after one inside its
   * clip would be covered by the layer, which is drawn over the tiles, so it's recorded.
   */
  const watching: { info: { above: Rect[]; ok: boolean }; clip: Rect }[] = [];
  let clipNow: Rect | undefined;
  // The box in `list.stuck` of the fixed or sticky element being read, which grows to hold what's in it.
  let carrier: Rect | undefined;
  const carry = (b: Rect) => {
    if (!carrier || !b.width || !b.height) return;
    const x = Math.max(b.x, clipNow?.x ?? -Infinity),
      y = Math.max(b.y, clipNow?.y ?? -Infinity),
      right = Math.min(b.x + b.width, clipNow ? clipNow.x + clipNow.width : Infinity),
      bottom = Math.min(b.y + b.height, clipNow ? clipNow.y + clipNow.height : Infinity);
    if (right <= x || bottom <= y) return;
    const far = { x: Math.max(carrier.x + carrier.width, right), y: Math.max(carrier.y + carrier.height, bottom) };
    carrier.x = Math.min(carrier.x, x);
    carrier.y = Math.min(carrier.y, y);
    carrier.width = far.x - carrier.x;
    carrier.height = far.y - carrier.y;
  };
  const above = (rect: Rect) => {
    if (options.only) {
      const p = list.painted ?? rect,
        x = Math.min(p.x, rect.x),
        y = Math.min(p.y, rect.y);
      list.painted = {
        x,
        y,
        width: Math.max(p.x + p.width, rect.x + rect.width) - x,
        height: Math.max(p.y + p.height, rect.y + rect.height) - y,
      };
    }
    for (const w of watching)
      if (w.info.ok && intersects(rect, w.clip)) {
        if (w.info.above.length >= ABOVE_MAX) w.info.ok = false;
        else w.info.above.push(rect);
      }
  };
  const draw = (b: Rect, paint: Painter, cull: Rect = b) => {
    if (watching.length || options.only) above(grow(cull, spill));
    ops.push({
      kind: 'draw',
      top: cull.y - spill,
      bottom: cull.y + cull.height + spill,
      left: cull.x - spill,
      right: cull.x + cull.width + spill,
      paint,
    });
  };
  /**
   * Transforms. Inside a transformed element the reader draws in that element's untransformed
   * layout space (its "frame") with the canvas transformed to match. The page reports only
   * transformed bounding boxes, so each box is placed by its center: an affine map takes a box's
   * center to its bounding box's center, and `offsetWidth`/`offsetHeight` give its own size.
   */
  let frame: DOMMatrix | null = null,
    inverse: DOMMatrix | null = null;
  const centerIn = (actual: Rect, f: DOMMatrix | null = inverse) => {
    const x = actual.x + actual.width / 2,
      y = actual.y + actual.height / 2;
    if (!f) return { x, y };
    const p = f.transformPoint(new DOMPoint(x, y));
    return { x: p.x, y: p.y };
  };
  /** The page-space bounding box of a rect in the current frame. */
  const onPage = (r: Rect): Rect => {
    if (!frame) return r;
    const xs: number[] = [],
      ys: number[] = [];
    for (const [x, y] of [
      [r.x, r.y],
      [r.x + r.width, r.y],
      [r.x, r.y + r.height],
      [r.x + r.width, r.y + r.height],
    ]) {
      const p = frame.transformPoint(new DOMPoint(x, y));
      xs.push(p.x);
      ys.push(p.y);
    }
    const x = Math.min(...xs),
      y = Math.min(...ys);
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  };

  function text(node: Text, style: CSSStyleDeclaration, block: Rect) {
    const value = node.data;
    // The frame this text is drawn in, and the page-to-frame map that places its words.
    const textFrame = inverse;
    if (!/\S/.test(value)) return;
    const size = parseFloat(style.fontSize) || 16;
    const font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    const color = style.color,
      spacing = style.letterSpacing,
      transform = style.textTransform,
      collapse = !/^pre/.test(style.whiteSpace),
      justify = style.textAlign === 'justify',
      decoration = style.textDecorationLine;
    // Text with a transparent fill shows nothing of its own, except inside a `background-clip:
    // text` element, where its shapes cut the background out (drawn opaque, then masked).
    let fill = style.webkitTextFillColor || color;
    if (!opaqueColor(fill)) {
      if (!clipText) return;
      fill = '#000';
    }
    // Text shadows: each glyph run is drawn far away with its shadow offset back, so only the shadow
    // lands, through the current transform (a rotated word's shadow turns with it).
    const shadows = parseShadows(style.textShadow),
      reach = shadowReach(shadows);
    const shadowed = (ctx: PaintContext, run: (x: number) => void, x: number) => {
      if (!shadows.length) return;
      const m = ctx.getTransform(),
        scale = Math.hypot(m.a, m.b);
      for (let i = shadows.length - 1; i >= 0; i--) {
        const sh = shadows[i];
        ctx.save();
        ctx.shadowColor = sh.color;
        ctx.shadowBlur = sh.blur * scale;
        ctx.shadowOffsetX = m.a * (sh.x + AWAY) + m.c * sh.y;
        ctx.shadowOffsetY = m.b * (sh.x + AWAY) + m.d * sh.y;
        run(x - AWAY);
        ctx.restore();
      }
    };
    const word = (start: number, end: number, out: Op[], o: { x: number; y: number }, split: boolean) => {
      range.setStart(node, start);
      range.setEnd(node, end);
      list.measurements++;
      const rects = range.getClientRects();
      if (!rects.length) return false;
      if (rects.length > 1 && split) return false;
      const b = local(rects[0], o);
      if (!b.width) return true;
      let content = value.slice(start, end);
      if (collapse) content = content.replace(/\s+/g, ' ');
      if (transform === 'uppercase') content = content.toUpperCase();
      else if (transform === 'lowercase') content = content.toLowerCase();
      if (textFrame) {
        // Transformed text: the word's box on the page is rotated or scaled, so place it by its
        // center in the frame and draw it at its own font size and measured width.
        const c = centerIn(b, textFrame);
        out.push({
          kind: 'draw',
          top: b.y - reach,
          bottom: b.y + b.height + reach,
          left: b.x - reach,
          right: b.x + b.width + reach,
          paint: (ctx) => {
            ctx.font = font;
            ctx.fillStyle = fill;
            if ('letterSpacing' in ctx) ctx.letterSpacing = spacing === 'normal' ? '0px' : spacing;
            const metrics = ctx.measureText(content);
            const ascent = metrics.fontBoundingBoxAscent ?? size * 0.8;
            const descent = metrics.fontBoundingBoxDescent ?? size * 0.2;
            const x = c.x - metrics.width / 2,
              baseline = c.y + (ascent - descent) / 2;
            const run = (at: number) => ctx.fillText(content, at, baseline);
            shadowed(ctx, run, x);
            run(x);
            if (decoration.includes('underline')) ctx.fillRect(x, baseline + size * 0.08, metrics.width, Math.max(1, size / 16));
            if (decoration.includes('line-through')) ctx.fillRect(x, baseline - size * 0.3, metrics.width, Math.max(1, size / 16));
          },
        });
        return true;
      }
      out.push({
        kind: 'draw',
        top: b.y - reach,
        bottom: b.y + b.height + reach,
        left: b.x - reach,
        right: b.x + b.width + reach,
        paint: (ctx) => {
          ctx.font = font;
          ctx.fillStyle = fill;
          if ('letterSpacing' in ctx) ctx.letterSpacing = spacing === 'normal' ? '0px' : spacing;
          const metrics = ctx.measureText(content);
          const ascent = metrics.fontBoundingBoxAscent ?? size * 0.8;
          const descent = metrics.fontBoundingBoxDescent ?? size * 0.2;
          const baseline = b.y + (b.height + ascent - descent) / 2;
          // Fit to the browser's measured advance so fallback fonts and kerning stay registered.
          const ratio = metrics.width > 0 ? b.width / metrics.width : 1;
          if (Math.abs(ratio - 1) > 0.01 && ratio > 0.8 && ratio < 1.25) {
            ctx.save();
            ctx.translate(b.x, 0);
            ctx.scale(ratio, 1);
            const run = (at: number) => ctx.fillText(content, at, baseline);
            shadowed(ctx, run, 0);
            run(0);
            ctx.restore();
          } else {
            const run = (at: number) => ctx.fillText(content, at, baseline);
            shadowed(ctx, run, b.x);
            run(b.x);
          }
          if (decoration.includes('underline')) ctx.fillRect(b.x, baseline + size * 0.08, b.width, Math.max(1, size / 16));
          if (decoration.includes('line-through')) ctx.fillRect(b.x, baseline - size * 0.3, b.width, Math.max(1, size / 16));
        },
      });
      return true;
    };
    // Text paints a little past its block, and its shadows further.
    const margin = size + reach;
    // What it covers is asked more closely: letters stay within a tenth of their size of their
    // boxes. With the full margin, a headline took the bars above it for covered.
    if (watching.length || options.only) above(grow(block, size * 0.1 + reach));
    ops.push({
      kind: 'text',
      top: block.y - margin,
      bottom: block.y + block.height + margin,
      expand() {
        // Measure against the current scroll offset; layout may have been read earlier.
        const o = geometry(root);
        const out: Op[] = [];
        const first = value.search(/\S/),
          last = value.length - (value.length - value.trimEnd().length);
        // One measurement covers a node that sits on a single line.
        if (justify || !word(first, last, out, o, true))
          for (const match of value.matchAll(/\S+/gu)) {
            const start = match.index!,
              end = start + match[0].length;
            if (!word(start, end, out, o, true)) {
              let index = start;
              for (const char of match[0]) {
                word(index, index + char.length, out, o, false);
                index += char.length;
              }
            }
          }
        return out;
      },
    });
  }

  /**
   * A box's own paint, in CSS order: outer shadows, background color and images, inset shadows,
   * borders. Shared by elements and the pseudo-elements the reader can place.
   */
  function paintBox(
    s: CSSStyleDeclaration,
    b: Rect,
    r: Corners | undefined,
    shadows: Shadow[],
    cull = onPage(b),
    background = true,
  ) {
    const reach = shadowReach(shadows);
    if (reach && intersects(grow(cull, reach), area)) {
      const outer = shadowPainter(shadows, b, r, false);
      if (outer) draw(grow(b, reach), outer, grow(cull, reach));
    }
    if (!intersects(cull, area)) return;
    const bg = background ? s.backgroundColor : 'transparent',
      image = background ? imagePainter(s, b) : undefined;
    // A solid color fills the shape itself, unclipped, so a blur filter can spread past it as in CSS.
    if (opaqueColor(bg))
      draw(
        b,
        (ctx) => {
          ctx.fillStyle = bg;
          rounded(ctx, b, r);
          ctx.fill();
        },
        cull,
      );
    if (image)
      draw(
        b,
        (ctx) => {
          ctx.save();
          rounded(ctx, b, r);
          ctx.clip();
          image(ctx);
          ctx.restore();
        },
        cull,
      );
    const inner = shadowPainter(shadows, b, r, true);
    if (inner) draw(b, inner, cull);
    const sides = (['top', 'right', 'bottom', 'left'] as const).map((side) => ({
      side,
      w: s.getPropertyValue('border-' + side + '-style') === 'none' ? 0 : parseFloat(s.getPropertyValue('border-' + side + '-width')) || 0,
      color: s.getPropertyValue('border-' + side + '-color'),
    }));
    const uniform = sides.every((e) => e.w === sides[0].w && e.color === sides[0].color);
    if (r && uniform && sides[0].w > 0 && opaqueColor(sides[0].color)) {
      const { w, color } = sides[0];
      draw(
        b,
        (ctx) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          rounded(ctx, { x: b.x + w / 2, y: b.y + w / 2, width: b.width - w, height: b.height - w }, inset(r, w / 2));
          ctx.stroke();
        },
        cull,
      );
    } else
      for (const { side, w, color } of sides)
        if (w > 0 && opaqueColor(color))
          draw(
            b,
            (ctx) => {
              ctx.fillStyle = color;
              const horizontal = side === 'top' || side === 'bottom';
              ctx.fillRect(
                b.x + (side === 'right' ? b.width - w : 0),
                b.y + (side === 'bottom' ? b.height - w : 0),
                horizontal ? b.width : w,
                horizontal ? w : b.height,
              );
            },
            cull,
          );
  }
  /**
   * `::before` and `::after` have no box the page can measure, so only those the reader can place
   * are drawn: absolutely positioned against their own (positioned) element, where the computed
   * insets and size are the used ones. That covers decoration (underlines, overlays, badges,
   * rules); in-flow generated content and its text are left out.
   */
  /**
   * Inline SVG (icons, logos), drawn on the canvas itself: each path or basic shape as a `Path2D`,
   * placed by its screen transform (viewBox, `<g transform>` and CSS transforms included), with
   * its computed fill and stroke, so `currentColor` and CSS classes apply. Drawing the SVG as an
   * image instead can taint the canvas in WebKit, and a tainted canvas can't reach WebGL. Text,
   * images, `<use>`, gradients, patterns, clip paths, masks and filters inside an SVG aren't drawn.
   */
  function svg(el: SVGSVGElement, b: Rect) {
    const toScene = new DOMMatrix().translate(-origin.x, -origin.y);
    const shapes: {
      path: Path2D;
      m: DOMMatrix;
      fill?: string;
      fillAlpha: number;
      rule: CanvasFillRule;
      stroke?: string;
      strokeAlpha: number;
      width: number;
      cap: CanvasLineCap;
      join: CanvasLineJoin;
      miter: number;
      dash: number[];
    }[] = [];
    const visit = (node: Element, alpha: number) => {
      for (const child of node.children) {
        if (!(child instanceof SVGElement)) continue;
        const tag = child.tagName.toLowerCase();
        if (SVG_SKIP.test(tag)) continue;
        const cs = getComputedStyle(child);
        if (cs.display === 'none') continue;
        const a = alpha * (Number.isFinite(parseFloat(cs.opacity)) ? parseFloat(cs.opacity) : 1);
        if (a <= 0) continue;
        if (tag === 'g' || tag === 'a' || tag === 'svg') {
          visit(child, a);
          continue;
        }
        if (cs.visibility === 'hidden' || !(child instanceof SVGGraphicsElement)) continue;
        const fill = svgPaint(cs.fill),
          stroke = svgPaint(cs.stroke),
          width = parseFloat(cs.strokeWidth) || 0;
        if (!fill && !(stroke && width > 0)) continue;
        const path = shapePath(child, tag),
          ctm = child.getScreenCTM();
        if (!path || !ctm) continue;
        let m = toScene.multiply(ctm);
        if (inverse) m = inverse.multiply(m);
        if (![m.a, m.b, m.c, m.d, m.e, m.f].every(Number.isFinite)) continue;
        const opacity = (v: string) => (Number.isFinite(parseFloat(v)) ? parseFloat(v) : 1);
        shapes.push({
          path,
          m,
          fill,
          fillAlpha: a * opacity(cs.fillOpacity),
          rule: cs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero',
          stroke: width > 0 ? stroke : undefined,
          strokeAlpha: a * opacity(cs.strokeOpacity),
          width,
          cap: (cs.strokeLinecap as CanvasLineCap) || 'butt',
          join: ((cs.strokeLinejoin === 'arcs' || cs.strokeLinejoin === 'miter-clip' ? 'miter' : cs.strokeLinejoin) as CanvasLineJoin) || 'miter',
          miter: parseFloat(cs.strokeMiterlimit) || 4,
          dash:
            cs.strokeDasharray && cs.strokeDasharray !== 'none'
              ? cs.strokeDasharray.split(/[\s,]+/).map(parseFloat).filter(Number.isFinite)
              : [],
        });
      }
    };
    const own = getComputedStyle(el);
    visit(el, Number.isFinite(parseFloat(own.opacity)) ? parseFloat(own.opacity) : 1);
    if (!shapes.length) return;
    // Strokes reach past the box by half their width (in page units, roughly).
    const reach = Math.max(0, ...shapes.map((sh) => (sh.stroke ? sh.width * Math.hypot(sh.m.a, sh.m.b) : 0))) / 2 + 1;
    const cull = grow(b, reach);
    draw(
      cull,
      (ctx) => {
        for (const sh of shapes) {
          ctx.save();
          ctx.transform(sh.m.a, sh.m.b, sh.m.c, sh.m.d, sh.m.e, sh.m.f);
          const alpha = ctx.globalAlpha;
          if (sh.fill) {
            ctx.globalAlpha = alpha * sh.fillAlpha;
            ctx.fillStyle = sh.fill;
            ctx.fill(sh.path, sh.rule);
          }
          if (sh.stroke) {
            ctx.globalAlpha = alpha * sh.strokeAlpha;
            ctx.strokeStyle = sh.stroke;
            ctx.lineWidth = sh.width;
            ctx.lineCap = sh.cap;
            ctx.lineJoin = sh.join;
            ctx.miterLimit = sh.miter;
            ctx.setLineDash(sh.dash);
            ctx.stroke(sh.path);
          }
          ctx.restore();
        }
      },
      cull,
    );
  }
  function pseudo(el: Element, s: CSSStyleDeclaration, b: Rect, which: '::before' | '::after') {
    if (s.position === 'static') return;
    const p = getComputedStyle(el, which);
    if (!p.content || p.content === 'none' || p.content === 'normal') return;
    if (p.display === 'none' || p.visibility === 'hidden' || p.position !== 'absolute' || p.transform !== 'none') return;
    const n = (v: string) => parseFloat(v) || 0;
    let width = parseFloat(p.width),
      height = parseFloat(p.height);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return;
    if (p.boxSizing !== 'border-box') {
      width += n(p.paddingLeft) + n(p.paddingRight) + n(p.borderLeftWidth) + n(p.borderRightWidth);
      height += n(p.paddingTop) + n(p.paddingBottom) + n(p.borderTopWidth) + n(p.borderBottomWidth);
    }
    const box = {
      x: b.x + n(s.borderLeftWidth) + n(p.left) + n(p.marginLeft),
      y: b.y + n(s.borderTopWidth) + n(p.top) + n(p.marginTop),
      width,
      height,
    };
    const alpha = Number(p.opacity);
    if (!alpha) return;
    if (alpha !== 1)
      ops.push({
        kind: 'push',
        paint: (ctx) => {
          ctx.save();
          ctx.globalAlpha *= alpha;
        },
      });
    paintBox(p, box, cornerRadii(p, box), parseShadows(p.boxShadow));
    if (alpha !== 1) ops.push({ kind: 'pop' });
  }
  const before = (el: Element, s: CSSStyleDeclaration, b: Rect) => pseudo(el, s, b, '::before');
  const after = (el: Element, s: CSSStyleDeclaration, b: Rect) => pseudo(el, s, b, '::after');

  /** Glass as it was last drawn, for a lens inside it (`through`). */
  function glassPicture(canvas: HTMLCanvasElement) {
    const box = local(canvas.getBoundingClientRect());
    draw(
      box,
      (ctx) => {
        try {
          ctx.drawImage(canvas, box.x, box.y, box.width, box.height);
        } catch {
          // A canvas drawn by a worker that this browser won't copy: the page shows through instead.
        }
      },
      box,
    );
  }

  /**
   * Walks one subtree into the list and returns where it paints. Reading the whole document's
   * styles on every read cost more than the area itself (on the showcase, 1,281 elements: 3 ms
   * for an 800 px strip, 4 ms for 2,400 px, in headless WebKit), and the flowing glass re-reads
   * about once a screen while the page scrolls, inside a scroll frame. So a read records each
   * subtree's extent, and the next read of the same content skips subtrees that miss its area.
   */
  function walk(el: Element): Extent {
    const painted = ops.length,
      stuck = list.stuck.length,
      sensitive = list.scrollSensitive;
    const extent = walkInto(el);
    // Fixed or sticky and read whole, but nothing in it paints (a transparent wrapper around a glass
    // bar): it can't change what a lens shows as it moves. Every button that scrolled past one
    // repainted on each frame, and read three screens of page for it.
    if (extent === null && ops.length === painted && list.stuck.length > stuck && list.stuck.slice(stuck).every((b) => inside(b, area))) {
      list.stuck.length = stuck;
      list.scrollSensitive = sensitive;
    }
    options.extents?.set(el, extent);
    return extent;
  }
  const stacked = options.below?.parentElement,
    level = (el: Element) => parseInt(getComputedStyle(el).zIndex) || 0,
    holderLevel = options.below ? level(options.below) : 0;
  /**
   * Glass (or a control's moving part, excluded from other glass) that lies under the dialog or
   * popover the lens is in. Another popover or dialog doesn't, unless this one opened from it.
   */
  const underneath = (el: Element) =>
    !!options.over &&
    (el.contains(options.over) ||
      (!el.matches('[popover],dialog') &&
        (el.hasAttribute('data-glass-lens') || !!el.querySelector('[data-glass-lens]'))));
  const holders = new Set<Element>();
  for (const layer of options.promoted ?? [])
    for (let at = layer.parentElement; at && !holders.has(at); at = at.parentElement) holders.add(at);
  function walkInto(el: Element): Extent {
    if (el.hasAttribute('data-glass-canvas') && el.parentElement && (options.over || options.through?.has(el.parentElement))) {
      const shows = () => getComputedStyle(el).visibility !== 'hidden';
      if (options.laid && (el.parentElement === options.on || ((!frame || upright(frame)) && !grouped && !spill && !clipText && options.laid(el.parentElement)))) {
        const rect = local(el.getBoundingClientRect());
        if (shows()) (list.glass ??= []).push({ host: el.parentElement, at: ops.length, rect, clip: clipNow });
        return false;
      }
      if (el.parentElement === options.on) {
        // What was painted so far is under that glass. (Groups stay: they're still open.)
        const groups = ops.filter((op) => op.kind !== 'draw' && op.kind !== 'text');
        ops.splice(0, ops.length, ...groups);
        return false;
      }
      const canvas = el instanceof HTMLCanvasElement ? el : el.querySelector('canvas');
      if (canvas && shows()) glassPicture(canvas);
      return false;
    }
    if (covered.size && covered.has(el)) return null;
    if (stacked && el.parentElement === stacked && el !== options.below && level(el) > holderLevel) return false;
    if (
      el === options.over ||
      ((el.hasAttribute('data-glass-lens') || el.hasAttribute('data-glass-exclude')) &&
        !options.through?.has(el) &&
        !underneath(el)) ||
      /^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|IFRAME)$/i.test(el.tagName) ||
      // Inside an SVG, `svg` below draws the shapes.
      (el instanceof SVGElement && !(el instanceof SVGSVGElement))
    )
      return false;
    // A promoted layer: drawn apart, over the tiles. It moves, so it's visited on every read.
    if (options.promoted?.has(el) && el !== options.only) {
      const info = { above: [] as Rect[], ok: !frame && !spill && !clipText };
      (list.promoted ??= new Map()).set(el, info);
      watching.push({ info, clip: clipNow ?? { x: -1e7, y: -1e7, width: 2e7, height: 2e7 } });
      return false;
    }
    // (What holds a layer is walked whatever it paints itself, to find what the page paints after it.)
    const known = holders.has(el) ? undefined : options.extents?.get(el);
    if (known === false) return known;
    if (known && !intersects(known, area)) {
      carry(known);
      return known;
    }
    const s = getComputedStyle(el);
    const bare = el === options.only && options.ownOpacity === false;
    if (s.display === 'none' || s.visibility === 'hidden' || (s.opacity === '0' && !bare)) return false;
    // An element scroller may itself be fixed (a full-screen app shell); only its fixed
    // descendants stay put while its content scrolls.
    if (options.skipFixed && el !== element && (s.position === 'fixed' || glassCarriers.has(el))) return false;
    // Fixed and sticky content moves with the scroll: its subtree is walked every time.
    const moves = el !== options.only && (s.position === 'fixed' || s.position === 'sticky');
    if (s.display === 'contents') {
      let extent: Extent = false;
      for (const child of el.childNodes) if (child instanceof Element) extent = joinExtent(extent, walk(child));
      return moves ? null : extent;
    }
    const b = local(el.getBoundingClientRect()),
      visible = intersects(b, area);
    options.boxes?.set(el, b);
    // A sticky one partly cut off by a scroller around it (a table's header) stays in the picture.
    const whole = s.position === 'fixed' || !clipNow || inside(b, clipNow);
    const alone = !frame && !grouped && !spill && !clipText;
    if (options.apart && moves && parseInt(s.zIndex) > 0 && alone && whole && (options.over || compact(b))) {
      list.bars.push(el);
      return null;
    }
    if (el instanceof SVGSVGElement) {
      if (visible) svg(el, b);
      return moves ? null : grow(b, 4);
    }
    const clips =
      el !== root &&
      el !== document.documentElement &&
      el !== document.body &&
      (s.overflowX !== 'visible' || s.overflowY !== 'visible');
    const outerCarrier = carrier;
    if (moves) list.stuck.push((carrier = { ...b }));
    else carry(b);
    // A box outside the area can still cast a shadow into it.
    if (!visible && clips) {
      const reach = s.boxShadow === 'none' ? 0 : shadowReach(parseShadows(s.boxShadow));
      const painted = grow(b, reach + spill);
      if (!intersects(painted, area)) {
        carrier = outerCarrier;
        return moves ? null : painted;
      }
    }
    if (visible && moves) list.scrollSensitive = true;
    // Where the element draws: its page box, or inside a transformed frame its layout box there.
    let box = b;
    const outerFrame = frame,
      outerInverse = inverse;
    // Only scale, rotation and skew change an element's box on the page; a translation leaves its
    // size alone and its page box is already right. So the transform properties (four reads per
    // element) are read only when the page box and the layout size disagree, or inside a frame.
    const html = el instanceof HTMLElement;
    const resized =
      html && (Math.abs(b.width - el.offsetWidth) > 0.5 || Math.abs(b.height - el.offsetHeight) > 0.5);
    let own = html && (resized || frame) ? ownTransform(s, el.offsetWidth, el.offsetHeight) : null;
    if ((own || frame) && el instanceof HTMLElement) {
      const width = el.offsetWidth,
        height = el.offsetHeight,
        center = centerIn(b);
      if (own) {
        // center = T + O + M·(size/2 − O), so the untransformed top-left T follows.
        const [ox = 0, oy = 0] = s.transformOrigin.split(' ').map(parseFloat);
        const v = own.transformPoint(new DOMPoint(width / 2 - ox, height / 2 - oy));
        box = { x: center.x - ox - v.x, y: center.y - oy - v.y, width, height };
        let next: DOMMatrix | undefined, placed: DOMMatrix | undefined;
        if ([box.x, box.y, ox, oy].every(Number.isFinite))
          try {
            placed = new DOMMatrix()
              .translate(box.x + ox, box.y + oy)
              .multiply(own)
              .translate(-(box.x + ox), -(box.y + oy));
            next = (frame ?? new DOMMatrix()).multiply(placed);
          } catch {
            next = undefined;
          }
        if (next && placed && [next.a, next.b, next.c, next.d, next.e, next.f].every(Number.isFinite)) {
          own = placed;
          frame = next;
          inverse = frame.inverse();
        } else {
          // Not placeable: draw the subtree at its bounding box.
          own = null;
          box = b;
        }
      } else box = { x: center.x - width / 2, y: center.y - height / 2, width, height };
    } else own = null;
    let extent: Extent = moves ? null : false;
    const r = cornerRadii(s, box),
      alpha = bare ? 1 : Number(s.opacity),
      shadows = parseShadows(s.boxShadow),
      filter = el === options.only && options.ownFilter === false ? '' : activeFilter(s.filter);
    if (alpha !== 1)
      ops.push({
        kind: 'push',
        paint: (ctx) => {
          ctx.save();
          ctx.globalAlpha *= alpha;
        },
      });
    // A filter applies to the element and everything in it as one image, so they draw into a layer
    // that is filtered when it's composited (see `raster`).
    // A filtered image with nothing else of its own to paint is drawn from `filteredImage`'s
    // cache, filter applied once, instead of through a layer filtered on every raster.
    const cachedFilter =
      !!filter &&
      el instanceof HTMLImageElement &&
      !opaqueColor(s.backgroundColor) &&
      s.backgroundImage === 'none' &&
      !shadows.length &&
      (['top', 'right', 'bottom', 'left'] as const).every(
        (side) => s.getPropertyValue(`border-${side}-style`) === 'none' || !parseFloat(s.getPropertyValue(`border-${side}-width`)),
      );
    const layerFilter = cachedFilter ? '' : filter;
    const group = alpha !== 1 || !!layerFilter;
    if (group) grouped++;
    const spillBefore = spill;
    if (layerFilter) spill += filterReach(layerFilter);
    if (layerFilter) {
      const rect = grow(b, spill - spillBefore);
      ops.push({ kind: 'layer', filter: layerFilter, top: rect.y, bottom: rect.y + rect.height, rect, turned: !!frame });
    }
    if (cachedFilter) extent = joinExtent(extent, grow(b, filterReach(filter) + spill));
    extent = joinExtent(extent, grow(b, shadowReach(shadows) + spill));
    // An element scroller's own box sits at its current scroll offset in content coordinates, so
    // it can't go into tiles that outlive that offset. Its background is the ground instead.
    if (own) {
      const m = own;
      ops.push({
        kind: 'push',
        paint: (ctx) => {
          ctx.save();
          ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
        },
      });
    }
    // `background-clip: text`: the background shows only through the text, so it's painted into a
    // layer holding the element's text (`mask` below) instead of as the box's fill.
    const clipsText = /\btext\b/.test(`${s.backgroundClip} ${s.getPropertyValue('-webkit-background-clip')}`);
    if (el !== element || isPageRoot(root)) paintBox(s, box, r, shadows, b, !clipsText);
    const outerClip = clipNow;
    if (clips) {
      const page = onPage(box);
      if (!clipNow) clipNow = page;
      else {
        const x = Math.max(clipNow.x, page.x),
          y = Math.max(clipNow.y, page.y);
        clipNow = {
          x,
          y,
          width: Math.max(0, Math.min(clipNow.x + clipNow.width, page.x + page.width) - x),
          height: Math.max(0, Math.min(clipNow.y + clipNow.height, page.y + page.height) - y),
        };
      }
    }
    if (clips)
      ops.push({
        kind: 'push',
        paint: (ctx) => {
          ctx.save();
          rounded(ctx, box, r);
          ctx.clip();
        },
      });
    if (visible) before(el, s, box);
    if (clipsText) {
      const color = s.backgroundColor,
        image = imagePainter(s, box),
        rect = grow(b, spill + 4);
      ops.push({
        kind: 'layer',
        filter: '',
        top: rect.y,
        bottom: rect.y + rect.height,
        rect,
        mask: (ctx) => {
          ctx.save();
          rounded(ctx, box, r);
          ctx.clip();
          if (opaqueColor(color)) {
            ctx.fillStyle = color;
            ctx.fill();
          }
          image?.(ctx);
          ctx.restore();
        },
      });
      clipText++;
    }
    if (el instanceof HTMLImageElement || el instanceof HTMLVideoElement || el instanceof HTMLCanvasElement) {
      if (visible && (el instanceof HTMLImageElement || registered.has(el))) {
        if (!(el instanceof HTMLImageElement)) {
          list.live.add(el);
          list.liveBoxes.set(el, b);
        }
        const fit = s.objectFit,
          position = s.objectPosition;
        if (cachedFilter && el instanceof HTMLImageElement) {
          const reach = filterReach(filter);
          draw(grow(box, reach), (ctx) => filteredImage(ctx, el, box, r, fit, position, filter), grow(b, reach));
        } else
          draw(
            box,
            (ctx) => {
              ctx.save();
              rounded(ctx, box, r);
              ctx.clip();
              drawMedia(ctx, el, box, fit, position);
              ctx.restore();
            },
            b,
          );
      }
    } else {
      // A closed <details> shows only its summary. Browsers hide the rest without giving it
      // display: none, so its text would otherwise be painted where it would sit when open.
      const closed = el instanceof HTMLDetailsElement && !el.open;
      for (const child of el.childNodes) {
        if (closed && !(child instanceof HTMLElement && child.tagName === 'SUMMARY')) continue;
        if (child instanceof Element) extent = joinExtent(extent, walk(child));
        else if (visible && child instanceof Text) text(child, s, b);
      }
    }
    if (clipsText) {
      clipText--;
      ops.push({ kind: 'unlayer' });
    }
    if (visible) after(el, s, box);
    if (clips) ops.push({ kind: 'pop' });
    clipNow = outerClip;
    carrier = outerCarrier;
    if (own) ops.push({ kind: 'pop' });
    frame = outerFrame;
    inverse = outerInverse;
    if (layerFilter) ops.push({ kind: 'unlayer' });
    spill = spillBefore;
    if (group) grouped--;
    if (alpha !== 1) ops.push({ kind: 'pop' });
    return extent;
  }
  const element = root instanceof Document ? root.documentElement : root;
  // The root's background covers its scrolling port at every offset.
  // A transparent element scroller shows whatever is behind it: the nearest opaque background
  // up the tree, then the page's, as the page itself shows through a transparent body.
  const behind: Element[] = [];
  if (!isPageRoot(root))
    for (let el: Element | null = element; el && el !== document.body && el !== document.documentElement; el = el.parentElement)
      behind.push(el);
  behind.push(document.documentElement, document.body);
  if (options.only) {
    const extent = walk(options.only);
    if (extent) list.extent = extent;
    // Measure the text now, where the element is: it moves on before the layer is painted.
    const measure = (items: Op[]) => {
      for (const op of items)
        if (op.kind === 'text') {
          op.ops ??= op.expand();
          measure(op.ops);
        }
    };
    measure(ops);
    return list;
  }
  const ground = behind.map((el) => getComputedStyle(el).backgroundColor).find(opaqueColor) ?? 'white';
  ops.push({
    kind: 'push',
    paint: (ctx) => {
      ctx.save();
      ctx.fillStyle = ground;
      ctx.fillRect(area.x, area.y, area.width, area.height);
      ctx.restore();
    },
  });
  walk(element);
  return list;
}

/** Paint the part of a display list that intersects `area` into a canvas at `scale`. */
export function raster(
  sheet: HTMLCanvasElement | OffscreenCanvas,
  area: Rect,
  scale: number,
  list: DisplayList,
  pixelSize?: { width: number; height: number },
  /** Layer canvases already in use by an enclosing raster (see `filteredLayer`). */
  depth = 0,
) {
  const width = pixelSize?.width ?? Math.max(1, Math.round(area.width * scale)),
    height = pixelSize?.height ?? Math.max(1, Math.round(area.height * scale));
  if (sheet.width !== width) sheet.width = width;
  if (sheet.height !== height) sheet.height = height;
  const base = sheet.getContext('2d') as PaintContext;
  let ctx = base;
  const layers: {
    parent: PaintContext;
    canvas: HTMLCanvasElement | OffscreenCanvas;
    filter: string;
    region: Rect;
    /** Where that goes on the parent, in its pixels, and the layer's pixels per one of them. */
    at: Rect;
    ratio: number;
    mask?: Painter;
    transform: DOMMatrix;
  }[] = [];
  // The size of the canvas drawn on: the sheet's, or the innermost layer's.
  let across = width,
    down = height;
  // Layers this tile misses are skipped whole: ops until their `unlayer` don't run.
  let skipping = 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const sx = width / area.width,
    sy = height / area.height;
  ctx.setTransform(sx, 0, 0, sy, -area.x * sx, -area.y * sy);
  const top = area.y,
    bottom = area.y + area.height,
    left = area.x,
    right = area.x + area.width;
  const run = (items: Op[]) => {
    for (let i = 0; i < items.length; i++) {
      const op = items[i];
      if (skipping) {
        if (op.kind === 'layer') skipping++;
        else if (op.kind === 'unlayer') skipping--;
        continue;
      }
      if (op.kind === 'push') op.paint(ctx);
      else if (op.kind === 'pop') ctx.restore();
      else if (op.kind === 'layer') {
        // The element's region on this canvas, in device pixels.
        const m = ctx.getTransform();
        const corners = [
          [op.rect.x, op.rect.y],
          [op.rect.x + op.rect.width, op.rect.y],
          [op.rect.x, op.rect.y + op.rect.height],
          [op.rect.x + op.rect.width, op.rect.y + op.rect.height],
        ].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
        // A blur or a shadow brings in what lies beside the canvas: cut off at its edge, the element
        // faded out there, and a blurred one across two tiles had a light line where they met.
        const per = Math.hypot(m.a, m.b) || 1,
          reach = op.filter ? Math.ceil(filterReach(op.filter) * per) : 0;
        const x0 = Math.max(-reach, Math.floor(Math.min(...corners.map((c) => c[0])))),
          y0 = Math.max(-reach, Math.floor(Math.min(...corners.map((c) => c[1])))),
          x1 = Math.min(across + reach, Math.ceil(Math.max(...corners.map((c) => c[0])))),
          y1 = Math.min(down + reach, Math.ceil(Math.max(...corners.map((c) => c[1]))));
        if (x1 <= x0 || y1 <= y0) {
          skipping = 1;
          continue;
        }
        if (op.filter && !op.mask && !canvasFilters()) {
          const done = filteredLayer(op, items, i, m, list, depth + layers.length);
          if (done) {
            // Drawn on `ctx` under the parent's clips and opacity, as a composited layer is.
            ctx.drawImage(done.canvas, 0, 0, done.canvas.width, done.canvas.height, op.rect.x, op.rect.y, op.rect.width, op.rect.height);
            i = done.end;
            continue;
          }
        }
        const at = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
        let region = at,
          ratio = 1,
          transform = m;
        if (reach) {
          // A canvas of its own size, at the resolution the blur leaves.
          ratio = filterResolution(op.filter, per) / per;
          region = { x: 0, y: 0, width: Math.max(1, Math.ceil(at.width * ratio)), height: Math.max(1, Math.ceil(at.height * ratio)) };
          transform = new DOMMatrix([region.width / at.width, 0, 0, region.height / at.height, 0, 0]).translate(-x0, -y0).multiply(m);
          // (In steps, or every other layer would make it anew.)
          across = Math.ceil(region.width / 64) * 64;
          down = Math.ceil(region.height / 64) * 64;
        }
        const canvas = layerCanvas(across, down, depth + layers.length);
        const layer = canvas.getContext('2d') as PaintContext;
        layer.setTransform(1, 0, 0, 1, 0, 0);
        layer.clearRect(region.x, region.y, region.width, region.height);
        layer.setTransform(transform);
        layers.push({ parent: ctx, canvas, filter: op.filter, region, at, ratio, mask: op.mask, transform });
        ctx = layer;
      } else if (op.kind === 'unlayer') {
        const layer = layers.pop();
        if (!layer) continue;
        if (layer.mask) {
          // Keep the layer's pixels only where the mask paints (the text), in the mask's colors.
          const lctx = layer.canvas.getContext('2d') as PaintContext;
          lctx.save();
          lctx.setTransform(layer.transform);
          lctx.globalCompositeOperation = 'source-in';
          layer.mask(lctx);
          lctx.restore();
        }
        ctx = layer.parent;
        const m = ctx.getTransform();
        across = ctx.canvas.width;
        down = ctx.canvas.height;
        composite(ctx, layer.canvas, layer.filter, Math.hypot(m.a, m.b), layer.region, layer.at, layer.ratio);
      } else if (op.bottom < top || op.top > bottom) continue;
      else if (op.kind === 'draw') {
        // Beside the area: a chunk of a long carousel row skips the rest of the row (a blurred
        // image's first paint filters it on the CPU in WebKit, so drawing it unseen was costly).
        if (op.right !== undefined && (op.right < left || op.left! > right)) continue;
        op.paint(ctx);
      }
      else {
        op.ops ??= op.expand();
        run(op.ops);
      }
    }
  };
  ctx.save();
  run(list.ops);
  ctx.restore();
}

const FILTER_FUNCTIONS = /([a-z-]+)\(((?:[^()]|\([^()]*\))*)\)/g;
/** Whether a filter function leaves the picture as it is, or within a level of it. */
function idleFilter(name: string, arg: string) {
  const amount = parseFloat(arg) / (/%\s*$/.test(arg) ? 100 : 1);
  if (name === 'blur') return Math.abs(amount) < 0.05;
  if (name === 'hue-rotate') return amount === 0;
  if (name === 'grayscale' || name === 'sepia' || name === 'invert') return Math.abs(amount) < 1 / 512;
  if (name === 'brightness' || name === 'contrast' || name === 'saturate' || name === 'opacity')
    return Math.abs(amount - 1) < 1 / 512;
  if (name === 'drop-shadow') return /^(rgba\(.*,\s*0\)|[a-z-]+\(.*\/\s*0\)|transparent)\s/.test(arg.trim());
  return false;
}
/**
 * The part of a computed `filter` that changes anything; '' for none (and for `url()`, not drawn).
 * An entrance that ends at `blur(0px)` leaves that on its element for good (Motion's inline style, a
 * CSS animation that fills forwards). Taken at its word it was a layer to paint, read back and blur
 * by nothing on every raster: six such logos cost a header 450 ms a second in WebKit.
 */
export function activeFilter(value: string | undefined): string {
  if (!value || value === 'none' || /url\(/.test(value)) return '';
  const kept: string[] = [];
  for (const [call, name, arg] of value.matchAll(FILTER_FUNCTIONS)) if (!idleFilter(name, arg)) kept.push(call);
  return kept.join(' ');
}
/** How far a filter can move paint past the element: a blur's spread, a drop shadow's offset and blur. */
function filterReach(filter: string) {
  let reach = 0;
  for (const [, name, arg] of filter.matchAll(/([a-z-]+)\(((?:[^()]|\([^()]*\))*)\)/g)) {
    const lengths = (arg.match(/-?[\d.]+px/g) ?? []).map(parseFloat);
    if (name === 'blur') reach += Math.abs(lengths[0] ?? 0) * 3;
    else if (name === 'drop-shadow') {
      const [x = 0, y = 0, blur = 0] = lengths;
      reach += Math.max(Math.abs(x), Math.abs(y)) + blur * 3;
    }
  }
  return reach;
}
/**
 * The resolution (pixels per CSS px) a filter's result is worked out at, from the drawing `scale`.
 * A blur hides detail finer than a fraction of its radius, so a wide one is done on a small image
 * and scaled up: about 4 pixels per standard deviation, between 1/16 and 1 per CSS px. A 500 px
 * glow blurred 180 px is then a 100 px square instead of most of a tile; where the blur runs on
 * read-back pixels (WebKit), that was 20–60 ms per tile in desktop Safari.
 */
function filterResolution(filter: string, scale: number) {
  let blur = 0;
  for (const [, px] of filter.matchAll(/blur\((-?[\d.]+)px\)/g)) blur += Math.abs(+px);
  return blur < 2 ? scale : Math.min(scale, 1, Math.max(1 / 16, 4 / blur));
}

type LayerOp = Extract<Op, { kind: 'layer' }>;
type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
/**
 * Filtered layers, worked out once and kept, where the canvas has no `filter` (WebKit). Composited
 * per tile, each tile and sheet meeting a filtered element read its pixels back and blurred them
 * on the CPU: a decorative glow spread over a dozen tiles of a navbar's ring cost 20–60 ms a tile
 * in desktop Safari, enough to drop frames while scrolling. Kept per op (a display list's ops last
 * as long as its content version) and resolution. A layer over a live source, or larger than
 * `KEPT_LAYER_PIXELS` at its resolution, is still filtered per tile.
 */
const filteredLayers = new WeakMap<LayerOp, { end: number; kept: Map<number, AnyCanvas> } | null>();
const KEPT_LAYER_PIXELS = 2e6;
function filteredLayer(op: LayerOp, items: Op[], start: number, m: DOMMatrix, list: DisplayList, depth: number) {
  let known = filteredLayers.get(op);
  if (known === null) return;
  const res = filterResolution(op.filter, Math.hypot(m.a, m.b) || 1),
    { rect } = op;
  const width = Math.max(1, Math.ceil(rect.width * res)),
    height = Math.max(1, Math.ceil(rect.height * res));
  if (!known) {
    let end = start + 1;
    for (let open = 1; end < items.length; end++) {
      const kind = items[end].kind;
      if (kind === 'layer') open++;
      else if (kind === 'unlayer' && !--open) break;
    }
    if (end >= items.length || [...list.liveBoxes.values()].some((box) => intersects(box, rect))) {
      filteredLayers.set(op, null);
      return;
    }
    filteredLayers.set(op, (known = { end, kept: new Map() }));
  }
  let canvas = known.kept.get(res);
  if (!canvas) {
    if (width * height > KEPT_LAYER_PIXELS) return;
    // The element and everything in it, alone, at the layer's resolution, then filtered as one image.
    const plain = layerCanvas(width, height, depth);
    raster(plain, rect, res, { ...list, ops: items.slice(start + 1, known.end) }, { width, height }, depth + 1);
    canvas = newCanvas(width, height);
    (canvas.getContext('2d') as PaintContext).drawImage(applyFilter(plain, op.filter, width / rect.width, { x: 0, y: 0, width, height }), 0, 0);
    known.kept.set(res, canvas);
  }
  return { canvas, end: known.end };
}

/** Canvases for filter layers, one per nesting depth, reused across rasters. */
const layerPool: (HTMLCanvasElement | OffscreenCanvas)[] = [];
function layerCanvas(width: number, height: number, depth: number) {
  let canvas = layerPool[depth];
  if (!canvas) {
    canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(width, height) : document.createElement('canvas');
    layerPool[depth] = canvas;
  }
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  return canvas;
}
/**
 * Whether the canvas really applies `filter`. Testing for the property isn't enough: Safari has
 * exposed it without applying it, so a filtered element drew unfiltered there. One pixel drawn
 * through `invert(1)` and read back settles it, once per page.
 */
let filterWorks: boolean | undefined;
function canvasFilters() {
  if (filterWorks !== undefined) return filterWorks;
  try {
    const probe = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
    probe.width = probe.height = 1;
    const p = probe.getContext('2d', { willReadFrequently: true }) as PaintContext;
    p.filter = 'invert(1)';
    p.fillStyle = '#000';
    p.fillRect(0, 0, 1, 1);
    filterWorks = p.getImageData(0, 0, 1, 1).data[0] > 200;
  } catch {
    filterWorks = false;
  }
  return filterWorks;
}
/**
 * Draw a filtered layer onto its parent. Where the canvas has `filter`, it applies to the whole
 * layer as it's drawn, lengths scaled to the tile (canvas filters take device pixels). Where it
 * doesn't (WebKit, see `canvasFilters`), the CSS filter functions are applied to the layer's pixels: the color functions
 * as the Filter Effects color matrices, `blur` as three box blurs, `drop-shadow` as a canvas
 * shadow. Either way the glass sees the filtered element.
 */
function composite(
  ctx: PaintContext,
  layer: HTMLCanvasElement | OffscreenCanvas,
  filter: string,
  scale: number,
  r: Rect,
  /** Where `r` of the layer goes on the parent, and how many of the layer's pixels make one there. */
  at = r,
  ratio = 1,
) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!filter) ctx.drawImage(layer, r.x, r.y, r.width, r.height, at.x, at.y, at.width, at.height);
  else if (canvasFilters()) {
    ctx.filter = filter.replace(/(-?[\d.]+)px/g, (_, n) => `${+n * scale}px`);
    ctx.drawImage(layer, r.x, r.y, r.width, r.height, at.x, at.y, at.width, at.height);
  } else {
    // A wide blur is worked out on a smaller copy of the region and scaled back up.
    const work = applyFilter(layer, filter, scale * ratio, r, filterResolution(filter, scale) / scale / ratio);
    ctx.drawImage(work, 0, 0, work.width, work.height, at.x, at.y, at.width, at.height);
  }
  ctx.restore();
}

/** A 4 × 5 color matrix, row-major, on [r, g, b, a, 1] in 0..1. */
type Matrix = number[];
const identity: Matrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
/** `a · b`: `b` applies first. */
function multiply(a: Matrix, b: Matrix): Matrix {
  const out: Matrix = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++) {
      let v = c === 4 ? a[r * 5 + 4] : 0;
      for (let k = 0; k < 4; k++) v += a[r * 5 + k] * b[k * 5 + c];
      out.push(v);
    }
  return out;
}
// prettier-ignore
const rgb = (m: number[]): Matrix => [
  m[0], m[1], m[2], 0, 0,
  m[3], m[4], m[5], 0, 0,
  m[6], m[7], m[8], 0, 0,
  0, 0, 0, 1, 0,
];
const amount = (arg: string) => {
  const v = parseFloat(arg);
  return Number.isFinite(v) ? (arg.trim().endsWith('%') ? v / 100 : v) : 1;
};
/** The Filter Effects color matrix of a CSS filter function, or undefined if it isn't one. */
// prettier-ignore
function colorMatrix(name: string, arg: string): Matrix | undefined {
  if (name === 'grayscale') {
    const a = 1 - Math.min(1, Math.max(0, amount(arg)));
    return rgb([
      0.2126 + 0.7874 * a, 0.7152 - 0.7152 * a, 0.0722 - 0.0722 * a,
      0.2126 - 0.2126 * a, 0.7152 + 0.2848 * a, 0.0722 - 0.0722 * a,
      0.2126 - 0.2126 * a, 0.7152 - 0.7152 * a, 0.0722 + 0.9278 * a,
    ]);
  }
  if (name === 'sepia') {
    const a = 1 - Math.min(1, Math.max(0, amount(arg)));
    return rgb([
      0.393 + 0.607 * a, 0.769 - 0.769 * a, 0.189 - 0.189 * a,
      0.349 - 0.349 * a, 0.686 + 0.314 * a, 0.168 - 0.168 * a,
      0.272 - 0.272 * a, 0.534 - 0.534 * a, 0.131 + 0.869 * a,
    ]);
  }
  if (name === 'saturate') {
    const s = Math.max(0, amount(arg));
    return rgb([
      0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s,
      0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s,
      0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s,
    ]);
  }
  if (name === 'hue-rotate') {
    const m = /(-?[\d.]+)(deg|rad|turn|grad)?/.exec(arg);
    const angle = m ? angleTurns(+m[1], m[2] ?? 'deg') * 2 * Math.PI : 0;
    const c = Math.cos(angle), s = Math.sin(angle);
    return rgb([
      0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
      0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
      0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
    ]);
  }
  if (name === 'brightness') {
    const b = Math.max(0, amount(arg));
    return [b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0];
  }
  if (name === 'contrast') {
    const c = Math.max(0, amount(arg)), o = 0.5 - 0.5 * c;
    return [c, 0, 0, 0, o, 0, c, 0, 0, o, 0, 0, c, 0, o, 0, 0, 0, 1, 0];
  }
  if (name === 'invert') {
    const a = Math.min(1, Math.max(0, amount(arg))), k = 1 - 2 * a;
    return [k, 0, 0, 0, a, 0, k, 0, 0, a, 0, 0, k, 0, a, 0, 0, 0, 1, 0];
  }
  if (name === 'opacity') {
    const a = Math.min(1, Math.max(0, amount(arg)));
    return [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, a, 0];
  }
}
function applyMatrix(data: Uint8ClampedArray, m: Matrix) {
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const r = data[i] / 255,
      g = data[i + 1] / 255,
      b = data[i + 2] / 255,
      a = data[i + 3] / 255;
    data[i] = 255 * (m[0] * r + m[1] * g + m[2] * b + m[3] * a + m[4]);
    data[i + 1] = 255 * (m[5] * r + m[6] * g + m[7] * b + m[8] * a + m[9]);
    data[i + 2] = 255 * (m[10] * r + m[11] * g + m[12] * b + m[13] * a + m[14]);
    data[i + 3] = 255 * (m[15] * r + m[16] * g + m[17] * b + m[18] * a + m[19]);
  }
}
/** A Gaussian blur of standard deviation `sigma` (pixels), as three box blurs on premultiplied color. */
function gaussian(image: ImageData, sigma: number) {
  if (sigma < 0.5) return;
  const { width: w, height: h, data } = image;
  const px = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    px[i] = data[i] * a;
    px[i + 1] = data[i + 1] * a;
    px[i + 2] = data[i + 2] * a;
    px[i + 3] = data[i + 3];
  }
  // Box widths whose three passes approximate the Gaussian (Kovesi).
  const ideal = Math.sqrt(4 * sigma * sigma + 1);
  let low = Math.floor(ideal);
  if (low % 2 === 0) low--;
  const high = low + 2,
    lows = Math.round((12 * sigma * sigma - 3 * low * low - 12 * low - 9) / (-4 * low - 4));
  const tmp = new Float32Array(px.length);
  // A running box sum along each line, all four channels at once, edges clamped.
  const pass = (src: Float32Array, dst: Float32Array, r: number, horizontal: boolean) => {
    const lines = horizontal ? h : w,
      length = horizontal ? w : h,
      step = horizontal ? 4 : w * 4,
      norm = 1 / (2 * r + 1);
    for (let line = 0; line < lines; line++) {
      const start = horizontal ? line * w * 4 : line * 4,
        end = start + (length - 1) * step;
      let s0 = 0,
        s1 = 0,
        s2 = 0,
        s3 = 0;
      for (let k = -r; k <= r; k++) {
        const i = k <= 0 ? start : k >= length ? end : start + k * step;
        s0 += src[i];
        s1 += src[i + 1];
        s2 += src[i + 2];
        s3 += src[i + 3];
      }
      for (let x = 0, o = start; x < length; x++, o += step) {
        dst[o] = s0 * norm;
        dst[o + 1] = s1 * norm;
        dst[o + 2] = s2 * norm;
        dst[o + 3] = s3 * norm;
        const add = x + r + 1 < length ? o + (r + 1) * step : end,
          sub = x - r > 0 ? o - r * step : start;
        s0 += src[add] - src[sub];
        s1 += src[add + 1] - src[sub + 1];
        s2 += src[add + 2] - src[sub + 2];
        s3 += src[add + 3] - src[sub + 3];
      }
    }
  };
  for (let i = 0; i < 3; i++) {
    const r = ((i < lows ? low : high) - 1) / 2;
    pass(px, tmp, r, true);
    pass(tmp, px, r, false);
  }
  for (let i = 0; i < data.length; i += 4) {
    const a = px[i + 3];
    data[i + 3] = a;
    const inverse = a > 0 ? 255 / a : 0;
    data[i] = px[i] * inverse;
    data[i + 1] = px[i + 1] * inverse;
    data[i + 2] = px[i + 2] * inverse;
  }
}
/**
 * A region of the layer, with its CSS `filter` functions applied in order, for canvases without
 * `filter`. Returned as the whole work canvas: the region at `shrink` times its size (a wide blur
 * needs fewer pixels), for the caller to draw back over the region.
 */
function applyFilter(layer: AnyCanvas, filter: string, scale: number, r: Rect, shrink = 1) {
  // Only the element's region: reading pixels back is costly (from a GPU canvas especially).
  const width = Math.max(1, Math.ceil(r.width * shrink)),
    height = Math.max(1, Math.ceil(r.height * shrink));
  const work = layerCanvas(width, height, 32);
  const wctx = work.getContext('2d') as PaintContext;
  wctx.setTransform(1, 0, 0, 1, 0, 0);
  wctx.clearRect(0, 0, width, height);
  wctx.imageSmoothingQuality = shrink < 1 ? 'high' : 'low';
  wctx.drawImage(layer, r.x, r.y, r.width, r.height, 0, 0, width, height);
  scale *= width / r.width;
  let image = wctx.getImageData(0, 0, width, height);
  let pending: Matrix | undefined;
  const flush = () => {
    if (pending) applyMatrix(image.data, pending);
    pending = undefined;
  };
  for (const [, name, arg] of filter.matchAll(/([a-z-]+)\(((?:[^()]|\([^()]*\))*)\)/g)) {
    const m = colorMatrix(name, arg);
    if (m) {
      // Consecutive color functions compose into one matrix.
      pending = multiply(m, pending ?? identity);
      continue;
    }
    flush();
    if (name === 'blur') gaussian(image, (parseFloat(arg) || 0) * scale);
    else if (name === 'drop-shadow') {
      const color =
        /(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^)]*\)|#[0-9a-f]{3,8}\b/i.exec(arg)?.[0] ?? 'black';
      const [x = 0, y = 0, blur = 0] = (arg.replace(color, ' ').match(/-?[\d.]+px/g) ?? []).map(parseFloat);
      wctx.putImageData(image, 0, 0);
      const shadow = layerCanvas(width, height, 33),
        sctx = shadow.getContext('2d') as PaintContext;
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, width, height);
      sctx.shadowColor = color;
      sctx.shadowBlur = blur * scale;
      sctx.shadowOffsetX = x * scale;
      sctx.shadowOffsetY = y * scale;
      sctx.drawImage(work, 0, 0);
      image = sctx.getImageData(0, 0, width, height);
    }
  }
  flush();
  wctx.putImageData(image, 0, 0);
  return work;
}
