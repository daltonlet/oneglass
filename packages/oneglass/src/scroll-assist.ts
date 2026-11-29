/**
 * Scroll position between stale reads, from input the page can see. iOS Safari hands the page a
 * new scroll offset on only about 70–80% of frames, while passive touchmove events arrive at the
 * full 120 Hz. Two estimates fill the gaps:
 *
 * - **Touch** (finger down): iOS moves the page one-to-one with a single finger, so the offset is
 *   a constant minus the finger's y. The constant is calibrated against real reads with a slow
 *   average, which keeps the estimate on the reads' timeline (reads lag the finger) while it moves
 *   every frame. It engages only after two reads confirm the page follows the finger (past the
 *   touch slop, not a horizontal control), and never at the top or bottom edge, where the page
 *   rubber-bands instead.
 * - **Momentum** (after a touch release, opt-in): the page coasts, and no input arrives. Once a
 *   frame passes without a fresh read, the offset moves on one frame's travel at the speed of the
 *   latest reads, and holds there until the next read. It can't run further, and every fresh read
 *   restarts it, so errors never accumulate. (A first version followed UIScrollView's curve, speed
 *   × 0.998 per ms, from the finger's speed at release; on an iPhone it drifted 16.5 px from the
 *   reads on average.)
 *
 * The caller bounds and eases the result; `errors` reports how far each estimate was from the
 * next fresh read, in CSS pixels, to judge accuracy on a device.
 */
// Corrections move this share of the way to each fresh read: slow enough to ride out read jitter.
const CALIBRATION = 0.25;
// Below this speed, in CSS pixels per millisecond, momentum has visually stopped.
const RESTING_SPEED = 0.02;

export interface AssistOptions {
  touch: boolean;
  momentum: boolean;
}
export interface AssistErrors {
  /** Smoothed distance between the touch estimate and each fresh read, in CSS pixels. */
  touchError: number;
  momentumError: number;
  /** Samples answered from each estimate. */
  touchFrames: number;
  momentumFrames: number;
}

export function scrollAssist(options: AssistOptions, errors: AssistErrors, signal: AbortSignal) {
  let fingers = 0,
    fingerY = NaN;
  let mode: 'none' | 'touch' | 'momentum' = 'none',
    confirmed = false,
    // Touch: scroll offset = constant − finger y.
    constant = 0,
    // The last fresh read during this touch, for confirming the page follows the finger.
    probe: { y: number; f: number } | undefined,
    // Momentum: the latest fresh read and the read speed then.
    read: { t: number; y: number; speed: number } | undefined,
    lastEstimate = NaN;

  const passive = { passive: true, signal };
  const down = (event: TouchEvent) => {
    fingers = event.touches.length;
    probe = undefined;
    confirmed = false;
    mode = fingers === 1 && options.touch ? 'touch' : 'none';
    if (fingers === 1) fingerY = event.touches[0].clientY;
  };
  const up = (event: TouchEvent) => {
    fingers = event.touches.length;
    if (fingers) return;
    if (mode === 'touch' && confirmed && options.momentum) {
      mode = 'momentum';
      read = undefined;
      return;
    }
    mode = 'none';
  };
  window.addEventListener('touchstart', down, passive);
  window.addEventListener('touchend', up, passive);
  window.addEventListener('touchcancel', up, passive);
  window.addEventListener(
    'touchmove',
    (event) => {
      if (fingers !== 1 || !event.touches[0]) return;
      fingerY = event.touches[0].clientY;
    },
    passive,
  );

  const smooth = (previous: number, value: number) =>
    previous ? previous + (value - previous) * 0.1 : value;

  return {
    get mode() {
      return mode;
    },
    /**
     * The estimated scroll offset now, or NaN without an estimate. `fresh` marks a read that
     * changed since the last call.
     */
    estimate(y: number, fresh: boolean, now: number, maxY: number, speed: number, frame: number): number {
      // The page rubber-bands at its ends instead of following the finger or the curve.
      const edge = y <= 0.5 || y >= maxY - 0.5;
      if (mode === 'touch') {
        if (!options.touch || edge || !Number.isFinite(fingerY)) return (lastEstimate = NaN);
        if (fresh) {
          if (!confirmed) {
            if (probe) {
              const moved = y - probe.y,
                followed = probe.f - fingerY;
              const ratio = followed ? moved / followed : 0;
              if (Math.abs(moved) >= 2 && ratio > 0.75 && ratio < 1.33) {
                confirmed = true;
                constant = y + fingerY;
              }
            }
            probe = { y, f: fingerY };
          } else {
            const predicted = constant - fingerY;
            errors.touchError = smooth(errors.touchError, Math.abs(predicted - y));
            constant += (y + fingerY - constant) * CALIBRATION;
          }
        }
        if (!confirmed) return (lastEstimate = NaN);
        errors.touchFrames++;
        return (lastEstimate = constant - fingerY);
      }
      if (mode === 'momentum') {
        if (!options.momentum || edge || fingers) {
          mode = 'none';
          return (lastEstimate = NaN);
        }
        if (fresh || !read) {
          // How far the read-speed prediction was from this read, when only a frame or two passed.
          if (fresh && read && now - read.t <= frame * 2.5)
            errors.momentumError = smooth(
              errors.momentumError,
              Math.abs(read.y + read.speed * (now - read.t) - y),
            );
          read = { t: now, y, speed };
        }
        const since = now - read.t;
        if (!read.speed || Math.abs(read.speed) < RESTING_SPEED) {
          if (since > frame * 3) mode = 'none';
          return (lastEstimate = NaN);
        }
        // The read is current: nothing to fill. Sub-pixel recovery may still apply.
        if (since < frame * 0.75) return (lastEstimate = NaN);
        errors.momentumFrames++;
        return (lastEstimate = read.y + read.speed * frame);
      }
      return (lastEstimate = NaN);
    },
  };
}
