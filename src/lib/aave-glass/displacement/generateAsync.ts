import { erf } from "../utils/erf";
import { computeDomeConstants, domeGradient } from "../utils/dome";

export interface DisplacementMapParams {
  canvasSize: number;
  lensHalfWidth: number;
  lensHalfHeight: number;
  borderRadius: number;
  depth: number;
  sdfBoundary: boolean;
  edgeFalloff: boolean;
  specularRotation?: number;
  glowStrength?: number;
  glowSpread?: number;
  glowExponent?: number;
  edgeStrength?: number;
  edgeWidth?: number;
  edgeExponent?: number;
  domeDepth?: number;
  splayAmount?: number;
}

export async function generateDisplacementMapAsync(
  canvas: HTMLCanvasElement,
  params: DisplacementMapParams,
): Promise<string | null> {
  let {
    canvasSize: r,
    lensHalfWidth: n,
    lensHalfHeight: l,
    borderRadius: i,
    depth: o,
    sdfBoundary: u,
    edgeFalloff: c,
    specularRotation: f = 45,
    glowStrength: d = 0,
    glowSpread: g = 1,
    glowExponent: h = 1.5,
    edgeStrength: p = 0,
    edgeWidth: m = 3,
    edgeExponent: x = 1.5,
    domeDepth: y = 0,
    splayAmount: b = 1,
  } = params;
  ((canvas.width = r), (canvas.height = r));
  let M = canvas.getContext("2d");
  if (!M) return null;
  let R = M.createImageData(r, r),
    S = Math.min(i, Math.min(n, l)),
    w = Math.max(0, n - o),
    A = Math.max(0, l - o),
    v = Math.max(0, Math.min(i, Math.min(w, A))),
    E = o > 0 ? 1 / (o * Math.SQRT2) : 1e6,
    $ = d > 0 || p > 0,
    C = (f * Math.PI) / 180,
    k = Math.cos(C),
    j = Math.sin(C),
    I = (1 - g) * Math.SQRT2,
    T = g * Math.SQRT2,
    F = y > 0 ? computeDomeConstants(y, n, l) : null,
    D = b < 1,
    L = 0.5 * Math.min(n, l),
    B = L > 0 ? 1 / L : 0;
  for (let e = 0; e < r; e += 64) {
    let t = Math.min(e + 64, r);
    for (let i = e; i < t; i++)
      for (let e = 0; e < r; e++) {
        let t = (i * r + e) * 4,
          o = ((e + 0.5) / r) * (2 * n) - n,
          f = ((i + 0.5) / r) * (2 * l) - l,
          g = Math.abs(o),
          y = Math.abs(f),
          M = g - n + S,
          C = y - l + S,
          L = Math.max(M, 0),
          H = Math.max(C, 0),
          O = L * L + H * H,
          _ = (O > 0 ? Math.sqrt(O) : 0) + Math.min(Math.max(M, C), 0) - S;
        const maskAlpha = _ < 0 ? 255 : 0;
        if (!u || _ < 0) {
          let e, r, i;
          F
            ? ((e = Math.sign(o) * domeGradient(g, F.Rx, F.scaleX)),
              (r = Math.sign(f) * domeGradient(y, F.Ry, F.scaleY)))
            : ((e = Math.max(-1, Math.min(1, o / n))),
              (r = Math.max(-1, Math.min(1, f / l))));
          let u = e,
            M = r;
          if (D) {
            let e = Math.max(0, 1 - (l - y) * B) * (1 - b),
              t = Math.max(0, 1 - (n - g) * B) * (1 - b);
            if (e > 0.001 || t > 0.001) {
              let r = u,
                n = M;
              ((u = r * (1 - e)), (M = n * (1 - t)));
              let l = Math.sqrt(r * r + n * n),
                i = Math.sqrt(u * u + M * M);
              if (i > 0.001) {
                let e = l / i;
                ((u *= e), (M *= e));
              }
            }
          }
          if (c) {
            let e = g - w + v,
              t = y - A + v,
              r =
                Math.sqrt(Math.max(e, 0) ** 2 + Math.max(t, 0) ** 2) +
                Math.min(Math.max(e, t), 0) -
                v;
            i = 0.5 * (1 + erf(r * E));
          } else i = 1;
          if (
            ((R.data[t] = Math.round((0.5 - 0.5 * u * i) * 255)),
            (R.data[t + 1] = Math.round((0.5 - 0.5 * M * i) * 255)),
            $)
          ) {
            let e = Math.abs(
                Math.max(-1, Math.min(1, o / n)) * k +
                  Math.max(-1, Math.min(1, f / l)) * j,
              ),
              r = 0;
            (d > 0 &&
              (r +=
                d *
                Math.pow(
                  T > 0.001 ? Math.min(1, Math.max(0, e - I) / T) : 0,
                  h,
                ) *
                i),
              p > 0 &&
                (r +=
                  p *
                  (_ < 0 ? Math.max(0, 1 + _ / m) : 0) *
                  Math.pow(e, x)),
              (r = Math.min(1, r)),
              (R.data[t + 2] = Math.round(127 * r + 128)));
          } else R.data[t + 2] = 128;
          R.data[t + 3] = maskAlpha;
        } else
          ((R.data[t] = 128),
            (R.data[t + 1] = 128),
            (R.data[t + 2] = 128),
            (R.data[t + 3] = 0));
      }
    e + 64 < r && (await new Promise((e) => setTimeout(e, 0)));
  }
  M.putImageData(R, 0, 0);
  return canvas.toDataURL("image/png");
}
