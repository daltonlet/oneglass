/**
 * The glass material: every visual parameter, its default, the range a control should offer,
 * and the hard limit the renderer accepts. Lengths are CSS pixels and angles are degrees.
 */
export interface GlassMaterial {
  /** Draw the reconstructed backdrop without optics, to check registration. */
  inspection?: boolean;
  /** Corner radius. A value above half the short side makes a pill or circle. */
  radius?: number;
  /** Width of the curved rim. Zero follows the corner radius. */
  bevel?: number;
  /** Falloff exponent of the bend across the bevel: 1 is linear, 2.5 is Apple's bar, 8 hugs the edge. */
  curvature?: number;
  /**
   * Largest displacement at the rim. Negative samples inward, magnifying the edge into a rolled
   * lip (Apple, Rida, Aave). Positive samples outward, drawing content in before it arrives.
   */
  refraction?: number;
  /** Scale of the backdrop seen through the face; above 1 magnifies. */
  magnify?: number;
  /** Vertical magnification when it differs (Rida's switch uses 1.18 across, 1.30 down). 0 follows `magnify`. */
  magnifyY?: number;
  /** Separation of red and blue along the rim normal at full refraction. */
  dispersion?: number;
  /** Gaussian frost, as a standard deviation. */
  blur?: number;
  /** Gamma the frost averages in: 2.2 is linear light, lower favours dark detail. */
  frostGamma?: number;
  /** Tone curve on luminance, keeping chroma: L' = lift + gain·L − curve·L². */
  lift?: number;
  gain?: number;
  curve?: number;
  saturation?: number;
  /** Mix toward `tintColor` after the tone curve. */
  tint?: number;
  /** Any CSS color. */
  tintColor?: string;
  /** Direction the light comes from, clockwise from the top. */
  lightAngle?: number;
  /** Gleam of the bevel's rolled edge facing the light. */
  specular?: number;
  /** Width of the rolled edge that gleams. */
  specularWidth?: number;
  /** Angular falloff of the gleam; higher concentrates it where the rim faces the light. */
  specularPower?: number;
  /** Gleam on the opposite rim, as a share of `specular`. */
  glint?: number;
  /** Screen-blended sheen along both lit arcs. */
  sheen?: number;
  sheenDepth?: number;
  /** Broad highlight lobe on the corners along the light axis (Aave). */
  glow?: number;
  glowSpread?: number;
  /** Thin white line just inside the edge. */
  rimLine?: number;
  rimLineWidth?: number;
  /** Darkening of the rim facing away from the light. */
  innerShadow?: number;
  innerShadowWidth?: number;
  /** Highlights darken instead of lighten over bright backdrops, for legibility on white. */
  adaptive?: number;
}

export interface ParameterSpec {
  key: keyof GlassMaterial;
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
  key: keyof GlassMaterial,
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
  spec('refraction', 'Refraction', 'Refraction', 11, [-80, 120, 0.5], [-256, 256], 'px'),
  spec('magnify', 'Magnify', 'Refraction', 1, [0.5, 2, 0.01], [0.1, 4]),
  spec('magnifyY', 'Magnify Y', 'Refraction', 0, [0, 2, 0.01], [0, 4]),
  spec('dispersion', 'Dispersion', 'Refraction', 0.9, [0, 24, 0.1], [0, 64], 'px'),
  spec('blur', 'Blur', 'Frost', 1.4, [0, 40, 0.1], [0, 80], 'px'),
  spec('frostGamma', 'Frost gamma', 'Frost', 2.2, [0.5, 3, 0.05], [0.25, 4]),
  spec('lift', 'Lift', 'Tone', 0, [-0.5, 1, 0.005], [-1, 1]),
  spec('gain', 'Gain', 'Tone', 1, [0, 2, 0.01], [0, 4]),
  spec('curve', 'Curve', 'Tone', 0, [-1, 1, 0.01], [-2, 2]),
  spec('saturation', 'Saturation', 'Tone', 1.08, [0, 3, 0.01], [0, 8]),
  spec('tint', 'Tint', 'Tone', 0.08, [0, 1, 0.01], [0, 1]),
  spec('lightAngle', 'Light angle', 'Light', 0, [-180, 180, 1], [-360, 360], '°'),
  spec('specular', 'Specular', 'Light', 0.35, [0, 2, 0.005], [0, 8]),
  spec('specularWidth', 'Spec. width', 'Light', 1.2, [0.2, 12, 0.1], [0.05, 64], 'px'),
  spec('specularPower', 'Spec. power', 'Light', 3, [0.5, 12, 0.1], [0.1, 32]),
  spec('glint', 'Glint', 'Light', 0.5, [0, 1.5, 0.01], [0, 4]),
  spec('sheen', 'Sheen', 'Light', 0.06, [0, 0.6, 0.005], [0, 1]),
  spec('sheenDepth', 'Sheen depth', 'Light', 6, [0.5, 40, 0.5], [0.1, 256], 'px'),
  spec('glow', 'Glow', 'Light', 0, [0, 1, 0.01], [0, 4]),
  spec('glowSpread', 'Glow spread', 'Light', 0.5, [0.05, 1, 0.01], [0.01, 1]),
  spec('rimLine', 'Rim line', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('rimLineWidth', 'Rim width', 'Light', 1, [0.25, 6, 0.05], [0.05, 32], 'px'),
  spec('innerShadow', 'Inner shadow', 'Light', 0, [0, 1, 0.01], [0, 1]),
  spec('innerShadowWidth', 'Shadow width', 'Light', 8, [1, 48, 0.5], [0.5, 256], 'px'),
  spec('adaptive', 'Adaptive', 'Light', 0, [0, 1, 0.01], [0, 1]),
];

type Numeric = Exclude<keyof GlassMaterial, 'inspection' | 'tintColor'>;
export type ResolvedMaterial = { [K in Numeric]: number } & {
  inspection: boolean;
  tintColor: string;
  /** `tintColor` as linear-ish sRGB channels in 0..1, resolved on the page. */
  tintRGB: [number, number, number];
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
 * nearer end. A control can morph from its resting material to its held one as it lifts.
 */
export function mixMaterial(from: GlassMaterial, to: GlassMaterial, t: number): GlassMaterial {
  const out: GlassMaterial = {};
  for (const p of parameters) {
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

/** The reach of the optics beyond the lens, for sizing the source window. */
export function opticalReach(m: ResolvedMaterial, size?: { width: number; height: number }) {
  if (m.inspection) return 2;
  // Minification looks further out from the lens centre.
  const least = Math.min(m.magnify, m.magnifyY || m.magnify);
  const zoom = size && least < 1 ? ((1 / least - 1) * Math.max(size.width, size.height)) / 2 : 0;
  return Math.ceil(Math.abs(m.refraction) + m.dispersion + m.blur * 3 + zoom + 3);
}

export interface GlassPreset {
  label: string;
  description: string;
  /** Parameters that differ from the defaults. Presets leave `radius` to the element. */
  material: Omit<GlassMaterial, 'radius'>;
}
/**
 * Named glass types. Spread one into a lens's material and override freely:
 * `attachLens(el, { ...presets.liquid.material, radius: 999 })`. Displacements are tuned for
 * controls 40-70 CSS pixels tall; scale `refraction` and `bevel` with the lens for larger shapes.
 */
export const presets: Record<string, GlassPreset> = {
  liquid: {
    label: 'Liquid · light',
    description:
      "Rida's fit of iOS regular glass in light mode: inward rolled rim, frost σ10, milky tone (black → 151, white → 253).",
    material: {
      refraction: -15, bevel: 15, curvature: 2.5, dispersion: 0, blur: 10, frostGamma: 1.4,
      lift: 0.592, gain: 0.4, curve: 0, saturation: 0.9, tint: 0,
      lightAngle: 0, specular: 0.125, specularWidth: 1.2, specularPower: 3, glint: 1,
      sheen: 0.075, sheenDepth: 6, innerShadow: 0.02, innerShadowWidth: 10,
    },
  },
  liquidDark: {
    label: 'Liquid · dark',
    description: "Rida's dark-mode fit: L' = 0.157 + 0.85L − 0.34L², saturation 1.2, frost averaged in gamma 0.8.",
    material: {
      refraction: -15, bevel: 15, curvature: 2.5, dispersion: 0, blur: 10, frostGamma: 0.8,
      lift: 0.157, gain: 0.85, curve: 0.34, saturation: 1.2, tint: 0,
      lightAngle: 0, specular: 0.17, specularWidth: 1.2, specularPower: 3, glint: 1,
      sheen: 0.055, sheenDepth: 5.5, innerShadow: 0.02, innerShadowWidth: 10,
    },
  },
  clear: {
    label: 'Clear',
    description: "Rida's clear scroll-track glass: untinted and unfrosted, with a light inward rim and 0.22 aberration.",
    material: {
      refraction: -9, bevel: 15, curvature: 2.5, dispersion: 2, blur: 0,
      lift: 0, gain: 1, curve: 0, saturation: 1, tint: 0,
      lightAngle: 0, specular: 0.125, specularWidth: 1.2, specularPower: 3, glint: 1, sheen: 0.075, sheenDepth: 6,
    },
  },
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
  studio: {
    label: 'Studio',
    description: 'The original studio pill: content bends into the rim before it arrives, light frost and a white veil.',
    material: {
      refraction: 20, bevel: 0, curvature: 2.2, dispersion: 1.4, blur: 3,
      lift: 0, gain: 1, saturation: 1.08, tint: 0.2, tintColor: '#ffffff',
      lightAngle: -24, specular: 0.37, specularWidth: 1.1, specularPower: 1, glint: 0.45, sheen: 0.06, sheenDepth: 30,
    },
  },
  frosted: {
    label: 'Frosted',
    description: 'Heavy satin frost with a lifted, saturated body. Legible over any content.',
    material: {
      refraction: -10, bevel: 20, curvature: 2, dispersion: 0.6, blur: 16,
      lift: 0.25, gain: 0.72, curve: 0, saturation: 1.35, tint: 0,
      lightAngle: 0, specular: 0.2, specularWidth: 2, specularPower: 2, glint: 0.8, sheen: 0.08, sheenDepth: 10,
      innerShadow: 0.04, innerShadowWidth: 12,
    },
  },
  smoked: {
    label: 'Smoked',
    description: 'Dark tinted glass for light text: deep tint, vivid colour, crisp rim highlight.',
    material: {
      refraction: -14, bevel: 18, curvature: 2.5, dispersion: 1.2, blur: 10, frostGamma: 1,
      lift: 0, gain: 0.9, curve: 0.2, saturation: 1.4, tint: 0.55, tintColor: '#0b0f14',
      lightAngle: 0, specular: 0.3, specularWidth: 1.4, specularPower: 2.5, glint: 0.6, sheen: 0.04, sheenDepth: 6,
      rimLine: 0.12, rimLineWidth: 1,
    },
  },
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
};
