import { mixMaterial, type GlassMaterial } from './material';
import {
  animator,
  deform,
  liftMachine,
  reducedMotion,
  rubberBand,
  softLimit,
  Spring,
  switchLift,
  type LiftSpec,
} from './motion';

/** Anything with the lens handle's `update`. */
interface MaterialTarget {
  update(material: GlassMaterial): void;
}
export interface ThumbOptions {
  /** The thumb's lens, or a getter for one that attaches later. */
  lens?: MaterialTarget | (() => MaterialTarget | null | undefined);
  /** Material at rest and fully lifted; the thumb morphs between them as it lifts. */
  rest?: GlassMaterial;
  held?: GlassMaterial;
  /** Thumb scale when fully lifted. */
  grow?: { x: number; y: number };
  lift?: LiftSpec;
}

/** An opaque white thumb, as in Rida's switch at rest. */
export const thumbRest: GlassMaterial = {
  radius: 999, refraction: 0, bevel: 0, magnify: 1, magnifyY: 0, dispersion: 0, blur: 0,
  lift: 0, gain: 1, curve: 0, saturation: 1, tint: 1, tintColor: '#ffffff',
  specular: 0.2, specularWidth: 1.5, specularPower: 2, glint: 0.5, sheen: 0, rimLine: 0, innerShadow: 0,
};
/**
 * The lifted thumb from Rida's switch: 1.18 × 1.30 magnification, an 8 px inward pull in a thin
 * rim band, a 0.1 wash, side shade, and a glint along the top and bottom.
 */
export const thumbHeld: GlassMaterial = {
  radius: 999, refraction: -8, bevel: 4, curvature: 2, magnify: 1.18, magnifyY: 1.3, dispersion: 0.6, blur: 0,
  lift: 0.1, gain: 0.9, curve: 0, saturation: 1.05, tint: 0, tintColor: '#ffffff',
  lightAngle: 0, specular: 0.6, specularWidth: 2.5, specularPower: 1, glint: 1, sheen: 0.04, sheenDepth: 4,
  rimLine: 0.18, rimLineWidth: 0.8, innerShadow: 0.09, innerShadowWidth: 5,
};

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Lift, squash, and material for a glass thumb. `place` positions it; the thumb is scaled about
 * its centre, so its layout box stays put.
 */
function glassThumb(thumb: HTMLElement, options: ThumbOptions) {
  const rest = options.rest ?? thumbRest,
    held = options.held ?? thumbHeld,
    grow = options.grow ?? { x: 1.55, y: 1.45 };
  const lift = liftMachine(options.lift ?? switchLift),
    squash = deform();
  let x = 0,
    shownClear = -1;
  const lens = () => (typeof options.lens === 'function' ? options.lens() : options.lens);
  function paint() {
    const l = lift.value,
      clear = smoothstep(0.05, 0.6, l);
    // The deform shares a third of its stretch with the thumb, as in Rida's switch.
    const s = 1 + squash.shape * 0.3;
    const sx = (1 + (grow.x - 1) * l) * s,
      sy = (1 + (grow.y - 1) * l) / s;
    thumb.style.transform = `translateX(${x}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    thumb.style.setProperty('--lift', l.toFixed(3));
    const quantized = Math.round(clear * 200) / 200;
    if (quantized !== shownClear) {
      const target = lens();
      if (target) {
        target.update(mixMaterial(rest, held, quantized));
        shownClear = quantized;
      }
    }
  }
  return {
    lift,
    squash,
    set x(value: number) {
      squash.track(value);
      x = value;
    },
    get x() {
      return x;
    },
    paint,
    /** Re-apply the material, for example after the lens attaches. */
    refresh() {
      shownClear = -1;
      paint();
    },
  };
}

export function bindSwitch(
  button: HTMLButtonElement,
  thumb: HTMLElement,
  initial: boolean,
  change: (v: boolean) => void,
  options: ThumbOptions = {},
) {
  let checked = initial,
    shown = initial,
    pointer: number | null = null,
    startX = 0,
    from = 0,
    dragging = false,
    flipped = false,
    hasFlipped = false,
    ignoreClick = false,
    goal = 0;
  const events = new AbortController(),
    on = { signal: events.signal };
  const glass = glassThumb(thumb, options);
  const travel = () => Math.max(1, button.clientWidth - thumb.offsetWidth - 8);
  const drive = animator((dt) => {
    // Rida moves the switch thumb by exponential smoothing (τ 78 ms), not a spring.
    const k = reducedMotion() ? 1 : 1 - Math.exp(-dt / 0.078);
    glass.x = glass.x + (goal - glass.x) * k;
    const moving = Math.abs(goal - glass.x) > 0.05;
    if (!moving) glass.x = goal;
    const lifting = glass.lift.step(dt);
    const squashing = glass.squash.step(dt);
    glass.paint();
    return moving || lifting || squashing || pointer !== null;
  });
  function show(v: boolean) {
    shown = v;
    button.dataset.on = String(v);
  }
  function set(v: boolean, emit = false) {
    const changed = checked !== v;
    checked = v;
    show(v);
    button.setAttribute('aria-checked', String(v));
    goal = v ? travel() : 0;
    drive.wake();
    if (emit && changed) change(v);
  }
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(initial));
  show(initial);
  goal = initial ? travel() : 0;
  glass.x = goal;
  glass.squash.reset();
  glass.refresh();
  button.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      startX = e.clientX;
      from = glass.x;
      dragging = flipped = hasFlipped = false;
      ignoreClick = false;
      button.setPointerCapture(pointer);
      button.dataset.pressed = 'true';
      if (!reducedMotion()) glass.lift.press();
      drive.wake();
    },
    on,
  );
  button.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 3) dragging = true;
      if (!dragging) return;
      const span = travel(),
        raw = from + dx;
      goal = Math.max(0, Math.min(span, raw)) + softLimit(raw - Math.max(0, Math.min(span, raw)));
      // Flip after 18 px toward the other side, back after 13 px of return (hysteresis).
      const toward = (checked ? -1 : 1) * dx;
      if (!flipped && toward > (hasFlipped ? 13 : 18)) flipped = hasFlipped = true;
      else if (flipped && toward < 5) flipped = false;
      show(checked !== flipped);
      drive.wake();
    },
    on,
  );
  function finish(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    delete button.dataset.pressed;
    glass.lift.release();
    if (e.type === 'pointerup' && dragging) {
      ignoreClick = true;
      set(shown, true);
    } else set(checked);
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    button.addEventListener(name, finish, on);
  button.addEventListener(
    'click',
    (e) => {
      if (ignoreClick && e.detail) {
        ignoreClick = false;
        return;
      }
      set(!checked, true);
    },
    on,
  );
  button.addEventListener('contextmenu', (e) => pointer !== null && e.preventDefault(), on);
  const resize = new ResizeObserver(() => {
    goal = checked ? travel() : 0;
    glass.x = goal;
    glass.paint();
  });
  resize.observe(button);
  return {
    set,
    /** Call after attaching the lens later, so it receives the current material. */
    refresh: glass.refresh,
    dispose() {
      events.abort();
      resize.disconnect();
      drive.dispose();
    },
  };
}

export function bindSlider(
  input: HTMLInputElement,
  thumb: HTMLElement,
  change: (value: number) => void,
  options: ThumbOptions = {},
) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const glass = glassThumb(thumb, { grow: { x: 1.5, y: 1.5 }, ...options });
  // Keyboard and programmatic changes glide (Rida's follow spring); a held thumb tracks the finger.
  const follow = new Spring(0, { dampingRatio: 0.75, response: 0.3 });
  let pointer: number | null = null,
    over = 0;
  const position = () => {
    const min = Number(input.min || 0),
      max = Number(input.max || 100);
    const fraction = (input.valueAsNumber - min) / (max - min || 1);
    return fraction * Math.max(0, input.clientWidth - thumb.offsetWidth);
  };
  const drive = animator((dt) => {
    const target = position() + rubberBand(over, 6, 0.12);
    if (pointer !== null || reducedMotion()) follow.snap(target);
    else follow.to(target);
    const moving = follow.step(dt);
    glass.x = follow.value;
    const lifting = glass.lift.step(dt);
    const squashing = glass.squash.step(dt);
    glass.paint();
    return moving || lifting || squashing || pointer !== null;
  });
  input.addEventListener(
    'input',
    () => {
      drive.wake();
      change(input.valueAsNumber);
    },
    on,
  );
  input.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      if (!reducedMotion()) glass.lift.press();
      drive.wake();
    },
    on,
  );
  input.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      // Past either end the thumb follows a little way on a rubber band.
      const box = input.getBoundingClientRect(),
        half = thumb.offsetWidth / 2;
      const lo = box.left + half,
        hi = box.right - half;
      over = e.clientX < lo ? e.clientX - lo : e.clientX > hi ? e.clientX - hi : 0;
      drive.wake();
    },
    on,
  );
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    over = 0;
    glass.lift.release();
    drive.wake();
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    input.addEventListener(name, release, on);
  const resize = new ResizeObserver(() => {
    follow.snap(position());
    glass.x = follow.value;
    glass.paint();
  });
  resize.observe(input);
  follow.snap(position());
  glass.x = follow.value;
  glass.squash.reset();
  glass.refresh();
  return {
    set(value: number) {
      input.value = String(value);
      drive.wake();
    },
    refresh: glass.refresh,
    dispose() {
      resize.disconnect();
      events.abort();
      drive.dispose();
    },
  };
}
export function bindNavigation(
  button: HTMLButtonElement,
  panel: HTMLElement,
  onOpen?: (open: boolean) => void,
) {
  const events = new AbortController(),
    options = { signal: events.signal };
  let opened = false,
    held = false,
    timer = 0,
    pointer: number | null = null,
    startY = 0;
  const items = () => Array.from(panel.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'));
  function set(open: boolean, focus = false) {
    const changed = opened !== open;
    opened = open;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (focus) (open ? items()[0] : button)?.focus();
    if (changed) onOpen?.(open);
  }
  function cancel() {
    clearTimeout(timer);
    pointer = null;
    delete button.dataset.pressed;
  }
  button.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      startY = e.clientY;
      held = false;
      button.setPointerCapture(pointer);
      button.dataset.pressed = 'true';
      timer = window.setTimeout(() => {
        held = true;
        set(true);
      }, 320);
    },
    options,
  );
  button.addEventListener(
    'pointermove',
    (e) => {
      if (pointer === e.pointerId && Math.abs(e.clientY - startY) > 7) {
        held = true;
        set(true);
      }
    },
    options,
  );
  button.addEventListener(
    'pointerup',
    (e) => {
      if (pointer !== e.pointerId) return;
      cancel();
      if (held) {
        const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('button,a');
        if (hit && panel.contains(hit)) hit.click();
      }
    },
    options,
  );
  button.addEventListener(
    'pointercancel',
    () => {
      cancel();
      if (held) set(false);
      held = false;
    },
    options,
  );
  button.addEventListener(
    'click',
    (e) => {
      if (held && e.detail) {
        held = false;
        return;
      }
      set(!opened, e.detail === 0);
    },
    options,
  );
  panel.addEventListener(
    'click',
    (e) => {
      if ((e.target as Element).closest('a,button')) set(false);
    },
    options,
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (opened && !button.contains(e.target as Node) && !panel.contains(e.target as Node)) set(false);
    },
    options,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!opened) return;
      if (e.key === 'Escape') {
        set(false, true);
        return;
      }
      if (!panel.contains(document.activeElement) && button !== document.activeElement) return;
      const links = items(),
        index = links.indexOf(document.activeElement as HTMLElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        links[(index + (e.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus();
      }
    },
    options,
  );
  const progress = button.querySelector<HTMLElement>('.lg-progress');
  const track = () => {
    const root = document.scrollingElement;
    if (progress && root) {
      const extent = root.scrollHeight - root.clientHeight;
      progress.style.transform =
        'scaleX(' + (extent ? Math.max(0, Math.min(1, root.scrollTop / extent)) : 0) + ')';
    }
  };
  document.addEventListener('scroll', track, { passive: true, signal: events.signal });
  const resize = new ResizeObserver(track);
  resize.observe(document.documentElement);
  track();
  set(false);
  return {
    set,
    dispose() {
      cancel();
      resize.disconnect();
      events.abort();
    },
  };
}
