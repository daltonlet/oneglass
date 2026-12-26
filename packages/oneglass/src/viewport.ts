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

/** What to do once a sheet has been put back in its place: what opened from it goes along. */
export const followers = new Set<() => void>();

/** What a keyboard types into. */
const FIELD =
  ':is(textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit]))';
export const isField = (target: EventTarget | null) => target instanceof Element && target.matches(FIELD);
/** Whether a field inside `el` has focus: on a phone, the keyboard is up for it. */
export const typingIn = (el: Element) => el.contains(document.activeElement) && isField(document.activeElement);
