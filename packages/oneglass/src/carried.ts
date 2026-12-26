import { paintsOver } from './bars';
import { intersects } from './types';

/**
 * Glass inside a scroller moves with everything around it, so its last picture is still right after a
 * scroll, but for what lies beneath that scroller's content and stays where it is.
 */

/** How much of what's under them the backgrounds around the glass have to hide for that not to matter. */
const COVERED = 0.8;

/** The alpha of a computed color: `rgba(0, 0, 0, 0.5)`, `color(srgb 1 1 1 / 0.5)`. */
function alphaOf(color: string) {
  const alpha = color.includes('/') || /^(rgb|hsl)a\(/.test(color) ? /([\d.]+)(%?)\s*\)$/.exec(color) : null;
  return color === 'transparent' ? 0 : alpha ? Number(alpha[1]) / (alpha[2] ? 100 : 1) : 1;
}

/**
 * Whether what lies beneath the content of `scroller` is hidden from the glass on `host`, in it: by a
 * background in the scroller, which moves along, or by a plain one behind it, which looks the same
 * everywhere. Fields in a sheet with a background of its own are covered; glass chips scrolling over a
 * photo aren't.
 */
export function coveredIn(scroller: Element, host: Element): boolean {
  let shows = 1;
  for (let el = host.parentElement; el; el = el.parentElement) {
    const s = getComputedStyle(el),
      moves = el !== scroller && scroller.contains(el);
    // Moving over a picture or a gradient, the glass would show another part of it.
    if (!moves && s.backgroundImage !== 'none') return false;
    // (A translucent group lets through what its backgrounds hide.)
    if (Number(s.opacity) < 1) return false;
    shows *= 1 - alphaOf(s.backgroundColor);
    if (shows <= 1 - COVERED) return true;
    if (moves || !el.parentElement) continue;
    // Something beside the scroller that it lies over: a photo under a row of chips.
    const beside = el.parentElement.children;
    if (beside.length > 64) return false;
    const port = scroller.getBoundingClientRect();
    for (const other of beside)
      if (
        other !== el &&
        !other.matches('[data-glass-lens],[data-glass-exclude]') &&
        intersects(other.getBoundingClientRect(), port) &&
        !paintsOver(other, el)
      )
        return false;
  }
  // The page itself: one color to its edges.
  return true;
}
