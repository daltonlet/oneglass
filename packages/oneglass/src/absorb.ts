/** How long after a finger or button lifts its click may still come, in ms. */
const CLICK_MS = 500;

let current: PointerEvent | null = null;

/** Whether the press going on now is one a panel absorbs, for controls that listen to touches. */
export const absorbing = () => current !== null;

/**
 * Keep a press from reaching what it lands on, as iOS does with the one that closes a menu: no
 * pressed look, no click, no focus, from its `pointerdown` (which this is called from, while it's
 * still on its way down) to its click. Its touch events go on, so a finger that turns out to be
 * scrolling scrolls.
 */
export function absorbPress(press: PointerEvent) {
  press.stopPropagation();
  // Two panels open at once both hear of the press.
  if (current === press) return;
  current = press;
  const events = new AbortController(),
    on = { signal: events.signal, capture: true };
  let timer = 0;
  const end = () => {
    clearTimeout(timer);
    events.abort();
    if (current === press) current = null;
  };
  const stop = (e: Event) => {
    // A script's own click, or one from the keyboard, isn't this press.
    if (e.type === 'click' && (!e.isTrusted || !(e as MouseEvent).detail)) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.type === 'click') end();
  };
  for (const type of ['mousedown', 'mouseup', 'click']) document.addEventListener(type, stop, on);
  document.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== press.pointerId) return;
      e.stopPropagation();
      timer = window.setTimeout(end, CLICK_MS);
    },
    on,
  );
  // It became a scroll, or the next press has begun. (On the window, so a panel that absorbs that one
  // too finds this one over.)
  window.addEventListener('pointercancel', (e) => e.pointerId === press.pointerId && end(), on);
  window.addEventListener('pointerdown', (e) => e !== press && e.isPrimary && end(), on);
}
