// The frost on its own (`frostPass` in optics.ts), for tests/frost_browser.py: a lens with every
// other effect off over a page-like picture, against a true Gaussian worked out in doubles.
// `window.__frost`: `quality(theme, sigma, gamma)` gives the error against it (0-255 levels) and the
// shimmer, how far a still point's color moves while the lens scrolls over it in half-pixel steps;
// with `clear` it's the clear layer's own frost instead (`clarityBlur`, at the full `clarity`), and
// `kept(pixelsPerFrame)` gives the share of frames that reused the last frost.
import { makeOptics } from '../packages/oneglass/src/optics';
import { normalize } from '../packages/oneglass/src/material';
const SCALE = 2,
  SW = 900,
  SH = 700;
/** Content like a page: small text, hairlines, a photo-ish gradient, saturated blocks; and a dark one. */
function page(dark: boolean) {
  const c = document.createElement('canvas');
  c.width = SW * SCALE;
  c.height = SH * SCALE;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.scale(SCALE, SCALE);
  g.fillStyle = dark ? '#0c0d10' : '#fff';
  g.fillRect(0, 0, SW, SH);
  g.fillStyle = dark ? '#d8d8dc' : '#15171c';
  for (let y = 14; y < SH; y += 19) {
    g.font = `${y % 5 ? '' : '700 '}14px system-ui`;
    g.fillText(
      'The quick brown fox jumps over the lazy dog while glass scrolls over running text and numbers 0123456789, again and again.',
      8 + ((y * 7) % 23),
      y,
    );
  }
  const grad = g.createLinearGradient(480, 0, 900, 300);
  grad.addColorStop(0, dark ? '#101830' : '#ffd27a');
  grad.addColorStop(1, dark ? '#2a1030' : '#ff5a7b');
  g.fillStyle = grad;
  g.fillRect(480, 180, 400, 260);
  g.fillStyle = '#0a84ff';
  g.fillRect(560, 60, 90, 60);
  g.fillStyle = '#ff3b30';
  g.fillRect(700, 90, 24, 200);
  for (let x = 40; x < 440; x += 7) {
    g.fillStyle = dark ? '#fff' : '#000';
    g.fillRect(x, 300, 1, 120);
  }
  return c;
}
const clean = (blur: number, frostGamma: number) => ({
  ...normalize({
    blur,
    frostGamma,
    refraction: 0,
    dispersion: 0,
    tint: 0,
    saturation: 1,
    specular: 0,
    sheen: 0,
    glow: 0,
    rimLine: 0,
    innerShadow: 0,
    lift: 0,
    gain: 1,
    curve: 0,
    magnify: 1,
    bevel: 1,
  } as any),
  radius: 0,
});
const finish = (gl: WebGL2RenderingContext, w: number, h: number) => {
  const b = new Uint8Array(w * h * 4);
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
  return b;
};
/** Reference: a float Gaussian in the gamma, at texel resolution, evaluated at the lens's pixels. */
function reference(src: Uint8ClampedArray, lens: any, sigma: number, gamma: number) {
  const s = sigma * SCALE,
    R = Math.ceil(4 * s),
    W = SW * SCALE,
    H = SH * SCALE,
    x0 = lens.x * SCALE,
    y0 = lens.y * SCALE,
    w = lens.width * SCALE,
    h = lens.height * SCALE;
  const k = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp((-0.5 * (i - R) ** 2) / s / s)),
    t = k.reduce((a, b) => a + b);
  const lut = Float64Array.from({ length: 256 }, (_, i) => (i / 255) ** gamma);
  const mid = new Float64Array(w * (h + 2 * R) * 3),
    out = new Float64Array(w * h * 3);
  for (let y = 0; y < h + 2 * R; y++) {
    const sy = Math.max(0, Math.min(H - 1, y0 - R + y));
    for (let x = 0; x < w; x++) {
      let r = 0,
        g = 0,
        b = 0;
      for (let i = -R; i <= R; i++) {
        const q = (sy * W + Math.max(0, Math.min(W - 1, x0 + x + i))) * 4,
          kk = k[i + R];
        r += lut[src[q]] * kk;
        g += lut[src[q + 1]] * kk;
        b += lut[src[q + 2]] * kk;
      }
      const o = (y * w + x) * 3;
      mid[o] = r / t;
      mid[o + 1] = g / t;
      mid[o + 2] = b / t;
    }
  }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let i = 0; i <= 2 * R; i++) v += mid[((y + i) * w + x) * 3 + c] * k[i];
        out[(y * w + x) * 3 + c] = 255 * (v / t) ** (1 / gamma);
      }
  return out;
}
const refs = new Map<string, Float64Array>();
const pages = { light: page(false), dark: page(true) };
function setup() {
  const canvas = document.createElement('canvas');
  return { o: makeOptics(canvas), gl: canvas.getContext('webgl2')! as WebGL2RenderingContext };
}
function draw(s: ReturnType<typeof setup>, lens: any, material: any, source?: HTMLCanvasElement) {
  const sheet = { x: 0, y: 0, width: SW, height: SH };
  s.o.draw({ id: 1, revision: 1, sheet, lens, clip: sheet, scale: SCALE, material } as any, source as any);
}
const quality = (theme: 'light' | 'dark', sigma: number, gamma: number, clear = false) => {
  const s = setup(),
    src = pages[theme],
    px = src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data,
    m = clear ? { ...clean(16, gamma), clarity: 1, clarityBlur: sigma } : clean(sigma, gamma);
  const lens = { x: 180, y: 250, width: 420, height: 56 },
    w = lens.width * SCALE,
    h = lens.height * SCALE;
  draw(s, lens, m, src);
  const got = finish(s.gl, w, h),
    key = [theme, sigma, gamma].join(),
    ref = refs.get(key) ?? reference(px, lens, sigma, gamma);
  refs.set(key, ref);
  let sum = 0,
    max = 0;
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++)
      for (let c = 0; c < 3; c++) {
        const e = got[((h - 1 - y) * w + x) * 4 + c] - ref[(y * w + x) * 3 + c];
        sum += e * e;
        max = Math.max(max, Math.abs(e));
      }
  // Shimmer: scroll the lens over still content; a scene point under it should not change at all.
  const N = 24,
    stack: Uint8Array[] = [];
  for (let i = 0; i < N; i++) {
    draw(s, { ...lens, y: lens.y + i * 0.5 }, m);
    stack.push(finish(s.gl, w, h));
  }
  let flick = 0,
    fmax = 0,
    n = 0;
  for (let y = N; y < h - 2; y += 3)
    for (let x = 2; x < w - 2; x += 3)
      for (let c = 0; c < 3; c++) {
        let lo = 255,
          hi = 0;
        for (let i = 0; i < N; i++) {
          const yy = y - i;
          if (yy < 1) break;
          const v = stack[i][((h - 1 - yy) * w + x) * 4 + c];
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
        }
        flick += hi - lo;
        fmax = Math.max(fmax, hi - lo);
        n++;
      }
  s.gl.getExtension('WEBGL_lose_context')?.loseContext();
  return {
    rms: +Math.sqrt(sum / ((w - 4) * (h - 4) * 3)).toFixed(2),
    max: +max.toFixed(1),
    shimmer: +(flick / n).toFixed(2),
    shimmerMax: fmax,
  };
};
const kept = (step: number) => {
  const s = setup(),
    lens = { x: 100, y: 100, width: 680, height: 56 },
    m = clean(16, 2.2);
  draw(s, lens, m, pages.light);
  for (let i = 1; i <= 100; i++) draw(s, { ...lens, y: 100 + ((i * step) % 400) }, m);
  const { kept, drawn } = s.o.frosts;
  s.gl.getExtension('WEBGL_lose_context')?.loseContext();
  return kept / (kept + drawn);
};
Object.assign(window, { __frost: { quality, kept } });
