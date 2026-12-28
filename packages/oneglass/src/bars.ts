import { raster, readScene, type DisplayList } from './scene-reader';
import type { ComposeLayer } from './optics';
import type { Sources } from './found';
import { intersects, type Rect, type SceneRoot } from './types';

/**
 * Bars: fixed and sticky elements stacked over the page (a header, a tab bar). They keep their place
 * on the screen while the page moves, so a backdrop with one painted into it had to be painted and
 * uploaded again at every scroll position: over a moving page, a sheet ran at 24 fps in Safari, with
 * 56 ms of work a frame. The reader leaves them out (`ReadOptions.apart`), each is painted once here,
 * and the renderer lays it over the page's picture at its place in every frame (`RenderJob.laid`).
 */
export interface Picture {
  /** Its name among the renderer's textures. */
  key: string;
  canvas: HTMLCanvasElement;
  /** Changes with the pixels in `canvas`. */
  revision: number;
  /** Where the canvas goes, in scene coordinates now. */
  rect: Rect;
  /** Cut off by this, in scene coordinates now. */
  clip?: Rect;
}
interface Held extends Picture {
  /** Where the element was as it was painted, and where it was last seen. */
  from: Rect;
  seen: Rect;
  /** The offset of `rect` from the element, or undefined when nothing in it paints. */
  painted?: Rect;
  version: number;
  scale: number;
  /** Whether other glass shows in it: that changes as the page moves, unheard. */
  glass: boolean;
  readAt: number;
  usedAt: number;
}
/**
 * How often a bar with glass in it is painted again while the page moves, in ms. (Reading a tab bar's
 * glass back costs Safari 5 ms, and it's seen through a panel's frost.)
 */
const GLASS_MS = 300;
/** Room for a bar's shadow, and for what hangs over its edges. */
const ROOM = 64;
/** A bar no lens has shown for this long is let go. */
const IDLE_MS = 10_000;
const translate = (a: Rect, b: Rect) => a.x !== b.x || a.y !== b.y;
const around = (a: Rect, b: Rect): Rect => {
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
 * Whether `el` is painted over `other`: the outermost `z-index` on the way down to each from the
 * element that holds both decides, then their order in the document.
 */
export function paintsOver(el: Element, other: Element) {
  let holder: Element | null = el;
  while (holder && !holder.contains(other)) holder = holder.parentElement;
  const level = (from: Element) => {
    let z = 0;
    for (let at: Element | null = from; at && at !== holder; at = at.parentElement) {
      const own = parseInt(getComputedStyle(at).zIndex);
      if (!Number.isNaN(own)) z = own;
    }
    return z;
  };
  const a = level(el),
    b = level(other);
  return a === b ? !!(other.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) : a > b;
}

export function barLayers(
  root: SceneRoot,
  sources: Sources,
  counters: { readMs: number; flowingRasterMs: number; uploads: number; uploadBytes: number },
  scene: {
    version(): number;
    /** Whether content inside `rect` has changed since `version`. */
    affected(version: number, rect: Rect): boolean;
    /** Draw again, for a bar due to be painted once the page rests. */
    wake(): void;
  },
) {
  const held = new Map<Element, Map<string, Held>>();
  let next = 0,
    timer = 0;
  function paint(bar: Held, element: Element, box: Rect, over: Element | undefined, stamp: number) {
    const started = performance.now();
    const area = { x: box.x - ROOM, y: box.y - ROOM, width: box.width + 2 * ROOM, height: box.height + 2 * ROOM };
    const list: DisplayList = readScene(root, area, sources, { only: element, over });
    counters.readMs += performance.now() - started;
    bar.from = bar.seen = box;
    bar.version = scene.version();
    bar.readAt = stamp;
    bar.glass = !!over && (element.matches('[data-glass-lens]') || !!element.querySelector('[data-glass-lens]'));
    // Unknown with something fixed in the bar, or a button its menu has opened over: all of it, then.
    const extent = list.extent ?? area;
    const x = Math.floor(Math.max(area.x, extent.x)),
      y = Math.floor(Math.max(area.y, extent.y)),
      width = Math.ceil(Math.min(area.x + area.width, extent.x + extent.width)) - x,
      height = Math.ceil(Math.min(area.y + area.height, extent.y + extent.height)) - y;
    if (!list.ops.some((op) => op.kind === 'draw' || op.kind === 'text') || width <= 0 || height <= 0) {
      bar.painted = undefined;
      return;
    }
    const painting = performance.now();
    bar.painted = { x: x - box.x, y: y - box.y, width, height };
    // In memory where nothing on the GPU is drawn into it: WebKit then hands it to WebGL without
    // waiting for the GPU.
    if (!bar.glass) bar.canvas.getContext('2d', { willReadFrequently: true });
    raster(bar.canvas, { x, y, width, height }, Math.min(bar.scale, 4096 / Math.max(width, height)), list);
    bar.revision++;
    counters.flowingRasterMs += performance.now() - painting;
    counters.uploads++;
    counters.uploadBytes += bar.canvas.width * bar.canvas.height * 4;
  }
  return {
    /**
     * The bar `element` as it shows now at `box`, painted if it has to be; undefined when nothing of
     * it is in `need`. `over` is the dialog or popover of the lens that asks, which shows other glass.
     */
    at(element: Element, box: Rect, need: Rect, scale: number, over: Element | undefined, stamp: number) {
      const room = { x: box.x - ROOM, y: box.y - ROOM, width: box.width + 2 * ROOM, height: box.height + 2 * ROOM };
      if (!box.width || !box.height || !intersects(room, need)) return undefined;
      let kinds = held.get(element);
      if (!kinds) held.set(element, (kinds = new Map()));
      const kind = `${over ? 'over' : 'page'}/${scale}`;
      let bar = kinds.get(kind);
      const known = !!bar;
      if (!bar) {
        bar = {
          key: `bar${next++}`,
          canvas: document.createElement('canvas'),
          revision: 0,
          rect: box,
          from: box,
          seen: box,
          version: -1,
          scale,
          glass: false,
          readAt: -Infinity,
          usedAt: stamp,
        };
        kinds.set(kind, bar);
      }
      bar.usedAt = stamp;
      const { from } = bar;
      const changed =
        !known ||
        Math.abs(from.width - box.width) > 0.5 ||
        Math.abs(from.height - box.height) > 0.5 ||
        (bar.version !== scene.version() && scene.affected(bar.version, around(bar.seen, box)));
      const stale = bar.glass && translate(from, box);
      if (changed || (stale && stamp - bar.readAt >= GLASS_MS)) paint(bar, element, box, over, stamp);
      else {
        bar.version = scene.version();
        bar.seen = box;
        // The page may have come to rest: once more then, for the glass in it.
        if (stale && !timer)
          timer = window.setTimeout(() => {
            timer = 0;
            scene.wake();
          }, GLASS_MS);
      }
      if (!bar.painted) return undefined;
      bar.rect = { ...bar.painted, x: box.x + bar.painted.x, y: box.y + bar.painted.y };
      return intersects(bar.rect, need) ? (bar as Picture) : undefined;
    },
    /** Let go of bars nothing shows any more; returns their textures' names. */
    sweep(stamp: number) {
      const gone: string[] = [];
      for (const [element, kinds] of held) {
        for (const [kind, bar] of kinds)
          if (stamp - bar.usedAt > IDLE_MS || !element.isConnected) {
            kinds.delete(kind);
            gone.push(bar.key);
          }
        if (!kinds.size) held.delete(element);
      }
      return gone;
    },
    dispose() {
      clearTimeout(timer);
      const gone = [...held.values()].flatMap((kinds) => [...kinds.values()].map((bar) => bar.key));
      held.clear();
      return gone;
    },
  };
}

const ANYWHERE: Rect = { x: -1e7, y: -1e7, width: 2e7, height: 2e7 };
/** A picture as the renderer lays it. */
export const laidPicture = ({ key, rect, clip = ANYWHERE }: Picture): ComposeLayer => ({
  matrix: [1, 0, 0, 1, 0, 0],
  clip,
  alpha: 1,
  chunks: [{ key, rect }],
});
