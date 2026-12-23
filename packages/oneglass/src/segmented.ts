import { darkHeld, glassThumb, holdSideways, thumbRest, type ThumbOptions } from './controls';
import type { GlassMaterial } from './material';
import {
  animator,
  bounces,
  reducedMotion,
  rubberBand,
  selectionLift,
  Spring,
  type LiftSpec,
  type SpringSpec,
} from './motion';

/*
 * A segmented control, after iOS 27's (filmed in the Simulator) with UiUi's springs: a field-glass
 * track and a white pill under the selected segment. Taken hold of, the pill lifts into a glass
 * lens 24 x 16 px larger that slides over the labels and lands on the nearest; a tap on another
 * segment sends it there the same way.
 */

/** The selection's slide to a segment, following the finger, and its width between segments. */
const SETTLE: SpringSpec = { dampingRatio: 0.85, response: 0.4 };
const FOLLOW: SpringSpec = { dampingRatio: 0.85, response: 0.2 };
const SIZE: SpringSpec = { dampingRatio: 1, response: 0.25 };
/** How near its segment the selection starts to come down, in px. */
const LANDING = 8;
/** The selection's lift: no bounce, as it's larger than the other controls' thumbs. */
export const segmentLift: LiftSpec = selectionLift;
/** The lifted selection: it floats over the labels, flat in the middle, and rolls them in at its ends. */
// prettier-ignore
export const segmentThumbHeld: GlassMaterial = {
  radius: 999, dome: 1, curvature: 2.5, refraction: -7.5, bevel: 7, elevation: 16.4,
  magnify: 1, magnifyY: 0, dispersion: 2.2, blur: 0,
  lift: 0, gain: 1, curve: 0, saturation: 1.15, tint: 0.015, tintColor: '#ffffff', shoulder: 0.07,
  lightAngle: 0, specular: 0.5, specularWidth: 1.4, specularPower: 2, glint: 1,
  sheen: 0, rimLine: 0, innerShadow: 0, outline: 0.8, outlineEven: 0.8, smoothing: 0.5,
};
/** The resting selection on a dark page: a 30% light gray pill instead of white. */
const darkRest: GlassMaterial = { ...thumbRest, tint: 0.3, tintColor: 'rgb(235 235 245)' };

const segmentDark = darkHeld(segmentThumbHeld, 0.01);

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
 * selection, which lies under the labels and lifts into a lens over them. Tap a segment to pick it;
 * take the selection and drag it across; arrow keys, Home and End move it. `root` should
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
    // Where the selection was taken hold of, or undefined for a press on another segment.
    from: number | undefined,
    pressedOn = -1,
    stretches = true,
    // On its way to a segment that was tapped, still lifted.
    traveling = false;
  // The selection's box for segment `i`: 2 px in from the segment.
  const slot = (i: number) => {
    const segment = segments()[i];
    return segment ? { x: segment.offsetLeft + 2, width: segment.offsetWidth - 4 } : { x: 2, width: 0 };
  };
  const glass = glassThumb(thumb, {
    heldOf: (dark) => (dark ? segmentDark : segmentThumbHeld),
    lift: segmentLift,
    ...options,
    growOf: (width, height) => ({ x: 1 + 24 / (width || 1), y: 1 + 16 / (height || 1) }),
    restOf: (dark) => (dark ? darkRest : (options.rest ?? thumbRest)),
  });
  const position = new Spring(0, SETTLE),
    width = new Spring(0, SIZE);
  let shownWidth = '';
  /** Where the lens is, as a slot of its own: between two segments, a width between theirs. */
  const widthAt = (x: number) => {
    const slots = segments().map((_, i) => slot(i));
    for (let i = 1; i < slots.length; i++) {
      const [a, b] = [slots[i - 1]!, slots[i]!];
      if (x < b.x) return a.width + (b.width - a.width) * Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x || 1)));
    }
    return slots[slots.length - 1]?.width ?? 0;
  };
  const paint = () => {
    glass.x = position.value;
    const next = `${width.value.toFixed(2)}px`;
    if (next === shownWidth) return;
    thumb.style.width = shownWidth = next;
    glass.resize(width.value);
  };
  const place = () => {
    const box = slot(selected);
    position.snap(box.x);
    width.snap(box.width);
    paint();
    glass.place(position.value);
  };
  const drive = animator((dt) => {
    if (reducedMotion()) {
      position.snap(position.target);
      width.snap(width.target);
    }
    const moving = [position.step(dt), width.step(dt)].includes(true);
    if (traveling && Math.abs(position.value - position.target) < LANDING) {
      traveling = false;
      glass.lift.release();
    }
    paint();
    return glass.step(dt) || moving;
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
    const box = slot(i);
    position.to(box.x, SETTLE);
    width.to(box.width, SIZE);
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
        d = Math.abs(box.x + box.width / 2 - (x + width.value / 2));
      if (d < gap) [best, gap] = [i, d];
    });
    return best;
  };
  // While the selection is dragged, the label it would land on is the one in bold.
  function over(i: number) {
    root.toggleAttribute('data-sliding', i >= 0);
    segments().forEach((segment, n) => {
      if (segment.hasAttribute('data-over') !== (n === i)) segment.toggleAttribute('data-over', n === i);
    });
  }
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
  holdSideways(root, events.signal);
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0 || disabled()) return;
      const segment = (e.target as Element).closest<HTMLElement>('[role="radio"]');
      pressedOn = segment ? segments().indexOf(segment) : -1;
      hover(-1);
      pointer = e.pointerId;
      startX = e.clientX;
      stretches = bounces(root, 'x');
      root.setPointerCapture(pointer);
      // Only the selection itself can be taken hold of; a press on another segment picks it on release.
      from = pressedOn === selected ? position.value : undefined;
      if (from === undefined) return;
      traveling = false;
      if (!reducedMotion()) glass.lift.press();
      drive.wake();
    },
    on,
  );
  root.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId || from === undefined) return;
      const raw = from + e.clientX - startX,
        at = Math.max(slot(0).x, Math.min(slot(segments().length - 1).x, raw));
      position.to(at + (stretches && !reducedMotion() ? rubberBand(raw - at, 12, 0.55) : 0), FOLLOW);
      width.to(widthAt(at), SIZE);
      over(nearest(at));
      drive.wake();
    },
    on,
  );
  function finish(e: PointerEvent) {
    if (pointer !== e.pointerId) return;
    pointer = null;
    const picked = e.type === 'pointerup';
    if (from !== undefined) {
      select(picked ? nearest(position.target) : selected, true);
      // It comes down once it's over its segment.
      traveling = true;
    } else if (picked && pressedOn >= 0 && inside(e)) {
      if (!reducedMotion() && pressedOn !== selected) {
        glass.lift.press();
        traveling = true;
      }
      select(pressedOn, true);
    }
    from = undefined;
    over(-1);
    drive.wake();
  }
  /** Within 70 px of the control, as far as iOS lets a finger stray from what it pressed. */
  const inside = (e: PointerEvent) => {
    const box = root.getBoundingClientRect();
    return (
      e.clientX > box.left - 70 && e.clientX < box.right + 70 && e.clientY > box.top - 70 && e.clientY < box.bottom + 70
    );
  };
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
  const resize = new ResizeObserver(() => pointer === null && place());
  resize.observe(root);
  mark();
  place();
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
