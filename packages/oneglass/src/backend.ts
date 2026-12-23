import { makeOptics } from './optics';
import type { BackdropReading, RenderJob } from './types';

type Reply =
  | { kind: 'ready' }
  | { kind: 'frame'; frame: ImageBitmap }
  | { kind: 'failed' }
  | { kind: 'tone'; id: number; reading?: BackdropReading };
type ToneHandler = (reading: BackdropReading | undefined) => void;

/** The engine serializes submissions; one graphics context serves every scene. */
export class Backend {
  mode: 'pending' | 'worker' | 'main' | 'unavailable' = 'pending';
  private worker?: Worker;
  private main?: ReturnType<typeof makeOptics>;
  private canvas?: HTMLCanvasElement;
  private uploaded = new Map<number, number>();
  private pending?: (reply: Reply) => void;
  /** Lenses waiting for a backdrop measurement, which the worker sends after the frame. */
  private tones = new Map<number, ToneHandler>();
  private disposed = false;
  private ready: Promise<void>;
  constructor(
    preferWorker: boolean,
    private reset: () => void,
  ) {
    this.ready = this.initialize(preferWorker);
  }
  private async initialize(preferWorker: boolean) {
    if (preferWorker && typeof Worker === 'function' && typeof createImageBitmap === 'function') {
      try {
        this.worker = new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }: MessageEvent<Reply>) => {
          if (data.kind === 'tone') {
            const handler = this.tones.get(data.id);
            this.tones.delete(data.id);
            handler?.(data.reading);
          } else if (this.pending) this.pending(data);
          else if (data.kind === 'frame') data.frame.close();
          else if (data.kind === 'failed') this.fallback();
        };
        this.worker.onerror = () => (this.pending ? this.pending({ kind: 'failed' }) : this.fallback());
        const response = await this.exchange(() => this.worker!.postMessage({ kind: 'probe' }));
        if (response.kind === 'ready') {
          this.mode = 'worker';
          return;
        }
      } catch {
        /* Use the same shader program on the page. */
      }
    }
    this.fallback();
  }
  private exchange(send: () => void) {
    return new Promise<Reply>((resolve) => {
      const finish = (reply: Reply) => {
        clearTimeout(timer);
        this.pending = undefined;
        resolve(reply);
      };
      const timer = setTimeout(() => finish({ kind: 'failed' }), 3000);
      this.pending = finish;
      try {
        send();
      } catch {
        finish({ kind: 'failed' });
      }
    });
  }
  private fallback() {
    this.worker?.terminate();
    this.worker = undefined;
    this.uploaded.clear();
    this.tones.clear();
    if (this.disposed || this.main) return;
    try {
      this.canvas = document.createElement('canvas');
      this.main = makeOptics(this.canvas);
      this.canvas.addEventListener('webglcontextlost', (event) => {
        event.preventDefault();
        this.mode = 'unavailable';
        this.uploaded.clear();
        this.reset();
      });
      this.canvas.addEventListener('webglcontextrestored', () => {
        if (this.disposed) return;
        this.main = makeOptics(this.canvas!);
        this.mode = 'main';
        this.reset();
      });
      this.mode = 'main';
    } catch {
      this.mode = 'unavailable';
    }
    this.reset();
  }
  /** `onTone` receives the backdrop as measured when `job.tone` asks for it. */
  async render(
    job: RenderJob,
    sheet: HTMLCanvasElement,
    onTone?: ToneHandler,
  ): Promise<CanvasImageSource | undefined> {
    await this.ready;
    if (this.disposed || this.mode === 'unavailable') return;
    const changed = this.uploaded.get(job.id) !== job.revision;
    if (this.worker) {
      const worker = this.worker;
      let image: ImageBitmap | undefined;
      try {
        if (changed) image = await createImageBitmap(sheet);
        if (this.disposed || worker !== this.worker) {
          image?.close();
          return;
        }
        const reply = await this.exchange(() =>
          worker.postMessage({ kind: 'draw', job, image }, image ? [image] : []),
        );
        if (reply.kind === 'frame') {
          this.uploaded.set(job.id, job.revision);
          if (job.tone && onTone) this.tones.set(job.id, onTone);
          return reply.frame;
        }
      } catch {
        /* Retry a failed bitmap handoff using the backing canvas locally. */
      } finally {
        image?.close();
      }
      this.fallback();
    }
    if (this.disposed || !this.main || this.mode !== 'main') return;
    this.main.draw(job, changed || !this.uploaded.has(job.id) ? sheet : undefined);
    this.uploaded.set(job.id, job.revision);
    if (job.tone && onTone)
      try {
        this.main.tone(job, onTone);
      } catch {
        /* The frame stands; the tone waits for the next measurement. */
      }
    return this.canvas;
  }
  drop(id: number) {
    this.uploaded.delete(id);
    this.tones.delete(id);
    this.main?.drop(id);
    this.worker?.postMessage({ kind: 'drop', id });
  }
  dispose() {
    this.disposed = true;
    this.pending?.({ kind: 'failed' });
    this.worker?.terminate();
    this.main?.dispose();
    this.uploaded.clear();
  }
}
