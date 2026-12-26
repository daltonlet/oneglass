import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  bindDialog,
  bindMenu,
  bindPopover,
  bindSelect,
  type DialogOptions,
  type GlassMaterial,
  type PopoverBindingOptions,
  type PresetName,
} from 'oneglass';
import { GlassButton } from './controls';
import { Glass } from './index';

/*
 * What opens over the page: menus, selects, popovers, action sheets, dialogs and sheets. Each is a
 * thin wrapper over an engine binding and the markup in `oneglass/controls.css`.
 */

const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Glass lying behind a panel's content; controls.css turns what lies over it with its scheme. */
function PanelGlass({ preset = 'regular', material }: Pick<PanelProps, 'preset' | 'material'>) {
  const scheme = preset === 'regular' ? 'backdrop' : undefined;
  return (
    <Glass as="span" className="lg-panel-glass" fixed={false} preset={preset} scheme={scheme} material={material} />
  );
}

interface PanelProps {
  /** Controlled open state. Pair with `onOpenChange`; omit to let it open itself. */
  open?: boolean;
  /** Called when it opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /**
   * The panel's glass: Apple's `regular` (which turns light or dark with what's behind it) by
   * default.
   * @default 'regular'
   */
  preset?: PresetName;
  /** Material parameters over the preset. */
  material?: GlassMaterial;
  className?: string;
}
interface TriggerProps extends PanelProps {
  /** The element whose press opens it: a `GlassButton`, or any single element. */
  trigger?: ReactNode;
}

/** Bind on mount and when `deps` change, keep `open` in step, and call the latest `onOpenChange`. */
function usePanel<T extends { set(open: boolean): void; readonly open: boolean; dispose(): void }>(
  { open, onOpenChange }: PanelProps,
  bind: (onOpenChange: (open: boolean) => void) => T | undefined,
  deps: unknown[],
): RefObject<T | null> {
  const control = useRef<T | null>(null),
    change = useRef(onOpenChange);
  change.current = onOpenChange;
  useClientLayoutEffect(() => {
    const bound = bind((next) => change.current?.(next));
    control.current = bound ?? null;
    return () => {
      bound?.dispose();
      control.current = null;
    };
  }, deps);
  useClientLayoutEffect(() => {
    if (open !== undefined && control.current && control.current.open !== open) control.current.set(open);
  }, [open, ...deps]);
  return control;
}

/** Something to press in a dialog or action sheet. */
export interface GlassAction {
  label: string;
  /**
   * `destructive` is red. `cancel` is what Escape presses in a dialog that can't be dismissed.
   */
  role?: 'cancel' | 'destructive';
  /** Called when it's pressed; the panel closes by itself. */
  onSelect?: () => void;
  disabled?: boolean;
}
const actionButton = (action: GlassAction, i: number, close: 'data-dialog-close' | 'data-popover-close') => (
  <button
    key={`${action.label}-${i}`}
    type="button"
    className="lg-action"
    data-role={action.role}
    disabled={action.disabled}
    onClick={() => action.onSelect?.()}
    {...{ [close]: '' }}
  >
    {action.label}
  </button>
);

export interface GlassDialogProps extends TriggerProps {
  title: string;
  /** A sentence or two under the title. */
  message?: ReactNode;
  /**
   * The buttons: two share a row, more stack.
   * @default a single OK, or none when there are `children`
   */
  actions?: GlassAction[];
  /** Content between the message and the buttons, such as a field. */
  children?: ReactNode;
  /**
   * Whether a press outside or Escape closes it.
   * @default true when it has no actions
   */
  dismissible?: boolean;
  /** The panel's width in CSS px. @default 320 */
  width?: number;
}
/**
 * An alert or a small dialog in the middle of the screen, after iOS 27's: glass over a dimmed page.
 * It's a native modal `<dialog>`, so focus stays in it and returns to where it was.
 */
export function GlassDialog({ trigger, title, message, children, dismissible, width, ...props }: GlassDialogProps) {
  const id = useId();
  const actions = props.actions ?? (children ? [] : [{ label: 'OK' }]);
  return (
    <Modal
      {...props}
      trigger={trigger}
      presentation="alert"
      dismissible={dismissible ?? !actions.length}
      labelledBy={`${id}t`}
      describedBy={message ? `${id}m` : undefined}
      style={width ? ({ '--lg-dialog-width': `${width}px` } as CSSProperties) : undefined}
    >
      <div className="lg-panel-content">
        <div className="lg-alert-text">
          <h2 className="lg-panel-title" id={`${id}t`}>
            {title}
          </h2>
          {message && (
            <p className="lg-panel-message" id={`${id}m`}>
              {message}
            </p>
          )}
        </div>
        {children && <div className="lg-alert-body">{children}</div>}
        <div className="lg-actions" data-stacked={actions.length > 2 ? '' : undefined}>
          {actions.map((action, i) => actionButton(action, i, 'data-dialog-close'))}
        </div>
      </div>
    </Modal>
  );
}

export interface GlassSheetProps extends TriggerProps {
  /** The sheet's heading, and its accessible name. */
  title?: string;
  /** Its accessible name when it has no `title`. */
  'aria-label'?: string;
  children?: ReactNode;
  /**
   * How tall it is: its content's height, about half the screen, or nearly all of it.
   * @default 'fit'
   */
  detent?: 'fit' | 'medium' | 'large';
  /** Whether a press outside, Escape or a drag down closes it. @default true */
  dismissible?: boolean;
}
/** A sheet of glass that slides up from the bottom and is dragged away, after iOS 27's. */
export function GlassSheet({ trigger, title, children, detent = 'fit', dismissible, ...props }: GlassSheetProps) {
  const id = useId();
  return (
    <Modal
      {...props}
      trigger={trigger}
      presentation="sheet"
      dismissible={dismissible}
      detent={detent}
      label={title ? undefined : props['aria-label']}
      labelledBy={title ? id : undefined}
    >
      <div className="lg-sheet-grabber" />
      <div className="lg-sheet-content">
        {title && (
          <h2 className="lg-panel-title" id={id}>
            {title}
          </h2>
        )}
        {children}
      </div>
    </Modal>
  );
}

/** The dialog, its scrim and its panel of glass, opened by the trigger. */
function Modal({
  trigger,
  presentation,
  dismissible,
  detent,
  label,
  labelledBy,
  describedBy,
  preset,
  material,
  className,
  style,
  children,
  ...props
}: TriggerProps &
  Pick<DialogOptions, 'presentation' | 'dismissible'> & {
    detent?: string;
    label?: string;
    labelledBy?: string;
    describedBy?: string;
    style?: CSSProperties;
    children: ReactNode;
  }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const control = usePanel(
    props,
    (onOpenChange) => bindDialog(dialog.current!, { presentation, dismissible, onOpenChange }),
    [presentation, dismissible],
  );
  return (
    <>
      {trigger && (
        <span className="lg-trigger" onClick={() => control.current?.set(true)}>
          {trigger}
        </span>
      )}
      <dialog
        ref={dialog}
        className={className ? `lg-dialog ${className}` : 'lg-dialog'}
        style={style}
        data-glass-exclude=""
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
      >
        <div className="lg-dialog-scrim" />
        <div className="lg-dialog-place">
          <div className="lg-panel lg-dialog-panel" data-detent={detent}>
            <PanelGlass preset={preset} material={material} />
            {children}
          </div>
        </div>
      </dialog>
    </>
  );
}

/** A panel anchored to its trigger. */
function Anchored({
  trigger,
  side,
  align,
  cover,
  absorb,
  label,
  labelledBy,
  className,
  preset,
  material,
  children,
  ...props
}: TriggerProps &
  Pick<PopoverBindingOptions, 'side' | 'align' | 'cover' | 'absorb'> & {
    label?: string;
    labelledBy?: string;
    children: ReactNode;
  }) {
  const id = useId(),
    host = useRef<HTMLSpanElement>(null),
    panel = useRef<HTMLDivElement>(null);
  usePanel(
    props,
    (onOpenChange) => {
      const button = host.current?.firstElementChild as HTMLElement | null;
      return button ? bindPopover(button, panel.current!, { side, align, cover, absorb, onOpenChange }) : undefined;
    },
    [side, align, cover, absorb],
  );
  return (
    <>
      <span className="lg-trigger" ref={host}>
        {trigger}
      </span>
      <div
        id={id}
        ref={panel}
        className={className}
        role="dialog"
        aria-label={label}
        aria-labelledby={labelledBy}
        data-glass-exclude=""
        hidden
      >
        <PanelGlass preset={preset} material={material} />
        {children}
      </div>
    </>
  );
}

export interface GlassPopoverProps extends TriggerProps {
  /** The panel's accessible name. */
  'aria-label'?: string;
  children?: ReactNode;
  /** The side it opens on when it fits there. @default 'below' */
  side?: 'below' | 'above';
  /** Which edges of the trigger and panel line up. @default 'center' */
  align?: 'start' | 'end' | 'center' | 'auto';
  /**
   * Whether a press outside only closes it, as in iOS: the button or link under it isn't pressed.
   * `false` lets it through.
   * @default true
   */
  absorb?: boolean;
}
/**
 * A panel of anything beside the element that opens it. A press on something marked
 * `data-popover-close` inside closes it.
 */
export function GlassPopover({
  children,
  align = 'center',
  className,
  'aria-label': label,
  ...props
}: GlassPopoverProps) {
  return (
    <Anchored
      {...props}
      align={align}
      label={label}
      className={`lg-panel lg-popover${className ? ` ${className}` : ''}`}
    >
      <div className="lg-panel-content">{children}</div>
    </Anchored>
  );
}

export interface GlassActionSheetProps extends TriggerProps {
  /** What the choice is about. */
  title?: string;
  message?: ReactNode;
  actions: GlassAction[];
  /** The side it grows toward when it fits there. @default 'above' */
  side?: 'below' | 'above';
  /** Which edges of the trigger and panel line up. @default 'center' */
  align?: 'start' | 'end' | 'center' | 'auto';
}
/**
 * A choice of actions that grows out of the button that asked for it, as iOS 27's confirmation
 * dialogs do. A press outside dismisses it, so it needs no Cancel.
 */
export function GlassActionSheet({
  title,
  message,
  actions,
  side = 'above',
  align = 'center',
  className,
  ...props
}: GlassActionSheetProps) {
  const id = useId();
  return (
    <Anchored
      {...props}
      cover
      side={side}
      align={align}
      labelledBy={title ? id : undefined}
      className={`lg-panel lg-action-sheet${className ? ` ${className}` : ''}`}
    >
      <div className="lg-panel-content" data-popover-content="">
        {(title || message) && (
          <div className="lg-action-sheet-text">
            {title && (
              <h2 className="lg-panel-title" id={id}>
                {title}
              </h2>
            )}
            {message && <p className="lg-panel-message">{message}</p>}
          </div>
        )}
        {actions.map((action, i) => actionButton(action, i, 'data-popover-close'))}
      </div>
    </Anchored>
  );
}

const check = (
  <svg className="lg-menu-check" viewBox="0 0 14 14" fill="none" aria-hidden="true">
    <path
      d="m2 7.6 3.3 3.6L12 2.8"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
const row = (item: { icon?: ReactNode; label: string; description?: string }) => (
  <>
    {item.icon && <span className="lg-menu-item-icon">{item.icon}</span>}
    <span className="lg-menu-item-label">
      {item.label}
      {item.description && <span className="lg-menu-item-detail">{item.description}</span>}
    </span>
  </>
);

/** An entry in a `GlassMenu`: a link (`href`) or an action (`onSelect`). */
export interface GlassMenuItem {
  /** The item's text. */
  label: string;
  /** A second line under the label. */
  description?: string;
  /** Makes the item a link. */
  href?: string;
  /** Called when the item is picked (click, Enter, or release after press-and-drag). */
  onSelect?: () => void;
  /** A checkmark for an option that is on; `false` keeps its place. */
  checked?: boolean;
  /** A destructive action, in red. */
  destructive?: boolean;
  /** Draw a separator line above this item. */
  separator?: boolean;
  /** A small heading above this item, for the group it starts. */
  heading?: string;
  /** Shown but not pickable. */
  disabled?: boolean;
  /** An icon before the label: any element, sized 20 × 20 by `.lg-menu-item-icon`. */
  icon?: ReactNode;
}
interface AnchorProps extends PanelProps {
  /**
   * The side the panel opens on when it fits there; chosen once per opening, never flipped while
   * open.
   * @default 'below'
   */
  side?: 'below' | 'above';
  /** Which edges of the button and panel line up. @default 'auto' (the panel opens inward) */
  align?: 'start' | 'end' | 'center' | 'auto';
  /**
   * Open over the button, which melts into the panel, as iOS 27's menus do; `false` opens beside it.
   * @default true
   */
  cover?: boolean;
  /**
   * Whether a press outside only closes it, as in iOS: the button or link under it isn't pressed.
   * `false` lets it through.
   * @default true
   */
  absorb?: boolean;
}
export interface GlassMenuProps extends AnchorProps {
  /** The button's content: text, an icon, or both. */
  label: ReactNode;
  /** Accessible name for the button and panel, when `label` isn't plain text. */
  'aria-label'?: string;
  items: GlassMenuItem[];
}
/**
 * A round glass button that opens a panel of links or actions, after the iOS contents menu. Press
 * and hold, drag to an item and release to pick it. Escape and outside presses close it; arrow
 * keys move between items.
 */
export function GlassMenu({
  label,
  'aria-label': ariaLabel,
  items,
  preset = 'regular',
  material,
  side,
  align,
  cover,
  absorb,
  className,
  ...props
}: GlassMenuProps) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    latest = useRef(items);
  latest.current = items;
  usePanel(
    props,
    (onOpenChange) => bindMenu(button.current!, panel.current!, { side, align, cover, absorb, onOpenChange }),
    [side, align, cover, absorb],
  );
  const name = ariaLabel ?? (typeof label === 'string' ? label : undefined);
  // The glass lies behind its label, so it has to be asked; controls.css turns what lies over it.
  const scheme = preset === 'regular' ? 'backdrop' : undefined;
  return (
    <div className={className ? `lg-menu ${className}` : 'lg-menu'}>
      <button type="button" className="lg-menu-button" ref={button} aria-label={ariaLabel}>
        <Glass
          as="span"
          className="lg-menu-glass"
          preset={preset}
          scheme={scheme}
          material={{ radius: 24, ...material }}
        />
        <span data-glass-exclude>{label}</span>
      </button>
      <div id={id} className="lg-menu-panel" role="menu" aria-label={name} ref={panel} hidden>
        <Glass
          as="span"
          className="lg-menu-glass"
          preset={preset}
          scheme={scheme}
          material={{ radius: 33, ...material }}
        />
        <div className="lg-menu-content" data-glass-exclude>
          {items.map((item, i) => {
            const shared = {
              className: 'lg-menu-item',
              onClick: () => latest.current[i]?.onSelect?.(),
              'data-destructive': item.destructive ? '' : undefined,
              ...(item.checked !== undefined && { role: 'menuitemcheckbox', 'aria-checked': item.checked }),
            };
            const content = (
              <>
                {item.checked !== undefined && check}
                {row(item)}
              </>
            );
            return (
              <Fragment key={`${item.label}-${i}`}>
                {item.separator && <hr className="lg-menu-separator" />}
                {item.heading && (
                  <div className="lg-menu-heading" role="presentation">
                    {item.heading}
                  </div>
                )}
                {item.href ? (
                  // A disabled link loses its href, so it can't be focused or followed.
                  <a
                    {...shared}
                    href={item.disabled ? undefined : item.href}
                    aria-disabled={item.disabled || undefined}
                  >
                    {content}
                  </a>
                ) : (
                  <button type="button" {...shared} disabled={item.disabled}>
                    {content}
                  </button>
                )}
              </Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface GlassSelectOption {
  value: string;
  label: string;
  /** A second line under the label, in the list only. */
  description?: string;
  /** An icon before the label: any element, sized 20 × 20. */
  icon?: ReactNode;
  disabled?: boolean;
}
export interface GlassSelectProps extends AnchorProps {
  /** Accessible name. */
  label: string;
  options: GlassSelectOption[];
  /** Controlled value. Pair with `onChange`; omit for an uncontrolled select. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Shown while nothing is chosen. @default 'Select' */
  placeholder?: string;
  /** Submit the choice with a form under this name. */
  name?: string;
  disabled?: boolean;
  /** 28, 32 or 40 px tall. @default 'lg' */
  size?: 'sm' | 'md' | 'lg';
}
/**
 * A select: a glass button showing the chosen option, and a menu of options with a checkmark by
 * it. Everything the menu does works here: press, drag and release, arrow keys, typing to jump.
 */
export function GlassSelect({
  label,
  options,
  value,
  defaultValue,
  onChange,
  placeholder = 'Select',
  name,
  disabled,
  size,
  preset,
  material,
  side,
  align,
  cover,
  absorb,
  className,
  ...props
}: GlassSelectProps) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    latest = useRef(onChange);
  latest.current = onChange;
  const [own, setOwn] = useState(defaultValue),
    // A controlled select whose owner keeps the old value shows it again.
    [, refresh] = useReducer((n: number) => n + 1, 0);
  const current = value ?? own,
    chosen = options.find((option) => option.value === current);
  const control = usePanel(
    props,
    (onOpenChange) =>
      bindSelect(button.current!, panel.current!, {
        side,
        align,
        cover,
        absorb,
        value: current,
        onOpenChange,
        onChange(next) {
          setOwn(next);
          refresh();
          latest.current?.(next);
        },
      }),
    [side, align, cover, absorb],
  );
  useClientLayoutEffect(() => control.current?.choose(current));
  return (
    <div className={className ? `lg-select ${className}` : 'lg-select'}>
      <GlassButton
        ref={button}
        size={size}
        disabled={disabled}
        aria-label={chosen ? `${label}, ${chosen.label}` : label}
      >
        <span className="lg-select-face">
          <span className="lg-select-value" data-placeholder={chosen ? undefined : ''}>
            {chosen?.label ?? placeholder}
          </span>
          <svg className="lg-select-chevrons" viewBox="0 0 10 14" fill="none" aria-hidden="true">
            <path
              d="M1.6 5 5 1.6 8.4 5M1.6 9 5 12.4 8.4 9"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </GlassButton>
      {name && <input type="hidden" name={name} value={current ?? ''} disabled={disabled} />}
      <div id={id} className="lg-menu-panel" role="listbox" aria-label={label} ref={panel} hidden>
        <Glass
          as="span"
          className="lg-menu-glass"
          preset={preset ?? 'regular'}
          scheme={(preset ?? 'regular') === 'regular' ? 'backdrop' : undefined}
          material={{ radius: 33, ...material }}
        />
        <div className="lg-menu-content" data-glass-exclude>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              className="lg-menu-item"
              data-value={option.value}
              data-label={option.label}
              aria-selected={option.value === current}
              disabled={option.disabled}
            >
              {check}
              {row(option)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
