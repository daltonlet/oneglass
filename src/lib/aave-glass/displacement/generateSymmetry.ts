import { erf } from "../utils/erf";
import { computeDomeConstants, domeGradient } from "../utils/dome";

export interface SymmetryDisplacementParams {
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

export interface SymmetryGeneratorResult {
  dataUrl: string;
  loopMs: number;
  encodeMs: number;
}

export interface SymmetryGenerator {
  generate(params: SymmetryDisplacementParams): SymmetryGeneratorResult;
  dispose(): void;
}

export function createSymmetryGenerator(
  canvasSize: number,
): SymmetryGenerator {
  let t: HTMLCanvasElement | null = null,
    r: CanvasRenderingContext2D | null = null,
    n: ImageData | null = null,
    l: ReturnType<typeof computeDomeConstants> | null = null,
    i = -1 / 0,
    o = -1 / 0,
    u = -1 / 0,
    c: Float32Array | null = null,
    f = 0,
    d = !0;
  return {
    generate(g) {
      let {
          canvas: h,
          ctx: p,
          imageData: m,
        } = (t ||
          (((t = document.createElement("canvas")).width = canvasSize),
          (t.height = canvasSize),
          (n = (r = t.getContext("2d")!).createImageData(canvasSize, canvasSize))),
        {
          canvas: t,
          ctx: r,
          imageData: n,
        }),
        {
          lensHalfWidth: x,
          lensHalfHeight: y,
          borderRadius: b,
          depth: M,
          sdfBoundary: R,
          edgeFalloff: S,
          specularRotation: w = 45,
          glowStrength: A = 0,
          glowSpread: v = 1,
          glowExponent: E = 1.5,
          edgeStrength: $ = 0,
          edgeWidth: C = 3,
          edgeExponent: k = 1.5,
          domeDepth: j = 0,
          splayAmount: I = 1,
        } = g,
        T = m!.data,
        F = canvasSize >> 1,
        D = Math.min(b, Math.min(x, y)),
        L = Math.max(0, x - M),
        B = Math.max(0, y - M),
        H = Math.max(0, Math.min(b, Math.min(L, B))),
        O = M > 0 ? 1 / (M * Math.SQRT2) : 1e6,
        _ = A > 0 || $ > 0,
        W = (w * Math.PI) / 180,
        U = Math.cos(W),
        G = Math.sin(W),
        N = (1 - v) * Math.SQRT2,
        q = v * Math.SQRT2,
        z = q > 0.001 ? 1 / q : 0,
        Y = C > 0 ? 1 / C : 0,
        X = (2 * x) / canvasSize,
        P = (2 * y) / canvasSize,
        V = 1 / x,
        K = 1 / y,
        Q = j > 0,
        J = I < 1;
      if (
        Q &&
        ((!l ||
          Math.abs(j - i) > 0.5 ||
          Math.abs(x - o) > 1 ||
          Math.abs(y - u) > 1) &&
          ((l = computeDomeConstants(j, x, y)),
          (i = j),
          (o = x),
          (u = y),
          (d = !0)),
        f !== F && ((c = new Float32Array(F)), (f = F), (d = !0)),
        d)
      ) {
        let e = c!,
          t = l!,
          r = t.Rx * t.Rx,
          n = 0.999 * t.Rx;
        for (let l = 0; l < F; l++) {
          let i = -((l + 0.5) * X - x),
            s = i < n ? i : n;
          e[l] = (s / Math.sqrt(r - s * s)) * t.scaleX;
        }
        d = !1;
      }
      let Z = Q ? c : null,
        ee = 0.5 * Math.min(x, y),
        et = ee > 0 ? 1 / ee : 0,
        er = performance.now();
      for (let t = 0; t < F; t++) {
        let r = canvasSize - 1 - t,
          n = -((t + 0.5) * P - y),
          i = n - y + D,
          o = S ? n - B + H : 0,
          u =
            Q && Z
              ? domeGradient(n, l!.Ry, l!.scaleY)
              : n * K > 1
                ? 1
                : n * K,
          c = n * K > 1 ? 1 : n * K,
          f = J ? Math.max(0, 1 - (y - n) * et) : 0;
        for (let n = 0; n < F; n++) {
          let l = canvasSize - 1 - n,
            a = -((n + 0.5) * X - x),
            d = a - x + D,
            g = d > 0 ? d : 0,
            h = i > 0 ? i : 0,
            p = g * g + h * h,
            m =
              (p > 0 ? Math.sqrt(p) : 0) +
              (d > i ? (d > 0 ? 0 : d) : i > 0 ? 0 : i) -
              D,
            y = (t * canvasSize + n) * 4,
            b = (t * canvasSize + l) * 4,
            M = (r * canvasSize + n) * 4,
            w = (r * canvasSize + l) * 4;
          const maskAlpha = m < 0 ? 255 : 0;
          if (!R || m < 0) {
            let e,
              t,
              r,
              l,
              i,
              d = Z ? Z[n] : a * V > 1 ? 1 : a * V,
              g = u;
            if (J) {
              let e = 1 - I,
                t = f * e,
                r = Math.max(0, 1 - (x - a) * et) * e;
              if (t > 0.001 || r > 0.001) {
                let e = d,
                  n = g;
                ((d = e * (1 - t)), (g = n * (1 - r)));
                let l = Math.sqrt(e * e + n * n),
                  i = Math.sqrt(d * d + g * g);
                if (i > 0.001) {
                  let e = l / i;
                  ((d *= e), (g *= e));
                }
              }
            }
            if (S) {
              let t = a - L + H,
                r = t > 0 ? t : 0,
                n = o > 0 ? o : 0,
                l =
                  Math.sqrt(r * r + n * n) +
                  (t > o ? (t > 0 ? 0 : t) : o > 0 ? 0 : o) -
                  H;
              e = 0.5 * (1 + erf(l * O));
            } else e = 1;
            let h = 0.5 * d * e,
              p = 0.5 * g * e,
              R = ((0.5 + h) * 255 + 0.5) | 0,
              v = ((0.5 - h) * 255 + 0.5) | 0,
              C = ((0.5 + p) * 255 + 0.5) | 0,
              j = ((0.5 - p) * 255 + 0.5) | 0;
            if (_) {
              let n = (a * V > 1 ? 1 : a * V) * U,
                s = c * G,
                o = n + s,
                u = n - s,
                f = o < 0 ? -o : o,
                d = u < 0 ? -u : u,
                g = 0;
              $ > 0 && (g = m < 0 ? 1 + m * Y : 0) < 0 && (g = 0);
              let h = 0,
                p = 0;
              if (A > 0) {
                let t = (f - N) * z;
                h += A * Math.pow(t < 0 ? 0 : t > 1 ? 1 : t, E) * e;
                let r = (d - N) * z;
                p += A * Math.pow(r < 0 ? 0 : r > 1 ? 1 : r, E) * e;
              }
              ($ > 0 &&
                ((h += $ * g * Math.pow(f, k)),
                (p += $ * g * Math.pow(d, k))),
                h > 1 && (h = 1),
                p > 1 && (p = 1),
                (t = (127 * h + 128 + 0.5) | 0),
                (i = (127 * h + 128 + 0.5) | 0),
                (r = (127 * p + 128 + 0.5) | 0),
                (l = (127 * p + 128 + 0.5) | 0));
            } else ((t = 128), (r = 128), (l = 128), (i = 128));
            ((T[y] = R),
              (T[y + 1] = C),
              (T[y + 2] = t),
              (T[y + 3] = maskAlpha),
              (T[b] = v),
              (T[b + 1] = C),
              (T[b + 2] = r),
              (T[b + 3] = maskAlpha),
              (T[M] = R),
              (T[M + 1] = j),
              (T[M + 2] = l),
              (T[M + 3] = maskAlpha),
              (T[w] = v),
              (T[w + 1] = j),
              (T[w + 2] = i),
              (T[w + 3] = maskAlpha));
          } else
            ((T[y] = 128),
              (T[y + 1] = 128),
              (T[y + 2] = 128),
              (T[y + 3] = 0),
              (T[b] = 128),
              (T[b + 1] = 128),
              (T[b + 2] = 128),
              (T[b + 3] = 0),
              (T[M] = 128),
              (T[M + 1] = 128),
              (T[M + 2] = 128),
              (T[M + 3] = 0),
              (T[w] = 128),
              (T[w + 1] = 128),
              (T[w + 2] = 128),
              (T[w + 3] = 0));
        }
      }
      let en = performance.now() - er;
      p!.putImageData(m!, 0, 0);
      let ei = performance.now();
      return {
        dataUrl: h.toDataURL(),
        loopMs: en,
        encodeMs: performance.now() - ei,
      };
    },
    dispose() {
      (t && ((t.width = 0), (t.height = 0), (t = null)),
        (r = null),
        (n = null),
        (l = null),
        (i = -1 / 0),
        (o = -1 / 0),
        (u = -1 / 0),
        (d = !0));
    },
  };
}
