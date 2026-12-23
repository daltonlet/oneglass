import { glassThumb, thumbRest, type ThumbOptions } from './controls';
import type { GlassMaterial } from './material';
import { animator, controlLift, reducedMotion, Spring, type LiftSpec, type SpringSpec } from './motion';

/*
 * A segmented control, after Glisse's (iOS 26): a field-glass track, a white pill under the
 * selected segment that slides on a spring, and, while pressed, lifts into a glass lens 24 × 16
 * px larger that can be dragged across the segments and lands on the nearest.
 */

/** The selection's slide at rest and while dragged (Glisse's 1024/58.9 and 2500/94). */
const SLIDE: SpringSpec = { dampingRatio: 0.92, response: 0.2 };
const DRAGGED: SpringSpec = { dampingRatio: 0.94, response: 0.13 };
/** The selection's lift: the other controls'. */
export const segmentLift: LiftSpec = controlLift;
/** The lifted selection: a light lens that magnifies the labels a little, under a fine rim. */
// prettier-ignore
export const segmentThumbHeld: GlassMaterial = {
  radius: 999, refraction: -4, bevel: 4, curvature: 3, magnify: 1.06, magnifyY: 0, dispersion: 0.5, blur: 0,
  lift: 0, gain: 1, curve: 0, saturation: 1.1, tint: 0.04, tintColor: '#ffffff',
  lightAngle: -45, specular: 0.6, specularWidth: 1.22, specularPower: 1.5, lightWrap: 1, glint: 0.6,
  sheen: 0, rimLine: 0, innerShadow: 0,
};
/** The resting selection on a dark page: a 30% light gray pill instead of white. */
const darkRest: GlassMaterial = { ...thumbRest, tint: 0.3, tintColor: 'rgb(235 235 245)' };

/** Options for `bindSegmented`. */
export interface SegmentedOptions extends ThumbOptions {
  /**
   * An input to keep in step, so the control takes part in forms: its value is the selected
   * segment's `data-value` (or its index), and it fires `input` and `change` when the user picks.
   * A getter is read at each change.
   */
  field?: HTMLInputElement | (() => HTMLInputElement | null | undefined);
}

/**
 * Make a segmented control of `root` (itself the track's `field` lens): its `[role="radio"]`
 * children are the segments, `thumb` (inside `root`, holding the selection's lens host) the
 * selection, which stays under the labels and lifts into a lens over the page beneath. Tap a segment
 * to pick it; press and drag the selection across; arrow keys, Home and End move it. `root` should
 * have `role="radiogroup"` and an accessible name. See `oneglass/controls.css` for the markup.
 */
export function bindSegmented(
  root: HTMLElement,
  thumb: HTMLElement,
  initial: number,
  change: (index: number) => void,
  options: SegmentedOptions = {},
) {
  const segments = () => [...root.querySelectorAll<HTMLElement>('[role="radio"]')];
  const fieldOf = () => (typeof options.field === 'function' ? options.field() : options.field);
  const events = new AbortController(),
    on = { signal: events.signal };
  let selected = Math.max(0, initial),
    pointer: number | null = null,
    startX = 0,
    from = 0,
    pressedOn = -1,
    dragging = false;
  // The selection's box for segment `i`: 2 px in from the segment.
  const slot = (i: number) => {
    const segment = segments()[i];
    return segment ? { x: segment.offsetLeft + 2, width: segment.offsetWidth - 4 } : { x: 2, width: 0 };
  };
  const glass = glassThumb(thumb, {
    held: segmentThumbHeld,
    lift: segmentLift,
    ...options,
    growOf: () => ({ x: 1 + 24 / (thumb.offsetWidth || 1), y: 1 + 16 / (thumb.offsetHeight || 1) }),
    restOf: (dark) => (dark ? darkRest : (options.rest ?? thumbRest)),
  });
  const position = new Spring(0, SLIDE);
  function size() {
    const { width } = slot(selected);
    thumb.style.width = `${width}px`;
  }
  const drive = animator((dt) => {
    if (reducedMotion()) position.snap(position.target);
    const moving = position.step(dt);
    glass.x = position.value;
    const lifting = glass.lift.step(dt);
    const squashing = glass.squash.step(dt);
    glass.paint();
    return moving || lifting || squashing || pointer !== null;
  });
  function mark() {
    segments().forEach((segment, i) => {
      segment.setAttribute('aria-checked', String(i === selected));
      segment.tabIndex = i === selected ? 0 : -1;
    });
  }
  function select(i: number, emit = false) {
    const count = segments().length;
    if (!count) return;
    i = Math.max(0, Math.min(count - 1, i));
    const changed = i !== selected;
    selected = i;
    mark();
    size();
    position.to(slot(i).x, SLIDE);
    drive.wake();
    const field = fieldOf();
    const value = segments()[i]?.dataset.value ?? String(i);
    if (field && field.value !== value) {
      field.value = value;
      if (emit) {
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    if (emit && changed) change(i);
  }
  // The segment nearest the selection's middle.
  const nearest = (x: number) => {
    let best = 0,
      gap = Infinity;
    segments().forEach((_, i) => {
      const box = slot(i),
        d = Math.abs(box.x + box.width / 2 - (x + thumb.offsetWidth / 2));
      if (d < gap) [best, gap] = [i, d];
    });
    return best;
  };
  const disabled = () => root.getAttribute('aria-disabled') === 'true';
  // A faint pill under a hovering mouse, which slides from segment to segment (Moerat's). CSS draws
  // and eases it, from the box written here.
  function hover(i: number) {
    if (i < 0 || i === selected || pointer !== null || disabled()) return void delete root.dataset.hover;
    const { x, width } = slot(i);
    root.style.setProperty('--lg-hover-x', `${x}px`);
    root.style.setProperty('--lg-hover-w', `${width}px`);
    if (root.dataset.hover !== undefined) return;
    // It appears where it is, rather than sliding in from where it last was.
    void getComputedStyle(root, '::before').translate;
    root.dataset.hover = '';
  }
  root.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const segment = (e.target as Element).closest<HTMLElement>('[role="radio"]');
      hover(segment ? segments().indexOf(segment) : -1);
    },
    on,
  );
  root.addEventListener('pointerleave', () => hover(-1), on);
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || disabled()) return;
      const segment = (e.target as Element).closest<HTMLElement>('[role="radio"]');
      pressedOn = segment ? segments().indexOf(segment) : -1;
      hover(-1);
      pointer = e.pointerId;
      startX = e.clientX;
      dragging = false;
      root.setPointerCapture(pointer);
      // The selection lifts and slides to the pressed segment at once, and can be dragged on from
      // there; it's picked on release.
      if (pressedOn >= 0) position.to(slot(pressedOn).x, SLIDE);
      from = position.target;
      if (!reducedMotion()) glass.lift.press();
      drive.wake();
    },
    on,
  );
  root.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) dragging = true;
      if (!dragging) return;
      const count = segments().length;
      const lo = slot(0).x,
        hi = slot(count - 1).x;
      position.to(Math.max(lo, Math.min(hi, from + dx)), DRAGGED);
      drive.wake();
    },
    on,
  );
  function finish(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    glass.lift.release();
    if (e.type === 'pointerup') {
      if (dragging) select(nearest(position.value), true);
      else if (pressedOn >= 0) select(pressedOn, true);
    } else select(selected);
    dragging = false;
    drive.wake();
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    root.addEventListener(name, finish, on);
  root.addEventListener(
    'keydown',
    (e) => {
      if (disabled()) return;
      const count = segments().length;
      const next =
        e.key === 'ArrowRight' || e.key === 'ArrowDown'
          ? (selected + 1) % count
          : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
            ? (selected - 1 + count) % count
            : e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? count - 1
                : -1;
      if (next < 0) return;
      e.preventDefault();
      select(next, true);
      segments()[next]?.focus();
    },
    on,
  );
  // A click with no pointer press before it (assistive technology, or `element.click()`).
  root.addEventListener(
    'click',
    (e) => {
      if (e.detail || disabled()) return;
      const segment = (e.target as Element).closest<HTMLElement>('[role="radio"]');
      if (segment) select(segments().indexOf(segment), true);
    },
    on,
  );
  const resize = new ResizeObserver(() => {
    size();
    position.snap(slot(selected).x);
    glass.x = position.value;
    glass.paint();
  });
  resize.observe(root);
  mark();
  size();
  position.snap(slot(selected).x);
  glass.x = position.value;
  glass.squash.reset();
  glass.refresh();
  return {
    /** Select a segment, without calling `change`. */
    set: (index: number) => select(index),
    get selected() {
      return selected;
    },
    /** Call after attaching the lens later, so it receives the current material. */
    refresh: glass.refresh,
    dispose() {
      events.abort();
      delete root.dataset.hover;
      root.style.removeProperty('--lg-hover-x');
      root.style.removeProperty('--lg-hover-w');
      resize.disconnect();
      drive.dispose();
    },
  };
}
export type GlassSegmented = ReturnType<typeof bindSegmented>;
