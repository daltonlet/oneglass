/**
 * What a lens reads from its element's computed style: the corner radii the glass should take
 * when its material leaves `radius` unset, and whether the element's color scheme is dark. Also
 * shared listeners for the media queries that change how glass resolves.
 */

const corners = [
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius',
] as const;

function length(value: string, basis: number) {
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return 0;
  return value.trim().endsWith('%') ? (n / 100) * basis : n;
}

/** Corner radii in CSS px: top left, top right, bottom right, bottom left. */
export type Corners = [number, number, number, number];

/** Each corner's radius in CSS px, elliptical corners taking their shorter axis. */
export function cssRadii(style: CSSStyleDeclaration, width: number, height: number) {
  return corners.map((corner) => {
    const [h = '0', v = h] = (style[corner] || '0').split(/\s+/);
    return Math.min(length(h, width), length(v, height));
  }) as Corners;
}

const darkQuery = '(prefers-color-scheme: dark)',
  transparencyQuery = '(prefers-reduced-transparency: reduce)';
const matches = (query: string) => typeof matchMedia === 'function' && matchMedia(query).matches;

/**
 * Whether the element renders in a dark color scheme: its computed `color-scheme` (or the page's
 * `<meta name="color-scheme">` when the property is `normal`), with the system preference
 * choosing when both light and dark are allowed. A page that declares nothing is light.
 */
export function usesDarkScheme(style: CSSStyleDeclaration) {
  let scheme = style.colorScheme || 'normal';
  if (scheme === 'normal')
    scheme = document.querySelector('meta[name="color-scheme"]')?.getAttribute('content') || 'normal';
  const dark = /\bdark\b/.test(scheme),
    light = /\blight\b/.test(scheme);
  return dark && (!light || matches(darkQuery));
}

export const prefersReducedTransparency = () => matches(transparencyQuery);

/** Call `listener` whenever the system color scheme or transparency preference changes. */
export function onMediaChange(listener: () => void, signal: AbortSignal) {
  if (typeof matchMedia !== 'function') return;
  for (const query of [darkQuery, transparencyQuery])
    matchMedia(query).addEventListener('change', listener, { signal });
}

/** The style-derived context of one lens host. */
export interface HostStyle {
  corners: Corners;
  dark: boolean;
  /** The element's layout size, for presets whose rim is sized to the glass. */
  size: { width: number; height: number };
}
export function readHostStyle(host: HTMLElement): HostStyle {
  const style = getComputedStyle(host),
    width = host.offsetWidth,
    height = host.offsetHeight;
  return { corners: cssRadii(style, width, height), dark: usesDarkScheme(style), size: { width, height } };
}
