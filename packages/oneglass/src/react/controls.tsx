import {
  Fragment,
  forwardRef,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ComponentPropsWithoutRef,
  type ComponentPropsWithRef,
  type CSSProperties,
  type ElementType,
  type ForwardedRef,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import {
  bindInput,
  bindPageControl,
  bindPress,
  bindSegmented,
  bindStepper,
  bindToolbar,
  thumbRest,
  type GlassMaterial,
  type Lens,
  type PresetName,
} from 'oneglass';
import { Glass } from './index';

/*
 * Apple's controls, after Glisse's specs, each a thin wrapper over the engine's bindings and the
 * markup in `oneglass/controls.css` (which they need).
 */

const useClientLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

function assign<T>(ref: ForwardedRef<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}

const icon = (path: ReactNode, size = 16) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {path}
  </svg>
);
const minus = icon(<path d="M3.5 8h9" />);
const plus = icon(<path d="M8 3.5v9M3.5 8h9" />);
const magnifier = icon(
  <>
    <circle cx="7" cy="7" r="4.6" />
    <path d="m10.4 10.4 3.1 3.1" />
  </>,
);
const clearGlyph = (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <circle cx="7" cy="7" r="7" fill="currentColor" opacity="0.5" />
    <path d="m4.7 4.7 4.6 4.6m0-4.6-4.6 4.6" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

/** Props for `GlassSpinner`. */
export interface GlassSpinnerProps {
  /** 16, 20 or 32 px. @default 'md' */
  size?: 'sm' | 'md' | 'lg';
  /** Read by screen readers. @default 'Loading' */
  label?: string;
  className?: string;
  style?: CSSProperties;
}
/** An iOS activity indicator: eight spokes in the current text color. */
export function GlassSpinner({ size = 'md', label = 'Loading', className, style }: GlassSpinnerProps) {
  return (
    <span
      className={className ? `lg-spinner ${className}` : 'lg-spinner'}
      role="status"
      aria-label={label}
      data-size={size}
      style={style}
    >
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

interface GlassButtonOwnProps {
  /**
   * `glass` is Apple's control glass (`field`) that answers a press; `filled` is a solid accent
   * capsule.
   * @default 'glass'
   */
  variant?: 'glass' | 'filled';
  /** A destructive action: a red filled capsule. */
  destructive?: boolean;
  /** The label's color on glass, or the fill of a filled button. Any CSS color. */
  tint?: string;
  /** 28, 32 or 40 px tall. @default 'lg' */
  size?: 'sm' | 'md' | 'lg';
  /** A 20 px icon before the label; alone (no children), a round icon button, which needs `aria-label`. */
  icon?: ReactNode;
  /** Shows a spinner before the label, the button growing to make room. */
  loading?: boolean;
  /** The glass, for the `glass` variant. @default 'field' */
  preset?: PresetName;
  /** Material parameters over the preset, for the `glass` variant. */
  material?: GlassMaterial;
}
/**
 * Props for `GlassButton`: its own, and those of what it renders, a `<button>` unless `href` or `as`
 * says otherwise (`GlassButtonProps<'a'>`, `GlassButtonProps<typeof Link>`).
 */
export type GlassButtonProps<T extends ElementType = 'button'> = GlassButtonOwnProps & {
  /**
   * The element or component to render: a router's link, for navigation without a page load. It has to
   * pass `ref`, `className`, `style` and `data-*` on to its element.
   * @default 'button', or 'a' with an `href`
   */
  as?: T;
} & Omit<ComponentPropsWithoutRef<T>, keyof GlassButtonOwnProps | 'as' | 'color'>;
type RefOf<T extends ElementType> = ComponentPropsWithRef<T> extends { ref?: infer R } ? R : never;
interface GlassButtonComponent {
  /** A link that looks and presses like the button. */
  (props: GlassButtonProps<'a'> & { as?: 'a'; href: string; ref?: RefOf<'a'> }): ReactNode;
  <T extends ElementType = 'button'>(props: GlassButtonProps<T> & { ref?: RefOf<T> }): ReactNode;
}
/**
 * A button in Apple's control glass, which grows, flexes and lights up under a press (or a
 * filled accent capsule that does the same). With an `href` it's a link that looks and feels the
 * same; `as` renders a router's link. Needs `oneglass/controls.css`.
 *
 * @example
 * <GlassButton icon={<Share />}>Share</GlassButton>
 * <GlassButton variant="filled" onClick={save}>Save</GlassButton>
 * <GlassButton href="https://example.com">Website</GlassButton>
 * <GlassButton as={Link} href="/settings">Settings</GlassButton>
 */
export const GlassButton = forwardRef(function GlassButton(
  {
    as,
    variant = 'glass',
    destructive,
    tint,
    size = 'lg',
    icon: leading,
    loading,
    preset = 'field',
    material,
    className,
    style,
    children,
    ...rest
  }: GlassButtonProps<ElementType>,
  ref: ForwardedRef<HTMLElement>,
) {
  const Element = (as ?? (rest.href === undefined ? 'button' : 'a')) as ElementType;
  const filled = variant === 'filled' || destructive;
  const host = useRef<HTMLElement | null>(null);
  // A filled button has no lens to answer the press, so it binds the press itself.
  useClientLayoutEffect(() => {
    if (!filled || !host.current) return;
    const press = bindPress(host.current);
    return () => press.dispose();
  }, [filled, Element]);
  const content = (
    <>
      {leading && (
        <span className="lg-button-icon" aria-hidden="true">
          {leading}
        </span>
      )}
      <span className="lg-button-spinner" aria-hidden="true">
        {loading !== undefined && <GlassSpinner size="sm" label="" />}
      </span>
      {children != null && children !== false && <span>{children}</span>}
    </>
  );
  const props = {
    ...(Element === 'button' && { type: 'button' }),
    ...rest,
    className: className ? `lg-button ${className}` : 'lg-button',
    'data-variant': filled ? 'filled' : 'glass',
    'data-size': size,
    'data-destructive': destructive ? '' : undefined,
    'data-icon-only': leading && (children == null || children === false) ? '' : undefined,
    'data-loading': loading ? '' : undefined,
    'aria-busy': loading || undefined,
    style: (tint ? { ...style, [filled ? '--lg-tint' : '--lg-button-ink']: tint } : style) as CSSProperties,
  };
  const setRef = (element: HTMLElement | null) => {
    host.current = element;
    assign(ref, element);
  };
  if (filled)
    return (
      <Element {...props} ref={setRef}>
        {content}
      </Element>
    );
  return (
    <Glass as={Element} preset={preset} material={material} interactive {...props} ref={setRef}>
      {content}
    </Glass>
  );
}) as GlassButtonComponent;

/** A segment of a `GlassSegmentedControl`. */
export interface GlassSegment {
  /** Submitted with forms, and passed to `onChange`. */
  value: string;
  label: ReactNode;
}
/** Props for `GlassSegmentedControl`. */
export interface GlassSegmentedControlProps {
  /** Accessible name for the group. */
  label: string;
  /** The segments: values that are their own labels, or `{ value, label }`. */
  items: (string | GlassSegment)[];
  /** Controlled selection (a segment's value). Pair with `onChange`. */
  value?: string;
  /** Initial selection when uncontrolled. @default the first segment */
  defaultValue?: string;
  /** Called with the picked segment's value. */
  onChange?: (value: string) => void;
  /** Submit with forms under this name. */
  name?: string;
  /** 28, 32 or 40 px tall. @default 'md' */
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}
/**
 * An iOS segmented control: a control-glass track whose white selection slides to the picked
 * segment, and lifts into a glass lens you can drag across them. Arrow keys move it. Needs
 * `oneglass/controls.css`.
 *
 * @example
 * <GlassSegmentedControl label="View" items={['Day', 'Week', 'Month']} value={view} onChange={setView} />
 */
export function GlassSegmentedControl({
  label,
  items,
  value,
  defaultValue,
  onChange,
  name,
  size = 'md',
  disabled,
  className,
  style,
}: GlassSegmentedControlProps) {
  const segments = items.map((item) => (typeof item === 'string' ? { value: item, label: item } : item));
  const indexOf = (v: string | undefined) =>
    Math.max(
      0,
      segments.findIndex((s) => s.value === v),
    );
  const root = useRef<HTMLDivElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    field = useRef<HTMLInputElement>(null),
    lens = useRef<Lens | null>(null),
    control = useRef<ReturnType<typeof bindSegmented> | null>(null),
    initial = useRef(indexOf(value ?? defaultValue)),
    values = useRef(segments.map((s) => s.value)),
    change = useRef(onChange);
  change.current = onChange;
  values.current = segments.map((s) => s.value);
  const count = segments.length;
  useClientLayoutEffect(() => {
    const bound = bindSegmented(
      root.current!,
      thumb.current!,
      control.current?.selected ?? initial.current,
      (i) => change.current?.(values.current[i]),
      { lens: () => lens.current, field: () => field.current },
    );
    control.current = bound;
    return () => bound.dispose();
  }, [count]);
  useClientLayoutEffect(() => {
    if (value !== undefined) control.current?.set(indexOf(value));
  }, [value]);
  const selected = control.current?.selected ?? initial.current;
  return (
    // The control is the track's lens, so no glass reads its labels; the selection's lens is inside.
    <Glass
      as="div"
      ref={root}
      preset="field"
      className={className ? `lg-segmented ${className}` : 'lg-segmented'}
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-size={size}
      style={style}
    >
      <span data-glass-exclude className="lg-segmented-thumb" ref={thumb}>
        <Glass
          as="span"
          className="lg-thumb-surface"
          material={thumbRest}
          lensRef={(attached: Lens | null) => {
            lens.current = attached;
            if (attached) control.current?.refresh();
          }}
        />
      </span>
      {segments.map((segment, i) => (
        <button
          key={segment.value}
          type="button"
          role="radio"
          className="lg-segment"
          data-value={segment.value}
          aria-checked={i === selected}
          tabIndex={i === selected ? 0 : -1}
          disabled={disabled}
        >
          {segment.label}
        </button>
      ))}
      {name && <input ref={field} type="hidden" name={name} defaultValue={segments[selected]?.value} />}
    </Glass>
  );
}

/** Props for `GlassCheckbox`. */
export interface GlassCheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange'> {
  /** Shows a dash: some of what it stands for is checked. */
  indeterminate?: boolean;
  /** Called with the new state. */
  onChange?: (checked: boolean) => void;
  /** The label beside it. */
  children?: ReactNode;
}
/** A 20 px checkbox, filled with the accent when checked, on a native input. Needs `oneglass/controls.css`. */
export const GlassCheckbox = forwardRef(function GlassCheckbox(
  { indeterminate, onChange, children, className, style, ...rest }: GlassCheckboxProps,
  ref: ForwardedRef<HTMLInputElement>,
) {
  const input = useRef<HTMLInputElement | null>(null);
  useClientLayoutEffect(() => {
    if (input.current) input.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  const box = (
    <input
      {...rest}
      ref={(element) => {
        input.current = element;
        assign(ref, element);
      }}
      type="checkbox"
      className={children == null && className ? `lg-checkbox ${className}` : 'lg-checkbox'}
      style={children == null ? style : undefined}
      onChange={(e) => onChange?.(e.currentTarget.checked)}
    />
  );
  if (children == null) return box;
  return (
    <label className={className ? `lg-choice ${className}` : 'lg-choice'} style={style}>
      {box}
      {children}
    </label>
  );
});

/** An option of a `GlassRadioGroup`. */
export interface GlassRadioItem {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}
/** Props for `GlassRadioGroup`. */
export interface GlassRadioGroupProps {
  /** Accessible name for the group. */
  label: string;
  items: (string | GlassRadioItem)[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** The radios' form name. @default a generated one */
  name?: string;
  /** @default 'vertical' */
  orientation?: 'vertical' | 'horizontal';
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}
/** 20 px radio buttons on native inputs. Needs `oneglass/controls.css`. */
export function GlassRadioGroup({
  label,
  items,
  value,
  defaultValue,
  onChange,
  name,
  orientation = 'vertical',
  disabled,
  className,
  style,
}: GlassRadioGroupProps) {
  const generated = useId();
  const group = name ?? generated;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-orientation={orientation}
      className={className ? `lg-radio-group ${className}` : 'lg-radio-group'}
      style={style}
    >
      {items.map((item) => {
        const option = typeof item === 'string' ? { value: item, label: item } : item;
        return (
          <label key={option.value} className="lg-choice">
            <input
              type="radio"
              className="lg-radio"
              name={group}
              value={option.value}
              disabled={disabled || option.disabled}
              {...(value !== undefined
                ? { checked: value === option.value }
                : { defaultChecked: defaultValue === option.value })}
              onChange={(e) => e.currentTarget.checked && onChange?.(option.value)}
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

/** Props for `GlassStepper`. */
export interface GlassStepperProps {
  /** Accessible name for the stepper. */
  label: string;
  value?: number;
  /** @default 0 */
  defaultValue?: number;
  min?: number;
  max?: number;
  /** @default 1 */
  step?: number;
  onChange?: (value: number) => void;
  /** Submit with forms under this name. */
  name?: string;
  disabled?: boolean;
  /** @default 'Decrease' */
  decrementLabel?: string;
  /** @default 'Increase' */
  incrementLabel?: string;
  className?: string;
  style?: CSSProperties;
}
/**
 * An iOS stepper: − and + in a control-glass capsule that answers a press. Holding a button
 * repeats; a button at its limit is disabled. It shows no value of its own. Needs
 * `oneglass/controls.css`.
 *
 * @example
 * <span>{count}</span> <GlassStepper label="Count" value={count} onChange={setCount} min={0} />
 */
export function GlassStepper({
  label,
  value,
  defaultValue = 0,
  min,
  max,
  step = 1,
  onChange,
  name,
  disabled,
  decrementLabel = 'Decrease',
  incrementLabel = 'Increase',
  className,
  style,
}: GlassStepperProps) {
  const root = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null),
    control = useRef<ReturnType<typeof bindStepper> | null>(null),
    change = useRef(onChange);
  change.current = onChange;
  useClientLayoutEffect(() => {
    const bound = bindStepper(root.current!, {
      value: control.current?.value ?? value ?? defaultValue,
      min,
      max,
      step,
      onChange: (v) => change.current?.(v),
      field: () => field.current,
    });
    control.current = bound;
    return () => bound.dispose();
  }, [min, max, step]);
  useClientLayoutEffect(() => {
    if (value !== undefined) control.current?.set(value);
  }, [value]);
  useClientLayoutEffect(() => {
    control.current?.refresh();
  }, [disabled]);
  return (
    <Glass
      as="div"
      ref={root}
      preset="field"
      interactive
      role="group"
      aria-label={label}
      aria-disabled={disabled || undefined}
      className={className ? `lg-stepper ${className}` : 'lg-stepper'}
      style={style}
    >
      <button type="button" className="lg-stepper-button" data-step="down" aria-label={decrementLabel}>
        {minus}
      </button>
      <span className="lg-stepper-divider" />
      <button type="button" className="lg-stepper-button" data-step="up" aria-label={incrementLabel}>
        {plus}
      </button>
      {name && <input ref={field} type="hidden" name={name} defaultValue={value ?? defaultValue} />}
    </Glass>
  );
}

/** Props for `GlassProgress`. */
export interface GlassProgressProps {
  /** Accessible name. */
  label?: string;
  /** Progress from 0 to `max`; leave it out for an indeterminate bar. */
  value?: number;
  /** @default 100 */
  max?: number;
  className?: string;
  style?: CSSProperties;
}
/** A 6 px progress bar in the accent, or a sliding one while `value` is unknown. Needs `oneglass/controls.css`. */
export function GlassProgress({ label, value, max = 100, className, style }: GlassProgressProps) {
  const share = value === undefined ? undefined : Math.max(0, Math.min(1, value / (max || 1)));
  return (
    <div
      className={className ? `lg-progress ${className}` : 'lg-progress'}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      style={{ ...style, ...(share !== undefined && { '--lg-progress': `${share * 100}%` }) } as CSSProperties}
    >
      <span className="lg-progress-fill" />
    </div>
  );
}

/** Props for `GlassInput`. */
export interface GlassInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  /** A 16 px icon before the text. */
  icon?: ReactNode;
  /** Content after the text, inside the field. */
  trailing?: ReactNode;
  /** A clear button while there's text. */
  clearable?: boolean;
  /** A keyboard hint after the text while it's empty, such as `⌘K`. */
  shortcut?: string;
  /** Called after the clear button empties the field. */
  onClear?: () => void;
  /** 28, 32 or 40 px tall. @default 'lg' */
  size?: 'sm' | 'md' | 'lg';
  /** The field's glass. @default 'field' */
  preset?: PresetName;
  /** Class names for the field around the input. */
  className?: string;
  /** Style for the field around the input. */
  style?: CSSProperties;
}
function FieldBase(
  {
    icon: leading,
    trailing,
    clearable,
    shortcut,
    onClear,
    size = 'lg',
    preset = 'field',
    className,
    style,
    ...rest
  }: GlassInputProps,
  ref: ForwardedRef<HTMLInputElement>,
  search: boolean,
) {
  const root = useRef<HTMLLabelElement>(null),
    input = useRef<HTMLInputElement | null>(null),
    control = useRef<ReturnType<typeof bindInput> | null>(null),
    cleared = useRef(onClear);
  cleared.current = onClear;
  useClientLayoutEffect(() => {
    const bound = bindInput(root.current!, input.current!, {
      clearOnEscape: search,
      onClear: () => cleared.current?.(),
    });
    control.current = bound;
    return () => bound.dispose();
  }, []);
  // A controlled value changes without an input event.
  useClientLayoutEffect(() => {
    control.current?.refresh();
  }, [rest.value]);
  return (
    <Glass
      as="label"
      ref={root}
      preset={preset}
      className={className ? `lg-input ${className}` : 'lg-input'}
      data-size={size}
      style={style}
    >
      {(leading ?? (search ? magnifier : null)) && (
        <span className="lg-input-icon" aria-hidden="true">
          {leading ?? magnifier}
        </span>
      )}
      <input
        type={search ? 'search' : 'text'}
        enterKeyHint={search ? 'search' : undefined}
        {...rest}
        ref={(element) => {
          input.current = element;
          assign(ref, element);
        }}
      />
      {(clearable ?? search) && (
        <button type="button" className="lg-input-clear" aria-label="Clear" tabIndex={-1}>
          {clearGlyph}
        </button>
      )}
      {shortcut && <kbd className="lg-input-kbd">{shortcut}</kbd>}
      {trailing}
    </Glass>
  );
}
/**
 * A text field in Apple's control glass, around a native input (every input prop passes through).
 * Needs `oneglass/controls.css`.
 *
 * @example
 * <GlassInput placeholder="Name" icon={<Person />} clearable />
 */
export const GlassInput = forwardRef(function GlassInput(props: GlassInputProps, ref: ForwardedRef<HTMLInputElement>) {
  return FieldBase(props, ref, false);
});
/**
 * A search field: a `GlassInput` with a magnifier, a clear button and Escape to clear.
 *
 * @example
 * <GlassSearchField placeholder="Search" shortcut="⌘K" value={query} onChange={(e) => setQuery(e.target.value)} />
 */
export const GlassSearchField = forwardRef(function GlassSearchField(
  props: GlassInputProps,
  ref: ForwardedRef<HTMLInputElement>,
) {
  return FieldBase(props, ref, true);
});

export interface GlassToolbarItem {
  /** The button's accessible name; shown when it has no icon. */
  label: string;
  /** An icon, drawn at 20 px. */
  icon?: ReactNode;
  onSelect?: () => void;
  /** A button that stays on (bold, a filter): whether it is. */
  active?: boolean;
  /** Draw a line before this button. */
  separator?: boolean;
  disabled?: boolean;
}
export interface GlassToolbarProps {
  /** Accessible name of the group. */
  label: string;
  items: GlassToolbarItem[];
  /** The capsule's glass. @default 'regular' */
  preset?: PresetName;
  material?: GlassMaterial;
  className?: string;
  style?: CSSProperties;
}
/** A group of buttons in one glass capsule, as iOS 27 groups them in its toolbars. */
export function GlassToolbar({ label, items, preset = 'regular', material, className, style }: GlassToolbarProps) {
  const host = useRef<HTMLElement | null>(null);
  useClientLayoutEffect(() => {
    const bar = bindToolbar(host.current!);
    return () => bar.dispose();
  }, []);
  return (
    <Glass
      ref={host as never}
      preset={preset}
      material={material}
      className={className ? `lg-toolbar ${className}` : 'lg-toolbar'}
      style={style}
      role="toolbar"
      aria-label={label}
    >
      {items.map((item, i) => (
        <Fragment key={`${item.label}-${i}`}>
          {item.separator && <span className="lg-toolbar-separator" />}
          <button
            type="button"
            className="lg-toolbar-button"
            aria-label={item.icon ? item.label : undefined}
            aria-pressed={item.active}
            disabled={item.disabled}
            onClick={() => item.onSelect?.()}
          >
            {item.icon ?? item.label}
          </button>
        </Fragment>
      ))}
    </Glass>
  );
}

export interface GlassPageControlProps {
  /** Accessible name. @default 'Page' */
  label?: string;
  /** How many pages there are. */
  count: number;
  /** The current page, from 0. Pair with `onChange`; omit for an uncontrolled control. */
  value?: number;
  defaultValue?: number;
  onChange?: (page: number) => void;
  /** The capsule's glass. @default 'field' */
  preset?: PresetName;
  material?: GlassMaterial;
  className?: string;
  style?: CSSProperties;
}
/** The dots under a set of pages, on a capsule of glass: press one, or drag along them. */
export function GlassPageControl({
  label = 'Page',
  count,
  value,
  defaultValue = 0,
  onChange,
  preset = 'field',
  material,
  className,
  style,
}: GlassPageControlProps) {
  const host = useRef<HTMLElement | null>(null),
    control = useRef<ReturnType<typeof bindPageControl> | null>(null),
    change = useRef(onChange);
  change.current = onChange;
  useClientLayoutEffect(() => {
    const bound = bindPageControl(host.current!, {
      value: value ?? control.current?.value ?? defaultValue,
      onChange: (page) => change.current?.(page),
    });
    control.current = bound;
    return () => bound.dispose();
  }, [count]);
  useClientLayoutEffect(() => {
    if (value !== undefined) control.current?.set(value);
  }, [value]);
  return (
    <Glass
      ref={host as never}
      preset={preset}
      material={material}
      className={className ? `lg-pages ${className}` : 'lg-pages'}
      style={style}
      aria-label={label}
    >
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="lg-page-dot" />
      ))}
    </Glass>
  );
}
