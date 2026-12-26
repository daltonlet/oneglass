import type { Rect } from './types';

/**
 * The part of the page on screen, in client coordinates, as `getBoundingClientRect` has them: less
 * than the window while a phone's keyboard is up or the page is pinched larger.
 *
 * `visualViewport.offsetTop` alone isn't it. iOS Safari scrolls the visual viewport over a layout
 * viewport that stays put, and measures elements from the visual one: with a page scrolled 205 px for
 * its keyboard, `offsetTop` is 205 and an element at the top of the screen is at 0. Chrome measures
 * them from the layout viewport. `pageTop` less `scrollY` tells them apart: it's `offsetTop` in Chrome and
 * nothing in Safari. (But while a script scrolls Safari's page, `pageTop` is a frame behind `scrollY`,
 * and the difference is that step.)
 */
export function visibleArea(): Rect {
  const vv = window.visualViewport;
  if (!vv) return { x: 0, y: 0, width: document.documentElement.clientWidth, height: innerHeight };
  const from = (page: number, scroll: number, offset: number) => (Math.abs(page - scroll - offset) < 1 ? offset : 0);
  return {
    x: from(vv.pageLeft, scrollX, vv.offsetLeft),
    y: from(vv.pageTop, scrollY, vv.offsetTop),
    width: vv.width,
    height: vv.height,
  };
}

/** Where `position: fixed` counts from, in client coordinates: above the screen in the case above. */
export function fixedOrigin() {
  const vv = window.visualViewport;
  return vv ? { x: vv.pageLeft - scrollX - vv.offsetLeft, y: vv.pageTop - scrollY - vv.offsetTop } : { x: 0, y: 0 };
}

/**
 * How far from where it shows a fixed element is measured, downward: while a script scrolls Safari's
 * page, it's measured from where the page was a frame ago.
 */
export const fixedLag = () => fixedOrigin().y - visibleArea().y + (window.visualViewport?.offsetTop ?? 0);

/** How long (ms) after a keyboard comes up the browser may still scroll the page for the field. */
export const KEYBOARD_SCROLL_MS = 500;
/** More than a phone browser's toolbars change the height by as they slide away. A keyboard takes more. */
export const TOOLBARS = 150;
/** Whether a keyboard covers part of the page. (Pinched larger, less of the page shows too.) */
export const keyboardUp = () => {
  const vv = window.visualViewport;
  return !!vv && Math.abs(vv.scale - 1) < 0.01 && document.documentElement.clientHeight - vv.height > TOOLBARS;
};

// A wait for fixed elements that's this long (ms) ends whatever they've done.
const LATE_LAYOUT_MS = 2000;
const waiting = new Set<() => void>();
let laidOutFor = 0,
  gauge: HTMLElement | undefined,
  gauged: ResizeObserver | undefined,
  gaveUp = 0;
function stopGauging() {
  gauged?.disconnect();
  gauge?.remove();
  gauge = gauged = undefined;
  clearTimeout(gaveUp);
}
function screenResized() {
  const { clientWidth } = document.documentElement;
  // (Toolbars and keyboards change only the height.)
  if (clientWidth === laidOutFor) return;
  laidOutFor = clientWidth;
  if (!gauge) {
    gauge = document.createElement('div');
    gauge.setAttribute('aria-hidden', 'true');
    gauge.setAttribute('data-glass-exclude', '');
    gauge.style.cssText =
      'position:fixed;left:0;top:0;width:100%;height:0;margin:0;padding:0;border:0;visibility:hidden;pointer-events:none;';
    document.body.append(gauge);
  }
  const there = () => gauge?.offsetWidth === document.documentElement.clientWidth;
  if (there()) return stopGauging();
  const placed = () => {
    stopGauging();
    for (const tell of waiting) tell();
  };
  clearTimeout(gaveUp);
  gaveUp = window.setTimeout(placed, LATE_LAYOUT_MS);
  gauged ??= new ResizeObserver(() => there() && placed());
  gauged.observe(gauge);
}
/**
 * Calls `placed` when the browser moves fixed elements for a new screen width some time after `resize`.
 * As an iPhone Duo folds, iOS (27.2) often does: 150 to 250 ms after, with the rest of the page laid
 * out by then. What was measured at `resize` is then where they were. Nothing says when they move, and
 * one that keeps its size, like a centered bar, can't be watched for it. So a box as wide as the screen
 * is, until it has the new width. Where they're in place by `resize`, as when a phone is turned, nothing
 * is called and the box is gone at once.
 */
export function onLateLayout(placed: () => void, signal: AbortSignal) {
  if (!waiting.size) {
    laidOutFor = document.documentElement.clientWidth;
    window.addEventListener('resize', screenResized);
  }
  waiting.add(placed);
  signal.addEventListener('abort', () => {
    waiting.delete(placed);
    if (waiting.size) return;
    window.removeEventListener('resize', screenResized);
    stopGauging();
  });
}

/** What to do once a sheet has been put back in its place: what opened from it goes along. */
export const followers = new Set<() => void>();

/** What a keyboard types into. */
const FIELD =
  ':is(textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit]))';
export const isField = (target: EventTarget | null) => target instanceof Element && target.matches(FIELD);
/** Whether a field inside `el` has focus: on a phone, the keyboard is up for it. */
export const typingIn = (el: Element) => el.contains(document.activeElement) && isField(document.activeElement);
