import { listNavigation, pressDragSelect } from './list-navigation';
import { anchorPopover, type PopoverSide } from './popover';

/** Options for `bindMenu`. */
export interface MenuOptions {
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Called with the item a press-and-drag or a click picked, before its own click runs. */
  onSelect?: (item: HTMLElement) => void;
  /** The side to open on when the panel fits there. @default 'below' */
  side?: PopoverSide;
  /** Which edges of the button and panel line up. @default 'auto' (the panel opens inward) */
  align?: 'start' | 'end' | 'center' | 'auto';
}

/**
 * A button that opens a panel of links or actions, after the iOS 26 contents menu. Built from
 * three primitives a select or listbox can share: `anchorPopover` (the panel in the top layer,
 * beside the button, on a side chosen once at open, carried with the page as it scrolls, grown
 * from the button on the compositor), `listNavigation` (one highlight, roving focus, typeahead)
 * and `pressDragSelect` (press, drag to an item, release to pick).
 *
 * Input: a click toggles it; press and hold (or press and drag) opens it, and releasing over an
 * item picks it. Arrow keys open it from the button and move between items, Home and End jump,
 * typing jumps to an item, Escape closes and returns focus to the button, and a press outside or
 * tabbing away closes it.
 *
 * Markup: a `button` and a panel element (any element; it gets `popover="manual"` and
 * `role="menu"`) whose `a[href]` and `button` descendants are the items. An element inside it
 * with `.lg-menu-content` (or `data-popover-content`) fades and settles in as it opens. See
 * `GlassMenu` for the React version.
 */
export function bindMenu(button: HTMLButtonElement, panel: HTMLElement, options: MenuOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  if (panel.id) button.setAttribute('aria-controls', panel.id);
  if (!panel.hasAttribute('role')) panel.setAttribute('role', 'menu');
  const list = listNavigation(panel);
  const roles = () => {
    for (const item of panel.querySelectorAll<HTMLElement>('a,button'))
      if (!item.hasAttribute('role')) item.setAttribute('role', 'menuitem');
  };
  roles();
  const popover = anchorPopover(button, panel, {
    side: options.side,
    align: options.align,
    content: panel.querySelector<HTMLElement>('[data-popover-content],.lg-menu-content'),
    onDismiss: (reason) => set(false, reason === 'escape'),
  });

  function set(open: boolean, focus = false) {
    if (popover.open !== open) {
      button.setAttribute('aria-expanded', String(open));
      if (open) roles();
      else {
        list.highlight(null);
        // Focus doesn't stay in a panel that is going away.
        if (!focus && panel.contains(document.activeElement)) button.focus({ preventScroll: true });
      }
      popover.set(open);
      options.onOpenChange?.(open);
    }
    if (focus) {
      if (open) list.focus('first');
      else button.focus({ preventScroll: true });
    }
  }

  const press = pressDragSelect(button, {
    onStart: () => set(true),
    itemAt: list.itemAt,
    onHover: list.highlight,
    onPick: (item) => {
      options.onSelect?.(item);
      item.click();
    },
    onCancel: () => set(false),
  });
  button.addEventListener(
    'click',
    (e) => {
      // A press that opened the menu by holding has already done its work.
      if (press.consumeClick()) return;
      // From the keyboard, focus goes into the menu.
      set(!popover.open, e.detail === 0);
    },
    on,
  );
  button.addEventListener(
    'keydown',
    (e) => {
      if (popover.open || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
      e.preventDefault();
      set(true);
      list.focus(e.key === 'ArrowDown' ? 'first' : 'last');
    },
    on,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (!popover.open || e.defaultPrevented) return;
      if (panel.contains(document.activeElement) || button === document.activeElement) list.key(e);
    },
    on,
  );
  panel.addEventListener(
    'click',
    (e) => {
      const item = (e.target as Element).closest<HTMLElement>('a,button');
      if (!item || !panel.contains(item)) return;
      if (e.isTrusted) options.onSelect?.(item);
      // Enter or Space on an item returns focus to the button; a press-and-drag pick (the
      // untrusted click above) and a tap leave focus alone.
      set(false, e.isTrusted && e.detail === 0);
    },
    on,
  );
  // Tabbing out of the panel closes it.
  panel.addEventListener(
    'focusout',
    (e) => {
      const next = e.relatedTarget as Node | null;
      if (popover.open && next && !panel.contains(next) && !button.contains(next)) set(false);
    },
    on,
  );
  return {
    /** Open or close; `focus` moves focus into the panel or back to the button. */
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
      press.dispose();
      list.dispose();
      popover.dispose();
    },
  };
}
