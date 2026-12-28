export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SourceElement = HTMLCanvasElement | HTMLVideoElement;
/**
 * How a lens started, on the page's clock (`performance.now()`: milliseconds since navigation
 * began). `attached` when `attachLens` ran; `ready` when its renderer could draw (fixed lenses:
 * the worker loaded and WebGL compiled); `firstTile` when the first tile of the page under it was
 * painted (fixed lenses); `live` when its first frame was presented. A mark not reached yet is
 * left out.
 */
export interface LensStartup {
  attached: number;
  ready?: number;
  firstTile?: number;
  live?: number;
}
export type SceneRoot = Document | HTMLElement;
export { defaults, normalize, parameters, type GlassMaterial, type ResolvedMaterial } from './material';
import type { ResolvedMaterial } from './material';
import type { ComposeLayer } from './optics';
export function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}
export function contains(outer: Rect, inner: Rect) {
  return (
    outer.x <= inner.x &&
    outer.y <= inner.y &&
    outer.x + outer.width >= inner.x + inner.width &&
    outer.y + outer.height >= inner.y + inner.height
  );
}
export const EVERYWHERE: Rect = { x: -1e7, y: -1e7, width: 2e7, height: 2e7 };
export function expand(rect: Rect, pad: number): Rect {
  const x = Math.floor(rect.x - pad),
    y = Math.floor(rect.y - pad);
  return {
    x,
    y,
    width: Math.ceil(rect.x + rect.width + pad) - x,
    height: Math.ceil(rect.y + rect.height + pad) - y,
  };
}
/**
 * Content layered over a fixed glass surface, in CSS pixels relative to the element's box. The
 * canvas extends beyond the element so a lens can rise above it.
 */
export interface LayerState {
  /**
   * How far the canvas extends beyond the element: top, right, bottom, left. The renderer sets it,
   * keeping the canvas inside the viewport: in iOS Safari, a fixed element reaching the bottom
   * edge makes the page stop drawing beneath the toolbar and resize as the toolbar moves.
   */
  inset: [number, number, number, number];
  /** Where the glyph texture sits; red holds outline glyphs and green filled ones. */
  glyphRect?: Rect;
  outlineInk?: [number, number, number];
  filledInk?: [number, number, number];
  /** A platter behind the selected item. `color` is RGB plus opacity. */
  pill?: Rect & { radius: number; color: [number, number, number, number] };
  /** A lens that refracts the bar, pill, and glyphs. */
  lens?: Rect & { presence: number; material: ResolvedMaterial; shadow?: [number, number, number] };
}
export interface RenderJob {
  id: number;
  revision: number;
  sheet: Rect;
  lens: Rect;
  clip: Rect;
  /** Texture pixels per CSS pixel. */
  scale: number;
  /** The part of the scene the texture holds now, when that isn't all of `sheet` (a ring of tiles). */
  painted?: Rect;
  /** Output pixels per CSS pixel; defaults to `scale`. */
  outputScale?: number;
  /** The frame's size in pixels, when it isn't the lens at `outputScale` (the glass is stretched to it). */
  pixels?: { width: number; height: number };
  material: ResolvedMaterial;
  layers?: LayerState;
  /** Also measure the backdrop under the lens (`Optics.tone`). */
  tone?: boolean;
  /**
   * Laid over the sheet, in order, before the glass samples it: what doesn't move with the page (see
   * `barLayers`), or the glass this glass lies on. `need` is the part of the scene the glass samples;
   * `base` the sheet they're laid over, when that isn't the job's own.
   */
  laid?: { need: Rect; layers: ComposeLayer[]; base?: { id: number; sheet: Rect } };
}

/** The backdrop under a lens, as the renderer measures it (`Optics.tone`). Shares and detail are 0–1. */
export interface BackdropReading {
  /** Mean relative luminance, in linear light. */
  luminance: number;
  /** Fine detail: near 0 over flat color and photos, 0.4 and up over text. */
  detail: number;
  /** The share of it that is bright (over 60% gray), and that is dark (under 40%). */
  bright: number;
  dark: number;
}
