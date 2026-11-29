import { frameMeter, type FrameClock, type FrameReport } from './frame-meter';
import { makeOptics } from './optics';
import { expand, type LayerState, type ResolvedMaterial, type Rect } from './types';

/**
 * The resident document texture is a vertical ring of fixed-height tiles. Tile `k` covers
 * document rows `[k * tile, (k + 1) * tile)` and lives in slot `k mod slots`, so the shader
 * samples absolute document coordinates and the GPU's repeat addressing performs the wrap.
 */
export interface Strip {
  generation: number;
  /** Document-space horizontal extent, in CSS pixels. */
  x: number;
  width: number;
  /** Tile height in CSS pixels. */
  tile: number;
  slots: number;
  /** Texture pixels per CSS pixel. `tile * scale` is an integer. */
  scale: number;
  pixelWidth: number;
  tilePixels: number;
}
export interface DocumentView {
  sequence: number;
  generation: number;
  /** The lens in document coordinates at the sampled scroll offset. */
  lens: Rect;
  /** The visual viewport in document coordinates. */
  clip: Rect;
  material: ResolvedMaterial;
  padding: number;
  /** Predicted vertical travel between sampling and display, in CSS pixels. */
  lead: number;
  outputScale: number;
  /** Pill, glyphs, and lens drawn over the glass, in canvas-local CSS pixels. */
  layers?: LayerState;
  /** The page's display clock, sent while measuring frames. */
  clock?: FrameClock;
}
export interface DrawResult {
  sequence: number;
  drawn: boolean;
  /** Tile indices the view needed but the surface did not hold. */
  missing?: [number, number];
  /** The y coordinate of the lens that was last presented. */
  shownY?: number;
  /** Worker milliseconds spent issuing the draw (CPU side; the GPU finishes later). */
  ms?: number;
}
export type DirectMessage =
  | { kind: 'open'; canvas: OffscreenCanvas }
  | { kind: 'strip'; strip: Strip }
  | { kind: 'tile'; generation: number; index: number; image: ImageBitmap }
  | { kind: 'glyphs'; image: ImageBitmap }
  | { kind: 'view'; view: DocumentView }
  | { kind: 'measure'; on: boolean };
export type DirectReply =
  | { kind: 'ready'; maxTextureSize: number }
  | { kind: 'failed' }
  /** `ack` marks the reply to a view message; tile completions redraw without one. */
  | { kind: 'drawn'; result: DrawResult; ack: boolean }
  | { kind: 'tile'; generation: number; index: number; stored: boolean }
  | { kind: 'frames'; report: FrameReport };

export function sourceWindow(view: Pick<DocumentView, 'lens' | 'lead' | 'padding'>): Rect {
  return expand({ ...view.lens, y: view.lens.y + view.lead }, view.padding);
}
export const mod = (n: number, m: number) => ((n % m) + m) % m;
export function tileSpan(strip: Pick<Strip, 'tile'>, top: number, bottom: number): [number, number] {
  return [Math.floor(top / strip.tile), Math.floor((bottom - 0.001) / strip.tile)];
}

/** The same state machine drives the transferred placeholder and the main-thread fallback. */
export function documentSurface(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  /** Receives frame counts while measuring; see `frameMeter`. */
  frames?: (report: FrameReport) => void,
) {
  const meter = frameMeter((report) => frames?.(report));
  // Keep the drawing buffer: WebKit may re-present a placeholder after the frame was committed.
  const optics = makeOptics(canvas, true);
  let strip: Strip | undefined;
  let slots: (number | undefined)[] = [];
  let last: { sequence: number; view?: DocumentView; drawn: boolean; dirty: boolean } = {
    sequence: -1,
    drawn: false,
    dirty: true,
  };
  let shownY: number | undefined,
    tileRevision = 0;

  function draw(view: DocumentView): DrawResult {
    last.view = view;
    if (!strip || view.generation !== strip.generation) return { sequence: view.sequence, drawn: false };
    const need = sourceWindow(view);
    if (need.x < strip.x - 0.5 || need.x + need.width > strip.x + strip.width + 0.5)
      return { sequence: view.sequence, drawn: false };
    const [first, lastTile] = tileSpan(strip, need.y, need.y + need.height);
    for (let k = first; k <= lastTile; k++)
      if (slots[mod(k, strip.slots)] !== k)
        return { sequence: view.sequence, drawn: false, missing: [first, lastTile] };
    if (view.sequence === last.sequence && !last.dirty)
      return { sequence: view.sequence, drawn: last.drawn, shownY };
    const lens = { ...view.lens, y: view.lens.y + view.lead };
    const clip = { ...view.clip, y: view.clip.y + view.lead };
    const started = performance.now();
    optics.draw({
      id: 0,
      // Changes whenever a tile lands, so a cached bar layer is redrawn.
      revision: tileRevision,
      sheet: { x: strip.x, y: 0, width: strip.width, height: strip.slots * strip.tile },
      lens,
      clip,
      scale: strip.scale,
      outputScale: view.outputScale,
      material: view.material,
      layers: view.layers,
    });
    meter.drew(view.clock, lens.y, view.outputScale);
    shownY = lens.y;
    last = { sequence: view.sequence, view, drawn: true, dirty: false };
    return { sequence: view.sequence, drawn: true, shownY, ms: performance.now() - started };
  }
  return {
    maxTextureSize: optics.maxTextureSize,
    configure(next: Strip) {
      strip = next;
      slots = new Array(next.slots);
      optics.allocate(0, { width: next.pixelWidth, height: next.slots * next.tilePixels, ring: true });
      tileRevision++;
      last.dirty = true;
    },
    /** Store a tile. Returns a redraw of the last view if the tile completed its coverage. */
    tile(generation: number, index: number, image: TexImageSource): { stored: boolean; redraw?: DrawResult } {
      if (!strip || generation !== strip.generation) return { stored: false };
      const slot = mod(index, strip.slots);
      optics.upload(0, 0, slot * strip.tilePixels, image);
      slots[slot] = index;
      tileRevision++;
      // A changed tile under the current view must reach the screen even without new input.
      const view = last.view;
      if (!view || view.generation !== generation) return { stored: true };
      const need = sourceWindow(view);
      const [first, end] = tileSpan(strip, need.y, need.y + need.height);
      if (index < first || index > end) return { stored: true };
      last.dirty = true;
      return { stored: true, redraw: draw(view) };
    },
    draw,
    /** Replace the glyph texture and redraw the last view with it. */
    glyphs(image: TexImageSource): DrawResult | undefined {
      optics.glyphs(image);
      last.dirty = true;
      return last.view ? draw(last.view) : undefined;
    },
    /** Count draws per display refresh, or stop. */
    measure: meter.measure,
    dispose() {
      meter.measure(false);
      optics.dispose();
    },
  };
}
