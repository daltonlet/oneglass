import { absorbPress } from './absorb';
import { covered, reducedMotion, springEasing, springTransform, type SpringSpec } from './motion';
import { addPageRules } from './page-rules';
import { fixedOrigin, followers, KEYBOARD_SCROLL_MS, onLateLayout, TOOLBARS, typingIn, visibleArea } from './viewport';

export type PopoverSide = 'below' | 'above';

/** Options for `anchorPopover`. */
export interface PopoverOptions {
  /**
   * The side to open on when the surface fits there; otherwise the other side if it fits, or
   * the roomier one (the surface's `max-height` is then held to the room, through
   * `--lg-popover-room`).
   * @default 'below'
   */
  side?: PopoverSide;
  /**
   * Which edges line up: the anchor's and the surface's left edges (`start`), right edges
   * (`end`), centers, or `auto`: the edge nearer the middle of the screen, so the surface opens
   * inward (chosen at open, like the side).
   * @default 'auto'
   */
  align?: 'start' | 'end' | 'center' | 'auto';
  /** Distance from the anchor, in CSS px. @default 8 */
  gap?: number;
  /**
   * Open over the anchor instead of beside it, as iOS's menus do: the anchor melts into the surface
   * as it grows, and comes back as it closes.
   * @default false
   */
  cover?: boolean;
  /** Closest the surface comes to the edges of the visible viewport, in CSS px. @default 16 */
  inset?: number;
  /**
   * Opening grows the surface from a square this size on the anchor's center; closing shrinks it
   * back. 0 only fades. @default 18
   */
  seed?: number;
  /** Rida's contents menu: opens over ζ0.75 r0.35 (just past full size), closes over ζ0.8 r0.49. */
  openSpring?: SpringSpec;
  closeSpring?: SpringSpec;
  /** An element inside the surface whose content settles into place as it opens. */
  content?: HTMLElement | null;
  /**
   * Called for a press outside the anchor and the surface, Escape, or the anchor scrolling out
   * of its scroll container's view. Without it, the popover closes itself (Escape returning
   * focus to the anchor).
   */
  onDismiss?: (reason: 'outside' | 'escape' | 'hidden') => void;
  /**
   * Whether a press outside only closes the surface, as in iOS: the button or link under it isn't
   * pressed. A touch that scrolls still scrolls, and leaves the surface open. `false` lets the press
   * through.
   * @default true
   */
  absorb?: boolean;
  /** Called after the popover opens or starts to close. */
  onOpenChange?: (open: boolean) => void;
}

/** The least height a surface keeps while something is typed into it: a field and four rows. */
const TYPING_ROOM = 240;

/** Rida's contents menu springs. */
export const popoverOpen: SpringSpec = { dampingRatio: 0.75, response: 0.35 };
export const popoverClose: SpringSpec = { dampingRatio: 0.8, response: 0.49 };

/** The handle `anchorPopover` returns. */
export interface AnchoredPopover {
  /** Open or close. Interrupting an animation reverses it from where it is. */
  set(open: boolean): void;
  readonly open: boolean;
  /** The side the surface opened on; it keeps it until it closes. */
  readonly side: PopoverSide;
  /** Place the surface again, on the same side and alignment (after its content changed size, say). */
  place(): void;
  dispose(): void;
}

/**
 * Every open popover has a `::backdrop`, a fixed box over the whole viewport, transparent unless
 * styled. iOS Safari takes it for the page's edge: while a menu was open, the page stopped short of
 * the status bar and the toolbar, with solid bands behind both. (`:where`, so a rule of the page's
 * own for a backdrop still wins.)
 */
const hideBackdrops = () =>
  addPageRules('oneglass-popover', ':where([popover][data-glass-exclude])::backdrop { display: none; }');

/**
 * A surface (a menu panel, a select's list, a tooltip) that opens beside an anchor element, in
 * the browser's top layer (the `popover` attribute), so no container clips it.
 *
 * The side and alignment are chosen once, at open, and kept until the surface closes: an iOS toolbar
 * sliding or the page scrolling never flips them. The anchor is measured without its own transform, so
 * a pressed button's scale doesn't shift the surface as it springs back. Over a scrolling page the
 * surface is placed in document coordinates (`position: absolute` in the top layer, whose containing
 * block scrolls with the page), so the browser carries it with its anchor on the compositor, and
 * scrolling runs no script and moves nothing the glass engine needs to redraw. An anchor under a fixed
 * element gets a fixed surface, and so does one in a sticky header for as long as that is stuck; one
 * in an element scroller is followed on scroll. While a field in the surface has focus, the surface
 * stays inside what a phone's keyboard leaves of the screen, and the field stays put as the content
 * under it changes. The surface is `data-glass-exclude`: glass under it doesn't read it, so moving or
 * animating it repaints nothing.
 *
 * Opening and closing run as Web Animations of `transform` and `opacity` on the compositor,
 * the springs written out as keyframes (`springTransform`). The surface carries `data-state`
 * (`open` | `closed`) and `data-side`.
 */
export function anchorPopover(
  anchor: HTMLElement,
  surface: HTMLElement,
  options: PopoverOptions = {},
): AnchoredPopover {
  const { inset = 16, seed = 18, cover = false } = options;
  const events = new AbortController(),
    on = { signal: events.signal };
  const topLayer = typeof surface.showPopover === 'function';
  if (topLayer && !surface.hasAttribute('popover')) surface.setAttribute('popover', 'manual');
  if (topLayer) hideBackdrops();
  surface.setAttribute('data-glass-exclude', '');
  let opened = false,
    side: PopoverSide = options.side ?? 'below',
    // Whether the surface's left edge lines up with the anchor's (`auto` and `start`), chosen at
    // open with the side.
    startAligned = true,
    // How the surface follows its anchor: carried by the page (`page`) or fixed to the viewport
    // (`fixed`), and whether page scrolls move it anyway (no top layer).
    mode: 'page' | 'fixed' = 'page',
    followPage = false,
    // The sticky element the anchor is in: the page carries it until it's stuck.
    sticky: HTMLElement | undefined,
    // What holds the dialog the anchor is in on the screen. A sheet lies in the page while it moves, or
    // while it's typed in (`dialog.ts`), and then so does what opened from it.
    holder: HTMLElement | null = null,
    // The anchor's distance from the top of the screen when the surface opened, and that screen's size.
    openedAt = 0,
    openedIn = { width: 0, height: 0 },
    width = 0,
    height = 0,
    // The height left for the surface, the tallest it has been since it opened, and whether it was
    // last fitted for typing.
    room = 0,
    tallest = 0,
    fitted = false,
    keyboardAt = -Infinity,
    motion: Animation[] = [],
    // The anchor, melting away under a surface that covers it.
    melt: Animation | undefined;

  function context() {
    mode = topLayer ? 'page' : 'fixed';
    followPage = !topLayer;
    sticky = undefined;
    holder = topLayer ? anchor.closest<HTMLElement>('.lg-dialog-place') : null;
    for (let el: HTMLElement | null = anchor; el && el !== document.body; el = el.parentElement) {
      const position = getComputedStyle(el).position;
      if (position === 'fixed') {
        mode = 'fixed';
        followPage = false;
        sticky = undefined;
        break;
      }
      if (position === 'sticky') sticky = el;
    }
  }

  /**
   * Whether the sticky element is held at its edge of the screen. The browser moves the page before the
   * page hears of it (on iOS a frame or two later), so a surface the page carried and a script put back
   * was always that far off: it trembled beside its header, most as the scroll turned around.
   */
  function stuck() {
    if (!sticky) return false;
    const s = getComputedStyle(sticky),
      r = sticky.getBoundingClientRect(),
      edge = fixedOrigin().y;
    return (
      Math.abs(r.top - edge - parseFloat(s.top)) < 1 ||
      Math.abs(edge + document.documentElement.clientHeight - r.bottom - parseFloat(s.bottom)) < 1
    );
  }

  /**
   * The anchor's box without its own transform, around the same center: a pressed button scales
   * up and springs back, and a surface placed from the scaled box drifted as it settled. (On iOS,
   * centered on the screen, the half-pixel shift also flipped `auto` alignment on the next
   * re-place, a toolbar resize, and the panel jumped sideways.)
   */
  function anchorBox() {
    const r = anchor.getBoundingClientRect(),
      s = getComputedStyle(anchor);
    let sx = 1,
      sy = 1;
    if (s.transform && s.transform !== 'none') {
      const m = new DOMMatrixReadOnly(s.transform);
      sx = Math.hypot(m.a, m.b);
      sy = Math.hypot(m.c, m.d);
    }
    if (s.scale && s.scale !== 'none') {
      const [x, y = x] = s.scale.split(/\s+/).map(Number);
      sx *= x;
      sy *= y;
    }
    if (!(sx > 0 && sy > 0) || (sx === 1 && sy === 1)) return r;
    const width = r.width / sx,
      height = r.height / sy,
      x = r.left + r.width / 2 - width / 2,
      y = r.top + r.height / 2 - height / 2;
    return { left: x, top: y, right: x + width, bottom: y + height, width, height };
  }

  /**
   * Place beside the anchor; `choose` picks the side and alignment (only at open). `fit` works out the
   * room again: not for a surface that only changed size, whose observer would then change it back.
   */
  function place(choose = false, fit = true) {
    const b = anchorBox(),
      view = visibleArea();
    const align = options.align ?? 'auto',
      gap = cover ? -b.height : (options.gap ?? 8);
    const typing = typingIn(surface);
    if (choose || view.width !== openedIn.width || Math.abs(view.height - openedIn.height) > TOOLBARS) {
      openedAt = b.top - view.y;
      openedIn = view;
    }
    if (sticky && topLayer) mode = stuck() ? 'fixed' : 'page';
    if (holder) mode = getComputedStyle(holder).position === 'absolute' ? 'page' : 'fixed';
    // The room there is with the anchor where it was at open, wherever the page has carried both since.
    // (Safari's toolbars slide as the page scrolls. A list whose button had come near the top by then
    // was cut down to two rows.)
    const at = typing || holder || mode === 'fixed' ? b.top - view.y : openedAt,
      below = view.height - inset - (at + b.height + gap),
      above = at - gap - inset;
    if (choose) {
      surface.style.removeProperty('--lg-popover-room');
      const natural = surface.offsetHeight,
        preferred = options.side ?? 'below',
        other: PopoverSide = preferred === 'below' ? 'above' : 'below';
      const room = { below, above };
      side =
        natural <= room[preferred]
          ? preferred
          : natural <= room[other]
            ? other
            : room.below >= room.above
              ? 'below'
              : 'above';
      surface.dataset.side = side;
      startAligned = align === 'start' || (align === 'auto' && b.left + b.width / 2 <= view.x + view.width / 2);
      tallest = 0;
    }
    if (fit) {
      room = Math.max(120, side === 'below' ? below : above);
      // The keyboard may have come up over the anchor: then the surface moves up, off the keyboard.
      if (typing) room = Math.min(view.height - 2 * inset, Math.max(TYPING_ROOM, room));
      room = Math.floor(room);
      fitted = typing;
      surface.style.setProperty('--lg-popover-room', `${room}px`);
    }
    width = surface.offsetWidth;
    height = surface.offsetHeight;
    tallest = Math.max(tallest, height);
    let left = align === 'center' ? b.left + (b.width - width) / 2 : startAligned ? b.left : b.right - width;
    left = Math.max(view.x + inset, Math.min(view.x + view.width - inset - width, left));
    // While typing, placed as if everything were still in it, and on screen whole: the field stays put
    // as the list under it shrinks.
    const tall = typing ? Math.min(tallest, room) : height;
    let top = side === 'below' ? b.bottom + gap : b.top - gap - tall;
    if (typing) top = Math.max(view.y + inset, Math.min(top, view.y + view.height - inset - tall));
    // In the page's coordinates, unless the surface is fixed to the viewport.
    const origin = mode === 'page' ? { x: -scrollX, y: -scrollY } : fixedOrigin();
    const style = surface.style;
    style.position = mode === 'page' ? 'absolute' : 'fixed';
    style.inset = 'auto';
    style.margin = '0';
    style.left = `${Math.round(left - origin.x)}px`;
    style.top = `${Math.round(top - origin.y)}px`;
    // Growth starts from the anchor's center.
    const ox = Math.max(0, Math.min(width, b.left + b.width / 2 - left)),
      oy = Math.max(0, Math.min(height, b.top + b.height / 2 - top));
    style.transformOrigin = `${ox}px ${oy}px`;
    if (options.content) options.content.style.transformOrigin = `${ox}px ${oy}px`;
  }

  const follow = () => place(false, false);
  const keyboardMoving = () => performance.now() - keyboardAt < KEYBOARD_SCROLL_MS;

  const seedScale = () =>
    seed > 0 && width && height
      ? `scale(${Math.min(1, seed / width).toFixed(4)}, ${Math.min(1, seed / height).toFixed(4)})`
      : 'none';

  /** Where an interrupted animation has the surface now, then stop it. */
  function interrupt() {
    if (!motion.length) return undefined;
    const s = getComputedStyle(surface),
      now = { transform: s.transform, opacity: s.opacity };
    for (const animation of motion) animation.cancel();
    motion = [];
    return now;
  }

  /** Hand the anchor over to the surface that covers it, or take it back. */
  function hand(over: boolean) {
    if (!cover) return;
    const s = getComputedStyle(anchor),
      from = { opacity: s.opacity, transform: s.transform };
    melt?.cancel();
    melt = undefined;
    const small = reducedMotion() ? 'none' : 'scale(0.6)';
    if (over)
      melt = anchor.animate([from, { opacity: 0, transform: small }], {
        duration: 110,
        easing: 'ease-out',
        fill: 'forwards',
      });
    else {
      const back = springEasing(options.closeSpring ?? popoverClose);
      const animation = (melt = anchor.animate(
        [from, { ...from, offset: 0.12 }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'none' }],
        { duration: back.duration, easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)' },
      ));
      animation.onfinish = () => {
        if (melt !== animation) return;
        melt = undefined;
        // (Open again already, and about to take the button over once more.)
        if (!opened) covered.delete(anchor);
      };
    }
  }

  /**
   * Keep the surface at its seed, unseen, until the page has drawn the frame that opens it, then `start`.
   * That frame is the longest of all: the page lays the surface out, and its glass is read and drawn. An
   * animation runs from the start of the frame it's created in, and the browser runs these without the
   * page: after a frame of 160 ms on an iPhone a list was first seen at 92 % of its size.
   *
   * A stand-in holds it, since the glass follows running animations. The real ones are created after it,
   * not created here and moved: Safari with threaded animations misses a change of `startTime`, and shows
   * the first step until the animation is over (the rows of a list, too large and then suddenly right).
   */
  function afterFirstFrame(start: () => void) {
    const seeded = { transform: seedScale(), opacity: 0 };
    const held = (motion = [surface.animate([seeded, seeded], { duration: 1e6 })]);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        // (Closed meanwhile.)
        if (motion !== held) return;
        start();
        held[0].cancel();
      }),
    );
  }

  function show() {
    const from = interrupt();
    surface.hidden = false;
    if (topLayer && !surface.matches(':popover-open')) surface.showPopover();
    context();
    if (holder) followers.add(follow);
    place(true);
    surface.dataset.state = 'open';
    // The glass is read without the button from the start.
    if (cover && (anchor.matches('[data-glass-lens]') || anchor.querySelector('[data-glass-lens]'))) covered.add(anchor);
    // A style change the glass engine sees: a lens inside re-measures, finds the animation and
    // follows it frame by frame until it ends.
    surface.style.pointerEvents = '';
    if (reducedMotion()) {
      hand(true);
      motion = [surface.animate([{ opacity: from?.opacity ?? 0 }, { opacity: 1 }], { duration: 120 })];
      return;
    }
    if (from) open(from);
    else afterFirstFrame(open);
  }

  /** Grow to full size, from the seed or from where an interrupted animation left the surface. */
  function open(from?: { transform: string; opacity: string }) {
    hand(true);
    const grow = springTransform(options.openSpring ?? popoverOpen, from?.transform ?? seedScale(), 'none');
    motion = [
      surface.animate(grow.keyframes, grow.duration),
      surface.animate([{ opacity: from?.opacity ?? 0 }, { opacity: 1 }], { duration: 90, easing: 'linear' }),
    ];
    // The content is there from the first frame, and settles from a little larger as the surface grows.
    // (No fade of its own: the surface fades in over its first 90 ms. No blur: a filter on a large layer
    // costs a repaint every frame on some GPUs.)
    if (options.content && !from)
      motion.push(
        options.content.animate(
          [{ transform: 'scale(1.15)' }, { transform: 'none' }],
          { duration: 360, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        ),
      );
  }

  function hide() {
    const from = interrupt();
    surface.dataset.state = 'closed';
    hand(false);
    // A closing surface takes no presses, so a quick press can reach what's beneath it.
    surface.style.pointerEvents = 'none';
    const done = () => {
      if (opened) return;
      for (const animation of motion) animation.cancel();
      motion = [];
      if (topLayer && surface.matches(':popover-open')) surface.hidePopover();
      surface.hidden = true;
      followers.delete(follow);
    };
    if (reducedMotion()) {
      const fade = surface.animate([{ opacity: from?.opacity ?? 1 }, { opacity: 0 }], {
        duration: 100,
        fill: 'forwards',
      });
      motion = [fade];
      fade.onfinish = done;
      return;
    }
    const shrink = springTransform(options.closeSpring ?? popoverClose, from?.transform ?? 'none', seedScale());
    // It has visibly arrived well before the spring settles; fade out by then and hide.
    const fade = surface.animate(
      [{ opacity: from?.opacity ?? 1 }, { opacity: from?.opacity ?? 1, offset: 0.4 }, { opacity: 0 }],
      {
        duration: shrink.visible,
        fill: 'forwards',
      },
    );
    motion = [
      surface.animate(shrink.keyframes, { duration: shrink.duration, fill: 'forwards' }),
      fade,
    ];
    fade.onfinish = done;
  }

  function set(open: boolean) {
    if (opened === open) return;
    opened = open;
    if (open) show();
    else hide();
    options.onOpenChange?.(open);
  }

  const dismiss = (reason: 'outside' | 'escape' | 'hidden') => {
    if (options.onDismiss) options.onDismiss(reason);
    else {
      set(false);
      if (reason === 'escape') anchor.focus();
    }
  };
  // A mouse or pen press outside dismisses at once. A touch outside dismisses when it lifts as a
  // tap: if it becomes a scroll (the browser cancels it), the page scrolls with the surface still
  // open beside its anchor.
  let outsideTouch: number | null = null;
  const outside = (e: PointerEvent) => {
    const target = e.target as Node;
    return opened && !anchor.contains(target) && !surface.contains(target);
  };
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!outside(e)) return;
      if (options.absorb !== false && e.isPrimary && e.button === 0) absorbPress(e);
      if (e.pointerType === 'touch') outsideTouch = e.pointerId;
      else dismiss('outside');
    },
    { ...on, capture: true },
  );
  document.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== outsideTouch) return;
      outsideTouch = null;
      if (outside(e)) dismiss('outside');
    },
    { ...on, capture: true },
  );
  document.addEventListener('pointercancel', (e) => e.pointerId === outsideTouch && (outsideTouch = null), {
    ...on,
    capture: true,
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (!opened || e.key !== 'Escape' || e.defaultPrevented) return;
      e.preventDefault();
      dismiss('escape');
    },
    on,
  );
  // Scrolls that move the anchor without carrying the surface: an element scroller around it, the page
  // when the surface couldn't go in the top layer, or a sticky ancestor becoming stuck or coming loose.
  let pending = 0;
  document.addEventListener(
    'scroll',
    (e) => {
      if (!opened || pending) return;
      const target = e.target;
      const page = target === document || target === document.documentElement || target === document.body;
      const follow = followPage || !!sticky || keyboardMoving();
      if (page ? !follow : !(target instanceof Element && target.contains(anchor))) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        if (!opened) return;
        if (page && mode === 'fixed' && !keyboardMoving() && stuck()) return;
        // Scrolled out of its scroller's view: close rather than float over other content.
        if (!page && target instanceof Element) {
          const port = target.getBoundingClientRect(),
            b = anchor.getBoundingClientRect();
          if (b.bottom < port.top || b.top > port.bottom || b.right < port.left || b.left > port.right)
            return dismiss('hidden');
        }
        place();
      });
    },
    { ...on, capture: true, passive: true },
  );
  // A resized window or content re-places the surface, on the side it opened on. So does a phone's
  // keyboard coming or going, which only the visual viewport hears about; pinching the page larger
  // doesn't.
  const replace = () => opened && place();
  window.addEventListener('resize', replace, on);
  onLateLayout(replace, events.signal);
  // (iOS scrolls the page, Chrome only the visual viewport.)
  const vv = window.visualViewport;
  vv?.addEventListener('scroll', () => keyboardMoving() && replace(), on);
  vv?.addEventListener(
    'resize',
    () => {
      const typing = typingIn(surface);
      if (typing) keyboardAt = performance.now();
      if (typing || fitted || Math.abs(vv.scale - 1) < 0.01) replace();
    },
    on,
  );
  const resize = new ResizeObserver(() => opened && place(false, false));
  resize.observe(surface);

  surface.hidden = true;
  surface.dataset.state = 'closed';
  return {
    set,
    get open() {
      return opened;
    },
    get side() {
      return side;
    },
    place: () => replace(),
    dispose() {
      events.abort();
      resize.disconnect();
      cancelAnimationFrame(pending);
      for (const animation of motion) animation.cancel();
      motion = [];
      melt?.cancel();
      covered.delete(anchor);
      followers.delete(follow);
      if (topLayer && surface.matches(':popover-open')) surface.hidePopover();
    },
  };
}

/** Options for `bindPopover`. */
export interface PopoverBindingOptions extends Omit<PopoverOptions, 'onDismiss' | 'content'> {
  /** The surface's role. @default 'dialog' */
  role?: 'dialog' | 'menu';
}

/**
 * A button that opens a panel beside itself (a popover), or over itself with `cover` (iOS's action
 * sheet, which grows out of the button that asked): `anchorPopover` with the click, focus and ARIA
 * wired up. Focus moves into the panel when it opens and back when it closes; Escape, a press
 * outside, tabbing away and a press on anything marked `data-popover-close` close it. See
 * `GlassPopover` and `GlassActionSheet` for the React versions.
 */
export function bindPopover(button: HTMLElement, surface: HTMLElement, options: PopoverBindingOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const role = options.role ?? 'dialog';
  if (!surface.hasAttribute('role')) surface.setAttribute('role', role);
  surface.tabIndex = -1;
  button.setAttribute('aria-haspopup', role);
  button.setAttribute('aria-expanded', 'false');
  if (surface.id) button.setAttribute('aria-controls', surface.id);
  const popover = anchorPopover(button, surface, {
    ...options,
    onOpenChange: undefined,
    content: surface.querySelector<HTMLElement>('[data-popover-content]'),
    onDismiss: (reason) => set(false, reason === 'escape'),
  });
  function set(open: boolean, focus = open) {
    if (popover.open === open) return;
    const held = surface.contains(document.activeElement);
    button.setAttribute('aria-expanded', String(open));
    popover.set(open);
    if (open && focus) {
      const first = surface.querySelector<HTMLElement>('[autofocus]') ?? surface;
      first.focus({ preventScroll: true });
    } else if (!open && (focus || held)) button.focus({ preventScroll: true });
    options.onOpenChange?.(open);
  }
  button.addEventListener('click', () => set(!popover.open), on);
  surface.addEventListener('click', (e) => (e.target as Element).closest('[data-popover-close]') && set(false), on);
  surface.addEventListener(
    'focusout',
    (e) => {
      const next = e.relatedTarget as Node | null;
      if (popover.open && next && !surface.contains(next) && !button.contains(next)) set(false, false);
    },
    on,
  );
  return {
    /** Open or close; focus follows unless `focus` is false. */
    set,
    get open() {
      return popover.open;
    },
    /** The side the panel is open on. */
    get side() {
      return popover.side;
    },
    dispose() {
      events.abort();
      popover.dispose();
    },
  };
}
