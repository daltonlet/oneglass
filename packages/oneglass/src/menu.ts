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
  /**
   * Open over the button, which melts into the panel, as iOS 27's menus do; `false` opens beside it.
   * @default true
   */
  cover?: boolean;
  /**
   * Whether a press outside only closes the menu, as in iOS: the button or link under it isn't
   * pressed. `false` lets it through.
   * @default true
   */
  absorb?: boolean;
  /** What the panel is: a menu of links and actions, or a select's list of options. @default 'menu' */
  role?: 'menu' | 'listbox';
  /** The item focus starts on when the panel opens from the keyboard. @default the first */
  start?: () => HTMLElement | null;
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
 * with `.lg-menu-content` (or `data-popover-content`) settles into place as it opens. See
 * `GlassMenu` for the React version.
 */
export function bindMenu(button: HTMLButtonElement, panel: HTMLElement, options: MenuOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const role = options.role ?? 'menu',
    itemRole = role === 'menu' ? 'menuitem' : 'option';
  button.setAttribute('aria-haspopup', role);
  button.setAttribute('aria-expanded', 'false');
  if (panel.id) button.setAttribute('aria-controls', panel.id);
  if (!panel.hasAttribute('role')) panel.setAttribute('role', role);
  const list = listNavigation(panel);
  const roles = () => {
    for (const item of panel.querySelectorAll<HTMLElement>('a,button'))
      if (!item.hasAttribute('role')) item.setAttribute('role', itemRole);
  };
  roles();
  const popover = anchorPopover(button, panel, {
    side: options.side,
    align: options.align,
    cover: options.cover ?? true,
    absorb: options.absorb,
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
      if (open) list.focus(options.start?.() ?? 'first');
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
      list.focus(options.start?.() ?? (e.key === 'ArrowDown' ? 'first' : 'last'));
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

/** Options for `bindSelect`. */
export interface SelectOptions extends Pick<MenuOptions, 'onOpenChange' | 'side' | 'align' | 'cover' | 'absorb'> {
  /** The chosen option's value. */
  value?: string;
  /** Called with the value the user picks. */
  onChange?: (value: string) => void;
  /** A hidden input kept in step, so the choice submits with a form. */
  field?: HTMLInputElement | null | (() => HTMLInputElement | null);
}

/**
 * A select: a button showing the chosen option, and a panel of options opening from it. `bindMenu`
 * with a listbox's roles, so it opens, drags, navigates and types ahead the same way.
 *
 * Markup: as for `bindMenu`, with `data-value` on each option (`button` elements). The chosen one
 * gets `aria-selected="true"`, and an element marked `data-select-value` in the button shows its
 * label (its `data-label`, else its text). See `GlassSelect` for the React version.
 */
export function bindSelect(button: HTMLButtonElement, panel: HTMLElement, options: SelectOptions = {}) {
  let value = options.value;
  const all = () => Array.from(panel.querySelectorAll<HTMLElement>('[data-value]')),
    chosen = () => all().find((option) => option.dataset.value === value) ?? null;
  function show() {
    for (const option of all()) {
      const selected = String(option.dataset.value === value);
      if (option.getAttribute('aria-selected') !== selected) option.setAttribute('aria-selected', selected);
    }
    const label = button.querySelector<HTMLElement>('[data-select-value]'),
      option = chosen(),
      text = option && (option.dataset.label ?? option.textContent ?? '').trim();
    if (label && text && label.textContent !== text) label.textContent = text;
    const field = typeof options.field === 'function' ? options.field() : options.field;
    if (field) field.value = value ?? '';
  }
  const menu = bindMenu(button, panel, {
    onOpenChange: options.onOpenChange,
    side: options.side,
    align: options.align,
    cover: options.cover,
    absorb: options.absorb,
    role: 'listbox',
    start: chosen,
    onSelect: (item) => {
      const next = item.dataset.value;
      if (next === undefined || next === value) return;
      value = next;
      show();
      options.onChange?.(next);
    },
  });
  show();
  return {
    /** Open or close; `focus` moves focus into the panel or back to the button. */
    set: menu.set,
    get open() {
      return menu.open;
    },
    /** Choose an option, without calling `onChange`. */
    choose(next: string | undefined) {
      value = next;
      show();
    },
    get value() {
      return value;
    },
    dispose: menu.dispose,
  };
}
