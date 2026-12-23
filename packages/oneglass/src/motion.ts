/**
 * Motion primitives for glass controls, after the spring model in Rida's demo: a spring is
 * described by its damping ratio and its response (the period of the undamped oscillation, in
 * seconds) and is integrated in closed form, so a retarget keeps its velocity and any frame
 * time gives the same path.
 */
export interface SpringSpec {
  dampingRatio: number;
  /** Seconds. */
  response: number;
  /** Stop at the target instead of overshooting it. */
  clamp?: boolean;
}

export class Spring {
  velocity = 0;
  target: number;
  constructor(
    public value: number,
    public spec: SpringSpec,
    /** Settled when both are below these. */
    private rest = { displacement: 1e-4, speed: 1e-3 },
  ) {
    this.target = value;
  }
  get active() {
    return (
      Math.abs(this.value - this.target) > this.rest.displacement || Math.abs(this.velocity) > this.rest.speed
    );
  }
  to(target: number, spec?: SpringSpec) {
    this.target = target;
    if (spec) this.spec = spec;
  }
  snap(value: number) {
    this.value = this.target = value;
    this.velocity = 0;
  }
  /** Advance by `dt` seconds. Returns whether the spring is still moving. */
  step(dt: number) {
    if (!this.active) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    const { dampingRatio: z, response, clamp } = this.spec;
    const w = (2 * Math.PI) / Math.max(response, 1e-3);
    const d = this.value - this.target,
      v = this.velocity;
    let nd: number, nv: number;
    if (z < 1) {
      const wd = w * Math.sqrt(1 - z * z),
        e = Math.exp(-z * w * dt);
      const b = (v + z * w * d) / wd,
        c = Math.cos(wd * dt),
        s = Math.sin(wd * dt);
      nd = e * (d * c + b * s);
      nv = e * ((b * wd - z * w * d) * c - (d * wd + z * w * b) * s);
    } else if (z === 1) {
      const e = Math.exp(-w * dt),
        b = v + w * d;
      nd = (d + b * dt) * e;
      nv = (b - w * (d + b * dt)) * e;
    } else {
      const root = Math.sqrt(z * z - 1);
      const r1 = -w * (z - root),
        r2 = -w * (z + root);
      const c2 = (v - r1 * d) / (r2 - r1),
        c1 = d - c2;
      const e1 = Math.exp(r1 * dt),
        e2 = Math.exp(r2 * dt);
      nd = c1 * e1 + c2 * e2;
      nv = c1 * r1 * e1 + c2 * r2 * e2;
    }
    if (clamp && d !== 0 && Math.sign(nd) !== Math.sign(d)) {
      nd = 0;
      nv = 0;
    }
    this.value = this.target + nd;
    this.velocity = nv;
    return this.active;
  }
}

/** A spring from 0 to 1 as a CSS easing, for animations the compositor runs. */
export interface SpringEasing {
  /** A `linear()` easing that follows the spring, overshoot included (or `fallback` without it). */
  easing: string;
  /** Milliseconds until the spring settles within `rest` of its target. */
  duration: number;
  /** Milliseconds until the spring first comes within `rest × 25` of its target: when it looks done. */
  visible: number;
}
const easings = new Map<string, SpringEasing>();
let linearEasing: boolean | undefined;
/** A spring's path from 0 to 1, sampled 240 times a second. */
function springPath(spec: SpringSpec, rest: number, velocity: number) {
  const spring = new Spring(0, spec, { displacement: rest, speed: rest * 10 });
  spring.to(1);
  spring.velocity = velocity;
  const dt = 1 / 240,
    path = [0];
  let visible = 0;
  while (spring.step(dt) && path.length < 240 * 3) {
    path.push(spring.value);
    if (!visible && Math.abs(1 - spring.value) < rest * 25) visible = path.length - 1;
  }
  path.push(1);
  return {
    path,
    duration: Math.round((path.length - 1) * dt * 1000),
    visible: Math.round((visible || path.length - 1) * dt * 1000),
  };
}
/**
 * Sample a spring's path from 0 to 1 into a CSS `linear()` easing, for a CSS transition or a Web
 * Animation of any property. Browsers without `linear()` get `fallback` over the same duration.
 * Safari runs animations with a `linear()` easing on the main thread: to move something, use
 * `springTransform`, which its compositor runs.
 */
export function springEasing(
  spec: SpringSpec,
  {
    rest = 0.002,
    fallback = 'cubic-bezier(0.25, 1, 0.5, 1)',
    velocity = 0,
  }: {
    rest?: number;
    fallback?: string;
    /** How fast it already moves toward the end, in whole distances a second (a flick's speed). */
    velocity?: number;
  } = {},
): SpringEasing {
  velocity = Math.round(velocity * 4) / 4;
  const key = `${spec.dampingRatio}/${spec.response}/${spec.clamp}/${rest}/${fallback}/${velocity}`;
  const known = easings.get(key);
  if (known) return known;
  linearEasing ??= typeof CSS !== 'undefined' && CSS.supports('transition-timing-function', 'linear(0, 1)');
  const { path, duration, visible } = springPath(spec, rest, velocity);
  // About 60 evenly timed points draw the curve within a fraction of a pixel.
  const stride = Math.max(1, Math.floor(path.length / 60)),
    points: string[] = [];
  for (let i = 0; i < path.length; i += stride) points.push(String(+path[i].toFixed(4)));
  if ((path.length - 1) % stride) points.push('1');
  const result = {
    easing: linearEasing ? `linear(${points.join(', ')})` : fallback,
    duration,
    visible,
  };
  easings.set(key, result);
  return result;
}

/** A spring between two transforms, as keyframes. */
export interface SpringTransform {
  /** For `element.animate`, with the default (linear) easing. */
  keyframes: Keyframe[];
  /** Milliseconds until the spring settles. */
  duration: number;
  /** Milliseconds until it first comes within 5% of the end: when it looks done. */
  visible: number;
}
/** Where a transform puts and sizes an element (its rotation and skew are ignored). */
function placeOf(transform: string) {
  const m = new DOMMatrixReadOnly(transform === 'none' ? '' : transform);
  return [m.e, m.f, m.a, m.d];
}
/**
 * A spring from one transform to another (moves and scales, such as `translateY(40px)`,
 * `scale(0.5)`, `none`, or a computed `matrix()`) for a Web Animation:
 *
 *     const { keyframes, duration } = springTransform(spring, 'scale(0.2)', 'none');
 *     element.animate(keyframes, duration);
 *
 * The spring is written out as keyframes, one per 60th of a second, with straight lines between
 * them. The compositor runs those in every browser, at the display's full rate and whatever the page
 * is doing. (Safari doesn't run a `linear()` easing there: with it, menus and sheets moved at the
 * page's 60 frames a second and waited for its long tasks.)
 */
export function springTransform(
  spec: SpringSpec,
  from: string,
  to: string,
  {
    velocity = 0,
  }: {
    /** How fast it already moves toward the end, in whole distances a second (a flick's speed). */
    velocity?: number;
  } = {},
): SpringTransform {
  const { path, duration, visible } = springPath(spec, 0.002, velocity);
  const a = placeOf(from),
    b = placeOf(to),
    last = path.length - 1,
    keyframes: Keyframe[] = [];
  for (let i = 0; ; i = Math.min(last, i + 4)) {
    const [x, y, sx, sy] = a.map((v, n) => v + (b[n] - v) * path[i]);
    keyframes.push({
      offset: i / last,
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`,
    });
    if (i === last) return { keyframes, duration, visible };
  }
}

/*
 * One animation frame for everything OneGlass moves: controls step first, then the glass draws,
 * once the DOM's observers have heard of the moves. With a callback each, whichever had asked first
 * ran first, and in most frames that was the glass: a dragged thumb's lens showed the page from
 * where the thumb had been a frame before, up to 15 px away.
 */
type FrameCallback = (now: number) => void;
const moving = new Set<FrameCallback>(),
  drawing = new Set<FrameCallback>();
let requested = 0;
function runAll(callbacks: Set<FrameCallback>, now: number) {
  const due = [...callbacks];
  callbacks.clear();
  for (const callback of due)
    try {
      callback(now);
    } catch (error) {
      // One control's failure mustn't stop the others, nor go unseen.
      setTimeout(() => {
        throw error;
      });
    }
}
function requestFrame() {
  requested ||= requestAnimationFrame((now) => {
    requested = 0;
    runAll(moving, now);
    // A microtask, so mutation observers, queued by the moves above, run before it.
    queueMicrotask(() => runAll(drawing, now));
  });
}
/** Run `draw` in the next frame, or in this one if it's still moving things: after every `animator`. */
export function afterMotion(draw: FrameCallback) {
  drawing.add(draw);
  requestFrame();
}

/** Drive a step function from animation frames while it reports activity. */
export function animator(step: (dt: number, now: number) => boolean) {
  let running = false,
    last = 0;
  const tick = (now: number) => {
    const dt = Math.min(Math.max((now - last) / 1000, 1 / 240), 1 / 30);
    last = now;
    running = step(dt, now);
    if (running) {
      moving.add(tick);
      requestFrame();
    }
  };
  return {
    wake() {
      if (running) return;
      running = true;
      last = performance.now();
      moving.add(tick);
      requestFrame();
    },
    get running() {
      return running;
    },
    dispose() {
      moving.delete(tick);
      running = false;
    },
  };
}

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface LiftSpec {
  rise: SpringSpec;
  fall: SpringSpec;
  /** A release before the lift reaches this waits for it, so a quick tap still shows the lens. */
  peakAt: number;
  /** Keep the lift for at least this long after a press, in milliseconds. */
  dwell: number;
  /**
   * A push at the start of the rise and of the fall, in seconds of the spring's own acceleration,
   * so the thumb answers in the first frame rather than easing off the mark.
   */
  kick?: { rise: number; fall: number };
  /**
   * The spring the glass clouds over on as the thumb comes down, apart from its size: it stays
   * clear while the thumb lands, then turns opaque. Left unset, clearing follows the size.
   */
  fade?: SpringSpec;
}
/** Rida's tab-bar lift: rise ζ1 r0.25, fall ζ1 r0.2 (clamped). */
export const tabLift: LiftSpec = {
  rise: { dampingRatio: 1, response: 0.25 },
  fall: { dampingRatio: 1, response: 0.2, clamp: true },
  peakAt: 0.99,
  dwell: 0,
};
/** Rida's switch lift: a bouncy rise (ζ0.5 r0.19), a clamped fall (ζ1 r0.35), and a 170 ms dwell. */
export const switchLift: LiftSpec = {
  rise: { dampingRatio: 0.5, response: 0.19 },
  fall: { dampingRatio: 1, response: 0.35, clamp: true },
  peakAt: 0.99,
  dwell: 170,
};

/**
 * The lift of a switch's or slider's thumb, with the numbers UiUi found in iOS's lens view (by way
 * of Moerat's Liquid Glass): a springy rise with a push at the start, held for at least 220 ms so a
 * tap still shows the lens, and a slow fall that dips just below rest as it lands.
 */
export const controlLift: LiftSpec = {
  rise: { dampingRatio: 0.625, response: 0.27 },
  fall: { dampingRatio: 0.7, response: 0.5 },
  peakAt: 0,
  dwell: 220,
  kick: { rise: 0.032, fall: 0.016 },
  fade: { dampingRatio: 1, response: 0.4 },
};
/** The lift of a larger lens (a segmented control's selection), from the same source: no bounce. */
export const selectionLift: LiftSpec = {
  rise: { dampingRatio: 1, response: 0.25 },
  fall: { dampingRatio: 1, response: 0.25 },
  peakAt: 0,
  dwell: 220,
  fade: { dampingRatio: 1, response: 0.4 },
};

/** Press-and-hold lift: resting, rising, peaked, waiting for the peak, falling. */
export function liftMachine(spec: LiftSpec) {
  const spring = new Spring(0, spec.rise),
    glass = spec.fade && new Spring(0, spec.rise);
  let phase: 'resting' | 'rising' | 'peaked' | 'waiting' | 'falling' = 'resting',
    pressedAt = 0;
  const push = (to: number, { response }: SpringSpec, seconds = 0, on = spring) => {
    on.velocity += (to - on.target) * ((2 * Math.PI) / response) ** 2 * seconds;
  };
  const fall = () => {
    phase = 'falling';
    push(0, spec.fall, spec.kick?.fall);
    spring.to(0, spec.fall);
    glass?.to(0, spec.fade);
  };
  return {
    get value() {
      return spring.value;
    },
    /** How clear the glass is, 0 to 1, where `value` (its size) may overshoot. */
    get clear() {
      return Math.max(0, Math.min(1, (glass ?? spring).value));
    },
    get phase() {
      return phase;
    },
    get active() {
      return phase === 'rising' || phase === 'waiting' || spring.active || !!glass?.active;
    },
    press() {
      pressedAt = performance.now();
      phase = 'rising';
      push(1, spec.rise, spec.kick?.rise);
      spring.to(1, spec.rise);
      if (!glass) return;
      push(1, spec.rise, spec.kick?.rise, glass);
      glass.to(1, spec.rise);
    },
    release() {
      if (phase === 'resting' || phase === 'falling') return;
      const early = spring.value < spec.peakAt || performance.now() - pressedAt < spec.dwell;
      if (early) phase = 'waiting';
      else fall();
    },
    snap(value: number) {
      spring.snap(value);
      glass?.snap(value);
      phase = value > 0 ? 'peaked' : 'resting';
    },
    step(dt: number) {
      spring.step(dt);
      glass?.step(dt);
      const peaked = spring.value >= spec.peakAt;
      if (phase === 'rising' && peaked) phase = 'peaked';
      else if (phase === 'waiting' && peaked && performance.now() - pressedAt >= spec.dwell) fall();
      else if (phase === 'falling' && !spring.active) phase = 'resting';
      return this.active;
    },
  };
}

export interface DeformSpec {
  /** Speed, in CSS pixels per second, that produces the full stretch. */
  fastAt: number;
  /** Stretch at full speed: scaleX = 1 + shape, scaleY = 1 / (1 + shape). */
  fastest: number;
  /** Extra squash on deceleration. */
  jolt: number;
  narrowest: number;
  widest: number;
  spring: SpringSpec;
  /** Time constant of the speed estimate, in seconds. */
  smoothing: number;
}
/** Rida's lens deform. */
export const lensDeform: DeformSpec = {
  fastAt: 1600,
  fastest: 0.275,
  jolt: 9.125,
  narrowest: -0.25,
  widest: 0.375,
  spring: { dampingRatio: 0.45, response: 0.28 },
  smoothing: 0.03,
};

/**
 * Velocity squash and stretch. Feed positions with `track`; read an area-preserving scale.
 * Moving fast stretches along the motion, and stopping kicks it briefly into a squash.
 */
export function deform(spec: DeformSpec = lensDeform) {
  let pace = 0,
    previousPace = 0,
    shape = 0,
    rate = 0,
    lastX = NaN,
    lastAt = 0,
    moved = 0;
  return {
    track(x: number, now = performance.now()) {
      if (Number.isFinite(lastX) && now > lastAt) moved += Math.abs(x - lastX);
      lastX = x;
      lastAt = now;
    },
    reset() {
      pace = previousPace = shape = rate = moved = 0;
      lastX = NaN;
    },
    get scale() {
      return { x: 1 + shape, y: 1 / (1 + shape) };
    },
    get shape() {
      return shape;
    },
    get active() {
      return Math.abs(shape) > 5e-4 || Math.abs(rate) > 5e-3 || pace > 5e-4 || moved > 0;
    },
    step(dt: number) {
      const speed = moved / dt / spec.fastAt;
      moved = 0;
      previousPace = pace;
      pace += (speed - pace) * (1 - Math.exp(-dt / spec.smoothing));
      const target = Math.min(1, pace) * spec.fastest;
      const w = (2 * Math.PI) / spec.spring.response;
      rate +=
        (w * w * (target - shape) - 2 * spec.spring.dampingRatio * w * rate) * dt +
        spec.jolt * Math.min(0, pace - previousPace);
      shape = Math.max(spec.narrowest, Math.min(spec.widest, shape + rate * dt));
      if (!this.active) shape = rate = pace = 0;
      return this.active;
    },
  };
}

/**
 * How a moving lens flexes, after UiUi's reading of iOS's (by way of Moerat's Liquid Glass): it
 * answers acceleration rather than speed. Picking up speed stretches it along the motion, slowing
 * down squashes it, and it drifts a little behind and ahead of its place as it does, all on a loose
 * spring, so a flick that stops short wobbles to rest. Larger lenses flex further and settle
 * sooner. Call `step` once a frame with where the lens is and how large.
 */
export function lensFlex() {
  const across = new Spring(1, { dampingRatio: 0.56, response: 0.444 }),
    down = new Spring(1, across.spec),
    drift = new Spring(0, across.spec, { displacement: 1e-2, speed: 1e-1 });
  let at = NaN,
    speed = 0,
    gain = 0;
  const soft = (x: number, lo: number, hi: number) => {
    const edge = Math.max(lo, Math.min(hi, x)),
      tail = (hi - lo) / 3;
    return tail > 0 ? edge + tail * Math.tanh((0.55 * (x - edge)) / tail) : edge;
  };
  return {
    /** Forget the motion so far: the next position is a start, not a jump. */
    reset() {
      at = NaN;
      speed = gain = 0;
      across.snap(1);
      down.snap(1);
      drift.snap(0);
    },
    get x() {
      return across.value;
    },
    get y() {
      return down.value;
    },
    /** How far the lens is from its place along the motion, in px. */
    get offset() {
      return drift.value;
    },
    get active() {
      return across.active || down.active || drift.active;
    },
    step(dt: number, x: number, width: number, height: number) {
      const drawn = x + drift.value;
      if (Number.isNaN(at)) at = drawn;
      // Smoothed as at 120 samples a second, whatever the frame rate.
      const share = 1 - 0.7 ** (dt * 120),
        next = at + share * (drawn - at),
        before = Math.abs(speed);
      speed += share * ((next - at) / dt - speed);
      gain += share * ((Math.abs(speed) - before) / dt - gain);
      at = next;
      if (Math.abs(speed) < 0.5 && Math.abs(gain) < 5) speed = gain = 0;
      const size = Math.max(0, Math.min(1, (Math.min(width, height) - 37) / 33)),
        room = 10 + 90 * size,
        low = 0.9 - 0.15 * size,
        high = 1.1 + 0.05 * size,
        push = gain / (2000 + 500 * size);
      const widest = Math.min(high, 1 + room / width),
        flattest = Math.max(low, 1 - room / height);
      const sx = soft(1 + push * (widest - 1), Math.max(low, 1 - room / width), widest),
        sy = soft(1 + push * (flattest - 1), flattest, Math.min(high, 1 + room / height));
      const spec = { dampingRatio: 0.56 + 0.34 * size, response: 0.444 + 0.056 * size };
      across.to(sx, spec);
      down.to(sy, spec);
      drift.to((((1 - sx) * width) / 2) * (speed < 0 ? -1 : 1), spec);
      // Every spring steps, whatever the others did.
      const moving = [across, down, drift].map((spring) => spring.step(dt));
      return moving.includes(true) || speed !== 0 || gain !== 0;
    },
  };
}

/**
 * Glass buttons a menu or action sheet has opened over (`anchorPopover`'s `cover`). They melt into the
 * panel and grow back out of it, so the panel doesn't show them under itself, and their motion
 * repaints nothing.
 */
export const covered = new Set<Element>();

/**
 * Rubber band: past an edge, travel `d` maps to a displacement that approaches `limit`.
 * `resistance` sets how quickly. Rida's tab bar uses limit 5, resistance 0.12.
 */
export function rubberBand(d: number, limit: number, resistance = 0.12) {
  const a = Math.abs(d);
  return Math.sign(d) * (1 - 1 / ((a * resistance) / limit + 1)) * limit;
}
/**
 * Whether an element allows a bounce past its edges on an axis. `overscroll-behavior: none` turns
 * off every bounce OneGlass draws there: a scroller's rubber band, and a control's or a dragged
 * element's stretch past its ends. `contain` keeps them (it only stops scroll chaining).
 */
export function bounces(element: Element | null | undefined, axis: 'x' | 'y') {
  if (!element) return true;
  const style = getComputedStyle(element);
  return (axis === 'x' ? style.overscrollBehaviorX : style.overscrollBehaviorY) !== 'none';
}
/** The switch's overshoot past either end: `reach · (1 − e^(−|d| / softness))`. */
export function softLimit(d: number, reach = 10.5, softness = 45) {
  return Math.sign(d) * reach * (1 - Math.exp(-Math.abs(d) / softness));
}

/**
 * Rida's refresh boost: WebKit lets a ProMotion display run above 60 Hz while a compositor
 * animation is active. A one-pixel, nearly transparent element with an infinite transform
 * animation keeps it there while a control animates. Reference-counted across callers.
 */
let boosts = 0,
  booster: HTMLElement | undefined;
export function refreshBoost() {
  let held = false;
  return {
    on() {
      if (held || typeof document === 'undefined') return;
      held = true;
      if (boosts++ === 0) {
        if (!document.getElementById('lg-boost-style')) {
          const style = document.createElement('style');
          style.id = 'lg-boost-style';
          style.textContent =
            '@keyframes lg-boost{to{transform:translateX(1px)}}' +
            '.lg-boost{position:fixed;left:0;top:0;width:1px;height:1px;opacity:.01;pointer-events:none;' +
            'will-change:transform;animation:lg-boost .5s linear infinite alternate}';
          document.head.append(style);
        }
        booster = Object.assign(document.createElement('div'), { className: 'lg-boost' });
        booster.setAttribute('aria-hidden', 'true');
        booster.setAttribute('data-glass-exclude', '');
        document.body.append(booster);
      }
    },
    off() {
      if (!held) return;
      held = false;
      if (--boosts === 0) {
        booster?.remove();
        booster = undefined;
      }
    },
  };
}

export interface DisplayBoostOptions {
  /** Milliseconds between the pacer's smooth scrolls. */
  periodMs?: number;
  /** Pixels each smooth scroll travels. */
  travel?: number;
  /** Keep boosting this long after the last finger lifts, for momentum scrolling. */
  releaseAfter?: number;
}
/**
 * Rida's touch display boost. On iOS, ProMotion keeps a Safari page at about 90 Hz or less
 * unless a compositor animation runs, and the main thread then sees only about 90 distinct
 * scroll offsets a second while the page itself scrolls at 120. Glass drawn from those
 * offsets visibly trails the page. From each touch until a second after the last finger
 * lifts (and while the page is still scrolling), this runs the refresh-boost mark plus a
 * hidden 2 px scroller that smooth-scrolls back and forth every 250 ms. That keeps the
 * display, and the page's scroll reads, at the full rate. iOS only (`GestureEvent`); a
 * no-op elsewhere. Returns a dispose function.
 */
export function touchDisplayBoost({
  periodMs = 250,
  travel = 200,
  releaseAfter = 1000,
}: DisplayBoostOptions = {}) {
  if (typeof window === 'undefined' || !('GestureEvent' in window)) return () => {};
  const pacer = document.createElement('div');
  pacer.setAttribute('aria-hidden', 'true');
  pacer.setAttribute('data-glass-exclude', '');
  pacer.style.cssText =
    'position:fixed;left:0;top:0;width:2px;height:2px;overflow:scroll;opacity:.01;' +
    'pointer-events:none;scrollbar-width:none;contain:strict;';
  const track = document.createElement('div');
  track.style.height = `${travel * 2}px`;
  pacer.append(track);
  document.body.append(pacer);
  const mark = refreshBoost();
  const events = new AbortController();
  let active = false,
    fingers = 0,
    frame = 0,
    release = 0,
    lastPace = -Infinity,
    lastScroll = -Infinity,
    forward = true;
  const pace = (time: number) => {
    if (time - lastPace >= periodMs) {
      lastPace = time;
      pacer.scrollTo({ top: forward ? travel : 0, behavior: 'smooth' });
      forward = !forward;
    }
    frame = requestAnimationFrame(pace);
  };
  const stop = () => {
    if (!active) return;
    // Momentum can outlast the release delay: hold on while the page still scrolls.
    if (fingers || performance.now() - lastScroll < 200) {
      release = window.setTimeout(stop, 200);
      return;
    }
    active = false;
    cancelAnimationFrame(frame);
    mark.off();
    lastPace = -Infinity;
  };
  const options = { capture: true, passive: true, signal: events.signal };
  window.addEventListener(
    'touchstart',
    (event) => {
      fingers = event.touches.length;
      clearTimeout(release);
      if (active) return;
      active = true;
      mark.on();
      frame = requestAnimationFrame(pace);
    },
    options,
  );
  const lift = (event: TouchEvent) => {
    fingers = event.touches.length;
    if (fingers || !active) return;
    clearTimeout(release);
    release = window.setTimeout(stop, releaseAfter);
  };
  window.addEventListener('touchend', lift, options);
  window.addEventListener('touchcancel', lift, options);
  // The page's own scrolling only: the pacer's scrolls must not hold the boost forever.
  window.addEventListener(
    'scroll',
    (event) => {
      if (event.target === document || event.target === document.scrollingElement)
        lastScroll = performance.now();
    },
    options,
  );
  return () => {
    events.abort();
    clearTimeout(release);
    fingers = 0;
    lastScroll = -Infinity;
    stop();
    pacer.remove();
  };
}

/**
 * Scroll keepalive, after Rida's note on iOS Safari: while the toolbars resize the viewport,
 * WebKit delivers the page's scroll offset to the main thread only about ten times a second.
 * A scroll-driven animation on a property the compositor can't run (a background color
 * between two transparent values) makes WebKit service the scroll timeline on the main thread
 * every frame, which keeps the offset fresh. It paints nothing.
 *
 * With no argument it follows the page; given an element scroller, it puts a keeper inside that
 * element on a named timeline of its own. Reference-counted per scroller; returns a release
 * function, which is a no-op where scroll timelines are unsupported.
 */
const keepers = new Map<HTMLElement | null, { count: number; keeper: HTMLElement; restore?: () => void }>();
let keeperIds = 0;
export function scrollKeepalive(scroller: HTMLElement | null = null) {
  if (
    typeof document === 'undefined' ||
    typeof CSS === 'undefined' ||
    !CSS.supports('animation-timeline', 'scroll(root)')
  )
    return () => {};
  let entry = keepers.get(scroller);
  if (entry) entry.count++;
  else {
    if (!document.getElementById('lg-keepalive-style')) {
      const style = document.createElement('style');
      style.id = 'lg-keepalive-style';
      style.textContent =
        '@keyframes lg-keepalive{from{background-color:rgb(0 0 0/0)}to{background-color:rgb(255 255 255/0)}}' +
        '.lg-keepalive{position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;' +
        'animation:lg-keepalive linear both;animation-timeline:scroll(root block)}';
      document.head.append(style);
    }
    const keeper = Object.assign(document.createElement('div'), { className: 'lg-keepalive' });
    keeper.setAttribute('aria-hidden', 'true');
    keeper.setAttribute('data-glass-exclude', '');
    let restore: (() => void) | undefined;
    if (scroller) {
      // A named timeline, found through the DOM tree, so the keeper needn't be laid out inside
      // the scroller's box: absolute positioning would otherwise escape an unpositioned scroller.
      const name = `--lg-keepalive-${++keeperIds}`;
      const previous = scroller.style.getPropertyValue('scroll-timeline');
      scroller.style.setProperty('scroll-timeline', `${name} block`);
      restore = () =>
        previous
          ? scroller.style.setProperty('scroll-timeline', previous)
          : scroller.style.removeProperty('scroll-timeline');
      keeper.style.position = 'absolute';
      keeper.style.setProperty('animation-timeline', name);
      scroller.append(keeper);
    } else document.body.append(keeper);
    entry = { count: 1, keeper, restore };
    keepers.set(scroller, entry);
  }
  const held = entry;
  let holding = true;
  return () => {
    if (!holding) return;
    holding = false;
    if (--held.count === 0) {
      held.keeper.remove();
      held.restore?.();
      keepers.delete(scroller);
    }
  };
}
