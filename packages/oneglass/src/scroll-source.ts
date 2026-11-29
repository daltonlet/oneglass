import type { Rect } from './types';

/**
 * What a fixed lens reads to follow a scroller: the page, or an element whose content scrolls
 * behind the lens. Content coordinates have their origin at the scroller's content top-left, so a
 * point on screen at viewport `p` is at `p - origin() + offset` in content.
 *
 * An element scroller matters on iOS: Safari hands the page a new scroll offset on about 66% of
 * frames for the document but 83% for an overflow element (77 against 103 distinct positions a
 * second on an iPhone 17 Pro Max), so an app shell that scrolls inside a full-screen element gets
 * noticeably smoother glass.
 */
export interface ScrollSource {
  /** The scrolling element, or null for the page. */
  element: HTMLElement | null;
  x(): number;
  y(): number;
  /** The largest vertical offset. */
  max(): number;
  /** The scrolled content's height. */
  height(): number;
  /** Where content coordinates start, in viewport coordinates. */
  origin(): { x: number; y: number };
  /** The scroller's visible port in content coordinates, before adding the offset. */
  port(): Rect;
}

export function pageScroll(): ScrollSource {
  const root = () => document.scrollingElement ?? document.documentElement;
  return {
    element: null,
    x: () => window.scrollX,
    y: () => window.scrollY,
    max: () => Math.max(0, root().scrollHeight - root().clientHeight),
    height: () => Math.max(root().scrollHeight, innerHeight),
    origin: () => ({ x: 0, y: 0 }),
    port() {
      // The visual viewport, so pinch zoom and iOS toolbar transitions clip what is visible.
      const vv = window.visualViewport;
      return {
        x: vv?.offsetLeft ?? 0,
        y: vv?.offsetTop ?? 0,
        width: vv?.width ?? document.documentElement.clientWidth,
        height: vv?.height ?? innerHeight,
      };
    },
  };
}

export function elementScroll(element: HTMLElement): ScrollSource {
  return {
    element,
    x: () => element.scrollLeft,
    y: () => element.scrollTop,
    max: () => Math.max(0, element.scrollHeight - element.clientHeight),
    height: () => Math.max(element.scrollHeight, element.clientHeight),
    origin() {
      const r = element.getBoundingClientRect();
      return { x: r.left + element.clientLeft, y: r.top + element.clientTop };
    },
    port: () => ({ x: 0, y: 0, width: element.clientWidth, height: element.clientHeight }),
  };
}
