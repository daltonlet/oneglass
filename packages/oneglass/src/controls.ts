import { mixMaterial, type GlassMaterial } from './material';
import {
  animator,
  bounces,
  lensFlex,
  liftMachine,
  reducedMotion,
  rubberBand,
  Spring,
  controlLift,
  type LiftSpec,
  type SpringSpec,
} from './motion';

/** Anything with the lens handle's `update` (and, to follow a dark page, `scheme`). */
export interface MaterialTarget {
  update(material: GlassMaterial, options?: { transition?: boolean }): void;
  scheme?(): 'light' | 'dark';
}
export interface ThumbOptions {
  /** The thumb's lens, or a getter for one that attaches later. */
  lens?: MaterialTarget | (() => MaterialTarget | null | undefined);
  /** Material at rest and fully lifted; the thumb morphs between them as it lifts. */
  rest?: GlassMaterial;
  /** Defaults to `thumbHeld` for a switch and `sliderThumbHeld` for a slider. */
  held?: GlassMaterial;
  /** Thumb scale when fully lifted. Defaults to 37 × 24 → 58 × 38.3 for a switch and 57.4 × 37.2 for a slider. */
  grow?: { x: number; y: number };
  /** @default controlLift */
  lift?: LiftSpec;
}

/**
 * Keep a touch that moves a control sideways, wherever it drifts, as iOS's controls do. They have
 * `touch-action: pan-y`, so a finger that starts on one can still scroll the page; but Safari also took
 * the touch once a drag had drifted down far enough, and dropped the thumb halfway. The first few px
 * decide: along the control it has the touch to the end, up or down it's the browser's.
 */
export function holdSideways(control: HTMLElement, signal: AbortSignal) {
  let from: { x: number; y: number } | undefined,
    held = false;
  control.addEventListener(
    'touchstart',
    (e) => {
      const { clientX: x, clientY: y } = e.touches[0];
      from = e.touches.length === 1 ? { x, y } : undefined;
      held = false;
    },
    { signal, passive: true },
  );
  control.addEventListener(
    'touchmove',
    (e) => {
      if (!from) return;
      const x = Math.abs(e.touches[0].clientX - from.x),
        y = Math.abs(e.touches[0].clientY - from.y);
      if (!held && Math.max(x, y) >= 4) {
        if (x > y) held = true;
        else from = undefined;
      }
      if (held && e.cancelable) e.preventDefault();
    },
    { signal, passive: false },
  );
}

/** An opaque white thumb, as iOS's switch at rest. */
// prettier-ignore
export const thumbRest: GlassMaterial = {
  radius: 999, refraction: 0, bevel: 0, magnify: 1, magnifyY: 0, dispersion: 0, blur: 0,
  lift: 0, gain: 1, curve: 0, saturation: 1, tint: 1, tintColor: '#ffffff',
  specular: 0.2, specularWidth: 1.5, specularPower: 2, glint: 0.5, sheen: 0, rimLine: 0, innerShadow: 0,
};
/*
 * The lifted thumbs, fitted to iOS 27's (filmed in the Simulator; docs/apple-glass.md): clear glass
 * whose rim rolls what is under its edge inward, lit from above over a shaded shoulder, inside a
 * fine dark hairline.
 */
// prettier-ignore
const heldGlass = {
  radius: 999, dome: 1, curvature: 2.5, magnify: 1, magnifyY: 0, blur: 0,
  lift: 0, gain: 1, curve: 0, tintColor: '#ffffff',
  lightAngle: 0, specularWidth: 1.5, specularPower: 2, glint: 1, sheen: 0, rimLine: 0, innerShadow: 0,
  outline: 1, outlineEven: 0.85, smoothing: 0.5,
};
/** The switch's lifted thumb: it floats, so the track shows smaller through it, flaring out again at the rim. */
// prettier-ignore
export const thumbHeld: GlassMaterial = {
  ...heldGlass, refraction: -11.5, bevel: 7, elevation: 19.5, dispersion: 0.15,
  saturation: 1.1, tint: 0.08, shoulder: 0.13, specular: 0.55,
};
/** The slider's lifted thumb: the rail runs straight through it and flares at the rim. */
// prettier-ignore
export const sliderThumbHeld: GlassMaterial = {
  ...heldGlass, refraction: -11, bevel: 6.7, elevation: 0, dispersion: 0.3,
  saturation: 1.1, tint: 0.05, shoulder: 0.09, specular: 0.55,
};

/** Held glass on a dark page: a faint gray veil, and a rim that barely catches the light. */
export const darkHeld = (held: GlassMaterial, veil: number): GlassMaterial => ({
  ...held, tint: veil, specular: 0.14, outlineEven: 1, shoulder: (held.shoulder ?? 0) * 1.5,
});

/** The switch's thumb grows from 37 × 24 at rest to 58 × 38.3 while held (iOS 27). */
const SWITCH_GROWTH = { x: 58 / 37, y: 115 / 72 };
/** The slider's thumb grows from 37 × 24 to 57.4 × 37.2. */
const SLIDER_GROWTH = { x: 1.55, y: 1.55 };
const switchDark = darkHeld(thumbHeld, 0.1),
  sliderDark = darkHeld(sliderThumbHeld, 0.09);
/** A thumb's travel once it's let go or tapped across, and the track's color each way (UiUi's). */
const TRAVEL: SpringSpec = { dampingRatio: 1, response: 0.3 },
  COLOR_ON: SpringSpec = { dampingRatio: 1, response: 0.68 },
  COLOR_OFF: SpringSpec = { dampingRatio: 1, response: 0.4 };
/** How a thumb pulls past its ends: up to 12 px, as iOS's rubber band. */
const pull = (over: number) => rubberBand(over, 12, 0.55);

/** A length from computed style, unrounded (offsetWidth rounds to whole pixels). */
const px = (element: Element, property: 'width' | 'left') => parseFloat(getComputedStyle(element)[property]) || 0;

/** What a control can add to a thumb beyond `ThumbOptions`: sizes and looks that change. */
export interface ThumbInternals {
  /** The growth while held, for the thumb's size (a segmented control's grows by a set length). */
  growOf?: (width: number, height: number) => { x: number; y: number };
  /** The resting material for the lens's scheme (a segmented control's thumb is gray when dark). */
  restOf?: (dark: boolean) => GlassMaterial;
  /** The held material for the lens's scheme, when the caller gave no `held` of its own. */
  heldOf?: (dark: boolean) => GlassMaterial;
}

/**
 * Lift, flex and material for a glass thumb. Set `x` and call `step` once a frame; the thumb is
 * scaled about its center, so its layout box stays put. While its glass is clear it carries
 * `data-lifted`, so a control can raise it over its labels (which its lens then draws).
 */
export function glassThumb(thumb: HTMLElement, options: ThumbOptions & ThumbInternals) {
  const heldOf = options.heldOf ?? ((dark: boolean) => (dark ? switchDark : thumbHeld));
  const lift = liftMachine(options.lift ?? controlLift),
    flex = lensFlex();
  let x = 0,
    width = 0,
    height = 0,
    shownClear = -1,
    shownDark = false,
    shownLift = '',
    shownTransform = '',
    shownCorner = '',
    lifted = false;
  const lens = () => (typeof options.lens === 'function' ? options.lens() : options.lens);
  const growth = () => options.growOf?.(width, height) ?? options.grow ?? SWITCH_GROWTH;
  function paint() {
    const l = lift.value,
      clear = lift.clear,
      g = growth();
    const sx = (1 + (g.x - 1) * l) * flex.x,
      sy = (1 + (g.y - 1) * l) * flex.y;
    const transform = `translateX(${(x + flex.offset).toFixed(2)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    // Written only when it changes: a held thumb at rest leaves the page alone.
    if (transform !== shownTransform) thumb.style.transform = shownTransform = transform;
    // Stretched more one way than the other, its shadow keeps the lens's round ends.
    const round = Math.min(width * sx, height * sy) / 2,
      half = (n: number) => Math.round(n * 2) / 2;
    const corner = Math.abs(sx / sy - 1) < 0.02 ? '' : `${half(round / sx)}px / ${half(round / sy)}px`;
    if (corner !== shownCorner) thumb.style.setProperty('--lg-corner', (shownCorner = corner));
    const amount = clear.toFixed(3);
    if (amount !== shownLift) thumb.style.setProperty('--lift', (shownLift = amount));
    if (clear > 0.9 !== lifted) {
      lifted = clear > 0.9;
      thumb.toggleAttribute('data-lifted', lifted);
    }
    const quantized = Math.round(clear * 200) / 200;
    const target = lens();
    const dark = target?.scheme?.() === 'dark';
    if (target && (quantized !== shownClear || dark !== shownDark)) {
      // The lift spring already eases this; a material transition on top would lag it.
      const rest = options.restOf?.(dark) ?? options.rest ?? thumbRest;
      target.update(mixMaterial(rest, options.held ?? heldOf(dark), quantized), { transition: false });
      shownClear = quantized;
      shownDark = dark;
    }
  }
  return {
    lift,
    /** Advance the lift and the flex, and draw. Returns whether anything is still moving. */
    step(dt: number) {
      let moving = lift.step(dt);
      if (moving || lift.value > 0.001) {
        const g = lift.phase === 'falling' ? { x: 1, y: 1 } : growth();
        moving = flex.step(dt, x, width * g.x || 1, height * g.y || 1) || moving;
      } else flex.reset();
      paint();
      return moving;
    },
    /** Read the thumb's size again and put it at `at`, with no motion. */
    place(at: number) {
      width = thumb.offsetWidth;
      height = thumb.offsetHeight;
      x = at;
      flex.reset();
      paint();
    },
    /** The thumb's width changed (a selection between segments of different widths). */
    resize(to: number) {
      width = to;
    },
    get width() {
      return width;
    },
    set x(value: number) {
      x = value;
    },
    get x() {
      return x;
    },
    /** Re-apply the material, for example after the lens attaches. */
    refresh() {
      shownClear = -1;
      paint();
    },
  };
}

export interface SwitchOptions extends ThumbOptions {
  /**
   * A checkbox to keep in step, so the switch takes part in forms: its `checked` follows the
   * switch, and it fires `input` and `change` when the user toggles. Hide it (the `hidden`
   * attribute keeps it in form data). A getter is read at each change, for a field rendered later.
   */
  field?: HTMLInputElement | (() => HTMLInputElement | null | undefined);
}
export function bindSwitch(
  button: HTMLButtonElement,
  thumb: HTMLElement,
  initial: boolean,
  change: (v: boolean) => void,
  options: SwitchOptions = {},
) {
  const fieldOf = () => (typeof options.field === 'function' ? options.field() : options.field);
  {
    const field = fieldOf();
    if (field) field.checked = initial;
  }
  let checked = initial,
    shown = initial,
    pointer: number | null = null,
    startX = 0,
    from = 0,
    dragging = false,
    // Whether the thumb may stretch past the ends (not under `overscroll-behavior-x: none`).
    stretches = true,
    ignoreClick = false;
  const events = new AbortController(),
    on = { signal: events.signal };
  const glass = glassThumb(thumb, options);
  const position = new Spring(0, TRAVEL),
    color = new Spring(initial ? 1 : 0, COLOR_ON, { displacement: 1e-3, speed: 1e-2 });
  let shownColor = -1,
    span = 1;
  // The thumb's inset from the track's ends comes from CSS, unrounded.
  const measure = () =>
    (span = Math.max(1, px(button, 'width') - px(thumb, 'width') - px(thumb, 'left') * 2));
  const paintColor = () => {
    const value = Math.round(Math.max(0, Math.min(1, color.value)) * 1000) / 1000;
    if (value === shownColor) return;
    shownColor = value;
    button.style.setProperty('--lg-switch-mix', String(value));
  };
  const drive = animator((dt) => {
    if (reducedMotion()) {
      position.snap(position.target);
      color.snap(color.target);
    }
    const moving = position.step(dt);
    glass.x = position.value;
    const coloring = color.step(dt);
    paintColor();
    return glass.step(dt) || moving || coloring;
  });
  function show(v: boolean) {
    shown = v;
    button.dataset.on = String(v);
    if (color.target !== Number(v)) color.to(Number(v), v ? COLOR_ON : COLOR_OFF);
  }
  function set(v: boolean, emit = false) {
    const changed = checked !== v;
    checked = v;
    show(v);
    button.setAttribute('aria-checked', String(v));
    if (pointer === null) position.to(v ? span : 0, TRAVEL);
    drive.wake();
    const field = fieldOf();
    if (field && field.checked !== v) {
      field.checked = v;
      if (emit) {
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    if (emit && changed) change(v);
  }
  button.setAttribute('role', 'switch');
  button.setAttribute('aria-checked', String(initial));
  show(initial);
  color.snap(initial ? 1 : 0);
  paintColor();
  measure();
  position.snap(initial ? span : 0);
  glass.place(position.value);
  glass.refresh();
  holdSideways(button, events.signal);
  button.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || button.disabled) return;
      pointer = e.pointerId;
      startX = e.clientX;
      from = position.value;
      dragging = false;
      ignoreClick = false;
      stretches = bounces(button, 'x');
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
      const raw = from + dx,
        clamped = Math.max(0, Math.min(span, raw));
      // The thumb is under the finger from the first pixel, and pulls a little way past the ends.
      position.snap(clamped + (stretches && !reducedMotion() ? pull(raw - clamped) : 0));
      // A small slip is still a tap.
      if (Math.abs(dx) > 6) dragging = true;
      // The color, and the side it lands on, flip at half the travel.
      if (dragging) show(clamped > span / 2);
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
    if (pointer !== null) return;
    measure();
    position.snap(checked ? span : 0);
    glass.place(position.value);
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

/*
 * A slider after iOS's, with UiUi's numbers (by way of Moerat's Liquid Glass): the thumb is under
 * the finger, a press beside it brings it over on a spring, a flick carries on a tenth of a second's
 * worth, and pulled past an end it takes the rail along, stretched and thinned.
 */
const SEEK: SpringSpec = { dampingRatio: 0.8, response: 0.4 },
  GLIDE: SpringSpec = { dampingRatio: 1, response: 0.3 },
  FLICK = { seconds: 0.099, least: 10 },
  RAIL = { drift: 0.77, stretch: 0.73, thin: 4 / 6 };

/**
 * Drive a slider: `input` is a native range input, which keeps the value, the keyboard and
 * assistive technology; `thumb` its glass thumb. Both sit in the slider's box, whose pointer
 * presses this handles itself (see `oneglass/controls.css` for the markup). `change` is called
 * at most once a frame.
 */
export function bindSlider(
  input: HTMLInputElement,
  thumb: HTMLElement,
  change: (value: number) => void,
  options: ThumbOptions = {},
) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const glass = glassThumb(thumb, {
    grow: SLIDER_GROWTH,
    heldOf: (dark) => (dark ? sliderDark : sliderThumbHeld),
    ...options,
  });
  // The slider follows the pointer itself; until now (or without scripts) the browser's own did.
  const pointerEvents = input.style.pointerEvents;
  input.style.pointerEvents = 'none';
  const root = input.parentElement ?? input,
    rails = root.querySelectorAll<HTMLElement>('.lg-slider-track, .lg-slider-fill');
  const follow = new Spring(0, GLIDE, { displacement: 1e-2, speed: 1e-1 }),
    over = new Spring(0, GLIDE, { displacement: 1e-2, speed: 1e-1 });
  // How far the thumb travels, in px.
  let rail = 0,
    shownFill = '',
    shownRail = '';
  let grab:
    | {
        id: number;
        /** Where the finger went down, where it is, and where the thumb was then. */
        x: number;
        to: number;
        at: number;
        /** The thumb is under the finger, rather than on its way to it. */
        direct: boolean;
        /** Whether the thumb may pull past the ends (not under `overscroll-behavior-x: none`). */
        stretches: boolean;
        value: number;
        speed: number;
        movedAt: number;
      }
    | undefined;
  const range = () => {
    const min = Number(input.min || 0),
      max = Number(input.max || 100);
    return { min, size: max - min || 1 };
  };
  const rested = () => {
    const { min, size } = range();
    return ((input.valueAsNumber - min) / size) * rail;
  };
  /** Steps too small to see one by one: the thumb stays under the finger, and only the value steps. */
  const smooth = () => input.step === 'any' || (Number(input.step || 1) / range().size) * rail < 6;
  const setAt = (at: number) => {
    const { min, size } = range(),
      before = input.value;
    // The input rounds it to a step.
    input.value = String(min + (rail ? Math.max(0, Math.min(1, at / rail)) : 0) * size);
    if (input.value !== before) input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  function paint() {
    // The filled part of the rail ends under the thumb's center.
    const fill = `${(follow.value + glass.width / 2).toFixed(1)}px`;
    if (fill !== shownFill) root.style.setProperty('--lg-fill', (shownFill = fill));
    const p = over.value,
      by = Math.abs(p),
      length = rail + glass.width || 1;
    const transform =
      by < 0.01
        ? ''
        : `translateX(${(p * RAIL.drift).toFixed(2)}px) scale(${(1 + (by * RAIL.stretch) / length).toFixed(4)}, ${(1 - (by / 12) * RAIL.thin).toFixed(4)})`;
    if (transform !== shownRail) {
      shownRail = transform;
      for (const part of rails) {
        part.style.transformOrigin = transform && `${length / 2}px 50%`;
        part.style.transform = transform;
      }
    }
  }
  const drive = animator((dt) => {
    const reduced = reducedMotion();
    if (grab) {
      const raw = grab.at + grab.to - grab.x,
        clamped = Math.max(0, Math.min(rail, raw));
      setAt(clamped);
      const target = smooth() ? clamped : rested();
      if (Math.abs(follow.value - target) < 1) grab.direct = true;
      if (reduced || (grab.direct && smooth())) follow.snap(target);
      else follow.to(target, SEEK);
      over.snap(grab.stretches && !reduced ? pull(raw - clamped) : 0);
    } else {
      if (reduced) follow.snap(rested());
      else follow.to(rested(), follow.spec);
      over.to(0);
    }
    const moving = [follow.step(dt), over.step(dt)].includes(true);
    glass.x = follow.value + over.value * (RAIL.drift + RAIL.stretch / 2);
    paint();
    return glass.step(dt) || moving;
  });
  input.addEventListener(
    'input',
    () => {
      if (!grab) follow.spec = GLIDE;
      drive.wake();
      change(input.valueAsNumber);
    },
    on,
  );
  holdSideways(root, events.signal);
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || input.disabled || grab) return;
      const at = e.clientX - root.getBoundingClientRect().left - glass.width / 2;
      const onThumb = Math.abs(at - follow.value) <= Math.max(24, glass.width / 2);
      grab = {
        id: e.pointerId,
        x: e.clientX,
        to: e.clientX,
        // Taking the thumb by its edge doesn't move it; a press beside it does.
        at: onThumb ? follow.value : at,
        direct: onThumb,
        stretches: bounces(input, 'x') && bounces(root, 'x'),
        value: input.valueAsNumber,
        speed: 0,
        movedAt: performance.now(),
      };
      root.setPointerCapture(grab.id);
      // The browser would focus whatever is under the finger instead, and may start a selection.
      e.preventDefault();
      input.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      if (!reducedMotion()) glass.lift.press();
      drive.wake();
    },
    on,
  );
  root.addEventListener(
    'pointermove',
    (e) => {
      if (grab?.id !== e.pointerId) return;
      const now = performance.now(),
        seconds = (now - grab.movedAt) / 1000;
      if (seconds > 0.001) {
        grab.speed += 0.4 * ((e.clientX - grab.to) / seconds - grab.speed);
        grab.movedAt = now;
      }
      grab.to = e.clientX;
      drive.wake();
    },
    on,
  );
  const release = (e: PointerEvent) => {
    if (grab?.id !== e.pointerId) return;
    const { speed, movedAt, value, x, to, at, direct } = grab;
    const flick = speed * FLICK.seconds;
    grab = undefined;
    const moving = e.type === 'pointerup' && direct && performance.now() - movedAt < 50 && Math.abs(flick) >= FLICK.least;
    setAt(at + to - x + (moving && !reducedMotion() ? flick : 0));
    follow.spec = moving ? { dampingRatio: 1, response: 0.4 } : follow.spec === SEEK ? SEEK : GLIDE;
    if (input.valueAsNumber !== value) input.dispatchEvent(new Event('change', { bubbles: true }));
    glass.lift.release();
    drive.wake();
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    root.addEventListener(name, release, on);
  const place = () => {
    rail = Math.max(0, input.clientWidth - thumb.offsetWidth);
    follow.snap(rested());
    over.snap(0);
    glass.place(follow.value);
    paint();
  };
  const resize = new ResizeObserver(() => !grab && place());
  resize.observe(input);
  place();
  glass.refresh();
  return {
    set(value: number) {
      input.value = String(value);
      if (!grab) follow.spec = GLIDE;
      drive.wake();
    },
    refresh: glass.refresh,
    dispose() {
      input.style.pointerEvents = pointerEvents;
      resize.disconnect();
      events.abort();
      drive.dispose();
    },
  };
}
/** Options for `bindPress`. */
export interface PressOptions {
  /**
   * The lens that shows the pressed state: its material gets `pressed: true` while held, so
   * `regular` and `clear` brighten their veil. A getter is read at each press, for a lens that
   * attaches later. Without one, the press only grows, flexes and glows.
   */
  lens?: MaterialTarget | (() => MaterialTarget | null | undefined);
  /**
   * How many px the longer side grows while pressed.
   * @default 6 for a mouse; 16 for a finger, less on glass over 44 px tall
   */
  grow?: number | { mouse: number; touch: number };
  /**
   * Stretch toward a dragging finger and lean after it, springing back on release.
   * @default true
   */
  flex?: boolean;
}

/*
 * A press, after Glisse's glass buttons (iOS 26): a mouse press grows the longer side 6 px, a
 * finger 16 px and bounces back past rest on release. Springs as ζ/response (Glisse's
 * stiffness/damping for a mouse: 417.6/29.2 and 230/23.7; a finger's below).
 */
const PRESS_FEEL = {
  mouse: { grow: 6, press: { dampingRatio: 0.71, response: 0.31 }, release: { dampingRatio: 0.78, response: 0.41 } },
  touch: { grow: 16, press: { dampingRatio: 0.625, response: 0.262 }, release: { dampingRatio: 0.375, response: 0.4 } },
} satisfies Record<string, { grow: number; press: SpringSpec; release: SpringSpec }>;
/*
 * iOS sizes a finger's press to the glass (UiUi's reading of its flex interaction, by way of
 * Moerat's Liquid Glass): the numbers above up to 120 px long, and larger glass grows less,
 * answers a little slower and settles with less bounce.
 */
function touchFeel(width: number, height: number): (typeof PRESS_FEEL)['touch'] {
  const long = Math.max(width, height);
  if (long < 120) return PRESS_FEEL.touch;
  const share = (px: number) => Math.max(0, Math.min(1, (px - 44) / 116)),
    slow = share(long);
  return {
    grow: 16 - 12 * share(Math.min(width, height)),
    press: { dampingRatio: 0.625, response: 0.262 + 0.052 * slow },
    release: { dampingRatio: 0.375 + 0.225 * slow, response: 0.4 - 0.04 * slow },
  };
}
/** A key's press shows for at least this long, in ms: Enter has done its work before the key is up. */
const KEY_HELD = 120;

/**
 * Make any element answer a press as iOS 26 glass does: it grows under the pointer, stretches
 * toward a drag and leans after it, lights up where it's touched (`--lg-x`/`--lg-y` and
 * `data-pressed` for CSS; `oneglass/controls.css` draws the glow on `[data-glass-interactive]`),
 * and shows its lens's pressed material. Enter and Space press it from its middle. The scale and
 * lean are the element's CSS `scale` and `translate` properties; on an element `bindDrag` moves,
 * only `scale` is used. `overscroll-behavior: none` on it turns the stretch off; reduced motion
 * keeps the glow and material and drops the motion.
 *
 * `attachLens(el, material, { interactive: true })` and `<Glass interactive>` call this for you.
 */
export function bindPress(element: HTMLElement, options: PressOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  // Scale across and down, and the lean across and down.
  const springs = [1, 1, 0, 0].map((value) => new Spring(value, PRESS_FEEL.mouse.release));
  let feel: (typeof PRESS_FEEL)['mouse'] = PRESS_FEEL.mouse,
    kind: 'mouse' | 'touch' = 'mouse',
    pointer: { id: number; x: number; y: number; box: DOMRect } | null = null,
    key: { key: string; since: number; timer: number } | null = null,
    flexes = true,
    lensPressed = false;
  element.setAttribute('data-glass-interactive', '');
  const lens = () => (typeof options.lens === 'function' ? options.lens() : options.lens);
  const grow = () =>
    typeof options.grow === 'number' ? options.grow : (options.grow?.[kind] ?? feel.grow);
  const leans = () => !element.hasAttribute('data-glass-drag');
  function paint() {
    const [sx, sy, tx, ty] = springs.map((spring) => spring.value);
    const rest = Math.abs(sx - 1) < 1e-4 && Math.abs(sy - 1) < 1e-4;
    if (rest) element.style.removeProperty('scale');
    else element.style.scale = `${sx.toFixed(4)} ${sy.toFixed(4)}`;
    if (!leans()) return;
    if (Math.abs(tx) < 0.01 && Math.abs(ty) < 0.01) element.style.removeProperty('translate');
    else element.style.translate = `${tx.toFixed(2)}px ${ty.toFixed(2)}px`;
  }
  const drive = animator((dt) => {
    let moving = false;
    for (const spring of springs) moving = spring.step(dt) || moving;
    paint();
    return moving;
  });
  function target(next: number[], spec: SpringSpec) {
    if (reducedMotion()) next = [1, 1, 0, 0];
    springs.forEach((spring, i) => spring.to(next[i], spec));
    drive.wake();
  }
  function showPressed(pressed: boolean) {
    if (pressed) element.dataset.pressed = '';
    else delete element.dataset.pressed;
    if (pressed === lensPressed) return;
    lensPressed = pressed;
    lens()?.update({ pressed });
  }
  function glowAt(x: number, y: number, box: DOMRect) {
    element.style.setProperty('--lg-x', `${(((x - box.left) / (box.width || 1)) * 100).toFixed(1)}%`);
    element.style.setProperty('--lg-y', `${(((y - box.top) / (box.height || 1)) * 100).toFixed(1)}%`);
  }
  function track(e: PointerEvent) {
    if (!pointer) return;
    const { box } = pointer;
    glowAt(e.clientX, e.clientY, box);
    const width = box.width || 1,
      height = box.height || 1;
    const base = 1 + grow() / Math.max(width, height);
    const aspect = width / height;
    const dx = (e.clientX - pointer.x) / aspect,
      dy = e.clientY - pointer.y,
      length = Math.hypot(dx, dy);
    if (!length || !flexes) return target([base, base, 0, 0], feel.press);
    const nx = dx / length,
      ny = dy / length;
    const rubber = 1 - 1 / (1 + length / height / (5 * aspect));
    const stretch = 1 + (6 / height) * rubber * Math.abs(Math.abs(nx) - Math.abs(ny));
    const across = Math.abs(nx) > Math.abs(ny);
    target(
      [base * (across ? stretch : 1 / stretch), base * (across ? 1 / stretch : stretch), nx * 8 * rubber, ny * 8 * rubber],
      feel.press,
    );
  }
  const disabled = () => element.matches(':disabled, [aria-disabled="true"]');
  function release(e?: PointerEvent) {
    if (e && e.pointerId !== pointer?.id) return;
    if (!pointer) return;
    pointer = null;
    showPressed(false);
    target([1, 1, 0, 0], feel.release);
  }
  element.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || pointer || disabled()) return;
      endKey(true);
      const box = element.getBoundingClientRect();
      kind = e.pointerType === 'mouse' ? 'mouse' : 'touch';
      feel = kind === 'mouse' ? PRESS_FEEL.mouse : touchFeel(box.width, box.height);
      flexes = options.flex !== false && bounces(element, 'x') && bounces(element, 'y');
      pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, box };
      showPressed(true);
      track(e);
    },
    on,
  );
  window.addEventListener('pointermove', (e) => e.pointerId === pointer?.id && track(e), on);
  window.addEventListener('pointerup', release, on);
  window.addEventListener('pointercancel', release, on);
  // A link would be dragged by its address, which cancels the pointer: it's a button here.
  element.addEventListener(
    'dragstart',
    (e) => e.target === element && !element.hasAttribute('draggable') && e.preventDefault(),
    on,
  );
  function endKey(now = false) {
    if (!key) return;
    clearTimeout(key.timer);
    const lift = () => {
      key = null;
      if (pointer) return;
      showPressed(false);
      target([1, 1, 0, 0], PRESS_FEEL.mouse.release);
    };
    if (now) lift();
    else key.timer = window.setTimeout(lift, Math.max(0, KEY_HELD - (performance.now() - key.since)));
  }
  element.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat || key || pointer || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const at = (e.target as Element).closest<HTMLElement>('button, a[href], [role="button"], [tabindex]');
      // Space scrolls the page from a link; only Enter follows it.
      if (!at || !element.contains(at) || at.matches(':disabled, [aria-disabled="true"]') || (e.key === ' ' && at.tagName === 'A'))
        return;
      const box = element.getBoundingClientRect(),
        middle = at.getBoundingClientRect();
      glowAt(middle.left + middle.width / 2, middle.top + middle.height / 2, box);
      kind = 'mouse';
      feel = PRESS_FEEL.mouse;
      const grown = 1 + feel.grow / Math.max(box.width, box.height, 1);
      key = { key: e.key, since: performance.now(), timer: 0 };
      showPressed(true);
      target([grown, grown, 0, 0], feel.press);
    },
    on,
  );
  window.addEventListener('keyup', (e) => key && e.key === key.key && endKey(), on);
  element.addEventListener('focusout', () => endKey(), on);
  window.addEventListener(
    'blur',
    () => {
      release();
      endKey(true);
    },
    on,
  );
  return {
    /** Whether it's held now, by a pointer or a key. */
    get pressed() {
      return lensPressed;
    },
    dispose() {
      events.abort();
      drive.dispose();
      if (key) clearTimeout(key.timer);
      element.removeAttribute('data-glass-interactive');
      delete element.dataset.pressed;
      element.style.removeProperty('scale');
      if (leans()) element.style.removeProperty('translate');
      element.style.removeProperty('--lg-x');
      element.style.removeProperty('--lg-y');
    },
  };
}
export type GlassPress = ReturnType<typeof bindPress>;

/** Options for `bindDrag`. */
export interface DragOptions {
  /**
   * The box the element stays in: `'parent'` (its parent's padding box), another element, or
   * `null` for none. Past an edge it follows on a rubber band and springs back when released.
   * @default 'parent'
   */
  bounds?: 'parent' | HTMLElement | (() => HTMLElement | null | undefined) | null;
  /** Glide on with the release speed before settling. Off under reduced motion. @default true */
  momentum?: boolean;
  /** Arrow keys move a focused element 2 px, or 12 px with Shift. @default true */
  keyboard?: boolean;
  /**
   * Show the browser's focus outline when the element has keyboard focus. Off by default, since
   * glass usually carries its own shape; turn it on where keyboard users need to see what they're
   * moving. A pointer press never shows it.
   * @default false
   */
  focusRing?: boolean;
  /** Called with the offset whenever it changes. */
  onMove?: (x: number, y: number) => void;
  /** Called when a pointer takes hold of the element and when it lets go. */
  onHold?: (held: boolean) => void;
}

// A drag settles on a near-critical spring (Rida's follow spring, a little firmer), and a
// release glides on for about a fifth of a second at the finger's speed.
const SETTLE = { dampingRatio: 0.86, response: 0.36 },
  GLIDE_SECONDS = 0.2,
  // How far past an edge a held element can be pulled.
  STRETCH = 48;

/**
 * Let a pointer, a finger or the arrow keys move an element, such as a lens. It moves with the CSS
 * `translate` property, so its own `transform` is left alone, and the engine draws a lens in
 * motion in the same frame that moved it. Sets `touch-action: none` and `data-glass-drag`
 * (`idle` or `held`) on the element; `controls.css` gives it a grab cursor.
 */
export function bindDrag(element: HTMLElement, options: DragOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const { momentum = true, keyboard = true, focusRing = false } = options;
  const saved = {
    touchAction: element.style.touchAction,
    userSelect: element.style.userSelect,
    webkitUserSelect: element.style.webkitUserSelect,
  };
  element.style.touchAction = 'none';
  element.style.userSelect = element.style.webkitUserSelect = 'none';
  // No text callout on a long press (iOS).
  const callout = element.style.getPropertyValue('-webkit-touch-callout');
  element.style.setProperty('-webkit-touch-callout', 'none');
  // No focus outline unless asked for (an inline style, so it's undone exactly on dispose).
  const outline = element.style.outline;
  if (!focusRing) element.style.outline = 'none';
  // While a drag holds the pointer, nothing on the page can be selected (Safari still reads only the
  // prefixed property). A selection drag otherwise highlighted text and autoscrolled the page.
  const root = document.documentElement.style;
  let pageSelect: [string, string] | undefined;
  // Desktop Safari can still start a selection (and autoscroll the page, and the overflow boxes
  // that hold fixed glass) during a drag, so the events that begin one are cancelled too.
  const cancel = (e: Event) => e.preventDefault();
  const holdSelection = (on: boolean) => {
    if (on && !pageSelect) {
      pageSelect = [root.userSelect, root.webkitUserSelect];
      root.userSelect = root.webkitUserSelect = 'none';
      getSelection()?.removeAllRanges();
      document.addEventListener('selectstart', cancel, true);
      document.addEventListener('dragstart', cancel, true);
    } else if (!on && pageSelect) {
      [root.userSelect, root.webkitUserSelect] = pageSelect;
      pageSelect = undefined;
      document.removeEventListener('selectstart', cancel, true);
      document.removeEventListener('dragstart', cancel, true);
    }
  };
  // The compatibility mousedown that follows a press would start a selection where pointerdown's
  // cancel doesn't carry over.
  element.addEventListener(
    'mousedown',
    (e) => {
      if (e.button === 0 && !(e.target instanceof Element && e.target !== element && e.target.closest('a, button, input, select, textarea, label, [contenteditable]')))
        e.preventDefault();
    },
    on,
  );
  element.dataset.glassDrag = 'idle';
  const x = new Spring(0, SETTLE),
    y = new Spring(0, SETTLE);
  let pointer: number | null = null,
    grabX = 0,
    grabY = 0,
    // Where the pointer wants the element, before the rubber band.
    wantX = 0,
    wantY = 0,
    samples: { t: number; x: number; y: number }[] = [];
  const boundsElement = () => {
    const b = options.bounds === undefined ? 'parent' : options.bounds;
    if (b === null) return null;
    if (b === 'parent') return element.parentElement;
    return typeof b === 'function' ? (b() ?? null) : b;
  };
  /** The offsets that keep the element inside its bounds, per axis. */
  function range() {
    const box = boundsElement();
    if (!box) return null;
    const r = element.getBoundingClientRect(),
      b = box.getBoundingClientRect();
    // The element's box without its current offset.
    const left = r.left - x.value,
      top = r.top - y.value;
    const innerLeft = b.left + box.clientLeft,
      innerTop = b.top + box.clientTop;
    const lo = { x: innerLeft - left, y: innerTop - top };
    const hi = { x: innerLeft + box.clientWidth - (left + r.width), y: innerTop + box.clientHeight - (top + r.height) };
    return { x: [lo.x, Math.max(lo.x, hi.x)] as const, y: [lo.y, Math.max(lo.y, hi.y)] as const };
  }
  const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));
  // Past an edge the element follows on a rubber band, unless it has `overscroll-behavior: none`
  // on that axis (read when a drag starts).
  let stretch = { x: true, y: true };
  const band = (v: number, [lo, hi]: readonly [number, number], axis: 'x' | 'y') =>
    !stretch[axis]
      ? clamp(v, [lo, hi])
      : v < lo
        ? lo + rubberBand(v - lo, STRETCH, 0.55)
        : v > hi
          ? hi + rubberBand(v - hi, STRETCH, 0.55)
          : v;
  let shown = { x: NaN, y: NaN };
  function paint() {
    const px = Math.round(x.value * 100) / 100,
      py = Math.round(y.value * 100) / 100;
    if (px === shown.x && py === shown.y) return;
    shown = { x: px, y: py };
    element.style.translate = px || py ? `${px}px ${py}px` : '';
    options.onMove?.(px, py);
  }
  const drive = animator((dt) => {
    if (pointer !== null) {
      const limits = range();
      x.snap(limits ? band(wantX, limits.x, 'x') : wantX);
      y.snap(limits ? band(wantY, limits.y, 'y') : wantY);
      paint();
      return true;
    }
    const movingX = x.step(dt),
      movingY = y.step(dt);
    paint();
    return movingX || movingY;
  });
  /** Settle inside the bounds, gliding on from `vx`, `vy` (px/s) when momentum allows. */
  function settle(vx = 0, vy = 0) {
    const still = reducedMotion() || !momentum;
    const limits = range();
    const glideX = still ? 0 : vx * GLIDE_SECONDS,
      glideY = still ? 0 : vy * GLIDE_SECONDS;
    const tx = limits ? clamp(x.value + glideX, limits.x) : x.value + glideX,
      ty = limits ? clamp(y.value + glideY, limits.y) : y.value + glideY;
    if (reducedMotion()) {
      x.snap(tx);
      y.snap(ty);
    } else {
      x.velocity = still ? 0 : vx;
      y.velocity = still ? 0 : vy;
      x.to(tx);
      y.to(ty);
    }
    drive.wake();
  }
  element.addEventListener(
    'pointerdown',
    (e) => {
      if (pointer !== null || !e.isPrimary || e.button !== 0) return;
      // Leave presses on controls inside the element to them.
      if (
        e.target instanceof Element &&
        e.target !== element &&
        e.target.closest('a, button, input, select, textarea, label, [contenteditable]')
      )
        return;
      pointer = e.pointerId;
      // A mouse press would start a text selection; take focus directly instead.
      if (e.pointerType === 'mouse') {
        e.preventDefault();
        // Focus from a press isn't keyboard focus: no outline either way.
        if (element.tabIndex >= 0) element.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      }
      holdSelection(true);
      element.setPointerCapture(pointer);
      grabX = e.clientX - x.value;
      grabY = e.clientY - y.value;
      wantX = x.value;
      wantY = y.value;
      samples = [{ t: e.timeStamp, x: e.clientX, y: e.clientY }];
      stretch = { x: bounces(element, 'x'), y: bounces(element, 'y') };
      element.dataset.glassDrag = 'held';
      options.onHold?.(true);
      drive.wake();
    },
    on,
  );
  element.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      // Coalesced events give every sample a fast pointer made since the last frame.
      for (const p of e.getCoalescedEvents?.() ?? [e]) samples.push({ t: p.timeStamp, x: p.clientX, y: p.clientY });
      while (samples.length > 2 && samples[samples.length - 1].t - samples[0].t > 100) samples.shift();
      wantX = e.clientX - grabX;
      wantY = e.clientY - grabY;
      drive.wake();
    },
    on,
  );
  // `touch-action: none` alone isn't enough in Safari: set at runtime, it doesn't reach children
  // that were already styled, so a drag that starts on a label inside the element scrolled the
  // page too. Canceling the touch's moves while a drag holds it stops that.
  element.addEventListener(
    'touchmove',
    (e) => {
      if (pointer !== null && e.cancelable) e.preventDefault();
    },
    { ...on, passive: false },
  );
  const release = (e: PointerEvent) => {
    if (pointer !== e.pointerId) return;
    pointer = null;
    holdSelection(false);
    element.dataset.glassDrag = 'idle';
    options.onHold?.(false);
    // The release speed over the last 100 ms of movement, zero if the pointer had come to rest.
    const first = samples[0],
      last = samples[samples.length - 1];
    const span = (last.t - first.t) / 1000,
      fresh = e.timeStamp - last.t < 60;
    const vx = span > 0.008 && fresh ? (last.x - first.x) / span : 0,
      vy = span > 0.008 && fresh ? (last.y - first.y) / span : 0;
    settle(vx, vy);
  };
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    element.addEventListener(name, release, on);
  if (keyboard)
    element.addEventListener(
      'keydown',
      (e) => {
        if (e.target !== element) return;
        const step = e.shiftKey ? 12 : 2;
        const delta = (
          { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<
            string,
            [number, number]
          >
        )[e.key];
        if (!delta) return;
        e.preventDefault();
        const limits = range();
        x.snap(limits ? clamp(x.value + delta[0], limits.x) : x.value + delta[0]);
        y.snap(limits ? clamp(y.value + delta[1], limits.y) : y.value + delta[1]);
        paint();
      },
      on,
    );
  // When the bounds or the element change size, bring the element back inside them.
  const resize = new ResizeObserver(() => pointer === null && settle());
  const box = boundsElement();
  if (box) resize.observe(box);
  resize.observe(element);
  return {
    /** The current offset. */
    get x() {
      return x.value;
    },
    get y() {
      return y.value;
    },
    get held() {
      return pointer !== null;
    },
    /** Move to an offset, kept inside the bounds; `animate` springs there. */
    set(nextX: number, nextY: number, animate = false) {
      const limits = range();
      const tx = limits ? clamp(nextX, limits.x) : nextX,
        ty = limits ? clamp(nextY, limits.y) : nextY;
      if (animate && !reducedMotion()) {
        x.to(tx);
        y.to(ty);
        drive.wake();
      } else {
        x.snap(tx);
        y.snap(ty);
        paint();
      }
    },
    dispose() {
      events.abort();
      resize.disconnect();
      drive.dispose();
      holdSelection(false);
      element.style.touchAction = saved.touchAction;
      element.style.userSelect = saved.userSelect;
      element.style.webkitUserSelect = saved.webkitUserSelect;
      element.style.setProperty('-webkit-touch-callout', callout);
      element.style.outline = outline;
      delete element.dataset.glassDrag;
    },
  };
}
export type GlassDrag = ReturnType<typeof bindDrag>;
