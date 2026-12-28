import type { Sources } from './found';
import { geometry, glassCarriers, raster, readScene } from './scene-reader';
import { intersects, type Rect, type SceneRoot, type SourceElement } from './types';

/**
 * Backgrounds that stay while the page scrolls over them: a `position: fixed` picture, video or canvas
 * behind the content. Fixed glass holds the page as tiles that move with the scroll, so what stays can't
 * be in them. It's painted apart, for the glass's own place on the screen, and the renderer lays it under
 * the tiles, which leave out the page's ground (`DisplayList.ops` marked `ground`).
 */
export interface Behind {
  /** Whether one shows in this part of the screen (client coordinates). */
  over(area: Rect): boolean;
  /** Paint the page's ground and what's fixed on it. Returns the live sources in that. */
  paint(into: HTMLCanvasElement | OffscreenCanvas, area: Rect, scale: number): Set<SourceElement>;
}

type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const seen = (color: string) => color !== 'transparent' && !/^rgba\(.*, 0\)$/.test(color);
const opaque = (color: string) => seen(color) && !/^rgba\(|\/ *0?\.\d+\)$/.test(color);
/** Whether an element makes a stacking context, which holds a negative `z-index` inside it. */
const holdsLevels = (s: CSSStyleDeclaration) =>
  s.isolation === 'isolate' ||
  s.position === 'fixed' ||
  s.position === 'sticky' ||
  (s.position !== 'static' && s.zIndex !== 'auto');

export function fixedBackgrounds(
  root: SceneRoot,
  sources: Sources,
): Behind & {
  /** Fixed elements the reads of the page left out. */
  met: Set<Element>;
  /** What the page's tiles leave out where one is behind them: the boxes it lies on. */
  grounds: Set<Element>;
  /** Look at them again. True if what's behind the page has changed. */
  look(): boolean;
  /** Whether a change to an element can show in one. */
  touches(elements: Iterable<Element>): boolean;
  size(): number;
} {
  const met = new Set<Element>(),
    grounds = new Set<Element>();
  let found: Element[] = [];
  const canvasGround = () => {
    // (The page takes its background from <html>, or else from <body>.)
    const html = getComputedStyle(document.documentElement);
    return seen(html.backgroundColor) || html.backgroundImage !== 'none' ? document.documentElement : document.body;
  };
  function lies(el: Element): Element[] | undefined {
    const s = getComputedStyle(el),
      z = parseInt(s.zIndex) || 0;
    if (
      s.position !== 'fixed' ||
      z > 0 ||
      s.display === 'none' ||
      glassCarriers.has(el) ||
      el.querySelector('[data-glass-lens]')
    )
      return;
    const ground = canvasGround(),
      under: Element[] = [];
    let held = false;
    for (let at = el.parentElement; at; at = at.parentElement) {
      const a = getComputedStyle(at);
      // (Not really fixed, or not laid on one flat color.)
      if (a.transform !== 'none' || a.filter !== 'none' || a.perspective !== 'none' || a.opacity !== '1') return;
      held ||= holdsLevels(a);
      if (z >= 0 || held || at === ground || at === document.documentElement) {
        if (a.backgroundImage !== 'none') return;
        under.push(at);
      } else if (opaque(a.backgroundColor)) return;
    }
    if (z < 0) return under;
    // On the page's level, it's behind what comes after it. Something small there is a button, or a bar.
    const b = el.getBoundingClientRect();
    if (b.width * b.height < (innerWidth * innerHeight) / 4) return;
    for (let at: Element | null = el; at && at !== document.body; at = at.parentElement)
      for (let before = at.previousElementSibling; before; before = before.previousElementSibling) {
        const p = getComputedStyle(before);
        if (p.display === 'none' || p.position === 'fixed' || (p.position !== 'static' && parseInt(p.zIndex) > z))
          continue;
        const box = before.getBoundingClientRect();
        if (box.width && box.height) return;
      }
    return under;
  }
  const spare = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  return {
    met,
    grounds,
    size: () => found.length,
    look() {
      let changed = false;
      const next: Element[] = [];
      for (const el of met) {
        if (!el.isConnected) {
          met.delete(el);
          continue;
        }
        const under = lies(el);
        if (!under) continue;
        next.push(el);
        for (const ground of under)
          if (!grounds.has(ground)) {
            grounds.add(ground);
            changed = true;
          }
      }
      const level = (el: Element) => parseInt(getComputedStyle(el).zIndex) || 0;
      next.sort(
        (a, b) => level(a) - level(b) || (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1),
      );
      changed ||= next.length !== found.length || next.some((el, i) => el !== found[i]);
      found = next;
      return changed;
    },
    touches(elements) {
      for (const el of elements) if (found.some((other) => other.contains(el) || el.contains(other))) return true;
      return false;
    },
    over: (area) => found.some((el) => intersects(el.getBoundingClientRect(), area)),
    paint(into, area, scale) {
      const width = Math.max(1, Math.round(area.width * scale)),
        height = Math.max(1, Math.round(area.height * scale));
      into.width = width;
      into.height = height;
      const ctx = into.getContext('2d') as Paint,
        live = new Set<SourceElement>();
      const ground = canvasGround();
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, height);
      const layers = [...grounds].filter((el) => el.isConnected && el !== ground);
      layers.sort((a, b) => (a.contains(b) ? -1 : 1));
      for (const el of [ground, ...layers]) {
        ctx.fillStyle = getComputedStyle(el).backgroundColor;
        ctx.fillRect(0, 0, width, height);
      }
      const { x, y } = geometry(root);
      const page = { ...area, x: area.x - x, y: area.y - y };
      for (const el of found) {
        if (!el.isConnected || !intersects(el.getBoundingClientRect(), area)) continue;
        const list = readScene(root, page, sources, { only: el });
        for (const source of list.live) live.add(source);
        raster(spare, page, scale, list, { width, height });
        ctx.drawImage(spare, 0, 0);
      }
      return live;
    },
  };
}
