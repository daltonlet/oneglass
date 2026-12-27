import { frameMeter, type FrameClock, type FrameReport } from './frame-meter';
import { makeOptics, type ComposeLayer } from './optics';
import { expand, type BackdropReading, type LayerState, type ResolvedMaterial, type Rect } from './types';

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
/**
 * A promoted layer as one view shows it (see `promotedLayers`): content that moves by itself, read
 * once and cut into chunks, drawn over the tiles at its transform for this view.
 */
export interface LayerView {
  /** Changes when the content is read again. */
  id: number;
  /** Maps scene coordinates when the content was read to scene coordinates now: a, b, c, d, e, f. */
  matrix: [number, number, number, number, number, number];
  /** Where the layer may show, in scene coordinates (its ancestors' overflow clip). */
  clip: Rect;
  alpha: number;
  /** The deviation of a blur over all of it, in CSS pixels when the content was read. */
  blur: number;
  /** The chunk grid: where the content paints when read, and the chunks' size, in CSS pixels. */
  extent: Rect;
  size: number;
  /** Where the mask of the elements around it lies, in scene coordinates now; its picture is the chunk `MASK`. */
  mask?: Rect;
}
export const MASK = 'mask';
/** What's fixed behind the page, held as a chunk of this layer (`DocumentView.beneath`). */
export const BENEATH = 0;
/**
 * The chunks of `layer` that `window` (scene coordinates now) shows, as `[key, rect]` with `rect`
 * in scene coordinates when the content was read.
 */
export function chunksFor(layer: Omit<LayerView, 'id' | 'alpha'>, window: Rect): [string, Rect][] {
  const { clip, extent, size, blur } = layer;
  const x0 = Math.max(window.x, clip.x),
    y0 = Math.max(window.y, clip.y),
    x1 = Math.min(window.x + window.width, clip.x + clip.width),
    y1 = Math.min(window.y + window.height, clip.y + clip.height);
  if (x1 <= x0 || y1 <= y0) return [];
  const [a, b, c, d, e, f] = layer.matrix;
  const det = a * d - b * c;
  if (!(Math.abs(det) > 1e-9)) return [];
  // Back through the matrix, to where the content was read.
  const xs: number[] = [],
    ys: number[] = [];
  for (const [x, y] of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ]) {
    const u = x - e,
      v = y - f;
    xs.push((d * u - c * v) / det);
    ys.push((a * v - b * u) / det);
  }
  // (Blurred, content this far outside the window shows in it.)
  const reach = 3 * blur;
  const left = Math.max(extent.x, Math.min(...xs) - reach),
    top = Math.max(extent.y, Math.min(...ys) - reach),
    right = Math.min(extent.x + extent.width, Math.max(...xs) + reach),
    bottom = Math.min(extent.y + extent.height, Math.max(...ys) + reach);
  if (right <= left || bottom <= top) return [];
  const out: [string, Rect][] = [];
  const i0 = Math.floor((left - extent.x) / size),
    i1 = Math.floor((right - extent.x - 0.001) / size),
    j0 = Math.floor((top - extent.y) / size),
    j1 = Math.floor((bottom - extent.y - 0.001) / size);
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = extent.x + i * size,
        y = extent.y + j * size;
      out.push([
        `${i},${j}`,
        {
          x,
          y,
          width: Math.min(size, extent.x + extent.width - x),
          height: Math.min(size, extent.y + extent.height - y),
        },
      ]);
    }
  return out;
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
  /** Promoted layers to draw over the tiles, in paint order. */
  promoted?: LayerView[];
  /** What shows where the tiles have nothing: a background that stays as the page scrolls over it. */
  beneath?: { key: string; rect: Rect };
}
export interface DrawResult {
  sequence: number;
  drawn: boolean;
  /** Tile indices the view needed but the surface did not hold. */
  missing?: [number, number];
  /** A promoted layer's chunk the view needed but the surface did not hold. */
  missingChunk?: boolean;
  /** The y coordinate of the lens that was last presented. */
  shownY?: number;
  /** Worker milliseconds spent issuing the draw (CPU side; the GPU finishes later). */
  ms?: number;
}
export type DirectMessage =
  | { kind: 'open'; canvas: OffscreenCanvas }
  | { kind: 'strip'; strip: Strip }
  /** `at`: the image is only part of the tile, from this pixel of it; the rest stays as it is. */
  | { kind: 'tile'; generation: number; index: number; image: ImageBitmap; at?: { x: number; y: number } }
  | { kind: 'chunk'; layer: number; key: string; image: ImageBitmap }
  /** Drop a promoted layer's chunks: the listed ones, or all of them. */
  | { kind: 'drop'; layer: number; keys?: string[] }
  | { kind: 'glyphs'; image: ImageBitmap }
  | { kind: 'view'; view: DocumentView }
  | { kind: 'measure'; on: boolean }
  /** Measure the backdrop under the lens as last drawn (`LensOptions.tone`). */
  | { kind: 'tone' };
export type DirectReply =
  | { kind: 'ready'; maxTextureSize: number }
  | { kind: 'failed' }
  /** `ack` marks the reply to a view message; tile completions redraw without one. */
  | { kind: 'drawn'; result: DrawResult; ack: boolean }
  | { kind: 'tile'; generation: number; index: number; stored: boolean }
  | { kind: 'frames'; report: FrameReport }
  | { kind: 'tone'; reading?: BackdropReading };

export function sourceWindow(view: Pick<DocumentView, 'lens' | 'lead' | 'padding'>): Rect {
  return expand({ ...view.lens, y: view.lens.y + view.lead }, view.padding);
}
export const mod = (n: number, m: number) => ((n % m) + m) % m;
export function tileSpan(strip: Pick<Strip, 'tile'>, top: number, bottom: number): [number, number] {
  return [Math.floor(top / strip.tile), Math.floor((bottom - 0.001) / strip.tile)];
}

// A tile that refreshes one already on screen is drawn with the next view, or this long after it landed.
// Drawn as they came, a scroll past animated content presented three frames for each of the page's, and
// WebKit has the page's own thread wait for its queued painting at every one.
const REFRESH_MS = 9;

/** The same state machine drives the transferred placeholder and the main-thread fallback. */
export function documentSurface(
  canvas: OffscreenCanvas | HTMLCanvasElement,
  /** Receives frame counts while measuring; see `frameMeter`. */
  frames?: (report: FrameReport) => void,
  /** Hears of frames drawn for what landed, rather than for a view. */
  redrawn?: (result: DrawResult) => void,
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
  // Promoted layers' chunks held, by layer; the composed backdrop is texture 1.
  const held = new Map<number, Set<string>>();
  const COMPOSED = 1;
  // What the last frame sampled, for `tone`.
  let drawn: { id: number; sheet: Rect; lens: Rect; clip: Rect } | undefined;

  let refreshing: ReturnType<typeof setTimeout> | undefined,
    composedAt = 0;
  const refresh = () => {
    refreshing ??= setTimeout(() => {
      refreshing = undefined;
      const result = last.dirty && last.view ? draw(last.view) : undefined;
      if (result?.drawn) redrawn?.(result);
    }, REFRESH_MS);
  };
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
    const ring = { x: strip.x, y: 0, width: strip.width, height: strip.slots * strip.tile };
    // The tiles held above and below the ones the lens needs.
    let top = first,
      end = lastTile;
    while (end - top + 1 < strip.slots && slots[mod(top - 1, strip.slots)] === top - 1) top--;
    while (end - top + 1 < strip.slots && slots[mod(end + 1, strip.slots)] === end + 1) end++;
    let painted: Rect = { x: strip.x, y: top * strip.tile, width: strip.width, height: (end - top + 1) * strip.tile };
    let sheet = ring,
      id = 0,
      // Changes whenever a tile lands, so a cached bar layer is redrawn.
      revision = tileRevision;
    // Promoted layers over the region the glass samples: compose the backdrop with them, aligned to
    // the sheet's pixels so the copy is exact. A chunk not yet held keeps the last frame.
    const { beneath } = view;
    if (beneath && !held.get(BENEATH)?.has(beneath.key)) return { sequence: view.sequence, drawn: false, missingChunk: true };
    if (view.promoted?.length || beneath) {
      const sx = strip.scale;
      const left = strip.x + Math.floor((need.x - strip.x) * sx) / sx,
        top = Math.floor(need.y * sx) / sx,
        right = Math.min(strip.x + strip.width, strip.x + Math.ceil((need.x + need.width - strip.x) * sx) / sx),
        bottom = Math.ceil((need.y + need.height) * sx) / sx;
      const region = { x: Math.max(strip.x, left), y: top, width: right - Math.max(strip.x, left), height: bottom - top };
      const layers: ComposeLayer[] = [];
      for (const layer of view.promoted ?? []) {
        const keys = chunksFor(layer, region);
        if (!keys.length || layer.alpha <= 0) continue;
        const have = held.get(layer.id);
        if (layer.mask && !have?.has(MASK)) return { sequence: view.sequence, drawn: false, missingChunk: true };
        for (const [key] of keys)
          if (!have?.has(key)) return { sequence: view.sequence, drawn: false, missingChunk: true };
        layers.push({
          matrix: layer.matrix,
          clip: layer.clip,
          alpha: layer.alpha,
          blur: layer.blur,
          extent: layer.extent,
          mask: layer.mask && { key: `${layer.id}:${MASK}`, rect: layer.mask },
          chunks: keys.map(([key, rect]) => ({ key: `${layer.id}:${key}`, rect })),
        });
      }
      const composed =
        (layers.length || beneath) &&
        optics.compose(
          COMPOSED,
          region,
          sx,
          { id: 0, sheet: ring },
          layers,
          beneath && { key: `${BENEATH}:${beneath.key}`, rect: { ...beneath.rect, y: beneath.rect.y + view.lead } },
        );
      if (composed) {
        sheet = composed;
        painted = region;
        id = COMPOSED;
        // (Of its own each time: a tile or a chunk may have landed under the same view.)
        revision = -++composedAt;
      }
    }
    optics.draw({
      id,
      revision,
      sheet,
      lens,
      clip,
      scale: strip.scale,
      painted,
      outputScale: view.outputScale,
      material: view.material,
      layers: view.layers,
    });
    drawn = { id, sheet, lens, clip };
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
    /** Store a tile, or part of one held. Returns a redraw of the last view if that was waiting for it. */
    tile(
      generation: number,
      index: number,
      image: TexImageSource,
      at?: { x: number; y: number },
    ): { stored: boolean; redraw?: DrawResult } {
      if (!strip || generation !== strip.generation) return { stored: false };
      const slot = mod(index, strip.slots);
      if (at && slots[slot] !== index) return { stored: false };
      optics.upload(0, at?.x ?? 0, slot * strip.tilePixels + (at?.y ?? 0), image);
      slots[slot] = index;
      tileRevision++;
      // A changed tile under the current view must reach the screen even without new input.
      const view = last.view;
      if (!view || view.generation !== generation) return { stored: true };
      const need = sourceWindow(view);
      const [first, end] = tileSpan(strip, need.y, need.y + need.height);
      if (index < first || index > end) return { stored: true };
      last.dirty = true;
      if (last.drawn && view.sequence === last.sequence) {
        refresh();
        return { stored: true };
      }
      return { stored: true, redraw: draw(view) };
    },
    draw,
    /** What the backdrop under the lens is like as last drawn, with what it holds now. */
    tone: (done: (reading: BackdropReading | undefined) => void) => (drawn ? optics.tone(drawn, done) : done(undefined)),
    /** Store a promoted layer's chunk; redraws the last view if it was waiting for one. */
    chunk(layer: number, key: string, image: TexImageSource): DrawResult | undefined {
      optics.chunk(`${layer}:${key}`, image);
      let keys = held.get(layer);
      if (!keys) held.set(layer, (keys = new Set()));
      keys.add(key);
      if (layer === BENEATH && last.drawn) {
        last.dirty = true;
        refresh();
      }
      if (!last.view || last.drawn) return;
      last.dirty = true;
      return draw(last.view);
    },
    /** Drop a promoted layer's chunks: the listed ones, or all of them. */
    drop(layer: number, keys?: string[]) {
      const have = held.get(layer);
      if (!have) return;
      for (const key of keys ?? [...have]) {
        optics.dropChunk(`${layer}:${key}`);
        have.delete(key);
      }
      if (!have.size) held.delete(layer);
    },
    /** Replace the glyph texture and redraw the last view with it. */
    glyphs(image: TexImageSource): DrawResult | undefined {
      optics.glyphs(image);
      last.dirty = true;
      return last.view ? draw(last.view) : undefined;
    },
    /** Count draws per display refresh, or stop. */
    measure: meter.measure,
    dispose() {
      clearTimeout(refreshing);
      meter.measure(false);
      optics.dispose();
    },
  };
}
