import { isField, typingIn } from './viewport';

/**
 * The items of a list: links and buttons, less disabled ones (`disabled`, or
 * `aria-disabled="true"`), and anything marked `role="option"` or `role="menuitem"` that isn't
 * disabled.
 */
export const LIST_ITEMS =
  'a[href]:not([aria-disabled="true"]),button:not([disabled]):not([aria-disabled="true"]),' +
  '[role="option"]:not([aria-disabled="true"]),[role="menuitem"]:not([aria-disabled="true"])';

/** Options for `listNavigation`. */
export interface ListNavigationOptions {
  /** Selector for the items. @default LIST_ITEMS */
  items?: string;
  /** Arrow keys wrap from the last item to the first and back. @default true */
  loop?: boolean;
  /** Typing jumps to the next item whose text starts with what was typed. @default true */
  typeahead?: boolean;
  /** Called when the highlighted item changes. */
  onHighlight?: (item: HTMLElement | null) => void;
}

/** The handle `listNavigation` returns. */
export interface ListNavigation {
  /** The pickable items, in document order. */
  items(): HTMLElement[];
  /** The highlighted item. */
  readonly active: HTMLElement | null;
  /** Highlight one item (or none), without moving focus. */
  highlight(item: HTMLElement | null): void;
  /** Highlight and focus an item, or the first, last, next or previous one. */
  focus(target: HTMLElement | 'first' | 'last' | 'next' | 'previous'): HTMLElement | null;
  /** The item under a viewport point, if it is in this list. */
  itemAt(x: number, y: number): HTMLElement | null;
  /** Handle a key (arrows, Home, End, typeahead). Returns whether it was used. */
  key(event: KeyboardEvent): boolean;
  dispose(): void;
}

/**
 * One highlight (`data-active`) for a list of items, as iOS draws it: the item under the pointer,
 * or the focused one. Separate `:hover` and focus highlights showed two items at once after a
 * keyboard open, and cross-faded between rows as the pointer moved, which read as flicker.
 *
 * Focus roves: items get `tabindex="-1"`, the arrow keys move focus (skipping disabled items),
 * Home and End jump, and typing jumps to an item by its text. Moving the pointer over an item
 * highlights it and, when focus is already in the list, focuses it, so the keyboard carries on
 * from there. A search field in the list keeps focus and what's typed; the arrow keys lead from it into
 * the items. Feeds `key()` the key events it should answer; it listens for pointer and focus events
 * itself. The base for menus, selects and listboxes.
 */
export function listNavigation(list: HTMLElement, options: ListNavigationOptions = {}): ListNavigation {
  const selector = options.items ?? LIST_ITEMS,
    loop = options.loop ?? true;
  const events = new AbortController(),
    on = { signal: events.signal };
  let active: HTMLElement | null = null,
    typed = '',
    typedAt = 0;
  const every = () => Array.from(list.querySelectorAll<HTMLElement>(selector));
  // (A search field over the list may hide the rows that don't match.)
  const items = () => every().filter((item) => !item.hidden);
  for (const item of every()) item.tabIndex = -1;

  function highlight(item: HTMLElement | null) {
    if (item === active && (!item || 'active' in item.dataset)) return;
    for (const each of list.querySelectorAll<HTMLElement>('[data-active]'))
      if (each !== item) delete each.dataset.active;
    if (item) item.dataset.active = 'true';
    active = item;
    options.onHighlight?.(item);
  }
  function focus(target: HTMLElement | 'first' | 'last' | 'next' | 'previous') {
    const all = items();
    if (!all.length) return null;
    const at = active ? all.indexOf(active) : -1;
    let item: HTMLElement | undefined;
    if (typeof target !== 'string') item = target;
    else if (target === 'first') item = all[0];
    else if (target === 'last') item = all[all.length - 1];
    else {
      const step = target === 'next' ? 1 : -1;
      let next = at < 0 ? (step > 0 ? 0 : all.length - 1) : at + step;
      if (loop) next = (next + all.length) % all.length;
      item = all[Math.max(0, Math.min(all.length - 1, next))];
    }
    if (!item) return null;
    item.tabIndex = -1;
    highlight(item);
    item.focus({ preventScroll: false });
    return item;
  }
  function itemAt(x: number, y: number) {
    const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>(selector);
    return hit && list.contains(hit) ? hit : null;
  }
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return false;
    // In a field over the list, only the keys that lead into the list are its own.
    if (isField(e.target) && !/^(Arrow|Page)(Up|Down)$/.test(e.key)) return false;
    const move =
      e.key === 'ArrowDown'
        ? 'next'
        : e.key === 'ArrowUp'
          ? 'previous'
          : e.key === 'Home' || e.key === 'PageUp'
            ? 'first'
            : e.key === 'End' || e.key === 'PageDown'
              ? 'last'
              : undefined;
    if (move) {
      e.preventDefault();
      focus(move);
      return true;
    }
    if ((options.typeahead ?? true) && e.key.length === 1 && e.key !== ' ') {
      const now = performance.now();
      typed = now - typedAt > 700 ? e.key : typed + e.key;
      typedAt = now;
      const all = items(),
        query = typed.toLocaleLowerCase();
      // Repeating one letter cycles through the items that start with it.
      const repeat = query.length > 1 && [...query].every((c) => c === query[0]);
      const needle = repeat ? query[0] : query;
      const start = active ? all.indexOf(active) + (repeat || query.length === 1 ? 1 : 0) : 0;
      for (let i = 0; i < all.length; i++) {
        const item = all[(start + i) % all.length];
        if ((item.textContent ?? '').trim().toLocaleLowerCase().startsWith(needle)) {
          e.preventDefault();
          focus(item);
          return true;
        }
      }
      return false;
    }
    return false;
  }

  list.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      const item = itemAt(e.clientX, e.clientY);
      // Over a separator or a disabled item, nothing is highlighted.
      if (item === active) return;
      highlight(item);
      if (item && list.contains(document.activeElement) && !typingIn(list)) item.focus({ preventScroll: true });
    },
    on,
  );
  list.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && highlight(null), on);
  list.addEventListener(
    'focusin',
    (e) => {
      const item = (e.target as Element).closest?.<HTMLElement>(selector);
      if (item && list.contains(item)) highlight(item);
    },
    on,
  );
  // Items added later rove too.
  const added = new MutationObserver(() => {
    for (const item of every()) if (item.tabIndex !== -1) item.tabIndex = -1;
    if (active && !active.isConnected) highlight(null);
  });
  added.observe(list, { childList: true, subtree: true });

  return {
    items,
    get active() {
      return active;
    },
    highlight,
    focus,
    itemAt,
    key,
    dispose() {
      events.abort();
      added.disconnect();
    },
  };
}

/** Options for `pressDragSelect`. */
export interface PressDragOptions {
  /** Hold this long (ms) without moving to start a drag-select. Rida's menu: 0.16 s. @default 160 */
  hold?: number;
  /** A mouse or pen moving this far (px) while pressed starts one at once. @default 7 */
  slop?: number;
  /** A press became a drag-select (the hold elapsed or the pointer moved): open the list. */
  onStart: () => void;
  /** The item under a viewport point, or null. */
  itemAt: (x: number, y: number) => HTMLElement | null;
  /** The item under the pointer changed while dragging. */
  onHover?: (item: HTMLElement | null) => void;
  /** Released over an item. */
  onPick: (item: HTMLElement) => void;
  /** The browser took the pointer (a scroll began) during a drag-select. */
  onCancel?: () => void;
}

/**
 * Press a trigger, drag to an item and release to pick it, as iOS menus allow: a hold (or, with
 * a mouse, a short drag) opens the list, the item under the pointer is highlighted as it moves,
 * and releasing over one picks it, once the pointer has moved: a list that opens under the finger
 * isn't picked from by letting go. Releasing elsewhere leaves the list open. A quick press is
 * left to the trigger's own click.
 *
 * Touch: before the hold elapses, the page can still scroll from the trigger; once it has,
 * moves stop scrolling the page and drive the highlight instead. The trigger gets
 * `data-pressed` while held. Returns `consumeClick()`, true once for the click that ends a
 * drag-select (so the trigger doesn't also toggle).
 */
export function pressDragSelect(trigger: HTMLElement, options: PressDragOptions) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const hold = options.hold ?? 160,
    slop = options.slop ?? 7;
  let pointer: number | null = null,
    dragging = false,
    swallow = false,
    releasedAt = -Infinity,
    timer = 0,
    startX = 0,
    startY = 0,
    // Whether the pointer has gone anywhere since it went down.
    travelled = false,
    hovered: HTMLElement | null = null;
  const savedCallout = trigger.style.getPropertyValue('-webkit-touch-callout');
  trigger.style.setProperty('-webkit-touch-callout', 'none');

  function start() {
    if (dragging) return;
    dragging = true;
    swallow = true;
    options.onStart();
  }
  function hover(item: HTMLElement | null) {
    if (item === hovered) return;
    hovered = item;
    options.onHover?.(item);
  }
  function end() {
    clearTimeout(timer);
    pointer = null;
    hovered = null;
    delete trigger.dataset.pressed;
  }
  trigger.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      dragging = travelled = false;
      swallow = false;
      trigger.setPointerCapture(pointer);
      trigger.dataset.pressed = 'true';
      timer = window.setTimeout(start, hold);
    },
    on,
  );
  trigger.addEventListener(
    'pointermove',
    (e) => {
      if (pointer !== e.pointerId) return;
      travelled ||= Math.hypot(e.clientX - startX, e.clientY - startY) > slop;
      if (!dragging && e.pointerType !== 'touch' && travelled) start();
      if (dragging && travelled) hover(options.itemAt(e.clientX, e.clientY));
    },
    on,
  );
  trigger.addEventListener(
    'pointerup',
    (e) => {
      if (pointer !== e.pointerId) return;
      const picked = dragging && travelled ? options.itemAt(e.clientX, e.clientY) : null;
      releasedAt = performance.now();
      end();
      dragging = false;
      if (picked) options.onPick(picked);
    },
    on,
  );
  trigger.addEventListener(
    'pointercancel',
    (e) => {
      if (pointer !== e.pointerId) return;
      const was = dragging;
      end();
      dragging = false;
      swallow = false;
      if (was) options.onCancel?.();
    },
    on,
  );
  // Once held, a touch drives the highlight rather than scrolling the page (WebKit doesn't take a
  // runtime `touch-action` change for a touch already under way).
  trigger.addEventListener('touchmove', (e) => dragging && pointer !== null && e.cancelable && e.preventDefault(), {
    ...on,
    passive: false,
  });
  // No long-press context menu on the trigger while it's being held.
  trigger.addEventListener('contextmenu', (e) => pointer !== null && e.preventDefault(), on);
  return {
    /** True once for the click that ends a drag-select, which shouldn't toggle the trigger. */
    consumeClick() {
      // The click follows its pointerup at once; a stale flag (no click came) doesn't count.
      const was = swallow && performance.now() - releasedAt < 600;
      swallow = false;
      return was;
    },
    get dragging() {
      return dragging;
    },
    dispose() {
      end();
      events.abort();
      trigger.style.setProperty('-webkit-touch-callout', savedCallout);
    },
  };
}
