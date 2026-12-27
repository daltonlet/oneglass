import type { Corners } from './host-style';

/**
 * The look of a piece of glass. Every field is optional: unset fields take the preset's value
 * when a preset is used, and otherwise the default listed here. Lengths are CSS pixels, angles
 * degrees. "Range" is the span a control should offer; the renderer accepts wider values (see
 * `parameters` for the hard limits).
 *
 * @example
 * <Glass preset="liquid" material={{ radius: 999, blur: 6, tint: 0.2, tintColor: '#ffd6e8' }} />
 */
export interface GlassMaterial {
  // ---- Starting point ----

  /**
   * A named starting material from `presets`; every other field here overrides its values. A
   * material with no fields at all is `regular`.
   *
   * Apple's glasses: `regular` (frosted, for anything with content on it) · `clear` (for glass
   * over pictures and video) · `field` (the glass of buttons and text fields). Each turns dark
   * with the page's `color-scheme`.
   *
   * OneGlass's own: `liquid` (refraction you can see, light frost) · `magnifier` · `aaveSwitch` ·
   * `aaveDome` · `studio` · `frosted` · `smoked` · `bubble` · `crystal`.
   * @example { preset: 'regular', tint: '#0a84ff' }
   */
  preset?: PresetName;
  /**
   * Apple's name for the two system glasses, as SwiftUI's `glassEffect(.regular)`: the same as
   * `preset: 'regular'` or `preset: 'clear'`. `preset` wins when both are set.
   * @example { variant: 'clear' }
   */
  variant?: 'regular' | 'clear';
  /**
   * Which variant of a preset with light and dark versions to use. `auto` follows the element's
   * CSS `color-scheme` (and the system setting where the page allows both), so `liquid` becomes
   * `liquidDark` on dark pages. `light` and `dark` pin one.
   *
   * `backdrop` turns the glass light or dark with what's behind it, as iOS 26 does: a bar goes
   * dark over a dark section of a light page and back, crossfading, and its text turns white with
   * it. It leans to the page's own scheme and waits out brief changes. The element carries
   * `data-glass-scheme="light"` or `"dark"` for styling anything else.
   *
   * `clear` glass that holds its own content also looks behind itself: over text or a backdrop too
   * close to its ink, it veils and frosts just enough to stay readable. `auto` turns that off too.
   * @default 'backdrop' for `regular` glass that holds its own content; otherwise 'auto'
   */
  scheme?: 'auto' | 'light' | 'dark' | 'backdrop';

  // ---- Shape ----

  /**
   * Corner radius of the glass, in CSS px. Left unset, it follows the element's CSS
   * `border-radius` (each corner's own, percentages resolved), so a pill styled with
   * `border-radius: 999px` gets pill-shaped glass with nothing more to set. Set it to give the glass
   * a different shape from the box. A value above half the short side makes a pill or circle.
   * @default the element's border-radius
   * @range 0–200
   */
  radius?: number;
  /**
   * Width of the curved rim, in CSS px. Refraction, light and shadow happen across this band; the
   * face inside it is flat. `0` makes the rim as wide as the corner radius.
   * @default 0
   * @range 0–120
   */
  bevel?: number;
  /**
   * How sharply the bend falls off across the rim. `1` is linear, `2.5` matches Apple's bars, `8`
   * concentrates the bend against the edge.
   * @default 2.5
   * @range 0.5–12
   */
  curvature?: number;
  /**
   * Bend the rim as a round dome does, as Apple's glass, instead of by `curvature`. Between 0 and 1
   * the two mix.
   * @default 0
   * @range 0–1
   */
  dome?: number;
  /**
   * Corner smoothing. `0` is the circle of CSS `border-radius`; `1` is iOS's continuous corner,
   * whose curve starts earlier and eases in. Capsules stay round.
   * @default 0
   * @range 0–1
   */
  smoothing?: number;

  // ---- Refraction ----

  /**
   * How far the glass floats above the page, as iOS's lifted thumbs do: toward the rim it shows
   * what lies up to this many px further out, so things seen through it look smaller there and
   * full size in the middle. The rim's own bend (`refraction`) comes on top.
   * @default 0
   * @range 0–40
   */
  elevation?: number;
  /**
   * Largest displacement at the rim, in CSS px. Negative samples inward, magnifying the edge into
   * a rolled lip (the iOS look). Positive samples outward, drawing content in before it arrives
   * under the glass.
   * @default 11
   * @range -80–120
   */
  refraction?: number;
  /**
   * Magnification of the backdrop seen through the face. Above 1 magnifies, below 1 shrinks.
   * @default 1
   * @range 0.5–2
   */
  magnify?: number;
  /**
   * Vertical magnification when it should differ from `magnify` (Rida's switch thumb uses 1.18
   * across and 1.30 down). `0` follows `magnify`.
   * @default 0
   * @range 0–2
   */
  magnifyY?: number;
  /**
   * Color fringe: how far red and blue separate along the rim at full refraction, in CSS px.
   * @default 0.9
   * @range 0–24
   */
  dispersion?: number;

  // ---- Frost ----

  /**
   * How much of the backdrop shows sharp through the frost, as in Apple's small glass, where text
   * behind a button stays faintly legible. This clear layer carries the refraction, and the frost
   * then lies flat beneath it. A material that sets its own `blur` has no such layer unless it sets
   * this too.
   * @default 0
   * @range 0–1
   */
  clarity?: number;
  /**
   * Blur of the clear layer (see `clarity`), as a standard deviation in CSS px.
   * @default 0
   * @range 0–8
   */
  clarityBlur?: number;
  /**
   * Frost, as a Gaussian blur's standard deviation in CSS px. `0` is clear glass; around `14` is
   * iOS regular glass. Set, it's the blur of everything behind the glass (see `clarity`).
   * @default 1.4
   * @range 0–40
   */
  blur?: number;
  /**
   * Gamma the frost averages colors in. `2.2` blurs in linear light, as real frosted glass does;
   * lower values keep dark detail, such as text, more visible.
   * @default 2.2
   * @range 0.5–3
   */
  frostGamma?: number;

  // ---- Tone ----

  /**
   * Constant term of the tone curve applied to luminance, keeping chroma:
   * `L' = lift + gain·L − curve·L²`. Raise it to milk the glass toward white.
   * @default 0
   * @range -0.5–1
   */
  lift?: number;
  /**
   * Linear term of the tone curve (see `lift`). Below 1 flattens contrast.
   * @default 1
   * @range 0–2
   */
  gain?: number;
  /**
   * Squared term of the tone curve (see `lift`). Positive values compress highlights.
   * @default 0
   * @range -1–1
   */
  curve?: number;
  /**
   * Color saturation of what is seen through the glass. `1` leaves it unchanged.
   * @default 1.08
   * @range 0–3
   */
  saturation?: number;
  /**
   * How far to mix toward `tintColor` after the tone curve. `0` is untinted, `1` is solid color.
   *
   * A CSS color instead tints the glass that color at the preset's own strength (as SwiftUI's
   * `.tint(_:)`): 1 for Apple's glasses, which keep the backdrop's light in it (`tintShade`), 0.5
   * otherwise.
   * @default 0.08
   * @range 0–1
   * @example { variant: 'regular', tint: 'rgb(0 136 255)' }
   */
  tint?: number | string;
  /**
   * How much of the backdrop's light and dark still shows in the tint, as through colored glass
   * rather than paint. Apple's light glasses set it for a color given as `tint`.
   * @default 0
   * @range 0–1
   */
  tintShade?: number;
  /**
   * Color to tint toward. Any CSS color.
   * @default '#ffffff'
   */
  tintColor?: string;

  // ---- Light ----

  /**
   * Direction the light comes from, in degrees clockwise from the top.
   * @default 0
   * @range -180–180
   */
  lightAngle?: number;
  /**
   * Brightness of the gleam along the rolled edge facing the light.
   * @default 0.35
   * @range 0–2
   */
  specular?: number;
  /**
   * Width of the edge that gleams, in CSS px.
   * @default 1.2
   * @range 0.2–12
   */
  specularWidth?: number;
  /**
   * Angular falloff of the gleam. Higher values concentrate it where the rim faces the light.
   * @default 3
   * @range 0.5–12
   */
  specularPower?: number;
  /**
   * How far the gleam wraps round from the rim facing the light onto the sides beside it. `0` lights
   * the rim by how squarely it faces the light; `1` lights both sides beside a corner the light
   * faces fully, fading only past them (iOS 26's rim, lit from the upper left).
   * @default 0
   * @range 0–1
   */
  lightWrap?: number;
  /**
   * Gleam on the rim opposite the light, as a share of `specular`.
   * @default 0.5
   * @range 0–1.5
   */
  glint?: number;
  /**
   * Strength of a soft, screen-blended sheen along both lit arcs.
   * @default 0.06
   * @range 0–0.6
   */
  sheen?: number;
  /**
   * How far the sheen reaches in from the rim, in CSS px.
   * @default 6
   * @range 0.5–40
   */
  sheenDepth?: number;
  /**
   * Broad highlight on the corners along the light axis (the Aave look).
   * @default 0
   * @range 0–1
   */
  glow?: number;
  /**
   * How far the corner glow spreads, as a share of the shape.
   * @default 0.5
   * @range 0.05–1
   */
  glowSpread?: number;
  /**
   * Opacity of a thin line just inside the edge: white when positive, black when negative (a
   * hairline that keeps light glass from melting into a light page).
   * @default 0
   * @range -1–1
   */
  rimLine?: number;
  /**
   * Width of the rim line, in CSS px.
   * @default 1
   * @range 0.25–6
   */
  rimLineWidth?: number;
  /**
   * Opacity of a dark hairline just outside the glass, along its sides, as iOS 27 draws it. It fades
   * as the page brightens. The glass makes room for it (0.83 CSS px) inside the element's box.
   * @default 0
   * @range 0–1
   */
  outline?: number;
  /**
   * How much of the outline runs along the top and bottom too, where the light falls.
   * @default 0
   * @range 0–1
   */
  outlineEven?: number;
  /**
   * Soft shading just inside the lit edge, where the glass curves away under the light, and a
   * little at its ends: what gives a clear lens its body on a plain background.
   * @default 0
   * @range 0–0.5
   */
  shoulder?: number;
  /**
   * Darkening of the rim facing away from the light.
   * @default 0
   * @range 0–1
   */
  innerShadow?: number;
  /**
   * Width of the inner shadow, in CSS px.
   * @default 8
   * @range 1–48
   */
  innerShadowWidth?: number;
  /**
   * Over bright backdrops, highlights darken instead of lighten, so the edge stays visible on white.
   * @default 0
   * @range 0–1
   */
  adaptive?: number;
  /**
   * How much color from just outside the glass lights its rim: a red button beside a bar warms the
   * bar's edge. Neutral surroundings add nothing.
   * @default 0
   * @range 0–1.5
   */
  ambient?: number;

  // ---- State ----

  /**
   * Show the preset's pressed state (`regular` and `clear` brighten their veil, as iOS glass does
   * under a finger). `interactive` lenses set it while held; changes spring like any other.
   * @default false
   */
  pressed?: boolean;

  // ---- Debugging ----

  /**
   * Draw the reconstructed backdrop without any optics, to check that the glass lines up with the
   * page beneath it.
   * @default false
   */
  inspection?: boolean;
}

export interface ParameterSpec {
  key: Numeric;
  label: string;
  group: 'Shape' | 'Refraction' | 'Frost' | 'Tone' | 'Light';
  default: number;
  /** A comfortable control range. */
  min: number;
  max: number;
  step: number;
  /** What the renderer accepts. */
  limit: [number, number];
  unit?: string;
}

const spec = (
  key: Numeric,
  label: string,
  group: ParameterSpec['group'],
  value: number,
  [min, max, step]: [number, number, number],
  limit: [number, number],
  unit?: string,
): ParameterSpec => ({ key, label, group, default: value, min, max, step, limit, unit });

export const parameters: ParameterSpec[] = [
  spec('radius', 'Radius', 'Shape', 24, [0, 200, 1], [0, 4096], 'px'),
  spec('bevel', 'Bevel', 'Shape', 0, [0, 120, 0.5], [0, 1024], 'px'),
  spec('curvature', 'Falloff', 'Shape', 2.5, [0.5, 12, 0.1], [0.25, 32]),
  spec('dome', 'Dome', 'Shape', 0, [0, 1, 0.01], [0, 1]),
  spec('smoothing', 'Smoothing', 'Shape', 0, [0, 1, 0.01], [0, 1]),
  spec('refraction', 'Refraction', 'Refraction', 11, [-80, 120, 0.5], [-256, 256], 'px'),
  spec('elevation', 'Elevation', 'Refraction', 0, [0, 40, 0.5], [0, 128], 'px'),
  spec('magnify', 'Magnify', 'Refraction', 1, [0.5, 2, 0.01], [0.1, 4]),
  spec('magnifyY', 'Magnify Y', 'Refraction', 0, [0, 2, 0.01], [0, 4]),
  spec('dispersion', 'Dispersion', 'Refraction', 0.9, [0, 24, 0.1], [0, 64], 'px'),
  spec('blur', 'Blur', 'Frost', 1.4, [0, 40, 0.1], [0, 80], 'px'),
  spec('frostGamma', 'Frost gamma', 'Frost', 2.2, [0.5, 3, 0.05], [0.25, 4]),
  spec('clarity', 'Clarity', 'Frost', 0, [0, 1, 0.01], [0, 1]),
  spec('clarityBlur', 'Clarity blur', 'Frost', 0, [0, 8, 0.1], [0, 16], 'px'),
  spec('lift', 'Lift', 'Tone', 0, [-0.5, 1, 0.005], [-1, 1]),
  spec('gain', 'Gain', 'Tone', 1, [0, 2, 0.01], [0, 4]),
  spec('curve', 'Curve', 'Tone', 0, [-1, 1, 0.01], [-2, 2]),
  spec('saturation', 'Saturation', 'Tone', 1.08, [0, 3, 0.01], [0, 8]),
  spec('tint', 'Tint', 'Tone', 0.08, [0, 1, 0.01], [0, 1]),
  spec('tintShade', 'Tint shade', 'Tone', 0, [0, 1, 0.01], [0, 1]),
  spec('lightAngle', 'Light angle', 'Light', 0, [-180, 180, 1], [-360, 360], '°'),
  spec('specular', 'Specular', 'Light', 0.35, [0, 2, 0.005], [0, 8]),
  spec('specularWidth', 'Spec. width', 'Light', 1.2, [0.2, 12, 0.1], [0.05, 64], 'px'),
  spec('specularPower', 'Spec. power', 'Light', 3, [0.5, 12, 0.1], [0.1, 32]),
  spec('lightWrap', 'Light wrap', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('glint', 'Glint', 'Light', 0.5, [0, 1.5, 0.01], [0, 4]),
  spec('sheen', 'Sheen', 'Light', 0.06, [0, 0.6, 0.005], [0, 1]),
  spec('sheenDepth', 'Sheen depth', 'Light', 6, [0.5, 40, 0.5], [0.1, 256], 'px'),
  spec('glow', 'Glow', 'Light', 0, [0, 1, 0.01], [0, 4]),
  spec('glowSpread', 'Glow spread', 'Light', 0.5, [0.05, 1, 0.01], [0.01, 1]),
  spec('rimLine', 'Rim line', 'Light', 0, [-1, 1, 0.01], [-1, 1]),
  spec('rimLineWidth', 'Rim width', 'Light', 1, [0.25, 6, 0.05], [0.05, 32], 'px'),
  spec('outline', 'Outline', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('outlineEven', 'Outline top', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('shoulder', 'Shoulder', 'Light', 0, [0, 0.5, 0.005], [0, 1]),
  spec('innerShadow', 'Inner shadow', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('innerShadowWidth', 'Shadow width', 'Light', 8, [1, 48, 0.5], [0.5, 256], 'px'),
  spec('adaptive', 'Adaptive', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('ambient', 'Ambient rim', 'Light', 0, [0, 1.5, 0.01], [0, 3]),
];

type Numeric = Exclude<
  keyof GlassMaterial,
  'inspection' | 'tintColor' | 'preset' | 'scheme' | 'variant' | 'pressed'
>;
export type ResolvedMaterial = { [K in Numeric]: number } & {
  inspection: boolean;
  tintColor: string;
  /** `tintColor` as linear-ish sRGB channels in 0..1, resolved on the page. */
  tintRGB: [number, number, number];
  /** Where the corners differ, each one's radius; `radius` is then the largest. */
  corners?: Corners;
};

export const defaults: ResolvedMaterial = {
  ...(Object.fromEntries(parameters.map((p) => [p.key, p.default])) as { [K in Numeric]: number }),
  inspection: false,
  tintColor: '#ffffff',
  tintRGB: [1, 1, 1],
};

let probe: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null | undefined;
const colors = new Map<string, [number, number, number]>();
/** Resolve a CSS color to RGB channels using the browser's own parser. */
export function parseColor(value: string): [number, number, number] {
  const cached = colors.get(value);
  if (cached) return cached;
  probe ??=
    typeof OffscreenCanvas === 'function'
      ? new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })
      : typeof document !== 'undefined'
        ? document.createElement('canvas').getContext('2d', { willReadFrequently: true })
        : null;
  let rgb: [number, number, number] = [1, 1, 1];
  if (probe) {
    probe.clearRect(0, 0, 1, 1);
    probe.fillStyle = '#fff';
    probe.fillStyle = value;
    probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    rgb = [d[0] / 255, d[1] / 255, d[2] / 255];
  }
  if (colors.size > 512) colors.clear();
  colors.set(value, rgb);
  return rgb;
}

const hex = (rgb: [number, number, number]) =>
  '#' + rgb.map((c) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0')).join('');
/**
 * Interpolate two materials: numbers linearly, the tint color in RGB, `inspection` from the
 * nearer end. A control can morph from its resting material to its held one as it lifts. Presets
 * expand to their light values, with the rims of `regular` and `clear` at their 40 px sizes (the
 * element's size isn't known here).
 */
export function mixMaterial(from: GlassMaterial, to: GlassMaterial, t: number): GlassMaterial {
  from = expanded(from);
  to = expanded(to);
  const out: GlassMaterial = {};
  for (const p of parameters) {
    if (p.key === 'radius' && from.radius === undefined && to.radius === undefined) continue;
    const a = (from[p.key] as number | undefined) ?? p.default,
      b = (to[p.key] as number | undefined) ?? p.default;
    // magnifyY 0 means "follow magnify"; interpolate what each end actually shows.
    if (p.key === 'magnifyY') {
      const ay = a || ((from.magnify as number | undefined) ?? 1),
        by = b || ((to.magnify as number | undefined) ?? 1);
      out.magnifyY = ay + (by - ay) * t;
      continue;
    }
    (out as Record<string, number>)[p.key] = a + (b - a) * t;
  }
  const ca = parseColor(from.tintColor ?? '#ffffff'),
    cb = parseColor(to.tintColor ?? '#ffffff');
  out.tintColor = hex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * t) as [number, number, number]);
  out.inspection = (t < 0.5 ? from.inspection : to.inspection) ?? false;
  return out;
}

/**
 * A resolved material part way from `from` to `to`, for a lens's material transition. Every
 * parameter and the tint color interpolate; `radius` and `inspection` take `to`'s at once (the
 * shape follows the element, and a debug view shouldn't fade).
 */
export function mixResolved(from: ResolvedMaterial, to: ResolvedMaterial, t: number): ResolvedMaterial {
  const out = { ...to } as ResolvedMaterial & Record<string, unknown>;
  for (const p of parameters) {
    if (p.key === 'radius') continue;
    const a = from[p.key as Numeric],
      b = to[p.key as Numeric];
    (out as Record<string, number>)[p.key] = a + (b - a) * t;
  }
  // magnifyY 0 means "follow magnify"; interpolate what each end actually shows.
  if (from.magnifyY !== to.magnifyY) {
    const ay = from.magnifyY || from.magnify,
      by = to.magnifyY || to.magnify;
    out.magnifyY = ay + (by - ay) * t;
  }
  out.tintRGB = [0, 1, 2].map((i) => from.tintRGB[i] + (to.tintRGB[i] - from.tintRGB[i]) * t) as [number, number, number];
  return out;
}

export function normalize(material: GlassMaterial): ResolvedMaterial {
  const out = { ...defaults };
  for (const p of parameters) {
    const v = material[p.key] as number | undefined;
    if (Number.isFinite(v)) (out as Record<string, unknown>)[p.key] = Math.max(p.limit[0], Math.min(p.limit[1], v!));
  }
  out.inspection = material.inspection ?? false;
  if (typeof material.tintColor === 'string' && material.tintColor) {
    out.tintColor = material.tintColor;
    out.tintRGB = parseColor(material.tintColor);
  }
  return out;
}

/** How far outside the glass the rim gathers color (`ambient`), in CSS px. */
export const AMBIENT_REACH = 24;
/**
 * How far outside the glass an elevated lens looks (the shader's own sums, at a few depths): the
 * rim's inward bend and the glass's thickness take most of the elevation back.
 */
function elevatedReach(m: ResolvedMaterial, half: number) {
  const dome = (t: number) => 1 - Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - t) ** 2)),
    bevel = Math.max(1, Math.min(m.bevel || half, half));
  let reach = 0;
  for (let i = 0; i <= 16; i++) {
    const depth = (half * i * i) / 256,
      share = 1 - Math.min(1, depth / bevel);
    const rim = m.refraction * ((1 - m.dome) * share ** m.curvature + m.dome * dome(depth / bevel));
    reach = Math.max(reach, rim + m.elevation * dome((depth - Math.min(0, rim)) / half) - depth);
  }
  return reach + 1;
}
/**
 * How far outside the lens its bend looks. Glass that samples inward (negative refraction) stays
 * within itself, unless it reaches out past its other side.
 */
export function bendReach(m: ResolvedMaterial, size?: { width: number; height: number }) {
  const bend = Math.abs(m.refraction);
  if (m.elevation > 0 && size) return m.dispersion + elevatedReach(m, Math.min(size.width, size.height) / 2);
  if (m.refraction >= 0 || !size) return bend + m.dispersion;
  return Math.max(0, m.dispersion - bend, bend + m.dispersion - Math.min(size.width, size.height));
}
/** The reach of the optics beyond the lens, for sizing the source window. */
export function opticalReach(m: ResolvedMaterial, size?: { width: number; height: number }) {
  if (m.inspection) return 2;
  // Minification looks further out from the lens center.
  const least = Math.min(m.magnify, m.magnifyY || m.magnify);
  const zoom = size && least < 1 ? ((1 / least - 1) * Math.max(size.width, size.height)) / 2 : 0;
  const bend = bendReach(m, size) + zoom;
  return Math.ceil(Math.max(bend, m.ambient ? AMBIENT_REACH : 0) + m.blur * 3 + 3);
}

/** A named starting material. */
export interface GlassPreset {
  /** Display name, for menus. */
  label: string;
  /** What the preset looks like and where it comes from. */
  description: string;
  /** Parameters that differ from the defaults. Presets leave `radius` to the element. */
  material: PresetMaterial;
  /** The preset to use instead where the color scheme is dark (`scheme: 'auto'` or `'dark'`). */
  dark?: PresetName;
  /** The preset to use instead when `scheme: 'light'` pins a light look. */
  light?: PresetName;
  /**
   * A rim sized to the glass, as Apple's: `bevel` and `refraction` are shares of the glass's shorter
   * side, at most `maxBevel` and `maxRefraction` px. Fills only what the material leaves unset;
   * `material` holds the values for glass 40 px tall.
   */
  scale?: { bevel: number; maxBevel: number; refraction: number; maxRefraction: number };
  /**
   * What the glass becomes as its shorter side grows from `from` to `to` px: Apple's panels are
   * frostier than its buttons. Fills only what the material leaves unset.
   */
  large?: { from: number; to: number; material: PresetMaterial };
  /** How strongly a color given as `tint` tints this glass. @default 0.5 */
  tintStrength?: number;
  /** How much of the backdrop's light still shows in that tint (`tintShade`). @default 0 */
  tintShade?: number;
  /** What changes while `pressed` is set. */
  pressed?: PresetMaterial;
}
type PresetMaterial = Omit<GlassMaterial, 'radius' | 'preset' | 'scheme' | 'variant' | 'pressed'>;

/** The name of a preset in `presets`. */
export type PresetName =
  | 'regular'
  | 'regularDark'
  | 'clear'
  | 'clearDark'
  | 'field'
  | 'fieldDark'
  | 'liquid'
  | 'liquidDark'
  | 'magnifier'
  | 'aaveSwitch'
  | 'aaveDome'
  | 'studio'
  | 'frosted'
  | 'smoked'
  | 'bubble'
  | 'crystal';

/*
 * Apple's glasses, fitted to iOS 27.2's own (SwiftUI's `glassEffect`, over flat colors, edges and
 * ramps, 28 to 240 pt; see docs/apple-glass.md). Regular glass is two layers: a wide frost that lies
 * flat, and over it a share of the backdrop bent through the rim, sharp in small glass and soft in
 * large. Clear glass is that bent layer alone. Both bend as a round dome, are lit from straight above
 * with an equal gleam along the bottom, and stand off the page by a dark hairline down their sides.
 */
const regularScale = { bevel: 0.25, maxBevel: 20, refraction: -0.5, maxRefraction: 60 };
const clearScale = { bevel: 0.36, maxBevel: 20, refraction: -0.6, maxRefraction: 60 };
// prettier-ignore
const appleRim = {
  dome: 1, smoothing: 1, dispersion: 0,
  lightAngle: 0, specularWidth: 1.6, specularPower: 3, glint: 1, sheen: 0.06, sheenDepth: 6,
  outline: 0.9, tint: 0, tintColor: '#ffffff',
};
// prettier-ignore
const regularLight = {
  ...appleRim, bevel: 10, refraction: -20, specular: 0.115, specularWidth: 2, sheen: 0.083, sheenDepth: 7.5, outlineEven: 0.3,
  blur: 14.3, frostGamma: 1.8, clarity: 0.32, clarityBlur: 0,
  lift: 0.518, gain: 0.507, curve: 0.032, saturation: 0.93,
};
// prettier-ignore
const regularNight = {
  ...appleRim, bevel: 10, refraction: -20, specular: 0.2,
  blur: 14.3, frostGamma: 0.45, clarity: 0.24, clarityBlur: 0,
  lift: 0.122, gain: 1.008, curve: 0.411, saturation: 1.14, tintColor: '#282828',
};
// prettier-ignore
const clearGlass = {
  ...appleRim, bevel: 14.4, refraction: -24, specular: 0.56, sheen: 0.095, sheenDepth: 6.5,
  blur: 1.3, frostGamma: 1, lift: 0.125, gain: 0.955, curve: 0, saturation: 1.06,
};

/**
 * Named glass types. Pass a name as a lens's `preset`, or spread one into a material and override
 * freely: `attachLens(el, { ...presets.liquid.material, radius: 999 })`. OneGlass's own presets
 * are tuned for controls 40–70 CSS px tall; scale `refraction` and `bevel` up for larger glass.
 * Apple's (`regular`, `clear`) size their rim to the glass by themselves.
 *
 * | Name | Look |
 * | --- | --- |
 * | `regular` | Apple's regular glass: milky, heavily frosted, lit from above. Turns dark with the page. |
 * | `clear` | Apple's clear glass, for over pictures and video: barely frosted, slightly lifted, a deep bent rim. |
 * | `field` | The glass of Apple's controls (buttons, fields): regular glass at their size. Turns dark with the page. |
 * | `liquid` | Refraction you can see: rolled rim, light frost, milky tone. Turns dark with the page. |
 * | `magnifier` | 1.107× magnification, wide rim that hugs the edge. |
 * | `aaveSwitch` | A strong fold in a thin rim, corner glow. |
 * | `aaveDome` | A gentle dome with a bright border. |
 * | `studio` | Content bends in before it arrives; light frost, white veil. |
 * | `frosted` | Heavy satin frost, lifted and saturated. |
 * | `smoked` | Dark tinted glass for light text. |
 * | `bubble` | Soap bubble: outward bend, 1.2× magnification, strong fringe. |
 * | `crystal` | Thick cut crystal: deep fold, wide dispersion, corner glow. |
 */
export const presets = {
  /** Regular: Apple's regular glass, fitted to iOS 27.2: a milky tone that keeps the backdrop's color, σ14 frost with the backdrop faintly legible through small glass, σ18 on panels, lit from above. Becomes `regularDark` over dark content, or where the color scheme is dark if it holds no content of its own. */
  regular: {
    label: 'Regular',
    dark: 'regularDark',
    description:
      "Apple's regular glass, fitted to iOS 27.2: a milky tone that keeps the backdrop's color, heavy frost with the backdrop faintly legible through small glass, and a rim lit from above. Frostier on panels than on buttons. For anything with content on it. Becomes Regular · dark over dark content; with nothing inside it, where the page's color-scheme is dark.",
    scale: regularScale,
    large: {
      from: 64,
      to: 136,
      // prettier-ignore
      material: {
        blur: 18.5, frostGamma: 1.28, clarity: 0.43, clarityBlur: 5,
        lift: 0.531, gain: 0.59, curve: 0.12, saturation: 1,
      },
    },
    tintStrength: 1,
    tintShade: 0.4,
    material: regularLight,
    pressed: { tint: 0.4, tintColor: 'rgb(236 236 240)' },
  },
  /** Regular · dark: Apple's regular glass on a dark page: smoky, vivid, darker on panels than on buttons. */
  regularDark: {
    label: 'Regular · dark',
    light: 'regular',
    description:
      "Apple's regular glass on a dark page: a smoky tone that keeps the backdrop's color and holds bright pages down, darker on panels than on buttons.",
    scale: regularScale,
    large: {
      from: 64,
      to: 108,
      // prettier-ignore
      material: {
        blur: 16, frostGamma: 0.72, clarity: 0.13, clarityBlur: 2.2,
        lift: 0.113, gain: 0.993, curve: 0.634, saturation: 1.04, specular: 0.24,
      },
    },
    tintStrength: 1,
    material: regularNight,
    pressed: { tint: 0.12, tintColor: '#ffffff' },
  },
  /** Clear: Apple's clear glass, for over pictures and video, fitted to iOS 27.2: σ1.3 frost, a faint lift, a deep bent rim under a bright gleam. The same on light and dark pages. */
  clear: {
    label: 'Clear',
    dark: 'clearDark',
    description:
      "Apple's clear glass, for over pictures and video, fitted to iOS 27.2: barely frosted (σ1.3), slightly lifted, with a deep bent rim under a bright gleam. Put bold content on it. The same on light and dark pages.",
    scale: clearScale,
    tintStrength: 1,
    tintShade: 0.4,
    material: clearGlass,
    pressed: { tint: 0.14 },
  },
  /** Clear · dark: Apple's clear glass on a dark page, which looks the same. */
  clearDark: {
    label: 'Clear · dark',
    light: 'clear',
    description: "Apple's clear glass on a dark page. It looks the same; only its pressed state is quieter.",
    scale: clearScale,
    tintStrength: 1,
    tintShade: 0.4,
    material: clearGlass,
    pressed: { tint: 0.12 },
  },
  /** Field: the glass of Apple's controls (buttons, text fields, steppers): regular glass as it is at their size, however large it's drawn. Becomes `fieldDark` where the color scheme is dark. */
  field: {
    label: 'Field',
    dark: 'fieldDark',
    description:
      "The glass of Apple's controls: buttons, text fields, steppers and segmented tracks. Regular glass as it is at their size, however large it's drawn, and it keeps the page's scheme. Becomes Field · dark where the page's color-scheme is dark.",
    scale: regularScale,
    tintStrength: 1,
    tintShade: 0.4,
    material: regularLight,
    pressed: { tint: 0.4, tintColor: 'rgb(236 236 240)' },
  },
  /** Field · dark: Apple's control glass on a dark page. */
  fieldDark: {
    label: 'Field · dark',
    light: 'field',
    description: "Apple's control glass on a dark page: regular dark glass as it is at a button's size.",
    scale: regularScale,
    tintStrength: 1,
    material: regularNight,
    pressed: { tint: 0.12, tintColor: '#ffffff' },
  },
  /** Liquid: Rida's fit of iOS regular glass (inward rolled rim, milky tone: black → 151, white → 253) with a stronger rim and color fringe and light frost (σ1.5 to his σ10), so the refraction beneath reads. Becomes `liquidDark` where the color scheme is dark. */
  liquid: {
    label: 'Liquid',
    dark: 'liquidDark',
    description:
      "Rida's fit of iOS regular glass (inward rolled rim, milky tone: black → 151, white → 253) with a stronger rim and color fringe and light frost (σ1.5 to his σ10), so the refraction beneath reads. Becomes Liquid · dark where the page's color-scheme is dark.",
    material: {
      refraction: -36, bevel: 15, curvature: 2.5, dispersion: 3, blur: 1.5, frostGamma: 1.4,
      lift: 0.592, gain: 0.4, curve: 0, saturation: 0.9, tint: 0,
      lightAngle: 0, specular: 0.125, specularWidth: 1.2, specularPower: 3, glint: 1,
      sheen: 0.075, sheenDepth: 6, innerShadow: 0.02, innerShadowWidth: 10,
    },
  },
  /** Liquid · dark: Rida's dark-mode fit: L' = 0.157 + 0.85L − 0.34L², saturation 1.2, frost averaged in gamma 0.8. */
  liquidDark: {
    label: 'Liquid · dark',
    light: 'liquid',
    description: "Rida's dark-mode fit: L' = 0.157 + 0.85L − 0.34L², saturation 1.2, frost averaged in gamma 0.8.",
    material: {
      refraction: -36, bevel: 15, curvature: 2.5, dispersion: 3, blur: 1.5, frostGamma: 0.8,
      lift: 0.157, gain: 0.85, curve: 0.34, saturation: 1.2, tint: 0,
      lightAngle: 0, specular: 0.17, specularWidth: 1.2, specularPower: 3, glint: 1,
      sheen: 0.055, sheenDepth: 5.5, innerShadow: 0.02, innerShadowWidth: 10,
    },
  },
  /** Magnifier: Rida's lifted tab lens: 1.107× magnification, a 36 px bevel that hugs the rim (falloff 8), 2.6 px fringe. */
  magnifier: {
    label: 'Magnifier',
    description: "Rida's lifted tab lens: 1.107× magnification, a 36 px bevel that hugs the rim (falloff 8), 2.6 px fringe.",
    material: {
      refraction: -11.5, bevel: 36, curvature: 8, magnify: 1.107, dispersion: 2.6, blur: 0,
      lift: 0, gain: 1, curve: 0, saturation: 1, tint: 0,
      lightAngle: 0, specular: 0.125, specularWidth: 1.2, specularPower: 3, glint: 1, sheen: 0.075, sheenDepth: 6,
      rimLine: 0.3, rimLineWidth: 0.9,
    },
  },
  /** Aave · rolled rim: The Aave switch thumb: a strong fold confined to a thin rim band, full chroma, corner glow and edge band lit at 30°. */
  aaveSwitch: {
    label: 'Aave · rolled rim',
    description:
      'The Aave switch thumb: a strong fold confined to a thin rim band, full chroma, corner glow and edge band lit at 30°.',
    material: {
      refraction: -22, bevel: 5, curvature: 1.5, dispersion: 3, blur: 0,
      lift: 0, gain: 1, saturation: 1, tint: 0.06, tintColor: '#ffffff',
      lightAngle: -60, specular: 0.5, specularWidth: 1.5, specularPower: 1, glint: 1, sheen: 0,
      glow: 0.4, glowSpread: 0.5, rimLine: 0.35, rimLineWidth: 1.5,
    },
  },
  /** Aave · dome: The Aave demo lens: a gentle dome with a thin bright border and a faint corner glow. */
  aaveDome: {
    label: 'Aave · dome',
    description: 'The Aave demo lens: a gentle dome with a thin bright border and a faint corner glow.',
    material: {
      refraction: -9, bevel: 0, curvature: 1.6, dispersion: 0.8, blur: 0,
      lift: 0, gain: 1, saturation: 1, tint: 0,
      lightAngle: -45, specular: 0.25, specularWidth: 3, specularPower: 1.5, glint: 1, sheen: 0,
      glow: 0.1, glowSpread: 0.5, rimLine: 0.45, rimLineWidth: 1,
    },
  },
  /** Studio: The original studio pill: content bends into the rim before it arrives, light frost and a white veil. */
  studio: {
    label: 'Studio',
    description: 'The original studio pill: content bends into the rim before it arrives, light frost and a white veil.',
    material: {
      refraction: 20, bevel: 0, curvature: 2.2, dispersion: 1.4, blur: 2,
      lift: 0, gain: 1, saturation: 1.08, tint: 0.2, tintColor: '#ffffff',
      lightAngle: -24, specular: 0.37, specularWidth: 1.1, specularPower: 1, glint: 0.45, sheen: 0.06, sheenDepth: 30,
    },
  },
  /** Frosted: Heavy satin frost with a lifted, saturated body. Legible over any content. */
  frosted: {
    label: 'Frosted',
    description: 'Heavy satin frost with a lifted, saturated body. Legible over any content.',
    material: {
      refraction: -10, bevel: 20, curvature: 2, dispersion: 0.6, blur: 11,
      lift: 0.25, gain: 0.72, curve: 0, saturation: 1.35, tint: 0,
      lightAngle: 0, specular: 0.2, specularWidth: 2, specularPower: 2, glint: 0.8, sheen: 0.08, sheenDepth: 10,
      innerShadow: 0.04, innerShadowWidth: 12,
    },
  },
  /** Smoked: Dark tinted glass for light text: deep tint, vivid color, crisp rim highlight. */
  smoked: {
    label: 'Smoked',
    description: 'Dark tinted glass for light text: deep tint, vivid color, crisp rim highlight.',
    material: {
      refraction: -14, bevel: 18, curvature: 2.5, dispersion: 1.2, blur: 7, frostGamma: 1,
      lift: 0, gain: 0.9, curve: 0.2, saturation: 1.4, tint: 0.55, tintColor: '#0b0f14',
      lightAngle: 0, specular: 0.3, specularWidth: 1.4, specularPower: 2.5, glint: 0.6, sheen: 0.04, sheenDepth: 6,
      rimLine: 0.12, rimLineWidth: 1,
    },
  },
  /** Bubble: A soap-bubble lens: outward bend, 1.2× magnification, strong fringe, bright sheen. */
  bubble: {
    label: 'Bubble',
    description: 'A soap-bubble lens: outward bend, 1.2× magnification, strong fringe, bright sheen.',
    material: {
      refraction: 30, bevel: 0, curvature: 1.5, magnify: 1.2, dispersion: 6, blur: 0,
      lift: 0, gain: 1, saturation: 1.15, tint: 0,
      lightAngle: -35, specular: 0.6, specularWidth: 3, specularPower: 2, glint: 0.8, sheen: 0.12, sheenDepth: 12,
      rimLine: 0.25, rimLineWidth: 1,
    },
  },
  /** Crystal: Thick cut crystal: a deep inward fold across the whole face, wide dispersion and a corner glow. */
  crystal: {
    label: 'Crystal',
    description: 'Thick cut crystal: a deep inward fold across the whole face, wide dispersion and a corner glow.',
    material: {
      refraction: -24, bevel: 0, curvature: 1.8, magnify: 1.05, dispersion: 7, blur: 0.5,
      lift: 0, gain: 1.05, saturation: 1.1, tint: 0,
      lightAngle: -30, specular: 0.5, specularWidth: 2, specularPower: 2, glint: 0.7, sheen: 0.05, sheenDepth: 8,
      glow: 0.3, glowSpread: 0.45, adaptive: 0.5,
    },
  },
} satisfies Record<PresetName, GlassPreset>;

/** Every preset name, in display order. */
export const presetNames = Object.keys(presets) as PresetName[];
/** Whether a string, for example from a URL, names a preset. */
export const isPresetName = (name: string | null | undefined): name is PresetName =>
  name != null && Object.prototype.hasOwnProperty.call(presets, name);

/**
 * Presets in two families, for menus and docs: Apple's system glasses first, then OneGlass's own.
 * Dark variants are left out (the light ones turn dark with the page).
 */
export const presetGroups: { name: 'apple' | 'oneglass'; label: string; presets: PresetName[] }[] = [
  { name: 'apple', label: 'Apple', presets: ['regular', 'clear', 'field'] },
  {
    name: 'oneglass',
    label: 'OneGlass',
    presets: ['liquid', 'magnifier', 'aaveSwitch', 'aaveDome', 'studio', 'frosted', 'smoked', 'bubble', 'crystal'],
  },
];

/** What a lens reads from its element to finish its material. */
export interface MaterialContext {
  /** Whether the element's used color scheme is dark. */
  dark: boolean;
  /** The element's CSS border-radius in CSS px, for a material that leaves `radius` unset. */
  radius?: number;
  /** The same corner by corner, where they may differ: top left, top right, bottom right, bottom left. */
  corners?: Corners;
  /** The element's size in CSS px, for presets whose rim is sized to the glass (`regular`, `clear`). */
  size?: { width: number; height: number };
  /** The user asked for reduced transparency: make the glass nearly opaque. */
  reduceTransparency?: boolean;
}

// A material with nothing set but perhaps its scheme: the default glass, `regular`.
const bare = (material: GlassMaterial) =>
  Object.entries(material).every(([key, value]) => value === undefined || key === 'scheme');

const presetName = (material: GlassMaterial) =>
  material.preset ?? material.variant ?? (bare(material) ? 'regular' : undefined);

/** Whether a material follows its backdrop unless told otherwise: `regular`, with no `scheme` set. */
export const adaptsByDefault = (material: GlassMaterial) =>
  material.scheme === undefined && presetName(material) === 'regular';

/**
 * Whether a material keeps itself readable over a busy or awkwardly bright backdrop unless told
 * otherwise: `clear`, which has too little veil of its own. `scheme: 'auto'` opts out.
 */
export const veilsByDefault = (material: GlassMaterial) =>
  material.scheme !== 'auto' && presetName(material) === 'clear';

/** The preset a material starts from, after its light or dark variant is chosen. */
export function presetFor(material: GlassMaterial, dark: boolean): GlassPreset | undefined {
  const name = presetName(material);
  if (!isPresetName(name)) return undefined;
  const preset: GlassPreset = presets[name];
  const scheme = material.scheme ?? 'auto';
  const variant = scheme === 'light' ? preset.light : scheme === 'dark' || dark ? preset.dark : undefined;
  return variant ? presets[variant] : preset;
}

/**
 * A material's own fields, with a color given as `tint` turned into a tint at the preset's strength.
 * A `blur` of its own is the blur of everything behind the glass: Apple's sharp second layer would
 * leave text legible over any amount of it, and is left out unless asked for (`clarity`).
 */
function ownFields(material: GlassMaterial, preset: GlassPreset | undefined): GlassMaterial {
  const { preset: _preset, scheme: _scheme, variant: _variant, pressed: _pressed, ...own } = material;
  if (typeof own.tint === 'string') {
    own.tintColor = own.tint;
    own.tint = preset?.tintStrength ?? 0.5;
    own.tintShade ??= preset?.tintShade;
  }
  if (own.blur !== undefined && own.clarity === undefined && own.clarityBlur === undefined) own.clarity = 0;
  return own;
}

/** What a preset becomes at an element's size, for the fields its material leaves unset. */
function scaled(preset: GlassPreset | undefined, size: MaterialContext['size']): GlassMaterial {
  const short = size ? Math.min(size.width, size.height) : 0;
  if (!preset || !(short > 0)) return {};
  const out: GlassMaterial = {},
    { scale, large } = preset;
  if (scale) {
    out.bevel = Math.min(scale.maxBevel, scale.bevel * short);
    out.refraction = Math.sign(scale.refraction) * Math.min(scale.maxRefraction, Math.abs(scale.refraction) * short);
  }
  const share = large ? Math.max(0, Math.min(1, (short - large.from) / (large.to - large.from))) : 0;
  if (large && share)
    for (const p of parameters) {
      const end = (large.material as GlassMaterial)[p.key] as number | undefined;
      if (end === undefined) continue;
      const start = ((preset.material as GlassMaterial)[p.key] as number | undefined) ?? p.default;
      (out as Record<string, number>)[p.key] = start + (end - start) * share;
    }
  return out;
}

/** A material with its preset (light variant, pressed state included) expanded under its own fields. */
function expanded(material: GlassMaterial): GlassMaterial {
  const preset = presetFor(material, false);
  return {
    ...preset?.material,
    ...(material.pressed ? preset?.pressed : undefined),
    ...ownFields(material, preset),
  };
}

/**
 * Finish a material for an element: its preset (light or dark variant, its rim sized to the
 * element, its pressed state when `pressed`) under its own fields, the element's border-radius
 * when `radius` is unset, and reduced transparency when asked for.
 */
export function resolveMaterial(material: GlassMaterial, context: MaterialContext): ResolvedMaterial {
  const preset = presetFor(material, context.dark);
  const merged: GlassMaterial = {
    ...preset?.material,
    ...scaled(preset, context.size),
    ...(material.pressed ? preset?.pressed : undefined),
    ...ownFields(material, preset),
  };
  const own = merged.radius === undefined ? context.corners : undefined,
    around = own ? Math.max(...own) : context.radius;
  if (merged.radius === undefined && around !== undefined) merged.radius = around;
  const out = normalize(merged);
  if (own?.some((r) => r !== own[0])) out.corners = own;
  if (context.reduceTransparency && !out.inspection) {
    // As iOS does: the material turns nearly opaque, in the scheme's system background.
    out.clarity = 0;
    out.tintShade = 0;
    out.blur = Math.max(out.blur, 20);
    out.tint = Math.max(out.tint, 0.86);
    out.tintColor = context.dark ? '#1c1c1e' : '#f2f2f7';
    out.tintRGB = parseColor(out.tintColor);
  }
  return out;
}
