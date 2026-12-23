/** Cumulative counts from a frame meter. */
export interface FrameReport {
  /** Draws issued into the canvas. Several can land in one display refresh. */
  draws: number;
  /**
   * Display refreshes in which the glass's backdrop moved: a draw placed the page at a new
   * offset. Redraws at the same offset (a tile landing, a lens animating) don't count.
   */
  frames: number;
  /**
   * Refreshes without a move between two that had one, less than 100 ms apart, that is,
   * during scrolling, but only as many as the travel between the two moves allows: a refresh
   * can only show a new position if the glass had at least an output pixel to go. In the slow
   * tail of a fling the page itself holds still for several frames between device pixels.
   */
  gaps: number;
  /** The display interval the counts are based on, in milliseconds. */
  interval: number;
  /**
   * The same two counts on a clock of about 120 Hz (`positionInterval`), for pages whose animation
   * frames run slower than the screen: iOS Safari holds them at 60 by default, while a worker's
   * canvas presents between them. Up to one new position counts per 120 Hz refresh. They say what
   * was drawn, not that the screen showed it: a 60 Hz screen shows every other one. At 120 Hz page
   * frames they match `frames` and `gaps`.
   */
  positions: number;
  positionGaps: number;
  positionInterval: number;
}

/** The rate positions are counted at when the page's own frames are slower. */
const FAST = 1000 / 120;

/**
 * Counts the refreshes of one clock that brought a new offset, and those that should have. `early`
 * is how far before its refresh a slot begins, as a share of the step.
 */
function refreshes(early: number) {
  let lastSlot = NaN,
    // The offset at the last counted refresh.
    slotOffset = NaN;
  /** Returns whether this move is a new refresh, and how many were skipped since the last. */
  return (at: number, phase: number, step: number, offset: number, scale: number) => {
    const slot = phase + Math.floor((at - phase) / step + early) * step;
    const slots = Number.isFinite(lastSlot) ? Math.round((slot - lastSlot) / step) : 1;
    if (slots < 1) return undefined;
    let skipped = 0;
    if (slot - lastSlot < 100) {
      const pixels = Math.floor(Math.abs(offset - slotOffset) * scale + 1e-6);
      skipped = Math.max(0, Math.min(slots, pixels) - 1);
    }
    lastSlot = slot;
    slotOffset = offset;
    return skipped;
  };
}

/** The page's display clock, from its animation frames, on the shared `timeOrigin` timeline. */
export interface FrameClock {
  /** The latest animation frame time: `performance.timeOrigin + time`. */
  phase: number;
  interval: number;
}

/**
 * Sorts the glass's movements into display refreshes rather than counting draws. A worker canvas can draw several
 * times in one refresh and only the last reaches the screen, so draws per second overstate the
 * frame rate. Each draw is assigned to a refresh slot on the page's display clock. A draw shows
 * at the first refresh after it, so a slot runs from one animation frame to the next. The
 * boundaries sit a quarter interval early, so a sampler read that fires a moment before its
 * frame's time still counts in that frame.
 *
 * Animation frame callbacks in a worker would be the natural clock, but WebKit fires them only
 * sporadically while the worker's canvas presents at the display rate.
 */
export function frameMeter(report: (counts: FrameReport) => void) {
  const counts: FrameReport = {
    draws: 0,
    frames: 0,
    gaps: 0,
    interval: 0,
    positions: 0,
    positionGaps: 0,
    positionInterval: 0,
  };
  // The fast clock takes the nearest refresh: its reads fall just before each one, and WebKit rounds
  // times to the millisecond, so with a slot edge any nearer to them two positions could share a
  // slot and leave the next one empty (104 counted of 120 read in Safari).
  const page = refreshes(0.25),
    fast = refreshes(0.5);
  let on = false,
    lastOffset = NaN,
    timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    timer = undefined;
    report({ ...counts });
  };
  return {
    measure(next: boolean) {
      on = next;
    },
    /** Call after each draw, with the view's clock, the document offset it showed, and the output scale. */
    drew(clock: FrameClock | undefined, offset: number, scale = 1) {
      if (!on) return;
      counts.draws++;
      const moved = offset !== lastOffset;
      lastOffset = offset;
      if (moved && clock && clock.interval > 0) {
        const now = performance.timeOrigin + performance.now(),
          step = clock.interval,
          fastStep = step / Math.max(1, Math.round(step / FAST));
        counts.interval = step;
        counts.positionInterval = fastStep;
        const skipped = page(now, clock.phase, step, offset, scale);
        if (skipped !== undefined) (counts.frames++, (counts.gaps += skipped));
        const missed = fast(now, clock.phase, fastStep, offset, scale);
        if (missed !== undefined) (counts.positions++, (counts.positionGaps += missed));
      }
      timer ??= setTimeout(flush, 250);
    },
  };
}
