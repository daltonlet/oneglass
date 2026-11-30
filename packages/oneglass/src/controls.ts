import { mixMaterial, type GlassMaterial } from './material';
import {
  animator,
  bounces,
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
  update(material: GlassMaterial, options?: { transition?: boolean }): void;
}
export interface ThumbOptions {
  /** The thumb's lens, or a getter for one that attaches later. */
  lens?: MaterialTarget | (() => MaterialTarget | null | undefined);
  /** Material at rest and fully lifted; the thumb morphs between them as it lifts. */
  rest?: GlassMaterial;
  held?: GlassMaterial;
  /** Thumb scale when fully lifted. Defaults to Rida's 37 × 24 → 59 × 39.3. */
  grow?: { x: number; y: number };
  lift?: LiftSpec;
}

/** An opaque white thumb, as in Rida's switch at rest. */
// prettier-ignore
export const thumbRest: GlassMaterial = {
  radius: 999, refraction: 0, bevel: 0, magnify: 1, magnifyY: 0, dispersion: 0, blur: 0,
  lift: 0, gain: 1, curve: 0, saturation: 1, tint: 1, tintColor: '#ffffff',
  specular: 0.2, specularWidth: 1.5, specularPower: 2, glint: 0.5, sheen: 0, rimLine: 0, innerShadow: 0,
};
/**
 * The lifted thumb from Rida's switch: 1.18 × 1.30 magnification, an 8 px inward pull in a thin
 * rim band, a 0.1 wash, side shade, and a glint along the top and bottom.
 */
// prettier-ignore
export const thumbHeld: GlassMaterial = {
  radius: 999, refraction: -8, bevel: 4, curvature: 2, magnify: 1.18, magnifyY: 1.3, dispersion: 0.6, blur: 0,
  lift: 0.1, gain: 0.9, curve: 0, saturation: 1.05, tint: 0, tintColor: '#ffffff',
  lightAngle: 0, specular: 0.6, specularWidth: 2.5, specularPower: 1, glint: 1, sheen: 0.04, sheenDepth: 4,
  rimLine: 0.18, rimLineWidth: 0.8, innerShadow: 0.09, innerShadowWidth: 5,
};

/** Rida's switch thumb grows from 37 × 24 at rest to 59 × 39.3 while held. */
const HELD_GROWTH = { x: 59 / 37, y: 39.3 / 24 };

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Lift, squash, and material for a glass thumb. `place` positions it; the thumb is scaled about
 * its center, so its layout box stays put.
 */
function glassThumb(thumb: HTMLElement, options: ThumbOptions) {
  const rest = options.rest ?? thumbRest,
    held = options.held ?? thumbHeld,
    grow = options.grow ?? HELD_GROWTH;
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
        // The lift spring already eases this; a material transition on top would lag it.
        target.update(mixMaterial(rest, held, quantized), { transition: false });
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
    flipped = false,
    hasFlipped = false,
    // Whether the thumb may stretch past the ends (not under `overscroll-behavior-x: none`).
    stretches = true,
    ignoreClick = false,
    goal = 0;
  const events = new AbortController(),
    on = { signal: events.signal };
  const glass = glassThumb(thumb, options);
  // The thumb's inset from the track's ends comes from CSS (2 px in Rida's switch).
  const travel = () => Math.max(1, button.clientWidth - thumb.offsetWidth - thumb.offsetLeft * 2);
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
      if (Math.abs(dx) > 3) dragging = true;
      if (!dragging) return;
      const span = travel(),
        raw = from + dx;
      const clamped = Math.max(0, Math.min(span, raw));
      goal = clamped + (stretches ? softLimit(raw - clamped) : 0);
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
  const glass = glassThumb(thumb, options);
  // The filled part of the track ends under the thumb's center.
  const root = input.parentElement;
  const fill = () => root?.style.setProperty('--lg-fill', `${(follow.value + thumb.offsetWidth / 2).toFixed(1)}px`);
  // Keyboard and programmatic changes glide (Rida's follow spring); a held thumb tracks the finger.
  const follow = new Spring(0, { dampingRatio: 0.75, response: 0.3 });
  let pointer: number | null = null,
    over = 0,
    // Whether the thumb may stretch past the ends (not under `overscroll-behavior-x: none`).
    stretches = true;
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
    fill();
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
      stretches = bounces(input, 'x') && bounces(root, 'x');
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
      over = !stretches ? 0 : e.clientX < lo ? e.clientX - lo : e.clientX > hi ? e.clientX - hi : 0;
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
    fill();
    glass.paint();
  });
  resize.observe(input);
  follow.snap(position());
  glass.x = follow.value;
  fill();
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
/** Options for `bindMenu`. */
export interface MenuOptions {
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Called with the item a press-and-drag or a click picked, before its own click runs. */
  onSelect?: (item: HTMLElement) => void;
}

// Rida's contents menu: a panel that grows from the button over ζ0.75 r0.35 and shrinks back over
// ζ0.8 r0.49. The CSS transitions in controls.css approximate those springs.
const OPEN_MS = 420,
  CLOSE_MS = 300,
  // Opening starts from a square this size centered on the button.
  SEED = 18,
  // Panel distance from the button and from the viewport edges.
  GAP = 8,
  VIEWPORT_INSET = 16;

/**
 * A button that opens a panel of links or actions, after the iOS 26 contents menu. The panel is
 * shown in the browser's top layer (the `popover` attribute) so no container can clip it, placed
 * beside the button, and grown from the button's center.
 *
 * Input: a click toggles it; press and hold (or press and drag) opens it, and releasing over an
 * item picks it. Arrow keys move between items, Home and End jump, Escape closes and returns
 * focus to the button, and a press outside closes it.
 *
 * Markup: a `button` and a panel element (any element; it gets `popover="manual"`) whose
 * `a[href]` and `button` descendants are the items. See `GlassMenu` for the React version.
 */
export function bindMenu(button: HTMLButtonElement, panel: HTMLElement, options: MenuOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  let opened = false,
    held = false,
    timer = 0,
    hideTimer = 0,
    pointer: number | null = null,
    startX = 0,
    startY = 0;
  const popover = typeof panel.showPopover === 'function';
  if (popover) panel.setAttribute('popover', 'manual');
  button.setAttribute('aria-expanded', 'false');
  if (panel.id) button.setAttribute('aria-controls', panel.id);
  // Items: links and buttons, less disabled ones (`disabled`, or `aria-disabled="true"` on a link).
  const ITEM = 'a[href]:not([aria-disabled="true"]),button:not([disabled]):not([aria-disabled="true"])';
  const items = () => Array.from(panel.querySelectorAll<HTMLElement>(ITEM));

  /** Place the panel beside the button, inside the viewport, and aim its growth at the button. */
  function place() {
    const b = button.getBoundingClientRect(),
      width = panel.offsetWidth,
      height = panel.offsetHeight;
    const vw = document.documentElement.clientWidth,
      vh = window.innerHeight;
    // Align the edge nearer the middle of the screen with the button's, so the panel opens inward.
    let left = b.left + b.width / 2 < vw / 2 ? b.left : b.right - width;
    left = Math.max(VIEWPORT_INSET, Math.min(vw - VIEWPORT_INSET - width, left));
    const below = b.bottom + GAP + height <= vh - VIEWPORT_INSET || b.top - GAP - height < VIEWPORT_INSET;
    const top = below ? b.bottom + GAP : b.top - GAP - height;
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(Math.max(VIEWPORT_INSET, top))}px`;
    // The seed square, as clip-path insets from each side of the panel.
    const cx = b.left + b.width / 2 - left,
      cy = b.top + b.height / 2 - top;
    const clamp = (v: number, max: number) => Math.max(0, Math.min(max, v));
    panel.style.setProperty('--lg-seed-top', `${clamp(cy - SEED / 2, height)}px`);
    panel.style.setProperty('--lg-seed-right', `${clamp(width - cx - SEED / 2, width)}px`);
    panel.style.setProperty('--lg-seed-bottom', `${clamp(height - cy - SEED / 2, height)}px`);
    panel.style.setProperty('--lg-seed-left', `${clamp(cx - SEED / 2, width)}px`);
    panel.style.setProperty('--lg-origin', `${clamp(cx, width)}px ${clamp(cy, height)}px`);
    panel.dataset.side = below ? 'below' : 'above';
  }
  function set(open: boolean, focus = false) {
    if (opened === open) {
      if (focus) (open ? items()[0] : button)?.focus();
      return;
    }
    opened = open;
    clearTimeout(hideTimer);
    button.setAttribute('aria-expanded', String(open));
    if (open) {
      panel.hidden = false;
      if (popover && !panel.matches(':popover-open')) panel.showPopover();
      panel.dataset.state = 'closed';
      place();
      // Start from the seed, then grow on the next frame so the transition runs.
      void panel.offsetWidth;
      requestAnimationFrame(() => {
        if (opened) panel.dataset.state = 'open';
      });
    } else {
      panel.dataset.state = 'closed';
      for (const item of items()) delete item.dataset.active;
      hideTimer = window.setTimeout(
        () => {
          if (opened) return;
          if (popover && panel.matches(':popover-open')) panel.hidePopover();
          panel.hidden = true;
        },
        reducedMotion() ? 0 : CLOSE_MS,
      );
    }
    if (focus) (open ? items()[0] : button)?.focus();
    options.onOpenChange?.(open);
  }
  function cancel() {
    clearTimeout(timer);
    pointer = null;
    delete button.dataset.pressed;
  }
  /** The item under a point, if it is in this panel. */
  const itemAt = (x: number, y: number) => {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>(ITEM);
    return hit && panel.contains(hit) ? hit : null;
  };
  /**
   * One highlight, as in iOS: the item under the pointer, or the focused one. Separate `:hover` and
   * focus highlights showed two items at once after a keyboard open, and cross-faded between rows
   * as the pointer moved, which read as flicker.
   */
  const highlight = (item: HTMLElement | null) => {
    for (const each of items()) {
      if (each === item) each.dataset.active = 'true';
      else delete each.dataset.active;
    }
  };
  panel.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      const item = itemAt(e.clientX, e.clientY);
      // Over a separator or a disabled item, nothing is highlighted.
      if (!item) return highlight(null);
      if ('active' in item.dataset) return;
      highlight(item);
      // Keyboard navigation carries on from the highlighted item.
      if (panel.contains(document.activeElement)) item.focus({ preventScroll: true });
    },
    on,
  );
  panel.addEventListener('pointerleave', () => highlight(null), on);
  panel.addEventListener(
    'focusin',
    (e) => {
      const item = (e.target as Element).closest?.<HTMLElement>(ITEM);
      if (item && panel.contains(item)) highlight(item);
    },
    on,
  );

  button.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      held = false;
      button.setPointerCapture(pointer);
      button.dataset.pressed = 'true';
      // Rida opens on a 0.16 s hold.
      timer = window.setTimeout(() => {
        held = true;
        set(true);
      }, 160);
    },
    on,
  );
  button.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      if (!held && Math.hypot(e.clientX - startX, e.clientY - startY) > 7) {
        held = true;
        set(true);
      }
      if (!held) return;
      // While dragging, highlight the item under the finger.
      highlight(itemAt(e.clientX, e.clientY));
    },
    on,
  );
  button.addEventListener(
    'pointerup',
    (e) => {
      if (pointer !== e.pointerId) return;
      cancel();
      if (!held) return;
      const hit = itemAt(e.clientX, e.clientY);
      if (hit) {
        options.onSelect?.(hit);
        hit.click();
      }
    },
    on,
  );
  button.addEventListener(
    'pointercancel',
    () => {
      cancel();
      if (held) set(false);
      held = false;
    },
    on,
  );
  button.addEventListener(
    'click',
    (e) => {
      // A press that opened the menu by holding has already done its work.
      if (held && e.detail) {
        held = false;
        return;
      }
      set(!opened, e.detail === 0);
    },
    on,
  );
  panel.addEventListener(
    'click',
    (e) => {
      const item = (e.target as Element).closest<HTMLElement>('a,button');
      if (!item) return;
      if (e.isTrusted) options.onSelect?.(item);
      set(false);
    },
    on,
  );
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (opened && !button.contains(e.target as Node) && !panel.contains(e.target as Node)) set(false);
    },
    on,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!opened) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        set(false, true);
        return;
      }
      if (!panel.contains(document.activeElement) && button !== document.activeElement) return;
      const list = items(),
        index = list.indexOf(document.activeElement as HTMLElement);
      const next =
        e.key === 'ArrowDown'
          ? (index + 1) % list.length
          : e.key === 'ArrowUp'
            ? (index - 1 + list.length) % list.length
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? list.length - 1
                : -1;
      if (next < 0) return;
      e.preventDefault();
      list[next]?.focus();
    },
    on,
  );
  // Keep the panel beside the button while the page scrolls or resizes.
  const follow = () => opened && place();
  window.addEventListener('resize', follow, on);
  document.addEventListener('scroll', follow, { ...on, passive: true, capture: true });
  panel.hidden = true;
  panel.dataset.state = 'closed';
  return {
    /** Open or close; `focus` moves focus into the panel or back to the button. */
    set,
    get open() {
      return opened;
    },
    dispose() {
      cancel();
      clearTimeout(hideTimer);
      events.abort();
      if (popover && panel.matches(':popover-open')) panel.hidePopover();
    },
  };
}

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
