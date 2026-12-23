import { reducedMotion, rubberBand, springEasing, type SpringSpec } from './motion';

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
 * A modal over the page, as iOS presents alerts and sheets, on the browser's own `<dialog>`: it
 * goes in the top layer, holds focus, makes the page inert and gives focus back when it closes.
 *
 * Markup: a `<dialog>` holding one panel (`.lg-dialog-panel`, or `[data-dialog-panel]`). The
 * dialog itself covers the screen; a scrim (`.lg-dialog-scrim`) is added under the panel if there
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
  dialog.setAttribute('data-glass-exclude', '');
  panel.tabIndex = -1;
  dialog.dataset.presentation = sheet ? 'sheet' : 'alert';
  if (!sheet && !dismissible && !dialog.hasAttribute('role')) dialog.setAttribute('role', 'alertdialog');
  let opened = false,
    motion: Animation[] = [];

  /** How far down a sheet has to go to be gone. */
  const travel = () => dialog.clientHeight - panel.offsetTop + 12;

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
  };
  const gone = () => {
    if (opened) return;
    if (dialog.open) dialog.close();
    for (const animation of motion) animation.cancel();
    motion = [];
    panel.style.transform = dim.style.opacity = '';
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
      const slide = springEasing(sheetSpring, { velocity: to === at ? 0 : velocity / (to - at) });
      const timing = { duration: slide.duration, easing: slide.easing, fill: 'forwards' } as const;
      motion = [
        panel.animate([{ transform: `translateY(${at}px)` }, { transform: `translateY(${to}px)` }], timing),
        dim.animate([{ opacity: fade.from }, { opacity: fade.to }], timing),
      ];
      if (!open) leaving = setTimeout(gone, slide.visible);
    } else {
      const { duration, easing, visible } = springEasing(alertSpring);
      // It comes in from larger, and only fades as it goes.
      const timing = {
        duration: open ? duration : visible,
        easing: open ? easing : 'ease-out',
        fill: 'forwards',
      } as const;
      const scale = from?.transform ?? `scale(${ALERT_FROM})`;
      const opacity = from && 'opacity' in from ? String(from.opacity) : fade.from;
      motion = [
        panel.animate(
          open
            ? [
                { transform: scale, opacity },
                { transform: 'none', opacity: 1 },
              ]
            : [{ opacity }, { opacity: 0 }],
          timing,
        ),
        dim.animate([{ opacity: fade.from }, { opacity: fade.to }], timing),
      ];
    }
    motion[0].onfinish = end;
  }

  let keyed = false;
  function set(open: boolean, velocity = 0) {
    if (open === opened) return;
    opened = open;
    if (open && !dialog.open) {
      dialog.showModal();
      // The browser would focus the first control. That's right from the keyboard, and for an alert
      // that asks for something. After a tap it rings a button nobody chose (iOS Safari), and in a
      // sheet it lights up a slider or calls up the keyboard: there the panel takes focus instead.
      const first = [
        ...panel.querySelectorAll<HTMLElement>(
          ':is(button, [href], input, select, textarea, [tabindex="0"]):not(:disabled)',
        ),
      ].find((el) => el.getClientRects().length);
      const wanted = !sheet && (keyed || first?.matches('input, select, textarea')) ? first : undefined;
      (panel.querySelector<HTMLElement>('[autofocus]') ?? wanted ?? panel).focus({ preventScroll: true });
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

  // ---- The page behind holds still ----
  const still = (e: WheelEvent | TouchEvent) => {
    const target = e.target as Element;
    if (e.cancelable && !(panel.contains(target) && scrollable(target, panel))) e.preventDefault();
  };
  dialog.addEventListener('wheel', still, { ...on, passive: false });

  // ---- Dragging a sheet ----
  let grab: { id: number; y: number; claimed: boolean; moved: boolean } | null = null,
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
    // Up, or down when it can't be dismissed, it only stretches.
    const at = d > 0 && dismissible ? d : rubberBand(d, 60, 0.3);
    settled();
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
        if (!opened || !e.isPrimary || e.button !== 0) return;
        const handle = target.closest('.lg-sheet-grabber,[data-sheet-handle]');
        // With a mouse, only the grabber drags, so text can still be selected.
        if (!handle && (e.pointerType !== 'touch' || target.closest('input,textarea,select,[data-sheet-still]')))
          return;
        grab = { id: e.pointerId, y: e.clientY, claimed: !!handle, moved: false };
        track = [];
        if (handle) {
          e.preventDefault();
          panel.setPointerCapture(e.pointerId);
        }
      },
      on,
    );
    // A touch drags the sheet once it moves down with nothing above to scroll to.
    panel.addEventListener(
      'touchmove',
      (e) => {
        if (!grab) return;
        const y = e.touches[0].clientY;
        if (!grab.claimed) {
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
      opened = false;
      gone();
      if (added) dim.remove();
    },
  };
}
