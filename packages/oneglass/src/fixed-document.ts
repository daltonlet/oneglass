import { settleWhenLive } from './fallback-css';
import { DocumentOutput, releasePixels, type TilePixels } from './document-output';
import {
  chunksFor,
  BENEATH,
  MASK,
  mod,
  sourceWindow,
  tileSpan,
  type DocumentView,
  type DrawResult,
  type LayerView,
  type Strip,
} from './document-surface';
import type { Behind } from './behind';
import type { Sources } from './found';
import { PICTURE_WAIT_MS, picturesMissed } from './pictures';
import { mapRect, type LayerSample, type PromotedLayer, type SceneLayers } from './promoted';
import { rasterLive, type Around } from './around';
import { drawMasks, glassCarriers, readScene, raster, type DisplayList, type Extent } from './scene-reader';
import { scrollSampler } from './scroll-sampler';
import { toneWatch, type BackdropTone, type ToneOptions } from './tone';
import { scrollAssist } from './scroll-assist';
import { chromeElastic } from './scroll-elastic';
import { elementScroll, pageScroll, type ScrollSource } from './scroll-source';
import { isPageRoot } from './scene-reader';
import { frameMeter, type FrameReport } from './frame-meter';
import { lensMaterial, type MaterialChangeOptions } from './lens-material';
import { opticalReach, type GlassMaterial } from './material';
import {
  expand,
  intersects,
  type LayerState,
  type LensStartup,
  type Rect,
  type SceneRoot,
  type SourceElement,
  type BackdropReading,
} from './types';

interface Counters {
  sceneReads: number;
  textMeasurements: number;
  rasterizations: number;
  presented: number;
  discarded: number;
  starved: number;
  rasterMs: number;
  lead: number;
  drawMs: number;
  outputScale: number;
  reducedScales: number;
  touchError: number;
  momentumError: number;
  touchFrames: number;
  momentumFrames: number;
  uploads: number;
  uploadBytes: number;
  readMs: number;
  stripPlans: number;
  tilesFirst: number;
  tilesAgain: number;
  tileParts: number;
  tileTrace: string[];
  slowTiles: { ms: number; y: number; height: number; at: number }[];
  prefetchFlips: number;
  ringSlots: number;
  ringScale: number;
  maxTextureSize: number;
  /** Promoted layers' chunks painted and sent to the renderer, and the main-thread time it took. */
  layerChunks: number;
  layerMs: number;
  /** Main-thread time spent handing tiles and chunks to the renderer. */
  handoverMs: number;
}
export interface FixedDocumentOptions {
  worker: boolean;
  /** Extrapolate the sampled scroll offset across the presentation delay. */
  prediction: boolean;
  /** Delay between reading the scroll offset and the glass frame reaching the display, in ms. */
  latency: number;
  /** Ceiling for the resident document texture, in bytes. */
  textureBudget: number;
  /** Count display frames that carry new glass; see `frameMeter`. */
  measureFrames: boolean;
  /** Recover sub-pixel motion from whole-pixel scroll reads during slow scrolling. */
  subpixel: boolean;
  /** Track a single finger between stale scroll reads during drags; see `scrollAssist`. */
  touch: boolean;
  /** Follow iOS's deceleration curve between stale reads after a release; see `scrollAssist`. */
  momentum: boolean;
  /**
   * Canvas pixels per CSS pixel while the viewport or the host is moving (iOS toolbar
   * transitions), or false to keep the full scale throughout.
   */
  transitionScale: number | false;
  /** Highest canvas pixels per CSS pixel. */
  maxOutputScale: number;
}

const TILE = 128;
// Promoted layers are painted in chunks this many CSS pixels square.
const CHUNK = 512;
// Chunks a fixed lens keeps per promoted layer before dropping those farthest from use.
const MAX_CHUNKS = 48;
// The longer side of the picture of a mask around a layer. Masks are mostly soft gradients.
const MASK_PIXELS = 1024;
// Room around a layer joining or leaving the tiles for where it may have moved since they were painted.
const LAYER_SLACK = 32;
const MAX_LEAD = 120;
const STALE = -1;
// Stale tiles away from the lens wait this long after the last damage before repainting.
const DAMAGE_SETTLE_MS = 250;
// A tile repainted only in part, over and over, is painted whole this often all the same.
const PARTS_MS = 1000;
// Past this share of the tile, all of it is painted: it's due whole anyway once the changes are over.
const PART_MOST = 0.85;
// Layers that move by themselves are drawn at most this often: just under a frame at 120 Hz. Where the
// page itself runs at that rate, the last read before each of its frames is left to the frame, or every
// frame is presented twice; at 60 it's the read halfway that keeps them smooth.
const LAYER_GAP_MS = 6;
const LAYER_FRAME_MS = 7.8;
// After the page's last jump the glass keeps a frame of the place it left for this many looks, this
// far apart; see `withdraw`.
const JUMP_LOOKS = 6;
const JUMP_LOOK_MS = 50;

// A transformed or contained ancestor can make a fixed descendant move with the page.
/**
 * What pins a lens host to the viewport: the host itself, or its nearest ancestor, when it is
 * `position: fixed`, or `sticky` against the page (no scroll container between it and the
 * document), with nothing above it that would make fixed positioning relative to an element (a
 * transform, filter, perspective or containment). Undefined when the host moves with the page,
 * and for glass nested inside other glass.
 *
 * Glass inside a fixed or sticky header (a glass pill in a navbar, as HeroUI's sticky Navbar
 * renders it) stays put while the page scrolls, which is what fixed glass is for. Taken as
 * flowing glass, it moved through the scene on every scroll frame, so its sheet was repainted
 * (every photo beneath it included) and its glass redrawn on the main thread each frame: about
 * 12 fps in desktop WebKit on a photo-heavy page.
 */
export function viewportCarrier(host: HTMLElement): HTMLElement | undefined {
  let carrier: HTMLElement | undefined,
    sticky = false;
  for (let el: HTMLElement | null = host; el; el = el.parentElement) {
    const s = getComputedStyle(el);
    const root = el === document.body || el === document.documentElement;
    if (!carrier) {
      // Glass nested in other glass (a button in a glass navbar) stays flowing: each fixed lens
      // runs its own scroll sampler, and a bar of small buttons would start one each.
      if (el !== host && el.hasAttribute('data-glass-lens')) return undefined;
      const scrolls = el !== host && !root && /auto|scroll/.test(s.overflowX + s.overflowY);
      if (s.position === 'fixed' || s.position === 'sticky') {
        // A sheet that scrolls itself: the host scrolls with its content, over its background.
        if (scrolls && s.position === 'fixed') return undefined;
        carrier = el;
        sticky = s.position === 'sticky';
      }
      // A scroll container below the carrier: the host scrolls inside it.
      else if (scrolls) return undefined;
      continue;
    }
    if (
      [s.transform, s.translate, s.rotate, s.scale, s.perspective, s.filter, s.backdropFilter].some(
        (value) => value && value !== 'none',
      ) ||
      /layout|paint|content|strict/.test(s.contain) ||
      s.contentVisibility === 'auto' ||
      /transform|translate|rotate|scale|filter|perspective|contain/.test(s.willChange)
    )
      return undefined;
    // Sticky against an element instead of the page.
    if (sticky && !root && !/visible|clip/.test(s.overflowY))
      return undefined;
  }
  return carrier;
}
export const isViewportFixed = (host: HTMLElement) =>
  // Glass in a dialog or popover comes and goes and has to be there on its first frame: a worker of
  // its own would start too late. It also sits on the panel's glass, which this kind doesn't read.
  !host.closest('dialog,[popover]') && !!viewportCarrier(host);

/**
 * Where a slow scroll is now, between whole-pixel reads. Each change of a rounded `scrollY`
 * marks the true position crossing a pixel boundary, so a line through recent changes, set half
 * a pixel back along the motion, runs continuously through each step. Returns the offset from
 * the current read, within ±0.5 px, or 0 without a consistent recent motion.
 */
function subpixelOffset(steps: { t: number; y: number }[], now: number, y: number) {
  let n = 0,
    st = 0,
    sy = 0;
  for (const s of steps) if (now - s.t <= 200) (n++, (st += s.t), (sy += s.y));
  if (n < 3) return 0;
  const mt = st / n,
    my = sy / n;
  let num = 0,
    den = 0;
  for (const s of steps)
    if (now - s.t <= 200) {
      num += (s.t - mt) * (s.y - my);
      den += (s.t - mt) ** 2;
    }
  if (!(den > 0)) return 0;
  const b = num / den,
    estimate = my + b * (now - mt) - 0.5 * Math.sign(b);
  return Math.max(-0.5, Math.min(0.5, estimate - y));
}

/** Least-squares slope of recent readings, in CSS pixels per millisecond. */
function slope(history: { t: number; y: number }[], now: number, window: number) {
  let n = 0,
    st = 0,
    sy = 0;
  for (const s of history) if (now - s.t <= window) (n++, (st += s.t), (sy += s.y));
  if (n < 2) return 0;
  const mt = st / n,
    my = sy / n;
  let num = 0,
    den = 0;
  for (const s of history)
    if (now - s.t <= window) {
      num += (s.t - mt) * (s.y - my);
      den += (s.t - mt) ** 2;
    }
  return den > 0 ? num / den : 0;
}

/**
 * The first viewport-fixed lens over the page. The worker keeps a ring of document tiles as a
 * texture and draws straight into the visible canvas, so scrolling sends only a position.
 */
export function fixedDocumentLens(
  root: SceneRoot,
  host: HTMLElement,
  initial: GlassMaterial,
  sources: Sources,
  options: FixedDocumentOptions,
  stats: Counters,
  onDispose: () => void,
  /** Extend the canvas this far beyond the host, for layered content that rises above it. */
  overflow = 0,
  /**
   * A display list shared with the scene's other fixed lenses; with `tile`, a fresh read of one
   * tile's area that skips what the scene knows paints elsewhere.
   */
  provideList?: (area: Rect, tile?: boolean) => { list: DisplayList; read: boolean },
  /** Whether reduced transparency applies now. */
  reduce: () => boolean = () => false,
  /** Called when the host's color scheme changes. */
  onScheme?: (dark: boolean) => void,
  /** The scene's promoted layers: left out of the tiles, drawn over them (see `promotedLayers`). */
  promoted?: SceneLayers,
  /** Follow the backdrop's tone (`LensOptions.tone`, `onTone`). */
  toneOptions?: { tone?: boolean | ToneOptions; onTone?: (tone: BackdropTone) => void },
  /** Where an element paints as last read, everything in it included (and nothing where it's a layer). */
  extentOf?: (el: Element) => Extent | undefined,
  /** Backgrounds that stay while the page scrolls over them. */
  behind?: Behind,
) {
  const events = new AbortController();
  // Measured by the renderer from what it last drew; asked for after a frame, at most every 150 ms.
  const measureBackdrop = () => output.tone();
  const tone = toneWatch(host, toneOptions?.tone, toneOptions?.onTone, measureBackdrop, () => restyle(), () => look);
  const startup: LensStartup = { attached: performance.now() };
  // The page, or the element whose content scrolls behind this lens.
  const source: ScrollSource = isPageRoot(root)
    ? pageScroll()
    : elementScroll(root as HTMLElement);
  // A scroll-driven animation only follows its nearest scroller, so an element needs its own.
  // Layered content, and the glyph source kept for a renderer that is replaced.
  // The canvas extends `overflow` beyond the host, clamped to stay inside the viewport.
  let insets: [number, number, number, number] = [0, 0, 0, 0],
    // Whether a layered lens is lifted; a lift restores insets shrunk near the viewport edge.
    lifted = false;
  let layers: Omit<LayerState, 'inset'> | undefined,
    layersChanged = false,
    glyphSource: HTMLCanvasElement | OffscreenCanvas | undefined;
  const sendGlyphs = () => {
    if (!glyphSource || !output.live) return;
    if (output.mode === 'main') output.glyphs(glyphSource);
    // A copy, so the source survives for a renderer that replaces this one.
    else createImageBitmap(glyphSource).then((bitmap) => (alive ? output.glyphs(bitmap) : bitmap.close()));
  };
  host.setAttribute('data-glass-lens', '');
  host.setAttribute('data-glass', 'pending');
  // The canvas sits at z-index -1 inside the host, so the host must contain it. A position: fixed
  // host always does; one beside an element scroller (position: absolute in a frame) didn't, and
  // the glass painted behind the frame's background, drawn but unseen.
  const isolation = host.style.isolation;
  host.style.isolation = 'isolate';
  // And the canvas is placed against the host. One laid out in a row beside a scroller (a pill in a
  // positioned toolbar) isn't positioned itself, and its glass filled the toolbar instead.
  const ownPosition = host.style.position,
    needsPosition = getComputedStyle(host).position === 'static';
  if (needsPosition) host.style.position = 'relative';
  // A sticky header carrying the glass moves with it, not with the page: fixed glass leaves it out
  // of the document it reads (as it does fixed elements), and re-measures the host while it can
  // still move on screen (before it sticks).
  const carrier = root instanceof Document || isPageRoot(root) ? viewportCarrier(host) : undefined;
  const sticky = !!carrier && getComputedStyle(carrier).position === 'sticky';
  if (carrier && carrier !== host) glassCarriers.add(carrier);
  let hostAt = '';
  // A material transition steps here, and the lens redraws with each step.
  const look = lensMaterial(host, initial, reduce, onScheme, () => {
    if (!alive) return;
    material = look.current;
    geometryDirty = true;
    sample();
  }, measureBackdrop, source.element ?? document);
  let material = look.current,
    alive = true,
    // The host's style may have changed: re-read its radius and color scheme at the next sample.
    styleDirty = false;
  // Geometry
  let geometryDirty = true,
    bounds: Rect = { x: 0, y: 0, width: 0, height: 0 },
    clip: Rect = { ...bounds },
    maxScrollY = 0;
  // Motion
  let scrollX = NaN,
    scrollY = NaN,
    velocity = 0,
    lead = 0,
    // Sub-pixel position recovered from whole-pixel reads; see `subpixelOffset`.
    subpixel = 0,
    // Cleared by the first fractional read: that browser reports sub-pixel scroll positions itself.
    wholePixelReads = true,
    direction = 1,
    // The side prefetch favors. It follows `direction` only after a tile of travel, so the
    // short reversals that bounce iOS toolbars don't repaint the ring from the other side.
    prefetch = 1,
    turnedAt = NaN,
    // A steadier speed for sizing the prefetch window; see `sample`.
    prefetchSpeed = 0,
    prefetchAt = 0,
    // The look-ahead held through the current scroll, and its direction; see `wanted`.
    heldAhead = 0,
    heldDirection = 1,
    lastChange = 0,
    sequence = 0,
    // Set by a jump (navigation, restoration, instant scroll), as opposed to continuous motion,
    // until a frame of the new place is drawn.
    discontinuity = false,
    looks = 0,
    withdrawTimer = 0;
  const history: { t: number; y: number }[] = [];
  // Every change of the read, for the sub-pixel estimate; cleared with `history` on reversals.
  const steps: { t: number; y: number }[] = [];
  let view: DocumentView | undefined;
  // Texture supply
  let strip: Strip | undefined,
    // The scale a strip was planned for, before any reduction to fit the texture budget.
    plannedScale = 0,
    generation = 0,
    maxTextureSize = 4096,
    revision = 0,
    list: DisplayList | undefined,
    listRevision = -1,
    // Too many regions changed since the list was read: read it all again.
    listDamaged = false,
    // Regions changed since the list was read; tiles touching them read their own area afresh.
    patches: Rect[] = [],
    // When content last changed in a region (`damage`) or a live source changed away from the lens,
    // for deferring off-screen stale tiles.
    damagedAt = -Infinity,
    // When the current run of damage began (it ends after DAMAGE_SETTLE_MS without any), and when
    // a tile under the lens last repainted for it, with how long that took.
    damageSince = -Infinity,
    // When the whole page last changed (`invalidate`): resident tiles away from the lens wait until
    // it settles, as stale ones do for damage.
    invalidatedAt = -Infinity,
    lensRepaintAt = -Infinity,
    lensRepaintMs = 0,
    listAt = -Infinity;
  let owners: (number | undefined)[] = [];
  // Tiles painted under the current strip, to tell first paints from repaints in `stats()`.
  const paintedTiles = new Set<number>();
  const current = new Map<number, number>();
  let pumpQueued = false,
    pumpTimer = 0,
    pumpDue = 0;
  // Promoted layers. Each holds the revision from which tiles leave it out (`since`) or, once it is
  // demoted, put it back (`until`), the chunks sent to the renderer, and whether a view has shown
  // it. A layer joins the views only once the tiles it covers leave it out and its chunks are there,
  // and leaves once they hold it again, so the glass never shows it twice or not at all.
  interface Held {
    layer: PromotedLayer;
    id: number;
    since: number;
    until?: number;
    /** Chunks painted for it, and those the renderer has been given. */
    sent: Set<string>;
    there: Set<string>;
    shown: boolean;
  }
  const held = new Map<Element, Held>();
  /**
   * What's fixed behind the page, under this lens: a picture of that part of the screen (`rect`, in client
   * coordinates), which the renderer lays under tiles painted without a ground. Once a lens has needed
   * one it keeps to it: where nothing fixed shows, it's a picture of the ground.
   */
  const beneath = {
    on: false,
    /** Whether something fixed may have come under the lens. */
    look: !!behind,
    due: false,
    rect: undefined as Rect | undefined,
    pictures: 0,
    at: -Infinity,
    ms: 0,
    live: new Set<SourceElement>(),
    changed: false,
  };
  const bare = new WeakMap<DisplayList, DisplayList>();
  /** A list without the page's ground. */
  function groundless(scene: DisplayList) {
    let without = bare.get(scene);
    if (!without) {
      without = { ...scene, ops: scene.ops.filter((op) => !('ground' in op && op.ground)) };
      bare.set(scene, without);
    }
    return without;
  }
  /** True when it can't go on with the view it has: the tiles are due again, or what's under them moved. */
  function supplyBeneath(s: Strip, v: DocumentView, now: number) {
    if (!behind) return false;
    const { x, y, width, height } = sourceWindow(v);
    const window = { x: x - v.lens.x + bounds.x, y: y - v.lead - v.lens.y + bounds.y, width, height };
    if (beneath.look) {
      beneath.look = false;
      if (!beneath.on && behind.over(window)) {
        beneath.on = beneath.due = true;
        revision++;
        forgetParts();
      }
    }
    if (!beneath.on) return false;
    const { rect } = beneath;
    const moved = !rect || window.x < rect.x || window.y < rect.y || window.x + width > rect.x + rect.width || window.y + height > rect.y + rect.height;
    if (!moved) {
      if (!beneath.due) return false;
      // (As tiles under the lens that keep changing.)
      const wait = beneath.at + (beneath.ms > 2 ? 1000 / 30 : 1000 / 60) - now;
      if (wait > 1) {
        schedulePump(wait);
        return false;
      }
    }
    beneath.due = false;
    const area = moved ? { x: Math.floor(window.x) - 8, y: Math.floor(window.y) - 8, width: Math.ceil(width) + 17, height: Math.ceil(height) + 17 } : rect;
    const last = `${beneath.pictures}`,
      key = moved ? `${++beneath.pictures}` : last;
    beneath.live = behind.paint(chunkPixels, area, s.scale);
    beneath.ms = performance.now() - now;
    beneath.at = now;
    stats.layerMs += beneath.ms;
    stats.layerChunks++;
    stats.uploads++;
    stats.uploadBytes += chunkPixels.width * chunkPixels.height * 4;
    const sent = () => {
      if (moved && rect) output.drop(BENEATH, [last]);
      sampler.wake();
    };
    if (output.mode === 'main') output.chunk(BENEATH, key, chunkPixels, true, sent);
    else if (chunkPixels instanceof OffscreenCanvas) output.chunk(BENEATH, key, chunkPixels.transferToImageBitmap(), true, sent);
    else createImageBitmap(chunkPixels).then((bitmap) => (alive ? output.chunk(BENEATH, key, bitmap, true, sent) : bitmap.close()));
    if (!moved) return false;
    beneath.rect = area;
    beneath.changed = true;
    sample();
    return true;
  }
  let heldOrder: Held[] = [],
    promotedKey = '',
    layersDrawnAt = -Infinity;
  // The revision each resident tile was painted at, as the renderer has it; and those on their way there.
  const paintedAt = new Map<number, number>(),
    leaving = new Map<number, number>();
  const left = (index: number) => {
    const at = leaving.get(index);
    if (at !== undefined) paintedAt.set(index, at);
    leaving.delete(index);
    // A layer may have been waiting for it.
    if (held.size) sampler.wake();
  };
  /**
   * Repainting part of a tile. A tile is as wide as the lens, so a logo blurring as it swaps painted
   * and uploaded 2.5 MB at every step for a cell of 150 px. When what keeps changing under the lens
   * is known by element, only where those were painted and where they paint now is painted again
   * (`partOf`). Once the run is over the tile is painted whole once more, for anything a change
   * reached unseen, and once a second (`PARTS_MS`) in a run that doesn't end.
   */
  // The elements a stale tile's changes were confined to, and where they're painted in it as it's
  // held (undefined if that isn't known); none where the changes weren't confined.
  const confined = new Map<number, Map<Element, Extent | undefined>>();
  // Tiles painted in part since they were last painted whole: when first, and when last.
  const parted = new Map<number, { since: number; at: number }>();
  // Stale tiles where nothing changed but that content left for a layer or came back from one: painted
  // in part, they need no look at the rest after.
  const handed = new Set<number>();
  // Stale tiles where only a video or canvas has something new, and for each tile that shows one, what it
  // was last painted from.
  const onlyLive = new Set<number>();
  const scenes = new Map<number, { scene: DisplayList; around?: Around }>();
  const partPixels =
    typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  const forgetParts = (index?: number) => {
    for (const known of [confined, parted, handed, onlyLive, scenes])
      if (index === undefined) known.clear();
      else known.delete(index);
  };
  const chunkPixels =
    typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  // Presentation
  let shown = false,
    shownY = NaN;
  const pixels =
    typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  const channel = new MessageChannel();
  channel.port1.onmessage = () => {
    pumpQueued = false;
    pump();
  };
  const output = new DocumentOutput(
    host,
    {
      ready(max) {
        startup.ready ??= performance.now();
        maxTextureSize = max;
        strip = undefined; // A new renderer holds no tiles.
        geometryDirty = true;
        sample();
        sampler.wake();
        sendGlyphs();
      },
      drawn: presented,
      stored(gen, index, stored) {
        if (!stored && gen === generation && owners[mod(index, strip?.slots ?? 1)] === index) {
          current.delete(index);
          forgetParts(index);
          stats.discarded++;
        }
        schedulePump();
      },
      unavailable() {
        setShown(false);
        host.setAttribute('data-glass', 'unavailable');
      },
      frames(report) {
        frameCounts = report;
      },
      handed: (ms) => (stats.handoverMs += ms),
      tone: (reading) => alive && tone.feed(reading),
    },
    overflow,
  );
  const sampler = scrollSampler(sample);
  // The scroll positions this lens was given, counted as its draws are: the most it could show.
  let readCounts: FrameReport | undefined;
  const reads = frameMeter((report) => (readCounts = report));
  const assist = scrollAssist(options, stats, events.signal);
  // Chrome on macOS rubber-bands in the compositor, out of the page's sight; rerun its model.
  const elastic = chromeElastic(source, events.signal);
  let stretch = 0;

  function setShown(next: boolean) {
    if (shown === next) return;
    shown = next;
    output.canvas.style.visibility = next ? 'visible' : 'hidden';
    host.setAttribute('data-glass', next ? 'live' : 'pending');
    if (next) {
      if (startup.live === undefined) {
        startup.live = performance.now();
        // The supply held everything but the first frame's tiles and chunks back until now.
        schedulePump();
      }
      settleWhenLive(host);
    }
  }
  function presented(result: DrawResult) {
    if (!alive) return;
    if (result.drawn) {
      shownY = result.shownY ?? shownY;
      if (result.ms !== undefined) stats.drawMs += (result.ms - stats.drawMs) * 0.1;
      discontinuity = false;
      setShown(true);
      stats.presented++;
      if (tone.due()) output.tone();
    } else if (result.missing) stats.starved++;
    // A shortfall keeps the previous frame; hiding would flash the fallback.
    if (!result.drawn) {
      withdraw();
      schedulePump();
    }
  }
  /** Whether the frame on screen shows a place the page has jumped away from. */
  function astray() {
    if (!alive || !shown || !view || !discontinuity) return false;
    return Math.abs(view.lens.y + view.lead - shownY) > view.lens.height + view.padding * 2;
  }
  /**
   * After a jump the last frame stays for a moment, which the new tiles nearly always beat, and is
   * hidden only if they don't. Hidden at once, one press of a tab bar flashed the fallback, HTML
   * labels and all, up to four times: Safari's smooth scroll crosses a long page in steps of
   * thousands of pixels, and each is a jump.
   *
   * The moment is counted in looks, not by the clock: a page landing somewhere new can keep its
   * thread busy for longer than that, and the timer then ran ahead of the tiles and the worker's
   * replies waiting behind it.
   */
  function withdraw() {
    if (withdrawTimer || !astray()) return;
    withdrawTimer = window.setTimeout(() => {
      withdrawTimer = 0;
      if (!astray()) return;
      if (++looks >= JUMP_LOOKS) setShown(false);
      else withdraw();
    }, JUMP_LOOK_MS);
  }

  function padding() {
    return opticalReach(material, bounds);
  }
  const preferredScale = () => Math.min(devicePixelRatio || 1, 2);
  // The last time the viewport resized or the host moved on screen: an iOS toolbar transition.
  let transitionAt = -Infinity,
    restoreTimer = 0,
    reduced = false,
    hostTop = NaN;
  const outputScale = () => {
    let scale = Math.max(0.5, Math.min(devicePixelRatio || 1, options.maxOutputScale));
    if (options.transitionScale && reduced) scale = Math.min(scale, Math.max(0.5, options.transitionScale));
    stats.outputScale = scale;
    return scale;
  };
  /**
   * Draw at `transitionScale` while the toolbar animates. Each change reallocates the canvas,
   * so the scale drops once when a transition starts and returns once the viewport has been
   * still for 400 ms and the page for 150 ms, not on every frame in between.
   */
  function viewportMoved() {
    transitionAt = performance.now();
    if (!options.transitionScale) return;
    if (!reduced) {
      reduced = true;
      stats.reducedScales++;
      view = undefined;
    }
    clearTimeout(restoreTimer);
    const restore = () => {
      if (!alive) return;
      const now = performance.now(),
        wait = Math.max(400 - (now - transitionAt), 150 - (now - lastChange));
      if (wait > 0) return void (restoreTimer = window.setTimeout(restore, wait + 10));
      reduced = false;
      view = undefined;
      sampler.wake();
    };
    restoreTimer = window.setTimeout(restore, 410);
  }
  function planStrip(lens: Rect, pad: number): Strip | undefined {
    const margin = pad + 12;
    const x = Math.floor(lens.x - margin),
      width = Math.ceil(lens.x + lens.width + margin) - x;
    if (width <= 0 || lens.height <= 0) return;
    const rows = Math.ceil((lens.height + 2 * pad) / TILE) + 4;
    // About two viewports of coverage is plenty; more only costs GPU memory.
    const enough = Math.max(rows, Math.ceil((clip.height * 2 + lens.height + 2 * pad) / TILE) + 4);
    let scale = Math.min(preferredScale(), maxTextureSize / width);
    for (let attempt = 0; attempt < 8; attempt++) {
      scale = Math.max(1 / TILE, Math.floor(scale * TILE) / TILE);
      const pixelWidth = Math.ceil(width * scale),
        tilePixels = TILE * scale;
      const slots = Math.min(
        64,
        enough,
        Math.floor(options.textureBudget / (pixelWidth * tilePixels * 4)),
        Math.floor(maxTextureSize / tilePixels),
      );
      if (slots >= rows)
        return { generation: ++generation, x, width, tile: TILE, slots, scale, pixelWidth, tilePixels };
      scale *= 0.8;
    }
  }
  function ensureStrip(v: DocumentView) {
    if (!output.live) return;
    const need = sourceWindow(v);
    if (
      strip &&
      need.x >= strip.x &&
      need.x + need.width <= strip.x + strip.width &&
      strip.width <= need.width + 96 &&
      plannedScale === preferredScale() &&
      (strip.slots - 1) * TILE >= need.height + 2 * TILE
    )
      return;
    const next = planStrip(v.lens, v.padding);
    if (!next) return;
    strip = next;
    stats.stripPlans++;
    stats.ringSlots = next.slots;
    stats.ringScale = next.scale;
    stats.maxTextureSize = maxTextureSize;
    paintedTiles.clear();
    paintedAt.clear();
    leaving.clear();
    forgetParts();
    plannedScale = preferredScale();
    owners = new Array(next.slots);
    current.clear();
    output.configure(next);
    // Chunks are painted at the strip's scale; a new renderer holds none.
    if (beneath.rect) {
      output.drop(BENEATH);
      beneath.rect = undefined;
    }
    for (const h of held.values()) {
      output.drop(h.id);
      h.sent.clear();
      h.there.clear();
      h.shown = false;
    }
  }

  // The viewport as last measured. iOS resizes it as its toolbars show and hide, which moves a
  // bottom-anchored element against the page; resize events arrive too sparsely to follow that.
  let viewportKey = '',
    growInsets = true;
  function sample() {
    if (!alive || document.hidden) return false;
    if (sticky) {
      const h = host.getBoundingClientRect(),
        at = `${h.left},${h.top},${h.width},${h.height}`;
      if (at !== hostAt) {
        hostAt = at;
        geometryDirty = true;
      }
    }
    const vv = window.visualViewport;
    const key = `${innerWidth},${innerHeight},${vv?.width},${vv?.height},${vv?.offsetLeft},${vv?.offsetTop},${vv?.scale}`;
    if (key !== viewportKey) {
      if (viewportKey) viewportMoved();
      viewportKey = key;
      geometryDirty = true;
    }
    if (styleDirty) {
      styleDirty = false;
      if (look.restyle()) {
        material = look.current;
        geometryDirty = true;
      }
    }
    if (geometryDirty) {
      if (overflow) {
        const h = host.getBoundingClientRect(),
          width = document.documentElement.clientWidth,
          height = innerHeight;
        const room = [h.top, width - h.right, height - h.bottom, h.left];
        // iOS Safari treats a fixed element ending within ~3 px of the viewport's bottom edge as a
        // toolbar: it stops drawing the page beneath its own toolbar and resizes the viewport as the
        // toolbar moves. Keep the canvas at least 8 px clear of every edge.
        const next = room.map((space) =>
          Math.max(0, Math.min(overflow, Math.floor(space) - 8)),
        ) as typeof insets;
        // Every change reallocates the canvas. During an iOS toolbar transition the bar slides
        // toward the edge a few pixels per frame and the viewport size doesn't change, so
        // following it exactly would resize the canvas on every frame. Shrink past what is
        // needed, with headroom for the rest of the slide. Grow back only when the overflow is
        // about to be used: when a layered lens starts to lift above the bar (see `layers`).
        // Regrowing after every scroll cost two reallocations per toolbar transition.
        if (next.some((v, i) => v < insets[i])) {
          insets = insets.map((v, i) => (next[i] < v ? Math.max(0, next[i] - 12) : v)) as typeof insets;
          output.setInsets(insets);
        }
        if (growInsets) {
          growInsets = false;
          if (next.some((v, i) => v !== insets[i])) {
            insets = next;
            output.setInsets(insets);
          }
        }
      }
      const b = output.viewport.getBoundingClientRect(),
        origin = source.origin();
      // In the scroller's content coordinates, before adding the scroll offset.
      bounds = { x: b.x - origin.x, y: b.y - origin.y, width: b.width, height: b.height };
      // The host sliding on screen without a viewport resize is also a toolbar transition.
      const top = Math.round(b.y - origin.y + insets[0]);
      if (Number.isFinite(hostTop) && top !== hostTop) viewportMoved();
      hostTop = top;
      clip = source.port();
      maxScrollY = source.max();
      geometryDirty = false;
      view = undefined;
    }
    const x = source.x(),
      y = source.y(),
      now = performance.now();
    const moved = y !== scrollY;
    if (moved) {
      if (Number.isFinite(scrollY)) {
        const delta = y - scrollY;
        // A reversal or a discontinuity restarts the estimate.
        const jump = Math.abs(delta) > clip.height * 0.5;
        if (jump) {
          discontinuity = true;
          looks = 0;
        }
        // Only a known velocity can reverse; clearing from rest would keep the estimate at zero.
        if (jump || (velocity && Math.sign(delta) !== Math.sign(velocity))) history.length = steps.length = 0;
        const sign = Math.sign(delta) || direction;
        if (sign !== direction) turnedAt = scrollY;
        direction = sign;
        const was = prefetch;
        if (jump) prefetch = direction;
        else if (prefetch !== direction && Math.abs(y - turnedAt) >= TILE) prefetch = direction;
        if (prefetch !== was) stats.prefetchFlips++;
      }
      if (y % 1) wholePixelReads = false;
      history.push({ t: now, y });
      steps.push({ t: now, y });
      if (options.measureFrames) reads.drew(sampler.clock(), y, wholePixelReads ? 1 : outputScale());
      while (steps.length > 12 || (steps.length && now - steps[0].t > 200)) steps.shift();
      while (history.length > 8 || (history.length > 2 && now - history[0].t > 80)) history.shift();
      lastChange = now;
    }
    velocity = now - lastChange > 48 ? 0 : slope(history, now, 64);
    if (!velocity && history.length > 1) history.splice(0, history.length - 1);
    // The prefetch window follows a steadier speed than the sampler's: it rises at once and decays
    // over about half a second. On iOS a run of stale reads drops `velocity` to zero and the next
    // read spikes it to three times the real speed; a window that followed it swung between
    // [7 behind, 8 ahead] and [4, 11] every few frames, and on an 18-slot ring the tiles at both
    // ends share slots, so each swing evicted and repainted them (about 260 repaints in 5 s).
    prefetchSpeed = Math.max(Math.abs(velocity), prefetchSpeed * Math.exp(-(now - prefetchAt) / 600));
    prefetchAt = now;
    let target = options.prediction ? velocity * options.latency : 0;
    target = Math.max(-MAX_LEAD, Math.min(MAX_LEAD, target));
    // Keep the lead inside the document, but never undo an overscroll the browser reports: Mac
    // Safari's rubber band takes scrollY below 0 and past the end, and iOS's past the end. Clamping
    // to the range there held the glass still (or moved it backwards) while the page bounced.
    const [low, high] = [Math.min(0, -y), Math.max(0, maxScrollY - y)];
    target = Math.max(low, Math.min(high, target));
    const previousLead = lead,
      previousSubpixel = subpixel,
      previousStretch = stretch;
    stretch = elastic?.offset(now) ?? 0;
    lead += (target - lead) * (target ? 0.6 : 0.45);
    if (Math.abs(lead) < 0.2 && !target) lead = 0;
    // WebKit reports scrollY in whole CSS pixels, so a scroll slower than about a pixel a frame
    // repeats reads while the page moves on in device pixels. Recover the position between
    // reads; it stays within half a pixel of the read, so it can't contradict it.
    // Between stale reads, a finger or the momentum curve says where the page is (see
    // `scrollAssist`); otherwise a slow scroll's sub-pixel position comes from its read history.
    const assisted = assist.estimate(y, moved, now, maxScrollY, velocity, sampler.clock().interval);
    const slow = velocity && Math.abs(velocity) * sampler.clock().interval < 1.5;
    if (Number.isFinite(assisted) && Math.abs(assisted - y) <= 48) {
      // Take whichever is further along the motion: the estimate, or the read itself. A frame with
      // a fresh read but no new touch event must still move, and the estimate never pulls the
      // glass behind a real read.
      const ahead = assisted - y;
      subpixel = direction > 0 ? Math.max(ahead, 0) : Math.min(ahead, 0);
    } else {
      const recovered = options.subpixel && wholePixelReads && slow ? subpixelOffset(steps, now, y) : 0;
      if (recovered) subpixel = recovered;
      else if ((subpixel *= 0.5) && Math.abs(subpixel) < 0.05) subpixel = 0;
    }
    // Snap the presented offset to output pixels so resting text stays sharp.
    const unit = 1 / outputScale();
    const ahead = Math.max(low, Math.min(high, lead + subpixel));
    // The rubber band is added after the range clamp: it is the page's own overscroll.
    const shownLead = Math.round((y + ahead + stretch) / unit) * unit - y;
    stats.lead = shownLead;
    const settling = lead !== previousLead || subpixel !== previousSubpixel || stretch !== previousStretch;
    const lensNow = { ...bounds, x: bounds.x + x, y: bounds.y + y };
    const shownLayers = layerViews(
      sourceWindow({ lens: lensNow, lead: shownLead, padding: padding() }),
      now + (options.prediction ? options.latency : 0),
    );
    const shownKey = shownLayers
      ? shownLayers.map((l) => `${l.id}:${l.matrix.map((n) => n.toFixed(3))}:${l.alpha.toFixed(3)}:${l.blur.toFixed(2)}`).join('|')
      : '';
    const layersMoving = heldOrder.some((h) => h.shown && now - h.layer.samples[h.layer.samples.length - 1].t < 100);
    // The page's frame, the layers' own wake and the two reads between frames each found the layers
    // a little further on, and drew them: four times a frame, at any frame rate.
    const drawnJustNow = !!shownKey && !!promotedKey && now - layersDrawnAt < (sampler.clock().interval < 14 ? LAYER_FRAME_MS : LAYER_GAP_MS);
    if (
      view &&
      !moved &&
      x === scrollX &&
      shownLead === view.lead &&
      !layersChanged &&
      !beneath.changed &&
      (shownKey === promotedKey || drawnJustNow)
    )
      return settling || layersMoving;
    if (shownKey) layersDrawnAt = now;
    layersChanged = false;
    beneath.changed = false;
    promotedKey = shownKey;
    scrollX = x;
    scrollY = y;
    const lens = { ...bounds, x: bounds.x + x, y: bounds.y + y };
    view = {
      sequence: ++sequence,
      generation,
      lens,
      clip: { ...clip, x: clip.x + x, y: clip.y + y },
      material,
      padding: padding(),
      lead: shownLead,
      outputScale: outputScale(),
      layers: layers || overflow ? { ...layers, inset: insets } : undefined,
      clock: options.measureFrames ? sampler.clock() : undefined,
      promoted: shownLayers,
      beneath: beneath.rect && {
        key: `${beneath.pictures}`,
        rect: { ...beneath.rect, x: beneath.rect.x + x, y: beneath.rect.y + y },
      },
    };
    if (!lens.width || !lens.height) {
      setShown(false);
      return false;
    }
    ensureStrip(view);
    view.generation = strip?.generation ?? 0;
    if (discontinuity && !resident(view)) withdraw();
    output.move(view);
    schedulePump();
    return true;
  }

  function resident(v: DocumentView) {
    if (!strip || v.generation !== strip.generation) return false;
    const need = sourceWindow(v);
    const [a, b] = tileSpan(strip, need.y, need.y + need.height);
    for (let k = a; k <= b; k++) if (owners[mod(k, strip.slots)] !== k) return false;
    return true;
  }

  // ----- Tile supply -----
  function schedulePump(delay = 0) {
    if (!alive) return;
    if (delay > 0) {
      // The earliest wait wins: a tile due again in 16 ms can't wait for what settles in 250.
      const due = performance.now() + delay;
      if (pumpTimer && pumpDue <= due) return;
      clearTimeout(pumpTimer);
      pumpDue = due;
      pumpTimer = window.setTimeout(() => {
        pumpTimer = 0;
        schedulePump();
      }, delay);
      return;
    }
    if (pumpQueued) return;
    pumpQueued = true;
    channel.port2.postMessage(0);
  }
  /** Tiles the view needs, in priority order: under the lens, then ahead of travel, then behind. */
  function wanted(s: Strip, v: DocumentView) {
    const need = sourceWindow(v);
    const [a, b] = tileSpan(s, need.y, need.y + need.height);
    const spare = Math.max(0, s.slots - 1 - (b - a + 1));
    // Still moving for a moment after the last change, so a stale streak doesn't recenter the ring.
    const moving = performance.now() - lastChange < 300;
    const forwardNow = prefetch >= 0 ? 1 : -1;
    // Within one scroll in one direction the look-ahead only grows; a window that shrank and grew
    // again would evict the tiles at its ends and paint them back. Rest or a reversal resets it.
    if (!moving || forwardNow !== heldDirection) heldAhead = 0;
    heldDirection = forwardNow;
    const ahead = moving
      ? (heldAhead = Math.min(
          spare,
          Math.max(heldAhead, Math.ceil(spare * 0.55), Math.ceil((prefetchSpeed * 500) / s.tile)),
        ))
      : Math.ceil(spare / 2);
    const behind = spare - ahead;
    const order: number[] = [];
    const mid = (a + b) / 2;
    for (let k = a; k <= b; k++) order.push(k);
    order.sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid));
    const forward = forwardNow;
    for (let i = 1; i <= Math.max(ahead, behind); i++) {
      if (i <= ahead) order.push(forward > 0 ? b + i : a - i);
      if (i <= behind) order.push(forward > 0 ? a - i : b + i);
    }
    return order;
  }
  function documentList(s: Strip) {
    if (list && listRevision === revision && !listDamaged) return list;
    const now = performance.now();
    // Coalesce bursts of mutations; the resident tiles remain on screen meanwhile.
    if (list && now - listAt < 80) {
      schedulePump(80 - (now - listAt));
      return;
    }
    const height = source.height();
    // Past both ends far enough for a rubber band to show the page's background, not an empty texture.
    const margin = s.tile * 4;
    const area = { x: s.x, y: -margin, width: s.width, height: height + margin * 2 };
    if (provideList) {
      const provided = provideList(area);
      list = provided.list;
      if (provided.read) stats.sceneReads++;
    } else {
      const started = performance.now();
      list = readScene(root, area, sources, { skipFixed: true, promoted: promoted?.skip });
      stats.readMs += performance.now() - started;
      stats.sceneReads++;
    }
    listRevision = revision;
    listDamaged = false;
    patches = [];
    listAt = now;
    return list;
  }
  /** A display list for one tile's area, for a tile that changed since the document was read. */
  function readTile(area: Rect) {
    const tile = readPatch(area);
    // A video that has only now something to show is followed from here on.
    for (const [source, box] of tile.liveBoxes) list?.liveBoxes.set(source, box);
    return tile;
  }
  function readPatch(area: Rect) {
    if (provideList) {
      stats.sceneReads++;
      return provideList(area, true).list;
    }
    const started = performance.now();
    const tile = readScene(root, area, sources, { skipFixed: true, promoted: promoted?.skip });
    stats.readMs += performance.now() - started;
    stats.sceneReads++;
    return tile;
  }
  /**
   * The part of a stale tile to paint again, in its pixels: where the elements that changed were painted
   * and where they paint now. Undefined where the whole tile is due.
   */
  function partOf(s: Strip, index: number, scene: DisplayList): Rect | undefined {
    const elements = confined.get(index);
    if (!elements || !extentOf) return;
    let part: Rect | undefined;
    const join = (r: Rect) => {
      if (!part) return void (part = r);
      const x = Math.min(part.x, r.x),
        y = Math.min(part.y, r.y);
      part = {
        x,
        y,
        width: Math.max(part.x + part.width, r.x + r.width) - x,
        height: Math.max(part.y + part.height, r.y + r.height) - y,
      };
    };
    const tile = { x: s.x, y: index * s.tile, width: s.width, height: s.tile };
    for (const [el, was] of elements) {
      const now = promoted?.skip.has(el) ? false : extentOf(el);
      // (`false` paints nothing; anything else that isn't a box isn't known.)
      if (was == null || now == null) return;
      if (was && intersects(was, tile)) join(was);
      if (now && intersects(now, tile)) join(now);
    }
    if (!part) return { x: 0, y: 0, width: 0, height: 0 };
    // A filter works on what of its element is on the canvas, so one cut by the part's edge would show
    // it: take in all of it.
    for (let grew = true; grew; ) {
      grew = false;
      for (const op of scene.ops) {
        if (op.kind !== 'layer' || !op.filter || !intersects(op.page, tile)) continue;
        const r: Rect = part;
        if (!intersects(op.page, r)) continue;
        const { x, y, width, height } = r;
        join(op.page);
        grew ||= part.x < x || part.y < y || part.width > width || part.height > height;
      }
    }
    const sx = s.pixelWidth / s.width,
      sy = s.tilePixels / s.tile;
    // Whole pixels, and one more for smoothed edges.
    const x = Math.max(0, Math.floor((part.x - tile.x) * sx) - 1),
      y = Math.max(0, Math.floor((part.y - tile.y) * sy) - 1);
    const width = Math.max(0, Math.min(s.pixelWidth, Math.ceil((part.x + part.width - tile.x) * sx) + 1) - x),
      height = Math.max(0, Math.min(s.tilePixels, Math.ceil((part.y + part.height - tile.y) * sy) + 1) - y);
    return width * height > s.pixelWidth * s.tilePixels * PART_MOST ? undefined : { x, y, width, height };
  }
  function rasterTile(s: Strip, index: number, scene: DisplayList, part?: Rect): TilePixels | undefined {
    const before = scene.measurements,
      started = performance.now();
    const canvas = part ? partPixels : pixels;
    const sx = s.pixelWidth / s.width,
      sy = s.tilePixels / s.tile;
    const area = part
        ? { x: s.x + part.x / sx, y: index * s.tile + part.y / sy, width: part.width / sx, height: part.height / sy }
        : { x: s.x, y: index * s.tile, width: s.width, height: s.tile },
      items = beneath.on ? groundless(scene) : scene,
      size = part ?? { width: s.pixelWidth, height: s.tilePixels };
    const live = part ? undefined : scenes.get(index);
    if (live) live.around = rasterLive(canvas, area, s.scale, items, size, live.around);
    else raster(canvas, area, s.scale, items, size);
    stats.textMeasurements += scene.measurements - before;
    stats.rasterizations++;
    if (part) stats.tileParts++;
    let image: TilePixels | undefined;
    if (output.mode === 'main') image = canvas;
    else if (canvas instanceof OffscreenCanvas) image = canvas.transferToImageBitmap();
    // The handoff counts too: Chromium defers the drawing itself until it.
    const ms = performance.now() - started;
    stats.rasterMs += ms;
    if (ms > 12) {
      stats.slowTiles.push({ ms: Math.round(ms), y: index * s.tile, height: s.tile, at: performance.now() });
      if (stats.slowTiles.length > 12) stats.slowTiles.shift();
    }
    return image;
  }
  function pump() {
    const s = strip,
      v = view;
    if (!alive || document.hidden || !s || !v || !output.live || v.generation !== s.generation) return;
    const started = performance.now();
    // Chunks of promoted layers under the lens come first: a tile there painted without a layer
    // needs the layer's chunks to show it. The rest of the chunks wait for the tiles under the lens.
    if (supplyBeneath(s, v, started)) return schedulePump();
    if (held.size) supplyChunks(s, v, started, true);
    let chunked = !held.size;
    // While the page scrolls, prefetch gets a short slice and yields a frame between slices,
    // so a burst after a reversal or a viewport resize never competes with page frames.
    // Tiles under the lens always get the full slice.
    const moving = started - lastChange < 120;
    const need = sourceWindow(v);
    const [first, last] = tileSpan(s, need.y, need.y + need.height);
    const order = wanted(s, v);
    // Damage that keeps coming (a nested scroller scrolling, an animation) would otherwise repaint
    // the same stale tiles ahead of and behind the lens on every frame. Those wait until it settles;
    // a stale tile under the lens repaints at once.
    const settling = started - damagedAt < DAMAGE_SETTLE_MS;
    // Likewise whole-page changes, which come in bursts while a page loads (fonts, a layout shift,
    // the scrollbar): each repainted the whole ring ahead of and behind the lens.
    const reflowing = started - invalidatedAt < DAMAGE_SETTLE_MS;
    // Damage that has kept coming for a while is an animation the glass can't move by itself (one
    // the page paints over, or a script's). The tiles under the lens follow it at 60 fps, or 30 if
    // each repaint costs over 2 ms, rather than on every frame: through frosted, refracting glass a
    // pulse or a spinner at half rate reads the same, and scrolling moves the tiles at full rate
    // regardless. A new change (damage after a quiet spell) still repaints at once.
    const continuous = settling && started - damageSince > DAMAGE_SETTLE_MS;
    // (One that takes longer than a frame does so on the page's time, which gets three quarters of it: a
    // dozen soft shadows pulsing under a header held the page to 60 fps for the glass's 30. But not for a
    // video alone: its frame is ready now, and later on Safari is busy with the next.)
    const often = lensRepaintMs > 2 ? 1000 / 30 : 1000 / 60;
    const waitFor = (interval: number) => (continuous ? lensRepaintAt + interval - started : 0);
    const liveWait = waitFor(often),
      lensWait = waitFor(Math.min(100, Math.max(often, lensRepaintMs * 4)));
    let deferred = false,
      lensRepaints = 0,
      lensStarted = 0;
    let under: { list: DisplayList; start: number; end: number } | undefined;
    for (const index of order) {
      const visible = index >= first && index <= last;
      // `order` lists the tiles under the lens first. Past them: until the lens's first frame is
      // presented, nothing else (prefetch and the chunks ahead are resumed by it); then the rest
      // of the chunks, before the prefetch.
      if (!visible && !chunked) {
        if (startup.live === undefined) return;
        if (supplyChunks(s, v, started, false)) return;
        chunked = true;
      }
      const slot = mod(index, s.slots);
      if (owners[slot] === index && current.get(index) === revision) {
        const run = parted.get(index);
        if (!run) continue;
        // Painted in part while something under the lens kept changing: whole again once that's over.
        if (started - run.at < DAMAGE_SETTLE_MS) {
          deferred = true;
          continue;
        }
        forgetParts(index);
      }
      const same = onlyLive.has(index) ? scenes.get(index) : undefined;
      if (output.inflight >= 6) return; // Resumed by the next stored acknowledgement.
      if (
        !visible &&
        owners[slot] === index &&
        current.has(index) &&
        (current.get(index) === STALE ? settling : reflowing)
      ) {
        deferred = true;
        continue;
      }
      const restale = visible && owners[slot] === index && current.get(index) === STALE;
      const wait = same ? liveWait : lensWait;
      if (restale && wait > 0) {
        schedulePump(wait);
        continue;
      }
      if (restale && !lensRepaints++) lensStarted = performance.now();
      const spent = performance.now() - started;
      // The first frame's tiles are painted together: the glass can't show until it has them all.
      if (spent > 6 && !(visible && startup.live === undefined)) return schedulePump();
      if (moving && !visible && spent > 2) return schedulePump(8);
      // (With only another frame of a video in it, what was read for it holds.)
      const full = same?.scene ?? documentList(s);
      if (!full) return;
      const area = { x: s.x, y: index * s.tile, width: s.width, height: s.tile };
      let scene = full;
      if (!same && patches.some((rect) => intersects(rect, area))) {
        // The stale tiles under the lens share one read, and with it what's filtered on the CPU: a logo
        // blurring across two of them is read back from the canvas once. (Safari takes a millisecond for
        // that, however small it is.)
        if (restale && !under) {
          const stale = (k: number) => k >= first && k <= last && owners[mod(k, s.slots)] === k && current.get(k) === STALE;
          let start = index,
            end = index;
          while (stale(start - 1)) start--;
          while (stale(end + 1)) end++;
          under = { list: readTile({ ...area, y: start * s.tile, height: (end + 1 - start) * s.tile }), start, end };
        }
        scene = restale && under && index >= under.start && index <= under.end ? under.list : readTile(area);
      }
      // A tile painted before under this strip came back after eviction, or went stale.
      if (paintedTiles.has(index)) {
        stats.tilesAgain++;
        const held = owners[slot],
          state = current.get(index);
        const why =
          held !== index
            ? `evicted (slot ${slot} held ${held})`
            : state === undefined
              ? 'dropped'
              : state === STALE
                ? 'stale'
                : `revision ${state}→${revision}`;
        stats.tileTrace.push(
          `${index} ${why} · wanted ${Math.min(...order)}..${Math.max(...order)} of ${s.slots} · lens ${first}..${last} · prefetch ${prefetch > 0 ? 'down' : 'up'} · v ${velocity.toFixed(2)}`,
        );
        if (stats.tileTrace.length > 24) stats.tileTrace.shift();
      } else {
        paintedTiles.add(index);
        stats.tilesFirst++;
      }
      const evicted = owners[slot];
      if (evicted !== undefined && evicted !== index) {
        current.delete(evicted);
        forgetParts(evicted);
      }
      const since = parted.get(index)?.since ?? started;
      const handing = handed.delete(index);
      const part = handing || (restale && started - since < PARTS_MS) ? partOf(s, index, scene) : undefined;
      confined.delete(index);
      if (!part) parted.delete(index);
      else if (part.width && part.height && !handing) parted.set(index, { since, at: started });
      // The glass can't draw at all without a tile under it that isn't there.
      const urgent = visible && (startup.live === undefined || owners[slot] !== index);
      owners[slot] = index;
      current.set(index, revision);
      if (part && (!part.width || !part.height)) {
        // Nothing of it shows here.
        (leaving.has(index) ? leaving : paintedAt).set(index, revision);
        continue;
      }
      leaving.set(index, revision);
      const gen = s.generation;
      const missed = picturesMissed();
      onlyLive.delete(index);
      if (part || ![...scene.liveBoxes.values()].some((box) => intersects(box, area))) scenes.delete(index);
      else if (!same) scenes.set(index, { scene });
      const image = rasterTile(s, index, scene, part);
      // The first picture of the glass waits a little for the large ones under it (`pictures.ts`), or a
      // hero's photo would pop in after the glass. Later ones don't: what's on screen stays.
      if (startup.live === undefined && picturesMissed() !== missed && started - startup.attached < PICTURE_WAIT_MS) {
        if (image && output.mode !== 'main') releasePixels(image);
        current.delete(index);
        return schedulePump(PICTURE_WAIT_MS / 5);
      }
      startup.firstTile ??= performance.now();
      if (image) {
        stats.uploads++;
        stats.uploadBytes += (part ? part.width * part.height : s.pixelWidth * s.tilePixels) * 4;
        output.tile(gen, index, image, part, urgent, () => left(index));
      } else {
        // An HTML canvas needs an asynchronous copy before it can be transferred.
        output.inflight++;
        // createImageBitmap snapshots the canvas synchronously, so the next tile can reuse it.
        createImageBitmap((part ? partPixels : pixels) as HTMLCanvasElement).then(
          (bitmap) => {
            output.inflight--;
            if (alive && gen === generation) output.tile(gen, index, bitmap, part, urgent, () => left(index));
            else releasePixels(bitmap);
          },
          () => {
            output.inflight--;
            current.delete(index);
          },
        );
      }
    }
    if (lensRepaints) {
      lensRepaintAt = started;
      lensRepaintMs = performance.now() - lensStarted + lensRepaints * output.later;
    }
    if (!chunked && startup.live !== undefined && supplyChunks(s, v, started, false)) return;
    if (deferred) schedulePump(DAMAGE_SETTLE_MS);
  }

  // ----- Promoted layers -----
  /** The layer's matrix at time `t`: its latest, moved on at its recent speed for up to `horizon` ms. */
  function matrixAt(layer: PromotedLayer, t: number, horizon = 40): LayerView['matrix'] {
    const samples = layer.samples,
      last = samples[samples.length - 1],
      prev = samples[samples.length - 2];
    let { e, f } = last.m;
    const ahead = t - last.t,
      dt = prev ? last.t - prev.t : 0;
    if (prev && ahead > 0 && ahead <= horizon && dt > 1 && dt < 50) {
      e += ((last.m.e - prev.m.e) / dt) * ahead;
      f += ((last.m.f - prev.m.f) / dt) * ahead;
    }
    return [last.m.a, last.m.b, last.m.c, last.m.d, e, f];
  }
  /** The layer's opacity or blur at time `t`, moved on likewise. */
  function amountAt({ samples }: PromotedLayer, key: 'o' | 'b', t: number) {
    const last = samples[samples.length - 1],
      prev: LayerSample | undefined = samples[samples.length - 2];
    const ahead = t - last.t,
      dt = prev ? last.t - prev.t : 0;
    if (!prev || !(ahead > 0 && ahead <= 40 && dt > 1 && dt < 50)) return last[key];
    return Math.max(0, Math.min(key === 'o' ? 1 : Infinity, last[key] + ((last[key] - prev[key]) / dt) * ahead));
  }
  const layerView = (h: Held, t: number, horizon?: number): LayerView => ({
    id: h.id,
    matrix: matrixAt(h.layer, t, horizon),
    clip: h.layer.clip,
    alpha: h.layer.alpha * amountAt(h.layer, 'o', t),
    blur: h.layer.blurs ? amountAt(h.layer, 'b', t) * h.layer.scale : 0,
    extent: h.layer.extent,
    size: CHUNK,
    mask: h.layer.mask?.rect,
  });
  /** Whether every resident tile across `window` was painted at `from` or later. */
  function tilesFrom(from: number, window: Rect) {
    if (!strip) return false;
    const [a, b] = tileSpan(strip, window.y, window.y + window.height);
    for (let k = a; k <= b; k++)
      if (owners[mod(k, strip.slots)] !== k || (paintedAt.get(k) ?? -Infinity) < from) return false;
    return true;
  }
  /**
   * The scene's layers changed: start following new ones, retire removed ones, repaint the tiles.
   * `were`: where the elements it's about painted in the tiles.
   */
  function relayer(were?: ReadonlyMap<Element, Extent | undefined>) {
    if (!promoted || !alive) return;
    const now = new Set<Element>();
    // Where the tiles change: where each layer joining or leaving them shows now. Content that comes in
    // from nothing isn't in them yet, and what's gone doesn't come back to them.
    const changes = new Map<Element, Rect>();
    for (const layer of promoted.layers()) {
      now.add(layer.element);
      const h = held.get(layer.element);
      if (!h || h.until !== undefined) {
        if (h) output.drop(h.id);
        const absent = were?.get(layer.element) === false;
        held.set(layer.element, { layer, id: layer.id, since: absent ? revision : revision + 1, sent: new Set(), there: new Set(), shown: false });
        if (!absent) changes.set(layer.element, layerArea(layer));
      } else if (h.id !== layer.id) {
        // Read again (layout or content changed): new chunks, same place in the tiles.
        output.drop(h.id);
        Object.assign(h, { layer, id: layer.id, sent: new Set(), there: new Set() });
      }
    }
    for (const [el, h] of held)
      if (!now.has(el) && h.until === undefined) {
        const gone = !el.isConnected || getComputedStyle(el).opacity === '0';
        h.until = gone ? revision : revision + 1;
        if (!gone) changes.set(el, layerArea(h.layer));
      }
    heldOrder = [...held.values()].sort((a, b) =>
      a.layer.element.compareDocumentPosition(b.layer.element) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    if (changes.size) relayerTiles(changes, were);
    else schedulePump();
    sampler.wake();
  }
  /** Where a layer shows now (inside its clip), with room for it to have moved since. */
  function layerArea(layer: PromotedLayer): Rect {
    const m = layer.samples[layer.samples.length - 1].m;
    const reach = 3 * layer.samples[layer.samples.length - 1].b * layer.scale;
    const r = expand(mapRect(m, layer.extent), reach),
      c = layer.clip;
    const x = Math.max(r.x, c.x) - LAYER_SLACK,
      y = Math.max(r.y, c.y) - LAYER_SLACK;
    const right = Math.min(r.x + r.width, c.x + c.width) + LAYER_SLACK,
      bottom = Math.min(r.y + r.height, c.y + c.height) + LAYER_SLACK;
    return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
  }
  /**
   * The set of layers the tiles leave out changed, inside `changes` only. A new revision starts (the
   * layers join and leave the views by it), but only tiles touching a change repaint, each from a
   * read of its own area, and only in part (`partOf`) where `were` says what to look at; the rest hold
   * the same pixels under the new revision. Before, each
   * promotion or demotion read the whole page and repainted every tile: on a page whose pulsing
   * glow is covered by the content painted over it, the bar's whole ring every few seconds.
   */
  function relayerTiles(changes: Map<Element, Rect>, were?: ReadonlyMap<Element, Extent | undefined>) {
    // A read of the whole page is due anyway: it reads with the new set.
    if (!list || listRevision !== revision || listDamaged) return invalidate();
    const before = revision++;
    listRevision = revision;
    for (const rect of changes.values()) if (rect.width > 0 && rect.height > 0) patches.push(rect);
    if (patches.length > 64) listDamaged = true;
    if (strip)
      for (const [k, state] of current) {
        if (owners[mod(k, strip.slots)] !== k) continue;
        const area = { x: strip.x, y: k * strip.tile, width: strip.width, height: strip.tile };
        const here = [...changes].filter(([, rect]) => intersects(rect, area));
        if (here.length) {
          const known = state === before ? new Map<Element, Extent | undefined>() : state === STALE ? confined.get(k) : undefined;
          if (!known || here.some(([el]) => !were?.has(el))) forgetParts(k);
          else {
            for (const [el] of here) if (!known.has(el)) known.set(el, were!.get(el));
            confined.set(k, known);
            if (state === before) handed.add(k);
          }
          onlyLive.delete(k);
          if (state === before) current.set(k, STALE);
          continue;
        }
        if (state === before) current.set(k, revision);
        for (const at of [paintedAt, leaving]) if (at.get(k) === before) at.set(k, revision);
      }
    schedulePump();
  }
  /** The layers a view over `window` shows at time `t`, in paint order. */
  function layerViews(window: Rect, t: number): LayerView[] | undefined {
    if (!held.size || !strip) return;
    const out: LayerView[] = [];
    for (const h of [...heldOrder]) {
      const v = layerView(h, t);
      const keys = chunksFor(v, window);
      if (h.until !== undefined) {
        // Retiring: shown until the tiles hold it again.
        if (tilesFrom(h.until, window) || !h.shown) {
          output.drop(h.id);
          held.delete(h.layer.element);
          heldOrder = heldOrder.filter((other) => other !== h);
          continue;
        }
      } else if (!h.shown) {
        if (!tilesFrom(h.since, window) || keys.some(([key]) => !h.there.has(key)) || (keys.length && v.mask && !h.there.has(MASK))) continue;
        h.shown = true;
      }
      if (keys.length) out.push(v);
    }
    return out.length ? out : undefined;
  }
  /**
   * Paint the chunks the lens needs now, then those it will need over the next 600 ms and within half
   * a screen up or down (scrolling). Returns true when it ran out of time and rescheduled the pump.
   */
  /**
   * Paint the chunks of held layers that the glass needs: with `urgentOnly`, those under the lens
   * now (painted whatever the time); otherwise also those it will soon need, within the slice.
   * True when it ran out of time and scheduled the rest.
   */
  function supplyChunks(s: Strip, v: DocumentView, started: number, urgentOnly: boolean) {
    const window = sourceWindow(v),
      now = performance.now();
    const wide = { ...window, y: window.y - clip.height / 2, height: window.height + clip.height };
    for (const h of heldOrder) {
      if (h.until !== undefined) continue;
      const current = layerView(h, now);
      const urgent = chunksFor(current, window);
      const wanted = urgentOnly || h.layer.brief
        ? urgent
        : [...urgent, ...chunksFor(layerView(h, now + 600, 600), window), ...chunksFor(current, wide)];
      if (h.layer.mask && wanted.length && !h.sent.has(MASK)) paintMask(s, h, h.layer.mask, !!urgent.length && h.shown);
      for (const [key, rect] of wanted) {
        if (h.sent.has(key)) continue;
        // Chunks the glass is waiting for are painted whatever the time; the rest wait their turn.
        const waiting = urgent.some(([k]) => k === key);
        if (!waiting && performance.now() - started > 6) {
          schedulePump();
          return true;
        }
        paintChunk(s, h, key, rect, waiting && h.shown);
      }
      // Too many held: drop those farthest from use.
      if (!urgentOnly && h.sent.size > MAX_CHUNKS) {
        const keep = new Set([MASK, ...wanted.map(([k]) => k)]);
        const drop = [...h.sent].filter((k) => !keep.has(k)).slice(0, h.sent.size - MAX_CHUNKS);
        for (const k of drop) {
          h.sent.delete(k);
          h.there.delete(k);
        }
        if (drop.length) output.drop(h.id, drop);
      }
    }
    return false;
  }
  function paintChunk(s: Strip, h: Held, key: string, rect: Rect, urgent: boolean) {
    const started = performance.now();
    const width = Math.max(1, Math.round(rect.width * s.scale)),
      height = Math.max(1, Math.round(rect.height * s.scale));
    raster(chunkPixels, rect, s.scale, h.layer.list, { width, height });
    sendChunk(h, key, urgent);
    stats.layerMs += performance.now() - started;
  }
  /** The mask around a layer as one picture, no larger than a masked row or card needs. */
  function paintMask(s: Strip, h: Held, { rect, paint }: NonNullable<PromotedLayer['mask']>, urgent: boolean) {
    const started = performance.now();
    const scale = Math.min(s.scale, MASK_PIXELS / Math.max(rect.width, rect.height));
    chunkPixels.width = Math.max(1, Math.round(rect.width * scale));
    chunkPixels.height = Math.max(1, Math.round(rect.height * scale));
    drawMasks(chunkPixels, rect, paint);
    sendChunk(h, MASK, urgent);
    stats.layerMs += performance.now() - started;
  }
  /** Hand what's on `chunkPixels` to the renderer. */
  function sendChunk(h: Held, key: string, urgent: boolean) {
    h.sent.add(key);
    const size = chunkPixels.width * chunkPixels.height * 4;
    const id = h.id,
      there = h.there,
      sent = () => {
        there.add(key);
        sampler.wake();
      };
    urgent ||= startup.live === undefined;
    if (output.mode === 'main') output.chunk(id, key, chunkPixels, true, sent);
    else if (chunkPixels instanceof OffscreenCanvas) output.chunk(id, key, chunkPixels.transferToImageBitmap(), urgent, sent);
    else
      createImageBitmap(chunkPixels).then(
        (bitmap) => (alive && held.get(h.layer.element)?.id === id ? output.chunk(id, key, bitmap, urgent, sent) : bitmap.close()),
        () => h.sent.delete(key),
      );
    stats.layerChunks++;
    stats.uploads++;
    stats.uploadBytes += size;
  }

  /**
   * Content changed inside `rect` (scene space) and nowhere else. The document list stays valid
   * outside it, so only tiles touching it repaint, each from a fresh read of its own area,
   * instead of reading the whole document again. `elements`, when known, hold all that changed.
   */
  function damage(rect: Rect, reason?: string, elements?: Map<Element, Extent | undefined>) {
    const now = performance.now();
    // A running animation will keep coming: its tiles under the lens are held to the animation
    // rate (see `pump`) from its first frame, not after a quarter second at the page's full rate.
    if (now - damagedAt > DAMAGE_SETTLE_MS) damageSince = reason === 'animation' ? -Infinity : now;
    damagedAt = now;
    // A nested scroller damages the same box on every frame it scrolls: one patch covers them all.
    // An animation damages a slightly different box each frame (a spinner's rotated bounds): it
    // grows the patch it overlaps to their union instead of adding one a frame, which re-read the
    // whole page after 64 frames.
    const covered = patches.findIndex(
      (p) =>
        p.x <= rect.x &&
        p.y <= rect.y &&
        p.x + p.width >= rect.x + rect.width &&
        p.y + p.height >= rect.y + rect.height,
    );
    if (covered < 0) {
      const overlap = patches.findIndex((p) => intersects(p, rect));
      if (overlap >= 0) {
        const p = patches[overlap],
          x = Math.min(p.x, rect.x),
          y = Math.min(p.y, rect.y);
        patches[overlap] = {
          x,
          y,
          width: Math.max(p.x + p.width, rect.x + rect.width) - x,
          height: Math.max(p.y + p.height, rect.y + rect.height) - y,
        };
      } else patches.push(rect);
    }
    if (patches.length > 64) listDamaged = true; // Many scattered changes: read it all again.
    // A container's attribute (a theme) can change the host's color scheme; a page has a fixed
    // lens or two, so re-reading their style on any change to the page costs little. An animation
    // changes neither, and comes on every frame.
    if (reason !== 'animation') styleDirty = true;
    if (strip && rect.x < strip.x + strip.width && rect.x + rect.width > strip.x) {
      const [a, b] = tileSpan(strip, rect.y, rect.y + rect.height);
      for (let k = a; k <= b; k++) {
        const state = current.get(k);
        if (state === undefined) continue;
        const known = state === revision ? new Map<Element, Extent | undefined>() : state === STALE ? confined.get(k) : undefined;
        if (elements && known) {
          for (const [el, was] of elements) if (!known.has(el)) known.set(el, was);
          confined.set(k, known);
        } else confined.delete(k);
        handed.delete(k);
        onlyLive.delete(k);
        current.set(k, STALE);
      }
    }
    schedulePump();
  }
  function invalidate() {
    revision++;
    forgetParts();
    invalidatedAt = performance.now();
    beneath.look = beneath.due = true;
    geometryDirty = true;
    styleDirty = true;
    sample();
    schedulePump();
  }
  function placement() {
    geometryDirty = true;
    beneath.look = true;
    if (behind) schedulePump();
    sample();
    sampler.wake();
  }
  function restyle() {
    styleDirty = true;
    placement();
  }
  const resize = new ResizeObserver(restyle);
  resize.observe(host);
  const position = new MutationObserver(restyle);
  for (let el: HTMLElement | null = host; el; el = el.parentElement)
    position.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden', 'data-glass-scheme'] });
  const passive = { signal: events.signal, passive: true };
  // A page lens wakes for any input that can scroll the page. A lens that follows its own element
  // scroller wakes only for input over that scroller or itself: woken by every wheel and touch on
  // the page, the showcase's phone tab bar ran a third sampler (two timers, two worker messages and
  // a frame callback per display frame) through every page scroll, phase-locked to the same
  // instants as the navbar's and tab bar's scroll reads, and the bars dropped frames on the iPhone.
  const inputs: EventTarget[] = source.element ? [source.element, host] : [window];
  for (const target of inputs)
    for (const type of ['wheel', 'touchstart', 'touchmove']) target.addEventListener(type, sampler.wake, passive);
  window.addEventListener('keydown', sampler.wake, passive);
  // WebKit fires visual viewport scroll events for ordinary page scrolls. A lens that follows its
  // own element scroller draws nothing that depends on the page's scroll, so it wakes only when the
  // visual viewport itself moved (pinch zoom, the keyboard); re-placing it on every page-scroll
  // frame redrew the phone tab bar on every frame, off screen too.
  let visualAt = '';
  window.visualViewport?.addEventListener(
    'scroll',
    () => {
      if (!source.element) return placement();
      const vv = window.visualViewport!,
        at = `${vv.offsetLeft},${vv.offsetTop},${vv.scale}`;
      if (at === visualAt) return;
      visualAt = at;
      sampler.wake();
    },
    passive,
  );
  window.visualViewport?.addEventListener('resize', placement, passive);
  const scroller = source.element;
  if (scroller) {
    // The page or an outer scroller carrying the element scroller moves its content under the lens,
    // unless it carries the lens too (a tab bar and its screen in one frame, as in the showcase's
    // phone demo): then nothing moves relative to the lens, and re-placing it redrew it on every
    // frame of a page scroll, off screen as well.
    const pinned = isViewportFixed(host);
    document.addEventListener(
      'scroll',
      (event) => {
        const target = event.target;
        const outer = target === document ? document.documentElement : target instanceof Element ? target : null;
        if (!outer || outer === scroller || !outer.contains(scroller)) return;
        if (outer.contains(host) && !pinned) return;
        placement();
      },
      { ...passive, capture: true },
    );
  }
  let frameCounts: FrameReport | undefined;
  output.measure(options.measureFrames);
  reads.measure(options.measureFrames);
  output.start(options.worker);
  return {
    mode: () => output.mode,
    /** When this lens attached, its renderer was ready, its first tile painted and it went live. */
    startup,
    /** Start or stop counting this lens's display frames. */
    measure(on: boolean) {
      if (!on) frameCounts = readCounts = undefined;
      output.measure(on);
      reads.measure(on);
    },
    /**
     * This lens's frame counts, or undefined when not measuring or not observable, with the
     * scroll positions it read (`reads`, `readGaps`) on the clock of `positions`.
     */
    frames: (): (FrameReport & { lens: string; reads: number; readGaps: number }) | undefined =>
      frameCounts && {
        ...frameCounts,
        reads: readCounts?.positions ?? 0,
        readGaps: readCounts?.positionGaps ?? 0,
        lens: host.id || host.getAttribute('aria-label') || host.className.split(' ')[0] || 'lens',
      },
    invalidate,
    damage,
    relayer,
    /** Whether `rect` (scene space) is under the lens, or a tile away. */
    near: (rect: Rect) => !!view && intersects(rect, expand(sourceWindow(view), TILE)),
    /** A promoted layer moved: sample, so a view carries it. */
    layersMoved: () => sampler.wake(),
    handle: {
      update(next: GlassMaterial, options?: MaterialChangeOptions) {
        if (!look.update(next, options)) return;
        material = look.current;
        geometryDirty = true;
        sample();
      },
      set(next: GlassMaterial, options?: MaterialChangeOptions) {
        if (!look.set(next, options)) return;
        material = look.current;
        geometryDirty = true;
        sample();
      },
      invalidate: restyle,
      scheme: (): 'light' | 'dark' => (look.dark ? 'dark' : 'light'),
      tone: () => tone.current(),
      /** Draw a pill, glyphs, and a refracting lens over the glass. Canvas-local CSS pixels. */
      layers(next: Omit<LayerState, 'inset'> | null) {
        layers = next ?? undefined;
        layersChanged = true;
        // A lens starting to lift is the moment the overflow is needed: restore it now.
        const lifting = !!next?.lens && next.lens.presence > 0;
        if (lifting && !lifted) {
          geometryDirty = true;
          growInsets = true;
        }
        lifted = lifting;
        sample();
      },
      /** Set the glyph texture: red holds outline glyphs and green filled ones. */
      glyphs(source: HTMLCanvasElement | OffscreenCanvas) {
        glyphSource = source;
        sendGlyphs();
      },
      dispose() {
        if (!alive) return;
        alive = false;
        events.abort();
        look.dispose();
        tone.dispose();
        if (host.style.isolation === 'isolate') host.style.isolation = isolation;
        if (needsPosition && host.style.position === 'relative') host.style.position = ownPosition;
        resize.disconnect();
        position.disconnect();
        sampler.dispose();
        clearTimeout(pumpTimer);
        clearTimeout(restoreTimer);
        clearTimeout(withdrawTimer);
        channel.port1.close();
        output.dispose();
        pixels.width = 1;
        pixels.height = 1;
        list = undefined;
        host.removeAttribute('data-glass-lens');
        host.removeAttribute('data-glass');
        host.removeAttribute('data-glass-settled');
        if (carrier && carrier !== host) glassCarriers.delete(carrier);
        onDispose();
      },
    },
    /** Page show, hide, or visibility change: resample; resident tiles stay valid. */
    hide() {
      geometryDirty = true;
      if (!document.hidden) placement();
    },
    scroll: sampler.wake,
    /** What's fixed behind the page has changed, or moved. */
    behind() {
      beneath.look = beneath.due = true;
      schedulePump();
    },
    live(source: SourceElement) {
      if (beneath.live.has(source)) {
        beneath.due = true;
        schedulePump();
      }
      const box = list?.liveBoxes.get(source);
      if (!box || !strip || !view) return;
      const need = sourceWindow(view);
      const [a, b] = tileSpan(strip, box.y, box.y + box.height);
      const [c, d] = tileSpan(strip, need.y, need.y + need.height);
      // Tiles the lens shows repaint on every change. Its prefetched tiles go stale too, but a
      // playing source is damage that never settles, so like other damage away from the lens they
      // wait until it stops or they come under the lens: a video in the prefetch ring had each bar
      // repaint and upload its tiles twice a second, in bursts while the page scrolled past it.
      let away = false;
      for (let k = a; k <= b; k++)
        if (current.has(k)) {
          if (current.get(k) === revision && !parted.has(k)) onlyLive.add(k);
          current.set(k, STALE);
          confined.delete(k);
          if (k < c || k > d) away = true;
        }
      if (away) damagedAt = performance.now();
      schedulePump();
    },
  };
}
