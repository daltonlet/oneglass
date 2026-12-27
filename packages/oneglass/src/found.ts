import type { Rect, SourceElement } from './types';

/** What a scene draws besides the DOM: videos and canvases registered by hand, and those `foundSources` finds. */
export type Sources = Set<SourceElement> & {
  /** A read came upon one that isn't in the set. True once it is, and may be drawn. */
  meet?(element: SourceElement): boolean;
};

/** How often a canvas that keeps changing is drawn again. */
const FRAME_MS = 1000 / 30;
/** How long until one that didn't change is looked at again: twice as long each time, between these. */
const LOOK_MS = 250,
  LOOK_MOST_MS = 2000;
/** Room around the glass for what its rim bends in. */
const REACH = 48;
/** The most pixels compared to tell whether a canvas changed, and kept of one that has to be copied. */
const PROBE_PIXELS = 32768,
  COPY_PIXELS = 2e6;

type Pixels = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
function pixels(width: number, height: number, read = false) {
  const canvas =
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(width, height)
      : Object.assign(document.createElement('canvas'), { width, height });
  return canvas.getContext('2d', { willReadFrequently: read }) as Pixels;
}
const copies = new WeakMap<HTMLCanvasElement, Pixels>();
/** What to draw for a canvas: a copy of its last frame where it holds none between frames (WebGL). */
export const canvasPicture = (canvas: HTMLCanvasElement) => copies.get(canvas)?.canvas ?? canvas;

/**
 * Whether drawing from an element leaves a canvas readable. A video from elsewhere, without CORS, would
 * lock every tile it's painted into, and WebGL takes none of those. One pixel settles it.
 */
let tester: Pixels | undefined;
function readable(element: SourceElement) {
  try {
    tester ??= pixels(1, 1, true);
    tester.drawImage(element, 0, 0, 1, 1);
    tester.getImageData(0, 0, 1, 1);
    return true;
  } catch {
    // (A canvas once locked stays so.)
    tester = undefined;
    return false;
  }
}

interface Watched {
  canvas: HTMLCanvasElement;
  due: number;
  gap: number;
  /** Changing, as far as known, and when to make sure of it. */
  changing: boolean;
  check: number;
  /** The pixels it was last told apart by, and what part of it they are. */
  seen?: { part: string; data: Uint32Array };
  /** A small copy taken in the last frame, still to be read, and one from just after it. */
  taken?: { part: string; width: number; height: number };
  probe?: Pixels;
  after?: Pixels;
  /** A copy of its last frame, not in use yet. */
  copy?: Pixels;
  /** When the glass was last told of a change. */
  told: number;
  /** No part of it is translucent. */
  solid?: boolean;
  /** Whether it's blank between frames, once known. */
  fleeting?: boolean;
  stop(): void;
}

/**
 * Finds the videos and canvases that a scene's reads come upon, so that nobody has to register them. A
 * video says when it has a new frame. A canvas doesn't, so the part of it under glass is looked at now and
 * then, ever less often while it stays the same; one that changes is drawn at up to 30 frames a second.
 */
export function foundSources(options: {
  sources: Sources;
  /** Follow it as a registered one is, without a repaint: the read it's found in draws it. */
  follow(element: SourceElement): { invalidate(): void; dispose(): void };
  /** One that couldn't be drawn yet can be now. */
  ready(element: SourceElement): void;
  /** Where the scene's glass is, in client coordinates. */
  glass(): Iterable<Rect>;
}) {
  const { sources } = options;
  const followed = new Map<SourceElement, { invalidate(): void; dispose(): void }>(),
    watched = new Map<HTMLCanvasElement, Watched>(),
    // Videos seen before they had a frame, and those that can't be drawn.
    waiting = new WeakSet<HTMLVideoElement>(),
    refused = new WeakSet<SourceElement>();
  const abort = new AbortController(),
    { signal } = abort;
  let timer = 0,
    frame = 0;

  function meet(element: SourceElement) {
    if (signal.aborted || refused.has(element)) return false;
    if (element instanceof HTMLVideoElement) {
      if (!waiting.has(element)) {
        waiting.add(element);
        // (Another file in the same element may be one that can be drawn.)
        const again = () => {
          refused.delete(element);
          if (!sources.has(element)) options.ready(element);
        };
        element.addEventListener('loadeddata', again, { signal });
      }
      if (element.readyState < 2 || !element.videoWidth) return false;
    } else if (!element.width || !element.height) return false;
    if (!readable(element)) {
      refused.add(element);
      return false;
    }
    for (const known of followed.keys()) if (!known.isConnected) forget(known);
    followed.set(element, options.follow(element));
    if (element instanceof HTMLCanvasElement) {
      const touched = new AbortController();
      const watch: Watched = {
        canvas: element,
        due: 0,
        gap: LOOK_MS,
        changing: false,
        told: 0,
        check: 0,
        stop: () => touched.abort(),
      };
      const soon = () => {
        watch.gap = LOOK_MS;
        watch.due = 0;
        schedule();
      };
      for (const name of ['pointerenter', 'pointerdown'])
        element.addEventListener(name, soon, { signal: touched.signal, passive: true });
      watched.set(element, watch);
      schedule();
    }
    return true;
  }
  function forget(element: SourceElement) {
    followed.get(element)?.dispose();
    followed.delete(element);
    if (!(element instanceof HTMLCanvasElement)) return;
    watched.get(element)?.stop();
    watched.delete(element);
    copies.delete(element);
  }

  /** The next look: in an animation frame asked for after the page's own, so it runs after they have drawn. */
  function schedule() {
    clearTimeout(timer);
    if (!watched.size || signal.aborted) return;
    const next = Math.min(...[...watched.values()].map((watch) => watch.due));
    timer = window.setTimeout(
      () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(look);
      },
      Math.max(0, next - performance.now()),
    );
  }
  function look() {
    const now = performance.now();
    let glass: Rect[] | undefined;
    for (const watch of [...watched.values()]) {
      const { canvas } = watch;
      if (!canvas.isConnected) {
        forget(canvas);
        continue;
      }
      if (watch.taken) decide(watch, now);
      if (!watched.has(canvas) || watch.due > now + 4) continue;
      const at = canvas.getBoundingClientRect();
      glass ??= [...options.glass()];
      const under = part(at, glass);
      if (!under || document.hidden) {
        watch.due = now + LOOK_MS;
        watch.seen = undefined;
        continue;
      }
      if (watch.changing && now < watch.check && (!watch.fleeting || watch.solid)) {
        // One that keeps nothing between frames is copied at each, so the last one it draws is there. (Laid
        // over the one before, a frame that wasn't drawn changes nothing.)
        const last = watch.fleeting && copies.get(canvas);
        if (last) last.drawImage(canvas, 0, 0, last.canvas.width, last.canvas.height);
        if (now >= watch.told + FRAME_MS - 4) {
          watch.told = now;
          followed.get(canvas)?.invalidate();
        }
        watch.due = last ? now : watch.told + FRAME_MS;
        continue;
      }
      take(watch, at, under);
      watch.due = now;
    }
    schedule();
  }
  /**
   * Take what it shows now, small, to be read in the next frame: read back at once, the page waited for
   * the graphics card, and read from the canvas itself, for all of its pixels (5–11 ms for a large one).
   */
  function take(watch: Watched, at: DOMRect, under: Rect) {
    const { canvas } = watch;
    const sx = canvas.width / at.width,
      sy = canvas.height / at.height;
    const from = [(under.x - at.left) * sx, (under.y - at.top) * sy, under.width * sx, under.height * sy].map(
      Math.round,
    );
    const k = Math.min(1, Math.sqrt(PROBE_PIXELS / Math.max(1, from[2] * from[3])));
    const width = Math.max(1, Math.round(from[2] * k)),
      height = Math.max(1, Math.round(from[3] * k));
    const small = (into: Pixels) => {
      if (into.canvas.width < width) into.canvas.width = width;
      if (into.canvas.height < height) into.canvas.height = height;
      into.globalCompositeOperation = 'copy';
      into.drawImage(canvas, from[0], from[1], from[2], from[3], 0, 0, width, height);
    };
    small((watch.probe ??= pixels(width, height)));
    watch.taken = { part: `${canvas.width},${canvas.height},${from}`, width, height };
    if (watch.fleeting === false) return;
    copy(watch);
    // Blank a moment later, once it's on the screen, it's one that has to be copied while it's there.
    if (watch.fleeting === undefined)
      setTimeout(() => {
        if (watched.get(canvas) === watch && watch.taken) small((watch.after ??= pixels(width, height)));
      });
  }
  function decide(watch: Watched, now: number) {
    const { canvas, taken } = watch;
    if (!taken || !watch.probe) return;
    watch.taken = undefined;
    const read = (from: Pixels) => new Uint32Array(from.getImageData(0, 0, taken.width, taken.height).data.buffer);
    let data: Uint32Array, blank: boolean;
    try {
      data = read(watch.probe);
      blank = data.every((pixel) => !pixel);
      if (watch.fleeting === undefined && !blank && watch.after) {
        watch.fleeting = read(watch.after).every((pixel) => !pixel);
        watch.after = undefined;
      }
    } catch {
      // It has drawn something that can't be read since.
      refused.add(canvas);
      const last = followed.get(canvas);
      forget(canvas);
      last?.invalidate();
      return;
    }
    const { seen } = watch;
    // (Not drawn again since the last frame: what it showed then still shows.)
    if (blank && watch.fleeting) {
      if (watch.changing) followed.get(canvas)?.invalidate();
      return rest(watch, now);
    }
    if (watch.fleeting && watch.copy) {
      const last = copies.get(canvas);
      copies.set(canvas, watch.copy);
      watch.copy.globalCompositeOperation = 'source-over';
      watch.copy = last;
      watch.solid = data.every((pixel) => pixel >>> 24 === 255);
    }
    watch.seen = { part: taken.part, data };
    // (Another part of it than before: nothing to tell by yet.)
    const same = seen?.part === taken.part ? data.every((pixel, i) => pixel === seen.data[i]) : undefined;
    if (same === undefined) {
      watch.due = now + (watch.changing ? FRAME_MS : LOOK_MS / 2);
      if (watch.changing || watch.fleeting) followed.get(canvas)?.invalidate();
      return;
    }
    if (same) {
      if (watch.changing) followed.get(canvas)?.invalidate();
      return rest(watch, now);
    }
    watch.changing = true;
    watch.gap = LOOK_MS;
    watch.due = now + FRAME_MS;
    // (Not at even times: something that comes round every second would look still.)
    watch.check = now + 700 + 600 * Math.random();
    followed.get(canvas)?.invalidate();
  }
  function rest(watch: Watched, now: number) {
    watch.changing = false;
    watch.due = now + watch.gap;
    watch.gap = Math.min(LOOK_MOST_MS, watch.gap * 2);
  }
  /** What of a canvas lies under glass on the screen, in client coordinates. */
  function part(at: DOMRect, glass: Rect[]) {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const g of glass) {
      const left = Math.max(at.left, g.x - REACH, 0),
        top = Math.max(at.top, g.y - REACH, 0),
        right = Math.min(at.right, g.x + g.width + REACH, innerWidth),
        bottom = Math.min(at.bottom, g.y + g.height + REACH, innerHeight);
      if (right <= left || bottom <= top) continue;
      x0 = Math.min(x0, left);
      y0 = Math.min(y0, top);
      x1 = Math.max(x1, right);
      y1 = Math.max(y1, bottom);
    }
    return x1 > x0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : undefined;
  }
  function copy(watch: Watched) {
    const { canvas } = watch;
    const k = Math.min(1, Math.sqrt(COPY_PIXELS / (canvas.width * canvas.height)));
    const width = Math.max(1, Math.round(canvas.width * k)),
      height = Math.max(1, Math.round(canvas.height * k));
    if (watch.copy?.canvas.width !== width || watch.copy.canvas.height !== height) watch.copy = pixels(width, height);
    watch.copy.globalCompositeOperation = 'copy';
    watch.copy.drawImage(canvas, 0, 0, width, height);
  }

  sources.meet = meet;
  return {
    /** Someone registers it by hand: from now on they say when it changes. True if it was found before. */
    release(element: SourceElement) {
      if (!followed.has(element)) return false;
      forget(element);
      return true;
    },
    dispose() {
      abort.abort();
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      sources.meet = undefined;
      for (const element of [...followed.keys()]) forget(element);
    },
  };
}
