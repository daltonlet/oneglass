"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { MutableRefObject } from "react";
import { createSymmetryGenerator } from "../displacement/generateSymmetry";
import type { GenerationTimeStats, MotionValueOrStatic } from "../types";
import { isMotionValue, resolveMotionValue } from "../utils/motionValue";

export interface UseAnimatedDisplacementMapOptions {
  animated: boolean;
  containerReady: boolean;
  lensW: MotionValueOrStatic<number>;
  lensH: MotionValueOrStatic<number>;
  borderRadius: MotionValueOrStatic<number>;
  depth: MotionValueOrStatic<number>;
  mapSize: number;
  sdfBoundary: boolean;
  edgeFalloff: boolean;
  specularRotation: number;
  glowStrength: number;
  glowSpread: number;
  glowExponent: number;
  edgeStrength: number;
  edgeWidth: number;
  edgeExponent: number;
  domeDepth: number;
  splayAmount: number;
  autoBorderRadius: boolean;
  regenSettle?: number;
  feImageRef: MutableRefObject<Element | null>;
  onMapGenerated?: (dataUrl: string) => void;
  onGenerationTime?: (stats: GenerationTimeStats) => void;
}

export function useAnimatedDisplacementMap({
  animated: e,
  containerReady: t,
  lensW: n,
  lensH: l,
  borderRadius: i,
  depth: s,
  mapSize: a,
  sdfBoundary: o,
  edgeFalloff: d,
  specularRotation: g,
  glowStrength: h,
  glowSpread: p,
  glowExponent: m,
  edgeStrength: x,
  edgeWidth: y,
  edgeExponent: b,
  domeDepth: M,
  splayAmount: R,
  autoBorderRadius: S,
  regenSettle: w = 0,
  feImageRef: A,
  onMapGenerated: v,
  onGenerationTime: E,
}: UseAnimatedDisplacementMapOptions): void {
  let $ = useRef<ReturnType<typeof createSymmetryGenerator> | null>(null),
    C = useRef(0),
    k = useRef(!1),
    j = useRef(0),
    I = useRef<ReturnType<typeof setTimeout> | null>(null),
    T = useRef<string | null>(null),
    F = useRef(v);
  F.current = v;
  let D = useRef(E);
  D.current = E;
  let L = useRef(S);
  L.current = S;
  let B = useRef(w);
  B.current = w;
  let H = useRef(o),
    O = useRef(d),
    _ = useRef(g),
    W = useRef(h),
    U = useRef(p),
    G = useRef(m),
    N = useRef(x),
    q = useRef(y),
    z = useRef(b),
    Y = useRef(M),
    X = useRef(R);
  ((H.current = o),
    (O.current = d),
    (_.current = g),
    (W.current = h),
    (U.current = p),
    (G.current = m),
    (N.current = x),
    (q.current = y),
    (z.current = b),
    (Y.current = M),
    (X.current = R));
  let P = useRef(n),
    V = useRef(l),
    K = useRef(i),
    Q = useRef(s);
  ((P.current = n),
    (V.current = l),
    (K.current = i),
    (Q.current = s),
    useEffect(() => {
      if (e)
        return (
          $.current?.dispose(),
          ($.current = createSymmetryGenerator(a)),
          () => {
            ($.current?.dispose(), ($.current = null));
          }
        );
    }, [e, a]));
  let J = (deferred: boolean) => {
      let t: number, r: number;
      $.current || ($.current = createSymmetryGenerator(a));
      let n = {
          lensHalfWidth: (t = resolveMotionValue(P.current) as number),
          lensHalfHeight: (r = resolveMotionValue(V.current) as number),
          borderRadius: L.current
            ? Math.min(t, r)
            : (resolveMotionValue(K.current) as number),
          depth: resolveMotionValue(Q.current) as number,
          sdfBoundary: H.current,
          edgeFalloff: O.current,
          specularRotation: _.current,
          glowStrength: W.current,
          glowSpread: U.current,
          glowExponent: G.current,
          edgeStrength: N.current,
          edgeWidth: q.current,
          edgeExponent: z.current,
          domeDepth: Y.current,
          splayAmount: X.current,
        },
        { dataUrl: l, loopMs: i, encodeMs: s } = $.current.generate(n);
      (D.current?.({
        total: i + s,
        loopMs: i,
        encodeMs: s,
      }),
        F.current?.(l),
        deferred
          ? ((T.current = l),
            null === I.current &&
              (I.current = setTimeout(() => {
                I.current = null;
                let e = T.current;
                ((T.current = null),
                  e && A.current && A.current.setAttribute("href", e));
              }, 0)))
          : (null !== I.current &&
              (clearTimeout(I.current),
              (I.current = null),
              (T.current = null)),
            A.current && A.current.setAttribute("href", l)));
    },
    Z = useRef(J);
  ((Z.current = J),
    useLayoutEffect(() => {
      e && t && Z.current(!1);
    }, [e, t, a]),
    useEffect(() => {
      if (!e) return;
      let t = !0,
        r = () => {
          if (!t) return;
          let e = performance.now() - j.current;
          (k.current &&
            e >= B.current &&
            ((k.current = !1), Z.current(!0)),
            e < 150
              ? (C.current = requestAnimationFrame(r))
              : (C.current = 0));
        },
        subscribe = () => {
          (k.current ||
            ((k.current = !0), (j.current = performance.now())),
            0 === C.current &&
              ((k.current = !1),
              Z.current(!1),
              (C.current = requestAnimationFrame(r))));
        },
        o: Array<() => void> = [],
        u = (e: MotionValueOrStatic<number>) => {
          isMotionValue(e) && o.push(e.on("change", subscribe));
        };
      return (
        u(n),
        u(l),
        u(i),
        u(s),
        (C.current = requestAnimationFrame(r)),
        () => {
          ((t = !1),
            cancelAnimationFrame(C.current),
            (C.current = 0),
            null !== I.current &&
              (clearTimeout(I.current), (I.current = null)),
            (T.current = null),
            o.forEach((e) => e()));
        }
      );
    }, [e, n, l, i, s]),
    useEffect(() => {
      e && Z.current(!1);
    }, [e, s, g, h, p, m, x, y, b, o, d, M, R]));
}
