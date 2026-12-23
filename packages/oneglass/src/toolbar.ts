/**
 * The buttons of one glass capsule, as iOS groups them in a toolbar: a single tab stop, with the
 * arrow keys, Home and End moving between them. Give the element your lens and `.lg-toolbar`. See
 * `GlassToolbar` for the React version.
 */
export function bindToolbar(root: HTMLElement) {
  const events = new AbortController(),
    on = { signal: events.signal };
  if (!root.hasAttribute('role')) root.setAttribute('role', 'toolbar');
  const items = () => Array.from(root.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]'));
  const rove = (current?: HTMLElement) => {
    const all = items(),
      stop = current ?? all.find((item) => item.tabIndex === 0) ?? all[0];
    for (const item of all) item.tabIndex = item === stop ? 0 : -1;
  };
  rove();
  root.addEventListener(
    'focusin',
    (e) => items().includes(e.target as HTMLElement) && rove(e.target as HTMLElement),
    on,
  );
  root.addEventListener(
    'keydown',
    (e) => {
      const all = items(),
        at = all.indexOf(e.target as HTMLElement),
        back = getComputedStyle(root).direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
      if (at < 0) return;
      const to = { ArrowLeft: 0, ArrowRight: 0, Home: 0, End: all.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      all[e.key.startsWith('Arrow') ? (at + (e.key === back ? -1 : 1) + all.length) % all.length : to].focus();
    },
    on,
  );
  const added = new MutationObserver(() => rove());
  added.observe(root, { childList: true, subtree: true });
  return {
    dispose() {
      events.abort();
      added.disconnect();
    },
  };
}

/** Options for `bindPageControl`. */
export interface PageControlOptions {
  /** The current page, from 0. @default 0 */
  value?: number;
  /** Called with the page a press, a drag along the dots or an arrow key moves to. */
  onChange?: (page: number) => void;
}

/**
 * The dots under a set of pages. A press goes to the nearest one, a drag runs through them, and the
 * arrow keys step. The current dot carries `data-current`, and the control `data-pressed` while
 * held.
 *
 * Markup: an element holding one element per page (`.lg-page-dot`, or `[data-page]`). See
 * `GlassPageControl` for the React version.
 */
export function bindPageControl(root: HTMLElement, options: PageControlOptions = {}) {
  const events = new AbortController(),
    on = { signal: events.signal };
  const dots = () => Array.from(root.querySelectorAll<HTMLElement>('.lg-page-dot,[data-page]'));
  let value = options.value ?? 0,
    pointer: number | null = null;
  root.setAttribute('role', 'slider');
  if (!root.hasAttribute('tabindex')) root.tabIndex = 0;
  function show() {
    const all = dots();
    all.forEach((dot, i) => dot.toggleAttribute('data-current', i === value));
    root.setAttribute('aria-valuemin', '1');
    root.setAttribute('aria-valuemax', String(all.length));
    root.setAttribute('aria-valuenow', String(value + 1));
    root.setAttribute('aria-valuetext', `Page ${value + 1} of ${all.length}`);
  }
  function pick(next: number) {
    const page = Math.max(0, Math.min(dots().length - 1, next));
    if (page === value) return;
    value = page;
    show();
    options.onChange?.(page);
  }
  const nearest = (x: number) => {
    let best = 0,
      from = Infinity;
    dots().forEach((dot, i) => {
      const r = dot.getBoundingClientRect(),
        d = Math.abs(x - r.left - r.width / 2);
      if (d < from) [best, from] = [i, d];
    });
    return best;
  };
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    delete root.dataset.pressed;
  };
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      root.setPointerCapture(pointer);
      root.dataset.pressed = 'true';
      pick(nearest(e.clientX));
    },
    on,
  );
  root.addEventListener('pointermove', (e) => e.pointerId === pointer && pick(nearest(e.clientX)), on);
  root.addEventListener('pointerup', end, on);
  root.addEventListener('pointercancel', end, on);
  root.addEventListener(
    'keydown',
    (e) => {
      const next = {
        ArrowLeft: value - 1,
        ArrowDown: value - 1,
        ArrowRight: value + 1,
        ArrowUp: value + 1,
        Home: 0,
        End: dots().length - 1,
      }[e.key];
      if (next === undefined) return;
      e.preventDefault();
      pick(next);
    },
    on,
  );
  show();
  return {
    /** Show a page, without calling `onChange`. */
    set(page: number) {
      value = page;
      show();
    },
    get value() {
      return value;
    },
    dispose: () => events.abort(),
  };
}
