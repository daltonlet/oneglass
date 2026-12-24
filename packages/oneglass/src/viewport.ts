import type { Rect } from './types';

/**
 * The part of the page on screen, in client coordinates, as `getBoundingClientRect` has them: less
 * than the window while a phone's keyboard is up or the page is pinched larger.
 *
 * `visualViewport.offsetTop` alone isn't it. iOS Safari scrolls the visual viewport over a layout
 * viewport that stays put, and measures elements from the visual one: with a page scrolled 205 px for
 * its keyboard, `offsetTop` is 205 and an element at the top of the screen is at 0. Chrome measures
 * them from the layout viewport. `pageTop` less `scrollY` holds in both.
 */
export function visibleArea(): Rect {
  const vv = window.visualViewport;
  return vv
    ? { x: vv.pageLeft - scrollX, y: vv.pageTop - scrollY, width: vv.width, height: vv.height }
    : { x: 0, y: 0, width: document.documentElement.clientWidth, height: innerHeight };
}

/** Where `position: fixed` counts from, in client coordinates: above the screen in the case above. */
export function fixedOrigin() {
  const vv = window.visualViewport,
    area = visibleArea();
  return { x: area.x - (vv?.offsetLeft ?? 0), y: area.y - (vv?.offsetTop ?? 0) };
}

/** What a keyboard types into. */
const FIELD =
  ':is(textarea, [contenteditable], input:not([type=range], [type=checkbox], [type=radio], [type=button], [type=submit]))';
export const isField = (target: EventTarget | null) => target instanceof Element && target.matches(FIELD);
/** Whether a field inside `el` has focus: on a phone, the keyboard is up for it. */
export const typingIn = (el: Element) => el.contains(document.activeElement) && isField(document.activeElement);
