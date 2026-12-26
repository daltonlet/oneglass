import { animator, reducedMotion, rubberBand, Spring, springTransform, type SpringSpec } from './motion';
import { concentric } from './screen-corners';
import { fixedLag, followers, KEYBOARD_SCROLL_MS, keyboardUp, typingIn, visibleArea } from './viewport';

/** Options for `bindDialog`. */
export interface DialogOptions {
  /**
   * `alert` appears in the middle of the screen; `sheet` slides up from the bottom, and can be
   * dragged away.
   * @default 'alert'
   */
  presentation?: 'alert' | 'sheet';
  /**
   * Whether a press outside the panel, Escape or (for a sheet) a drag down closes it. When not,
   * Escape still presses the cancel button, or the only button there is.
   * @default true for a sheet, false for an alert
   */
  dismissible?: boolean;
  /** Called when the dialog opens or starts to close. */
  onOpenChange?: (open: boolean) => void;
}

/** The handle `bindDialog` returns. */
export interface GlassDialogBinding {
  /** Open or close. Interrupting an animation reverses it from where it is. */
  set(open: boolean): void;
  readonly open: boolean;
  dispose(): void;
}

/** Apple's alert, timed on iOS 27.2: it settles from 1.2 times its size as it fades in. */
export const alertSpring: SpringSpec = { dampingRatio: 1, response: 0.275 };
/** Apple's sheet, timed on iOS 27.2. */
export const sheetSpring: SpringSpec = { dampingRatio: 1, response: 0.345 };
const ALERT_FROM = 1.2;
/** A drag released faster than this (px/s) sends a sheet the way it was going. */
const FLICK = 700;

const scrollable = (target: Element, within: Element) => {
  for (let el: Element | null = target; el && within.contains(el); el = el.parentElement)
    if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el;
  return null;
};

/**
 * Whether a touch belongs to something in a sheet that is dragged itself: a control, or anything that
 * turns the browser's own panning off to follow the finger (`touch-action: none`, as `bindDrag` does).
 */
const drags = (target: Element, within: Element) => {
  if (
    target.closest('input,textarea,select,[role=slider],[role=switch],[role=radiogroup],.lg-slider,[data-sheet-still]')
  )
    return true;
  for (let el: Element | null = target; el && el !== within; el = el.parentElement)
    if (getComputedStyle(el).touchAction === 'none') return true;
  return false;
};

/**
 * A modal over the page, as iOS presents alerts and sheets, on the browser's own `<dialog>`: it
 * goes in the top layer, holds focus, makes the page inert and gives focus back when it closes.
 *
 * Markup: a `<dialog>` holding one panel (`.lg-dialog-panel`, or `[data-dialog-panel]`). The
 * dialog itself covers the page; a scrim (`.lg-dialog-scrim`) is added under the panel if there
 * is none. A press on anything marked `data-dialog-close` closes it. A sheet is dragged by its
 * `.lg-sheet-grabber`, or by touch from anywhere its content has nothing left to scroll.
 *
 * Opened from the keyboard, or with a field first, an alert focuses its first control; otherwise the
 * panel itself has focus. `autofocus` on an element overrides either.
 *
 * The panel moves on the compositor (Web Animations of `transform` and `opacity`), and glass in it
 * follows, showing the page and any glass under it. See `GlassDialog` and `GlassSheet` for the
 * React versions.
 */
export function bindDialog(dialog: HTMLDialogElement, options: DialogOptions = {}): GlassDialogBinding {
  const sheet = options.presentation === 'sheet',
    dismissible = options.dismissible ?? sheet;
  const panel = dialog.querySelector<HTMLElement>('.lg-dialog-panel,[data-dialog-panel]') as HTMLElement;
  if (!panel) throw Error('bindDialog needs a panel: an element with .lg-dialog-panel in the dialog');
  const events = new AbortController(),
    on = { signal: events.signal };
  let scrim = dialog.querySelector<HTMLElement>('.lg-dialog-scrim');
  const added = !scrim;
  if (!scrim) {
    scrim = document.createElement('div');
    scrim.className = 'lg-dialog-scrim';
    dialog.prepend(scrim);
  }
  const dim = scrim;
  // What holds the panel on the screen.
  let place = dialog.querySelector<HTMLElement>('.lg-dialog-place');
  const placed = !place;
  if (!place) {
    place = document.createElement('div');
    place.className = 'lg-dialog-place';
    panel.replaceWith(place);
    place.append(panel);
  }
  const holder = place;
  dialog.setAttribute('data-glass-exclude', '');
  panel.tabIndex = -1;
  dialog.dataset.presentation = sheet ? 'sheet' : 'alert';
  if (!sheet && !dismissible && !dialog.hasAttribute('role')) dialog.setAttribute('role', 'alertdialog');
  let opened = false,
    motion: Animation[] = [];

  /**
   * A sheet's holder is fixed to the screen only at rest. When something fixed crosses the bottom of
   * the screen, and within a second of a touch, iOS Safari cuts the page off at its toolbar and fills
   * the strip behind it with a flat color. So while it moves, the holder lies in the page instead, at
   * the same spot, and keeps to it if a script scrolls the page. Not while something is being typed in
   * it, unless `typed` has it there already: Safari would scroll the page to the field. (A slider has
   * focus once it's been dragged, but no keyboard.)
   */
  let level = 0,
    settling = 0;
  const pin = (still: boolean) => {
    if (!sheet || still === !holder.style.position || (still && typed)) return;
    if (!still && typingIn(panel)) return;
    lie(!still);
  };
  /** In the page, or fixed to the screen, at the same spot. */
  const lie = (inPage: boolean) => {
    glide.dispose();
    level = levelNow();
    holder.style.position = inPage ? 'absolute' : '';
    holder.style.inset = '';
    keep();
  };
  const levelNow = () => holder.getBoundingClientRect().top - (holder.style.position ? 0 : fixedLag()) - screenTop();
  const keep = () => {
    if (holder.style.position)
      holder.style.inset = `${level + screenTop() - dialog.getBoundingClientRect().top}px 0 auto`;
    for (const follow of followers) follow();
  };

  /**
   * With a phone's keyboard up, what is fixed to the screen isn't still either. The browser moves its
   * view over the fixed elements as the page scrolls, by up to the keyboard's height, and only then the
   * page under them: over a page that scrolls itself, a sheet went off the top as someone typed in it.
   * So from when the keyboard comes until it's gone (`typed`), the first scroll that isn't the browser's
   * own puts the sheet in the page too, held where it was on what the keyboard leaves of the screen. Not
   * sooner: to show a field low in a sheet, Safari moves its view over a fixed one by the keyboard's
   * height at most, but scrolls one that lies in the page right up to the middle.
   */
  let typed = false,
    // When the keyboard or the focus last moved, after which the browser may scroll once to show the field;
    // when the page last scrolled; and when a scroll of the browser's began.
    askedAt = -Infinity,
    scrolledAt = -Infinity,
    yieldedAt = -Infinity;
  const screenTop = () => (typed ? visibleArea().y : 0);
  const typing = () => {
    askedAt = performance.now();
    if (typed === keyboardUp()) return;
    if (!typed) {
      if (!opened || !typingIn(panel)) return;
      typed = true;
      level = levelNow();
      return;
    }
    level += screenTop();
    typed = false;
    if (opened && !motion.length && !grab?.moved) land();
  };
  /** Fix it to the screen again, at the bottom: from wherever it was held, it glides there first. */
  const land = () => {
    if (typed || !holder.style.position) return;
    // (Not measured: the page may have scrolled again, unheard yet.)
    const held = level;
    lie(false);
    const rest = levelNow();
    if (Math.abs(rest - held) < 1 || reducedMotion()) return;
    lie(true);
    level = held;
    keep();
    home.snap(held);
    home.to(rest);
    glide.wake();
  };
  // (The holder moves, not the panel, so what opened from the sheet goes along.)
  const home = new Spring(0, sheetSpring, { displacement: 0.25, speed: 4 });
  const glide = animator((dt) => {
    const going = home.step(dt);
    level = home.value;
    keep();
    if (!going && !motion.length && !grab?.moved) pin(true);
    return going;
  });
  /** Bring the field in use out from under the keyboard, the sheet with it, when the browser's scroll for it is undone. */
  const reveal = () => {
    const field = document.activeElement;
    if (!field || !typingIn(panel) || over(field)) return;
    const { top, bottom } = field.getBoundingClientRect(),
      view = visibleArea(),
      hidden = bottom + 16 - view.y - view.height;
    if (hidden <= 0) return;
    if (!glide.running) home.snap(level);
    home.to(level - Math.min(hidden, Math.max(0, top - view.y - 16)));
    if (reducedMotion()) level = home.target;
    else glide.wake();
  };
  const scrolled = () => {
    const now = performance.now(),
      quiet = now - scrolledAt > 250;
    scrolledAt = now;
    if (!holder.style.position && !typed) return;
    if (typed) {
      const asked = now - askedAt < KEYBOARD_SCROLL_MS || !typingIn(panel);
      if (!holder.style.position) {
        // The page was still, and the browser scrolls it to show the field (or back, as the keyboard
        // goes): the sheet goes along. A page that is on the move already doesn't take it.
        if (quiet) yieldedAt = asked ? now : -Infinity;
        if (now - yieldedAt < 350) {
          level = levelNow();
          return;
        }
        const held = level;
        lie(true);
        level = held;
      }
      if (asked) reveal();
    }
    keep();
    // A script that scrolls on every frame has yet to in this one.
    cancelAnimationFrame(settling);
    settling = requestAnimationFrame(keep);
  };
  // The phone was turned or folded. (`resize` can come before the holder has its new width: see `onLateLayout`.)
  const refit = new ResizeObserver(() => opened && fit());
  if (sheet) {
    refit.observe(holder);
    addEventListener('scroll', scrolled, on);
    // (iOS scrolls the page, Chrome only the visual viewport.)
    window.visualViewport?.addEventListener('scroll', scrolled, on);
    window.visualViewport?.addEventListener('resize', typing, on);
    panel.addEventListener('focusin', () => (askedAt = performance.now()), on);
    panel.addEventListener('focusout', () => (askedAt = performance.now()), on);
  }

  /** What a sheet stands off the bottom of the screen by. */
  const below = () => parseFloat(getComputedStyle(panel).bottom) || 0;
  /** How far down a sheet has to go to be gone. */
  const travel = () => panel.offsetHeight + below() + 12;
  /** Run a sheet's bottom corners alongside the screen's, where it lies in them (`controls.css` takes it from here). */
  const fit = () => {
    const { offsetLeft: left, offsetWidth: width } = panel;
    concentric(left, holder.clientWidth - left - width, below()).forEach((radius, i) => {
      const name = i ? '--lg-fit-right' : '--lg-fit-left',
        value = radius === undefined ? '' : `${radius}px`;
      if (panel.style.getPropertyValue(name) !== value) panel.style.setProperty(name, value);
    });
  };

  /** Where an interrupted animation has the panel now, then stop it. */
  function interrupt() {
    if (!motion.length) return undefined;
    const s = getComputedStyle(panel),
      now = { transform: s.transform, opacity: s.opacity, dim: getComputedStyle(dim).opacity };
    for (const animation of motion) animation.cancel();
    motion = [];
    return now;
  }
  let leaving: ReturnType<typeof setTimeout> | undefined;
  const settled = () => {
    if (!opened) return;
    for (const animation of motion) animation.cancel();
    motion = [];
    land();
    if (document.activeElement === dialog) panel.focus({ preventScroll: true });
  };
  const gone = () => {
    if (opened) return;
    if (dialog.open) dialog.close();
    for (const animation of motion) animation.cancel();
    motion = [];
    panel.style.transform = dim.style.opacity = '';
    typed = false;
    pin(true);
  };

  /**
   * The dialog lies over the whole page rather than fixed over the screen (its panel is what's
   * fixed): behind a fixed box, iOS Safari cuts the page off at the status bar and the toolbar.
   */
  const spread = () => {
    dialog.style.height = '';
    const page = document.documentElement;
    dialog.style.height = `${Math.max(page.scrollHeight, page.clientHeight)}px`;
  };

  /** Move to open or closed from wherever it is, `velocity` px/s downward to begin with. */
  function run(open: boolean, velocity = 0) {
    const dragged = panel.style.transform ? { transform: panel.style.transform, dim: dim.style.opacity } : undefined;
    const from = interrupt() ?? dragged;
    panel.style.transform = dim.style.opacity = '';
    // A style change the glass engine sees: a lens inside measures again, finds the animation and
    // follows it until it ends. A closing panel takes no presses.
    panel.style.pointerEvents = open ? '' : 'none';
    dialog.dataset.state = open ? 'open' : 'closed';
    const end = open ? settled : gone;
    clearTimeout(leaving);
    pin(false);
    const fade = { from: from?.dim ?? (open ? '0' : '1'), to: open ? '1' : '0' };
    if (reducedMotion()) {
      const timing = { duration: 140, fill: 'forwards' } as const;
      motion = [panel, dim].map((el) => el.animate([{ opacity: fade.from }, { opacity: fade.to }], timing));
    } else if (sheet) {
      const all = travel();
      const at = from?.transform ? new DOMMatrixReadOnly(from.transform).f : open ? all : 0,
        // Leaving, it aims a little further, to be off the screen at `visible` (95% of the way): the
        // page takes no taps while the dialog is up, and the spring's tail moves nothing anyone sees.
        to = open ? 0 : at + (all - at) / 0.95;
      const slide = springTransform(sheetSpring, `translateY(${at}px)`, `translateY(${to}px)`, {
        velocity: to === at ? 0 : velocity / (to - at),
      });
      motion = [
        panel.animate(slide.keyframes, { duration: slide.duration, fill: 'forwards' }),
        dim.animate([{ opacity: fade.from }, { opacity: fade.to }], {
          duration: slide.visible,
          easing: 'cubic-bezier(0.2, 0.6, 0.35, 1)',
          fill: 'forwards',
        }),
      ];
      if (!open) leaving = setTimeout(gone, slide.visible);
    } else {
      // It comes in from larger, and only fades as it goes.
      const land = springTransform(alertSpring, from?.transform ?? `scale(${ALERT_FROM})`, 'none');
      const timing = { duration: land.visible, easing: 'ease-out', fill: 'forwards' } as const;
      const opacity = from && 'opacity' in from ? String(from.opacity) : fade.from;
      motion = [
        panel.animate([{ opacity }, { opacity: fade.to }], timing),
        dim.animate([{ opacity: fade.from }, { opacity: fade.to }], timing),
      ];
      if (open) motion.unshift(panel.animate(land.keyframes, { duration: land.duration, fill: 'forwards' }));
    }
    motion[0].onfinish = end;
  }

  let keyed = false;
  function set(open: boolean, velocity = 0) {
    if (open === opened) return;
    opened = open;
    if (open && !dialog.open) {
      spread();
      // A sheet takes focus once it's in place (`settled`), and the dialog holds it until then: iOS
      // Safari scrolls the page to a focused box that is still below the screen, whatever it's told.
      holder.inert = sheet;
      dialog.showModal();
      holder.inert = false;
      if (sheet) fit();
      // The browser would focus the first control. That's right from the keyboard, and for an alert
      // that asks for something. After a tap it rings a button nobody chose (iOS Safari), and in a
      // sheet it lights up a slider or calls up the keyboard: there the panel takes focus instead.
      const first = [
        ...panel.querySelectorAll<HTMLElement>(
          ':is(button, [href], input, select, textarea, [tabindex="0"]):not(:disabled)',
        ),
      ].find((el) => el.getClientRects().length);
      const wanted = !sheet && (keyed || first?.matches('input, select, textarea')) ? first : undefined;
      const target = panel.querySelector<HTMLElement>('[autofocus]') ?? wanted ?? (sheet ? undefined : panel);
      target?.focus({ preventScroll: true });
    }
    run(open, velocity);
    options.onOpenChange?.(open);
  }

  // Whether a key or a press opens it. (`:focus-visible` still says how focus was last moved.)
  addEventListener('keydown', () => (keyed = true), { signal: events.signal, capture: true });
  addEventListener('pointerdown', () => (keyed = false), { signal: events.signal, capture: true });

  // ---- Ways out ----
  dialog.addEventListener(
    'cancel',
    (e) => {
      if (e.target !== dialog) return;
      e.preventDefault();
      if (dismissible) return set(false);
      const buttons = panel.querySelectorAll<HTMLElement>('button[data-dialog-close]');
      (panel.querySelector<HTMLElement>('[data-role="cancel"]') ?? (buttons.length === 1 ? buttons[0] : null))?.click();
    },
    on,
  );
  // Closed some other way: `dialog.close()`, or a form with `method="dialog"`. The event comes a task
  // late, so it may be from an earlier closing, after which the dialog was opened again.
  dialog.addEventListener(
    'close',
    (e) => {
      if (e.target !== dialog || !opened || dialog.open) return;
      opened = false;
      interrupt();
      dialog.dataset.state = 'closed';
      options.onOpenChange?.(false);
    },
    on,
  );
  const outside = (target: EventTarget | null) => target === dialog || target === dim;
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => (pressedOutside = outside(e.target)), on);
  dialog.addEventListener(
    'click',
    (e) => {
      if (outside(e.target)) {
        if (dismissible && pressedOutside) set(false);
      } else if ((e.target as Element).closest('[data-dialog-close]')) set(false);
    },
    on,
  );

  /** What opened over the dialog from inside it, a select's list say, if that's what `target` is in. */
  const over = (target: Element) => {
    const layer = target.closest('dialog,[popover]');
    return layer && layer !== dialog && dialog.contains(layer) ? layer : null;
  };

  // ---- The page behind holds still ----
  const still = (e: WheelEvent | TouchEvent) => {
    const target = e.target as Element;
    // (A list over the sheet scrolls itself or nothing: past it, the browser would scroll the page.)
    if (e.cancelable && !(panel.contains(target) && scrollable(target, over(target) ?? panel))) e.preventDefault();
  };
  dialog.addEventListener('wheel', still, { ...on, passive: false });

  // ---- Dragging a sheet ----
  let grab: { id: number; x: number; y: number; claimed: boolean; moved: boolean } | null = null,
    track: { y: number; t: number }[] = [];
  const claim = (y: number) => {
    if (!grab) return;
    grab.claimed = true;
    grab.y = y;
    track = [];
  };
  const drag = (y: number) => {
    if (!grab) return;
    const d = y - grab.y,
      all = travel();
    if (Math.abs(d) > 3) grab.moved = true;
    if (!grab.moved) return;
    // Up, or down when it can't be dismissed, it only stretches.
    const at = d > 0 && dismissible ? d : rubberBand(d, 60, 0.3);
    if (motion.length) settled();
    pin(false);
    panel.style.transform = `translateY(${at.toFixed(1)}px)`;
    dim.style.opacity = String(Math.max(0, Math.min(1, 1 - at / all)));
    track.push({ y, t: performance.now() });
    if (track.length > 6) track.shift();
  };
  if (sheet) {
    panel.addEventListener(
      'pointerdown',
      (e) => {
        const target = e.target as Element;
        if (!opened || !e.isPrimary || e.button !== 0 || over(target)) return;
        const handle = target.closest('.lg-sheet-grabber,[data-sheet-handle]');
        // With a mouse, only the grabber drags, so text can still be selected.
        // Something that took the press for itself keeps it, a slider's thumb above all.
        if (!handle && (e.pointerType !== 'touch' || e.defaultPrevented || drags(target, panel))) return;
        grab = { id: e.pointerId, x: e.clientX, y: e.clientY, claimed: !!handle, moved: false };
        track = [];
        if (handle) {
          e.preventDefault();
          panel.setPointerCapture(e.pointerId);
        }
      },
      on,
    );
    // A touch drags the sheet once it moves down, not sideways, with nothing above to scroll to.
    panel.addEventListener(
      'touchmove',
      (e) => {
        if (!grab) return;
        const { clientX: x, clientY: y } = e.touches[0];
        if (!grab.claimed) {
          const across = Math.abs(x - grab.x),
            along = Math.abs(y - grab.y);
          // Too short to tell which way it's going.
          if (Math.max(across, along) < 4) return;
          if (across >= along) return void (grab = null);
          const inner = scrollable(e.target as Element, panel);
          if (e.touches.length > 1 || (inner && (inner.scrollTop > 0 || y < grab.y))) return void (grab = null);
          claim(y);
        }
        if (e.cancelable) e.preventDefault();
      },
      { ...on, passive: false },
    );
    panel.addEventListener('pointermove', (e) => grab?.id === e.pointerId && grab.claimed && drag(e.clientY), on);
    const release = (e: PointerEvent) => {
      if (grab?.id !== e.pointerId) return;
      const { claimed, moved } = grab;
      grab = null;
      if (!claimed || !moved || !opened) return;
      const last = track[track.length - 1],
        first = track.find((p) => last.t - p.t < 90) ?? last;
      const speed =
        last.t > first.t && performance.now() - last.t < 60 ? ((last.y - first.y) / (last.t - first.t)) * 1000 : 0;
      const at = new DOMMatrixReadOnly(panel.style.transform).f;
      // The click that ends a drag isn't a press on what's under it.
      panel.addEventListener('click', (c) => c.stopPropagation(), {
        capture: true,
        once: true,
        signal: AbortSignal.timeout(50),
      });
      if (
        dismissible &&
        e.type === 'pointerup' &&
        (speed > FLICK || (speed > -FLICK && at + speed * 0.12 > travel() / 2))
      )
        set(false, speed);
      else run(true, speed);
    };
    panel.addEventListener('pointerup', release, on);
    panel.addEventListener('pointercancel', release, on);
  }
  dialog.addEventListener('touchmove', (e) => !grab?.claimed && still(e), { ...on, passive: false });

  return {
    set: (open) => set(open),
    get open() {
      return opened;
    },
    dispose() {
      events.abort();
      refit.disconnect();
      glide.dispose();
      opened = false;
      gone();
      if (added) dim.remove();
      if (placed) holder.replaceWith(panel);
    },
  };
}
