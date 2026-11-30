import { bounces } from './motion';
import type { ScrollSource } from './scroll-source';

/**
 * Chrome's macOS rubber band, rerun from the page's wheel events. Chrome stretches the page
 * past its ends in the compositor: `scrollY` stays at the edge and nothing in the DOM moves, so a
 * fixed lens can't see the bounce. Safari reports its rubber band through `scrollY`, so this is
 * for Chromium on macOS only.
 *
 * Ported from Blink's ElasticOverscrollController and its exponential variant (used on every
 * platform but Windows):
 * - Scroll delta the page can't use at an edge accumulates as a force once it reaches 10 px; the
 *   stretch is force / 20.
 * - When the gesture ends, or a momentum scroll reaches the edge while stretched, the stretch
 *   animates as (s₀ + v·t·0.31)·e^(−20t/1.6), with v the latest scroll velocity (px/s) and t in
 *   seconds, until it falls under 1 px.
 *
 * Wheel events don't say whether fingers are down or the page is coasting, so momentum is
 * inferred: a steady run of same-direction deltas, each no larger than the one before. A pause of
 * 60 ms ends a gesture.
 */
const STIFFNESS = 20,
  AMPLITUDE = 0.31,
  PERIOD = 1.6,
  MINIMUM_DELTA = 10,
  // Blink zeroes the velocity estimate when events are further apart than this, in seconds.
  VELOCITY_TIMEOUT = 0.1,
  // No wheel event for this long ends the gesture, in milliseconds.
  GESTURE_GAP = 60;

export function chromeElastic(source: ScrollSource, signal: AbortSignal) {
  if (typeof navigator === 'undefined' || !/Mac OS X/.test(navigator.userAgent)) return;
  if (!/Chrome\//.test(navigator.userAgent)) return;

  let state: 'idle' | 'active' | 'animated' = 'idle',
    force = 0,
    pending = 0,
    stretch = 0,
    velocity = 0,
    lastAt = 0,
    endTimer = 0,
    // Set when a bounce starts. Like Blink, which ignores scroll updates once it animates and stays
    // inactive until a new gesture begins, the rest of that gesture's events are ignored: a long
    // momentum tail otherwise restarted the stretch after the bounce, a second and third bounce.
    spent = false,
    // The direction of the stretch that set `spent`.
    spentDirection = 0,
    // A single event that looked like a new gesture after a bounce: its direction and size. The
    // next event confirms it or not (see below).
    candidate: { sign: number; size: number; tail: number } | null = null,
    // Any wheel event over the scroller, zero-delta ones included, for measuring pauses: macOS
    // ends a momentum tail with runs of zero deltas, which aren't a pause in the stream.
    lastAnyAt = 0,
    // Animation
    startAt = 0,
    startStretch = 0,
    startVelocity = 0;
  const deltas: number[] = [];

  const animateFrom = (now: number) => {
    if (!stretch) {
      state = 'idle';
      force = 0;
      return;
    }
    state = 'animated';
    spent = true;
    spentDirection = Math.sign(stretch);
    startAt = now;
    startStretch = stretch;
    startVelocity = velocity;
  };
  // Momentum: the last few deltas share a direction and never grow.
  const coasting = () => {
    if (deltas.length < 4) return false;
    const recent = deltas.slice(-4);
    return recent.every(
      (d, i) =>
        Math.sign(d) === Math.sign(recent[0]) && (!i || Math.abs(d) <= Math.abs(recent[i - 1]) * 1.05),
    );
  };

  window.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.deltaMode !== 0) return;
      // An element scroller only stretches under wheel events over it, and has its own setting.
      const scroller = source.element;
      if (scroller && !(event.target instanceof Node && scroller.contains(event.target))) return;
      const anyGap = event.timeStamp - lastAnyAt;
      lastAnyAt = event.timeStamp;
      // Zero vertical deltas (horizontal or empty events in a tail) carry nothing else to model.
      if (!event.deltaY) return;
      if (scroller ? !bounces(scroller, 'y') : !bounces(document.documentElement, 'y') || !bounces(document.body, 'y'))
        return;
      const now = event.timeStamp,
        delta = event.deltaY;
      const gap = now - lastAt;
      lastAt = now;
      // The tail before a pause, for telling momentum that resumes from a new gesture (below).
      const before = Math.max(0, ...deltas.slice(-4).map(Math.abs));
      if (gap > GESTURE_GAP * 2) deltas.length = 0;
      deltas.push(delta);
      if (deltas.length > 8) deltas.shift();
      const seconds = gap / 1000;
      velocity = seconds > 0 && seconds < VELOCITY_TIMEOUT ? delta / seconds : 0;

      const y = source.y(),
        max = source.max();
      const pinned = (delta < 0 && y <= 0.5) || (delta > 0 && y >= max - 0.5);
      // After a bounce, ignore the rest of that gesture: its momentum tail. A new gesture ends
      // that, and fingers back on the trackpad don't always leave a pause: a fling's momentum can
      // still be trickling in when the next scroll starts. Momentum only shrinks, never reverses,
      // and can't move a page pinned at its edge, so any of those means a new gesture too.
      // Tails jitter (1, 2, 1, 3 px) and include zero deltas, so a reversal needs 2 px against the
      // bounce, and growth must beat twice the largest of the last few deltas by 4 px.
      //
      // One odd event isn't enough: a 2 px reversal or a short pause inside a tail looked like a new
      // gesture, and the rest of the tail then stretched the glass again, a ghost bounce after the
      // real one. So such an event is only a candidate, and the next confirms it by carrying on the
      // same way without shrinking (a new gesture builds up; a tail decays), or by being a sign
      // itself. The candidate stays open through events of the same size (tails round to runs of
      // equal deltas) and needs 2 px of growth to confirm, so jitter in a dying tail doesn't.
      // Leaving the edge is real at once: judged by position, since an event's direction alone
      // (a reversal at the top "can" scroll) says nothing about where the scroller is.
      if (spent) {
        const recent = deltas.slice(-4, -1).map(Math.abs);
        const largest = Math.max(recent.length ? Math.max(...recent) : 0, deltas.length === 1 ? before : 0);
        const size = Math.abs(delta),
          direction = Math.sign(delta);
        const sign =
          anyGap > GESTURE_GAP * 2 ||
          (size >= 2 && direction === -spentDirection) ||
          size > largest * 2 + 4;
        const atEdge = spentDirection < 0 ? y <= 0.5 : y >= max - 0.5;
        const same = candidate !== null && direction === candidate.sign;
        // A new gesture also outgrows the tail it interrupts: momentum resuming after a pause is
        // larger than the stray event before it, but no larger than the tail was.
        // Fingers back on the trackpad build up steadily (2, 6, 14, 26…) where no single event
        // stands out; a tail never grows three times running.
        const run = deltas.slice(-3);
        const building =
          run.length === 3 &&
          run.every((d, i) => Math.sign(d) === direction && (!i || Math.abs(d) > Math.abs(run[i - 1]))) &&
          Math.abs(run[2]) - Math.abs(run[0]) >= 6;
        // A second pause confirms too: separate short swipes each follow one, a tail doesn't stall twice.
        const paused = anyGap > GESTURE_GAP * 2;
        const confirmed =
          !atEdge || building || (same && (paused || (size >= candidate!.size + 2 && size > candidate!.tail)));
        if (!confirmed) {
          candidate =
            same && size >= candidate!.size ? candidate : sign ? { sign: direction, size, tail: largest } : null;
          return;
        }
        spent = false;
        candidate = null;
      }
      // A new gesture takes over a running animation from where it is, as Blink does.
      if (state === 'animated') {
        force = stretch * STIFFNESS;
        state = 'active';
        pending = 0;
      }
      // Scrolling back from a stretch eases it before the page moves.
      const easing = stretch && Math.sign(delta) !== Math.sign(stretch);
      if (!pinned && !easing) return;

      if (easing) force = Math.sign(force) === Math.sign(force + delta) ? force + delta : 0;
      else {
        pending += delta;
        if (stretch || Math.abs(pending) >= MINIMUM_DELTA) {
          force += pending;
          pending = 0;
        }
      }
      stretch = Math.round(force / STIFFNESS);
      state = 'active';
      // A momentum scroll that reaches the edge bounces at once.
      if (coasting() && stretch) animateFrom(now);
      clearTimeout(endTimer);
      endTimer = window.setTimeout(() => {
        if (state === 'active') animateFrom(performance.now());
        pending = 0;
      }, GESTURE_GAP);
    },
    { passive: true, signal },
  );
  signal.addEventListener('abort', () => clearTimeout(endTimer));

  return {
    /** The stretch now, in scroll units: negative past the top, positive past the bottom. */
    offset(now = performance.now()) {
      if (state !== 'animated') return stretch;
      const t = Math.max(0, now - startAt) / 1000;
      const value = (startStretch + startVelocity * t * AMPLITUDE) * Math.exp((-t * STIFFNESS) / PERIOD);
      if (Math.abs(value) < 1) {
        state = 'idle';
        force = stretch = 0;
        return 0;
      }
      stretch = Math.round(value);
      force = stretch * STIFFNESS;
      return stretch;
    },
  };
}
