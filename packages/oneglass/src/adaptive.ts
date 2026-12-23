/**
 * Glass that turns light or dark with what's behind it (`scheme: 'backdrop'`), as iOS 26's does.
 * The bands, the hold and the crossfade follow Moerat's Liquid Glass, whose glass keeps to its
 * page's scheme until the backdrop is clearly on the other side.
 */

import type { ResolvedMaterial } from './material';
import type { BackdropReading } from './types';

/** A change of side waits this long, so glass passing over a thin stripe doesn't blink. */
export const SCHEME_HOLD_MS = 350;
/** Critically damped, settling in about half a second. */
export const schemeFade = { response: 0.45 };
/** Ink crosses ahead of the glass: moving together, they would meet at the same gray halfway. */
export const inkFade = { response: 0.2 };

/**
 * Relative luminances to turn dark below and light above. Frosted glass carries its own light or
 * dark veil, so it leans to the page's scheme; nearly clear glass has to go by what shows through,
 * around the point where black and white text read equally well.
 */
function band(pageDark: boolean, veiled: boolean): [number, number] {
  if (!veiled) return [0.14, 0.24];
  return pageDark ? [0.18, 0.36] : [0.09, 0.2];
}

type Face = Pick<ResolvedMaterial, 'tint' | 'tintRGB' | 'gain' | 'curve'>;
/** Whether the glass has a tone of its own: black and white behind it come out less than 0.7 apart. */
const veiled = ({ tint, gain, curve }: Face) => (gain - curve) * (1 - tint) < 0.7;

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/**
 * The scheme for a backdrop of this luminance, given the one the glass shows now (or the page's,
 * before the first reading). A strong tint of the author's hides the backdrop, so the tint
 * decides: light content on blue or red glass, dark on yellow.
 */
export function schemeOver(
  luminance: number,
  now: boolean,
  pageDark: boolean,
  face: Face & { ownTint: boolean },
): boolean {
  if (face.ownTint && face.tint >= 0.45) {
    const [r, g, b] = face.tintRGB;
    return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b) < 0.5;
  }
  const [low, high] = band(pageDark, veiled(face));
  return now ? luminance <= high : luminance < low;
}

/** Extra veil and frost (σ in CSS px) that keep content on clear glass readable. */
export interface Aid {
  veil: number;
  frost: number;
}
/** How the aid eases in and out. */
export const aidFade = { response: 0.55 };

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * What clear glass needs over this backdrop to keep its content readable. After Moerat's Liquid
 * Glass, whose clear glass dims under light labels where the backdrop is bright and frosts over
 * fine detail; here it works for dark ink too, veiling toward white. `dark` is the glass's scheme,
 * so its ink is light.
 */
export function aidOver({ luminance, detail, bright, dark: shade }: BackdropReading, dark: boolean): Aid {
  const luma = luminance ** (1 / 2.2);
  const busy = smoothstep(0.1, 0.4, detail);
  // How much of the backdrop is close to the ink, and how close it is on the whole.
  const against = dark ? bright : shade;
  const close = dark ? luma : 1 - luma,
    near = Math.max(close, 2 * against);
  return {
    // The last part is for a backdrop that is almost the ink's own color all over.
    veil:
      0.32 * smoothstep(0.3, 0.75, near) +
      0.18 * smoothstep(0.7, 1, close) +
      0.2 * busy * smoothstep(0.03, 0.2, against),
    frost: 3 * busy,
  };
}
/** Whether the aid moved enough to show: small changes while scrolling would only make it breathe. */
export const aidMoved = (from: Aid, to: Aid) =>
  Math.abs(to.veil - from.veil) >= 0.06 || Math.abs(to.frost - from.frost) >= 1;

/** A material with the aid: a second veil, away from the ink, over the material's own tint. */
export function aided(m: ResolvedMaterial, { veil, frost }: Aid, dark: boolean): ResolvedMaterial {
  if (!veil && !frost) return m;
  const tint = 1 - (1 - m.tint) * (1 - veil),
    own = tint ? (m.tint * (1 - veil)) / tint : 0,
    pole = dark ? 0 : 1;
  return {
    ...m,
    tint,
    tintRGB: m.tintRGB.map((c) => c * own + pole * (1 - own)) as [number, number, number],
    blur: Math.max(m.blur, frost),
  };
}

/*
 * The host takes the scheme it shows as its CSS `color-scheme`, so glass and controls inside it and
 * `light-dark()` follow; that has no specificity, and any rule of the page's wins. Where the glass
 * went against its page (`data-glass-flipped`), the text it would have inherited is unreadable, so
 * the ink turns black or white: past a class's `color`, and overridden by naming the scheme
 * (`.navbar[data-glass-scheme='dark'] { color: … }`).
 */
export const schemeCss = `:where([data-glass-scheme='light']) {
  color-scheme: light;
}
:where([data-glass-scheme='dark']) {
  color-scheme: dark;
}
[data-glass-flipped][data-glass-scheme='light'] {
  color: #000;
}
[data-glass-flipped][data-glass-scheme='dark'] {
  color: #fff;
}
:where([data-glass-scheme][data-glass-settled]) {
  transition: color 0.2s ease;
}
@media (prefers-reduced-motion: reduce) {
  :where([data-glass-scheme][data-glass-settled]) {
    transition: none;
  }
}
`;

/** Add the rules once, when the first adaptive glass takes a side. */
export function installSchemeCss() {
  if (document.getElementById('oneglass-scheme')) return;
  const style = document.createElement('style');
  style.id = 'oneglass-scheme';
  style.textContent = schemeCss;
  document.head.prepend(style);
}
