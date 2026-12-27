import type { BackdropReading } from './types';
import type { FrameReport } from './frame-meter';
import {
  documentSurface,
  type DirectMessage,
  type DirectReply,
  type DocumentView,
  type DrawResult,
  type Strip,
} from './document-surface';

type Mode = 'pending' | 'worker' | 'main' | 'unavailable';
export type TilePixels = ImageBitmap | HTMLCanvasElement | OffscreenCanvas;
export function releasePixels(image?: TilePixels) {
  if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) image.close();
}
export interface OutputEvents {
  /** A renderer is ready, or was replaced. Its texture is empty: reconfigure and resend tiles. */
  ready(maxTextureSize: number): void;
  drawn(result: DrawResult): void;
  stored(generation: number, index: number, stored: boolean): void;
  /** No renderer is available; the host keeps its CSS fallback. */
  unavailable(): void;
  /** Draw and refresh counts while measuring. */
  frames?(report: FrameReport): void;
  /** The backdrop as measured under the lens, answering `tone()`. */
  tone?(reading: BackdropReading | undefined): void;
}

/**
 * A single visible surface. View messages carry a few numbers and are paced by
 * acknowledgements; tile messages carry pixels and are never on the per-frame path.
 */
export class DocumentOutput {
  mode: Mode = 'pending';
  canvas: HTMLCanvasElement;
  viewport: HTMLDivElement;
  inflight = 0;
  private worker?: Worker;
  private main?: ReturnType<typeof documentSurface>;
  private view?: DocumentView;
  private sent = -1;
  private busy = false;
  private disposed = false;
  private measuring = false;
  private timer = 0;
  private watchReply = () => {
    clearTimeout(this.timer);
    if (this.worker && !document.hidden && (this.busy || this.mode === 'pending')) {
      this.timer = window.setTimeout(() => {
        if (!document.hidden) this.useMain();
      }, 3000);
    }
  };
  constructor(
    host: HTMLElement,
    private events: OutputEvents,
    /** The canvas extends this far beyond the host on every side. */
    overflow = 0,
  ) {
    this.viewport = document.createElement('div');
    this.viewport.setAttribute('aria-hidden', 'true');
    this.viewport.setAttribute('data-glass-surface', '');
    this.viewport.setAttribute('data-glass-canvas', '');
    this.viewport.style.cssText = overflow
      ? 'position:absolute;inset:0;pointer-events:none;z-index:-1;contain:strict;'
      : 'position:absolute;inset:0;overflow:hidden;border-radius:inherit;pointer-events:none;z-index:-1;contain:strict;';
    this.canvas = this.newCanvas();
    this.viewport.append(this.canvas);
    host.prepend(this.viewport);
    document.addEventListener('visibilitychange', this.watchReply);
  }
  private newCanvas() {
    const c = document.createElement('canvas');
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;visibility:hidden;';
    return c;
  }
  start(preferWorker: boolean) {
    if (
      preferWorker &&
      typeof Worker === 'function' &&
      typeof createImageBitmap === 'function' &&
      this.canvas.transferControlToOffscreen
    ) {
      try {
        const worker = new Worker(new URL('./document.worker.ts', import.meta.url), { type: 'module' });
        this.worker = worker;
        worker.onerror = () => {
          if (worker === this.worker) this.useMain();
        };
        worker.onmessage = ({ data }: MessageEvent<DirectReply>) => {
          if (worker !== this.worker || this.disposed) return;
          if (data.kind === 'failed') {
            this.useMain();
            return;
          }
          if (data.kind === 'ready') {
            clearTimeout(this.timer);
            this.mode = 'worker';
            this.canvas.dataset.presentation = 'worker-direct';
            if (this.measuring) worker.postMessage({ kind: 'measure', on: true } satisfies DirectMessage);
            this.events.ready(data.maxTextureSize);
          } else if (data.kind === 'frames') {
            this.events.frames?.(data.report);
            return;
          } else if (data.kind === 'tone') {
            this.events.tone?.(data.reading);
            return;
          } else if (data.kind === 'tile') {
            this.inflight = Math.max(0, this.inflight - 1);
            this.events.stored(data.generation, data.index, data.stored);
          } else {
            if (data.ack) {
              clearTimeout(this.timer);
              this.busy = false;
            }
            this.events.drawn(data.result);
          }
          this.flush();
        };
        const canvas = this.canvas.transferControlToOffscreen();
        worker.postMessage({ kind: 'open', canvas } satisfies DirectMessage, [canvas]);
        this.watchReply();
        return;
      } catch {
        /* A transferred canvas needs a new HTML element for main-thread WebGL. */
      }
    }
    this.useMain();
  }
  private useMain() {
    if (this.disposed) return;
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker = undefined;
    this.busy = false;
    this.inflight = 0;
    this.sent = -1;
    this.main?.dispose();
    this.main = undefined;
    const c = this.newCanvas();
    this.canvas.replaceWith(c);
    this.canvas = c;
    const open = () => {
      try {
        this.main = documentSurface(c, (report) => this.events.frames?.(report));
        this.main.measure(this.measuring);
        this.mode = 'main';
        c.dataset.presentation = 'main-direct';
        this.events.ready(this.main.maxTextureSize);
      } catch {
        this.mode = 'unavailable';
        this.events.unavailable();
      }
    };
    c.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (this.disposed) return;
      this.mode = 'unavailable';
      this.main = undefined;
      this.events.unavailable();
    });
    c.addEventListener('webglcontextrestored', () => {
      if (!this.disposed) open();
    });
    open();
  }
  /** Count display frames that carry new glass. Off by default; it costs a frame callback. */
  measure(on: boolean) {
    this.measuring = on;
    if (this.worker && this.mode === 'worker')
      this.worker.postMessage({ kind: 'measure', on } satisfies DirectMessage);
    else this.main?.measure(on);
  }
  get live() {
    return this.mode === 'worker' || this.mode === 'main';
  }
  configure(strip: Strip) {
    if (!this.live) return;
    if (this.worker) this.worker.postMessage({ kind: 'strip', strip } satisfies DirectMessage);
    else this.main!.configure(strip);
    this.sent = -1;
  }
  tile(generation: number, index: number, image: TilePixels, at?: { x: number; y: number }) {
    if (!this.live) {
      releasePixels(image);
      return;
    }
    if (this.worker) {
      try {
        this.inflight++;
        this.worker.postMessage(
          { kind: 'tile', generation, index, image: image as ImageBitmap, at } satisfies DirectMessage,
          [image as ImageBitmap],
        );
      } catch {
        releasePixels(image);
        this.useMain();
      }
      return;
    }
    try {
      const { stored, redraw } = this.main!.tile(generation, index, image, at);
      this.events.stored(generation, index, stored);
      if (redraw?.drawn) this.events.drawn(redraw);
    } catch {
      this.events.stored(generation, index, false);
    } finally {
      releasePixels(image);
    }
  }
  /** A promoted layer's chunk (see `promotedLayers`). Never on the per-frame path. */
  chunk(layer: number, key: string, image: TilePixels) {
    if (!this.live) {
      releasePixels(image);
      return false;
    }
    if (this.worker) {
      try {
        this.worker.postMessage({ kind: 'chunk', layer, key, image: image as ImageBitmap } satisfies DirectMessage, [
          image as ImageBitmap,
        ]);
        return true;
      } catch {
        releasePixels(image);
        this.useMain();
        return false;
      }
    }
    try {
      const redraw = this.main!.chunk(layer, key, image);
      if (redraw?.drawn) this.events.drawn(redraw);
      return true;
    } catch {
      return false;
    } finally {
      releasePixels(image);
    }
  }
  /** Drop a promoted layer's chunks: the listed ones, or all of them. */
  drop(layer: number, keys?: string[]) {
    if (!this.live) return;
    if (this.worker) this.worker.postMessage({ kind: 'drop', layer, keys } satisfies DirectMessage);
    else this.main!.drop(layer, keys);
  }
  /** Extend the canvas beyond the host: top, right, bottom, left. */
  setInsets([top, right, bottom, left]: [number, number, number, number]) {
    this.viewport.style.inset = `${-top}px ${-right}px ${-bottom}px ${-left}px`;
  }
  glyphs(image: TilePixels) {
    if (!this.live) {
      releasePixels(image);
      return;
    }
    if (this.worker) {
      try {
        this.worker.postMessage({ kind: 'glyphs', image: image as ImageBitmap } satisfies DirectMessage, [
          image as ImageBitmap,
        ]);
      } catch {
        releasePixels(image);
      }
      return;
    }
    try {
      const redraw = this.main!.glyphs(image);
      if (redraw?.drawn) this.events.drawn(redraw);
    } finally {
      releasePixels(image);
    }
  }
  /** Measure the backdrop under the lens as last drawn; the answer comes to `events.tone`. */
  tone() {
    if (!this.live) return;
    if (this.worker) {
      this.worker.postMessage({ kind: 'tone' } satisfies DirectMessage);
      return;
    }
    try {
      this.main!.tone((reading) => this.events.tone?.(reading));
    } catch {
      /* A lost context measures nothing. */
    }
  }
  move(view: DocumentView) {
    this.view = view;
    this.flush();
  }
  private flush() {
    const view = this.view;
    if (this.disposed || !view || this.busy || this.sent === view.sequence || !this.live) return;
    this.sent = view.sequence;
    if (this.worker) {
      try {
        this.busy = true;
        this.worker.postMessage({ kind: 'view', view } satisfies DirectMessage);
        this.watchReply();
      } catch {
        this.useMain();
      }
      return;
    }
    let result: DrawResult;
    try {
      result = this.main!.draw(view);
    } catch {
      result = { sequence: view.sequence, drawn: false };
    }
    this.events.drawn(result);
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    document.removeEventListener('visibilitychange', this.watchReply);
    this.worker?.terminate();
    this.main?.dispose();
    this.viewport.remove();
  }
}
