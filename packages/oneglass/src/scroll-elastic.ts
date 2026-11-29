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
  const none = (element: Element) => getComputedStyle(element).overscrollBehaviorY === 'none';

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
      // Zero vertical deltas (horizontal or empty events in a tail) carry nothing to model.
      if (event.ctrlKey || event.deltaMode !== 0 || !event.deltaY) return;
      // An element scroller only stretches under wheel events over it, and has its own setting.
      const scroller = source.element;
      if (scroller && !(event.target instanceof Node && scroller.contains(event.target))) return;
      if (scroller ? none(scroller) : none(document.documentElement) || none(document.body)) return;
      const now = event.timeStamp,
        delta = event.deltaY;
      const gap = now - lastAt;
      lastAt = now;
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
      if (spent) {
        const recent = deltas.slice(-4, -1).map(Math.abs);
        const largest = recent.length ? Math.max(...recent) : 0;
        const fresh =
          gap > GESTURE_GAP * 2 ||
          (Math.abs(delta) >= 2 && Math.sign(delta) === -spentDirection) ||
          Math.abs(delta) > largest * 2 + 4 ||
          !pinned;
        if (!fresh) return;
        spent = false;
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
