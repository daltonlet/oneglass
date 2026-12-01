/*
 * Behavior for the field-glass controls whose look is CSS (`oneglass/controls.css`): a stepper
 * and a text field. Their glass is a `field` lens on the control itself, usually interactive:
 * `scene.attachLens(root, { preset: 'field' }, { interactive: true })`.
 */

/** Options for `bindStepper`. */
export interface StepperOptions {
  /** @default 0 */
  value?: number;
  /** @default -Infinity */
  min?: number;
  /** @default Infinity */
  max?: number;
  /** @default 1 */
  step?: number;
  /** Called with the new value when the user steps. */
  onChange?: (value: number) => void;
  /**
   * An input to keep in step, so the stepper takes part in forms; it fires `input` and `change`
   * when the user steps. A getter is read at each change.
   */
  field?: HTMLInputElement | (() => HTMLInputElement | null | undefined);
}

/** Hold a stepper button this long before it repeats, then repeat at this interval, in ms. */
const REPEAT_AFTER = 400,
  REPEAT_EVERY = 90;

/**
 * Make a stepper of `root`, whose `[data-step="down"]` and `[data-step="up"]` buttons step the value
 * down and up. A button at its limit is disabled; holding one repeats. The stepper shows no value
 * of its own (as iOS's): show it beside it, from `onChange`.
 */
export function bindStepper(root: HTMLElement, options: StepperOptions = {}) {
  const min = options.min ?? -Infinity,
    max = options.max ?? Infinity,
    step = options.step ?? 1;
  const down = root.querySelector<HTMLButtonElement>('[data-step="down"]'),
    up = root.querySelector<HTMLButtonElement>('[data-step="up"]');
  const fieldOf = () => (typeof options.field === 'function' ? options.field() : options.field);
  const events = new AbortController(),
    on = { signal: events.signal };
  // Round to the step's precision, so 0.1 steps don't drift into 0.30000000000000004.
  const decimals = (String(step).split('.')[1] ?? '').length;
  const clamp = (v: number) => Math.min(max, Math.max(min, Number(v.toFixed(decimals))));
  let value = clamp(options.value ?? 0),
    timer = 0,
    repeated = false;
  const disabled = () => root.getAttribute('aria-disabled') === 'true';
  function show() {
    if (down) down.disabled = disabled() || value <= min;
    if (up) up.disabled = disabled() || value >= max;
  }
  function set(next: number, emit = false) {
    next = clamp(next);
    if (next === value) return show();
    value = next;
    show();
    const field = fieldOf();
    if (field) {
      field.value = String(value);
      if (emit) {
        field.dispatchEvent(new Event('input', { bubbles: true }));
        field.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
    if (emit) options.onChange?.(value);
  }
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
  };
  for (const [button, sign] of [
    [down, -1],
    [up, 1],
  ] as const) {
    if (!button) continue;
    button.addEventListener(
      'pointerdown',
      (e) => {
        if (!e.isPrimary || e.button !== 0 || button.disabled) return;
        repeated = false;
        stop();
        const repeat = () => {
          repeated = true;
          set(value + sign * step, true);
          if (button.disabled) return stop();
          timer = window.setTimeout(repeat, REPEAT_EVERY);
        };
        timer = window.setTimeout(repeat, REPEAT_AFTER);
      },
      on,
    );
    for (const name of ['pointerup', 'pointercancel', 'pointerleave'] as const) button.addEventListener(name, stop, on);
    button.addEventListener(
      'click',
      () => {
        // A hold that repeated has stepped already.
        if (repeated) return void (repeated = false);
        set(value + sign * step, true);
      },
      on,
    );
  }
  show();
  const field = fieldOf();
  if (field) field.value = String(value);
  return {
    /** Set the value, without calling `onChange`. */
    set: (next: number) => set(next),
    get value() {
      return value;
    },
    /** Re-read `aria-disabled` on the root. */
    refresh: show,
    dispose() {
      stop();
      events.abort();
    },
  };
}
export type GlassStepper = ReturnType<typeof bindStepper>;

/** Options for `bindInput`. */
export interface InputOptions {
  /** Called after the clear button (or Escape, with `clearOnEscape`) empties the field. */
  onClear?: () => void;
  /**
   * Escape empties the field, as a search field's does.
   * @default false
   */
  clearOnEscape?: boolean;
}

/**
 * Make a text field of `root` around `input`: `data-filled` on the root while the input has text
 * (the clear button, `.lg-input-clear`, shows then), the clear button empties it and returns the
 * focus, and a press on the field's padding focuses the input.
 */
export function bindInput(root: HTMLElement, input: HTMLInputElement, options: InputOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const clearButton = root.querySelector<HTMLButtonElement>('.lg-input-clear');
  const show = () => root.toggleAttribute('data-filled', input.value !== '');
  function clear() {
    if (input.value === '') return;
    // Through the prototype's setter, so frameworks that track the value (React) see the change.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    show();
    options.onClear?.();
  }
  input.addEventListener('input', show, on);
  clearButton?.addEventListener(
    'click',
    () => {
      clear();
      input.focus();
    },
    on,
  );
  // The clear button keeps the focus in the field.
  clearButton?.addEventListener('pointerdown', (e) => e.preventDefault(), on);
  input.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && options.clearOnEscape && input.value) {
        e.preventDefault();
        clear();
      }
    },
    on,
  );
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target === root) {
        e.preventDefault();
        input.focus();
      }
    },
    on,
  );
  show();
  return {
    /** Re-read the input after setting its value from script (which fires no event). */
    refresh: show,
    clear,
    dispose() {
      events.abort();
      root.removeAttribute('data-filled');
    },
  };
}
export type GlassInput = ReturnType<typeof bindInput>;
