/**
 * Pictures of filtered elements, made once and kept, where the canvas has no `filter` (WebKit).
 *
 * There a blur or a shadow is worked out from pixels read back to the page, and it was kept only as long
 * as the display list it came from. Any change to the page makes a new list, so one thing moving beside
 * a blurred glow had that glow blurred again on every frame: a landing page's hero spent 690 ms a second
 * on it. So a picture belongs to its element, and is good until something in the element changes
 * (`touched`). An element with nothing in it is known by its style alone, and no change around it matters.
 */
import type { Rect } from './types';

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
interface Kept {
  /** How often something in the element has changed. */
  version: number;
  /** What it looks like from outside: its size and filter and, with nothing in it, all of its style. */
  look: string;
  /** With nothing in it. */
  plain: boolean;
  /** By resolution. A canvas is painted again when its content is older than `version`. */
  pictures: Map<number, { canvas: AnyCanvas; version: number }>;
  usedAt: number;
}
/** The picture an op stands for. One whose element has changed since makes its own. */
export interface KeptAt {
  of: Kept;
  version: number;
}
export interface Look {
  look: string;
  plain: boolean;
}

/** The largest picture kept, in pixels (4 bytes each): a phone's frame at 2×, with its shadows, has 2.6 million. */
export const KEPT_PIXELS = 6e6;
// All of them together. Past that, those not drawn for the longest go.
const KEPT_IN_ALL = 16e6;
// ...and so do those not drawn for this long.
const STALE_MS = 10_000;

const byElement = new Map<Element, Kept>();
/** Everything with a picture, in the order it was last drawn. */
const drawn = new Set<Kept>();

const create = ({ look, plain }: Look): Kept => ({ version: 0, look, plain, pictures: new Map(), usedAt: 0 });
const pixelsOf = (kept: Kept) => {
  let pixels = 0;
  for (const { canvas } of kept.pictures.values()) pixels += canvas.width * canvas.height;
  return pixels;
};
/** (WebKit holds on to a canvas's memory until it's collected, unless it's given back.) */
function drop(kept: Kept) {
  for (const { canvas } of kept.pictures.values()) canvas.width = canvas.height = 0;
  kept.pictures.clear();
  drawn.delete(kept);
}
function trim(now: number) {
  for (const [el, kept] of byElement)
    if (!el.isConnected) {
      byElement.delete(el);
      drop(kept);
    }
  let held = 0;
  for (const kept of drawn) held += pixelsOf(kept);
  for (const kept of drawn) {
    if (held <= KEPT_IN_ALL && now - kept.usedAt < STALE_MS) return;
    if (kept.usedAt === now) continue;
    held -= pixelsOf(kept);
    drop(kept);
  }
}

/** The kept picture of an element that looks like this now. */
export function keptFor(el: Element, look: Look): KeptAt {
  let kept = byElement.get(el);
  if (!kept || kept.look !== look.look) {
    if (kept) drop(kept);
    byElement.set(el, (kept = create(look)));
  }
  return { of: kept, version: kept.version };
}
const own = new WeakMap<object, Kept>();
let painting = 0;
/**
 * The picture for `op` at `resolution`, painted by `paint` if there is none. `paint` returns whether it's
 * final: one still without a photo that's on its way, or of an element that has moved since it was read,
 * isn't used again.
 */
export function pictureIn(
  op: { rect: Rect; kept?: KeptAt },
  resolution: number,
  width: number,
  height: number,
  paint: (canvas: AnyCanvas) => boolean,
): AnyCanvas {
  let kept = op.kept?.of.version === op.kept?.version ? op.kept?.of : undefined;
  if (!kept) {
    kept = own.get(op);
    if (!kept) own.set(op, (kept = create({ look: '', plain: false })));
  }
  const now = performance.now();
  drawn.delete(kept);
  drawn.add(kept);
  kept.usedAt = now;
  let picture = kept.pictures.get(resolution);
  if (picture?.version === kept.version && picture.canvas.width === width && picture.canvas.height === height)
    return picture.canvas;
  if (!picture) {
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });
    kept.pictures.set(resolution, (picture = { canvas, version: -1 }));
  }
  const { canvas } = picture;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  // (A filtered element may hold others. None of their canvases may go before they're drawn.)
  painting++;
  try {
    picture.version = paint(canvas) ? kept.version : -1;
  } finally {
    painting--;
  }
  if (!painting) trim(now);
  return canvas;
}

/**
 * `node` changed, and with it the picture of everything filtered around it. `reach` is what else did:
 * nothing for an element that only moved or faded as a whole, its own picture for one whose content
 * changed, and what's inside it too when that may have been restyled.
 */
export function touched(node: Node | null, reach: 'moved' | 'content' | 'inside') {
  if (!node) return;
  for (const [el, kept] of byElement) {
    if (kept.plain) continue;
    if (el === node ? reach !== 'moved' : el.contains(node) || (reach === 'inside' && node.contains(el)))
      kept.version++;
  }
}
/** Anything may have changed. (Not what the style alone tells.) */
export function touchedAll() {
  for (const kept of byElement.values()) if (!kept.plain) kept.version++;
}
