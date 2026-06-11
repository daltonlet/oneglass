"use client";

import {
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { CSSProperties, ReactNode } from "react";
import {
  useMotionValue,
  useTransform,
  type MotionValue,
} from "framer-motion";
import {
  DEFAULT_LENS_PARAMS,
  TRANSPARENT_PNG,
} from "../constants";
import { GlassContext } from "../context/GlassContext";
import { generateDisplacementMapAsync } from "../displacement/generateAsync";
import { useAnimatedDisplacementMap } from "../hooks/useAnimatedDisplacementMap";
import { useOffscreenPause } from "../hooks/useOffscreenPause";
import styles from "../styles/container.module.scss";
import type {
  FilterStats,
  GenerationTimeStats,
  LensParams,
  MultiLensEntry,
  MotionValueOrStatic,
} from "../types";
import { buildColorMatrix } from "../utils/colorMatrix";
import {
  createLegacyFilterSlot,
  createMultiLensFilterSlot,
  releaseLegacyFilterSlot,
  releaseMultiLensFilterSlot,
} from "../utils/filterPool";
import { isMotionValue } from "../utils/motionValue";
import { installSafariDiagnostics } from "../utils/safariDiag";
import { clearSvgFilter, setSvgFilter, svgFilterUrl } from "../utils/svgFilterStyle";
import { GlassFilter } from "./GlassFilter";
import { ShadowLayers } from "./ShadowLayers";
import {
  updateFilterLayout,
  type UpdateFilterLayoutContext,
} from "./updateFilterLayout";

export interface AaveGlassProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "children"
> {
  children: ReactNode;
  lens?: LensParams;
  x?: MotionValueOrStatic<number>;
  y?: MotionValueOrStatic<number>;
  lensW?: MotionValueOrStatic<number>;
  lensH?: MotionValueOrStatic<number>;
  borderRadius?: MotionValueOrStatic<number>;
  autoBorderRadius?: boolean;
  displacementMapUrl?: string;
  overlay?: ReactNode;
  showOutline?: boolean;
  onLensMapChange?: (url: string | null) => void;
  refractionTarget?: ReactNode;
  tintColor?: MotionValueOrStatic<string>;
  tintOpacity?: MotionValueOrStatic<number>;
  tintBlur?: MotionValueOrStatic<number>;
  shadowOpacity?: MotionValueOrStatic<number>;
  restShadowOpacity?: MotionValueOrStatic<number>;
  edgeBias?: MotionValueOrStatic<number>;
  onGenerationTime?: (stats: GenerationTimeStats) => void;
  regenSettle?: number;
  filterResolution?: number;
  zoom?: MotionValueOrStatic<number>;
  depth?: number;
  scale?: number;
  regionScale?: MotionValueOrStatic<number>;
  regionOriginX?: MotionValueOrStatic<number | null>;
  regionOriginY?: MotionValueOrStatic<number | null>;
  onFilterStats?: (stats: FilterStats) => void;
  lenses?: MultiLensEntry[];
  pauseOffscreen?: boolean;
  offscreenMargin?: string;
  className?: string;
  style?: CSSProperties;
}

export function AaveGlass({
  children,
  lens: s,
  x: a = 0.5,
  y: g = 0.5,
  lensW: h,
  lensH: x,
  borderRadius: w,
  autoBorderRadius: C,
  displacementMapUrl: k,
  overlay: j,
  showOutline: I = !1,
  onLensMapChange: T,
  refractionTarget: F,
  tintColor: D,
  tintOpacity: L,
  tintBlur: B,
  shadowOpacity: H,
  restShadowOpacity: O,
  edgeBias: _,
  onGenerationTime: W,
  regenSettle: U,
  filterResolution: G = 1,
  zoom: N,
  depth: q,
  scale: z,
  regionScale: Y,
  regionOriginX: X,
  regionOriginY: P,
  onFilterStats: V,
  lenses: K,
  pauseOffscreen: Q = !1,
  offscreenMargin: J = "300px 0px",
  className: Z,
  style: ee,
  ...et
}: AaveGlassProps) {
  let er = !!(K && K.length > 0),
    [en, ei] = useState(!1);
  useEffect(() => {
    ei(
      !("u" < typeof navigator) &&
      (!!/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        ("MacIntel" === navigator.platform &&
          !!(navigator.maxTouchPoints > 1))),
    );
  }, []);
  let [es, ea] = useState(!1);
  useEffect(() => {
    ea(
      !("u" < typeof navigator) &&
      /^((?!chrome|chromium|android).)*safari/i.test(navigator.userAgent),
    );
  }, []);
  let eo = useContext(GlassContext),
    eu = useRef(0),
    ec = useRef(0),
    ef = !!k,
    ed = {
      ...DEFAULT_LENS_PARAMS,
      ...s,
    },
    eg = z ?? ed.scaleX,
    eh = z ?? ed.scaleY,
    ep = useId().replace(/:/g, ""),
    em = useRef<HTMLDivElement>(null),
    ex = useOffscreenPause(em, {
      margin: J,
      enabled: Q,
    }),
    ey = useRef(ex);
  ey.current = ex;
  let [eb, eM] = useState<string | null>(null),
    [eR, eS] = useState({
      w: 0,
      h: 0,
    }),
    ew = useRef(0),
    eA = useRef<string | null>(null),
    ev = useRef<HTMLCanvasElement | null>(null),
    eE = useRef(T);
  eE.current = T;
  let e$ = useRef(W);
  e$.current = W;
  let eC = h ?? ed.lensW,
    ek = x ?? ed.lensH,
    ej = q ?? ed.depth,
    eI = useMotionValue(isMotionValue(eC) ? 0 : eC),
    eT = useMotionValue(isMotionValue(ek) ? 0 : ek);
  (isMotionValue(eC) || eI.set(eC), isMotionValue(ek) || eT.set(ek));
  let eF = useTransform(
    [
      (isMotionValue(eC) ? eC : eI) as MotionValue<number>,
      (isMotionValue(ek) ? ek : eT) as MotionValue<number>,
    ],
    ([e, t]: number[]) => Math.min(e, t),
  ),
    eD = C
      ? isMotionValue(eC) || isMotionValue(ek)
        ? eF
        : Math.min(eC as number, ek as number)
      : (w ?? ed.borderRadius),
    eL = isMotionValue(eC) || isMotionValue(ek) || isMotionValue(eD),
    eB = useRef(!1);
  let eH = useRef(V);
  eH.current = V;
  let eO = useRef<HTMLDivElement>(null),
    e_ = useRef<SVGFilterElement>(null),
    eW = useRef<Element[]>([]),
    eU = useRef<Element[]>([]),
    eG = useRef<SVGFEImageElement>(null),
    eN = useRef<string | null>(null),
    eq = useRef<HTMLDivElement>(null),
    ez = useRef<HTMLDivElement>(null),
    eY = useRef<HTMLDivElement>(null),
    eX = useRef<HTMLDivElement>(null),
    eP = useRef<HTMLDivElement>(null),
    eV = useRef<string | null>(null),
    eK = useRef<HTMLDivElement>(null),
    eQ = useRef<SVGRectElement>(null),
    eJ = useRef<HTMLDivElement>(null),
    eZ = useRef(D);
  eZ.current = D;
  let e0 = useRef(ed.chromaAmount);
  e0.current = ed.chromaAmount;
  let e1 = useRef(1),
    e2 = useRef(0),
    e5 = useRef(1),
    e8 = useRef(0),
    e4 = useRef(0.5),
    eBorder = useRef<HTMLDivElement>(null),
    borderColorRef = useRef(ed.borderColor ?? DEFAULT_LENS_PARAMS.borderColor),
    borderWidthRef = useRef(ed.borderWidth ?? DEFAULT_LENS_PARAMS.borderWidth),
    borderOpacityRef = useRef(ed.borderOpacity ?? DEFAULT_LENS_PARAMS.borderOpacity),
    e3 = useRef<HTMLDivElement>(null),
    filterPortalRef = useRef<SVGSVGElement | null>(null),
    filterPortalDefsRef = useRef<SVGDefsElement | null>(null),
    [filterPortalReady, setFilterPortalReady] = useState(false),
    e7 = useRef(0),
    e6 = useRef(0),
    e9 = useRef(0),
    te = useRef(0),
    tt = useRef(0),
    tr = useRef(0),
    tn = useRef(0),
    tl = useRef(!1),
    ti = useRef(1),
    ts = useRef(1),
    ta = useRef<number | null>(null),
    to = useRef<number | null>(null),
    tu = useRef<Element | null>(null),
    tc = useRef(0),
    tf = useRef(0),
    td = useRef(0),
    tg = useRef(NaN),
    th = useRef(NaN),
    tp = useRef(NaN),
    tm = useRef<import("../types").RefractionTargetRect[]>([]),
    tx = useRef(!1),
    ty = useRef(
      Array.from(
        {
          length: 4,
        },
        createLegacyFilterSlot,
      ),
    ),
    tb = useRef(
      Array.from(
        {
          length: 8,
        },
        createMultiLensFilterSlot,
      ),
    ),
    tM = useRef(new Map()),
    [tR, tS] = useState(() => new Map<string, string>()),
    tw = useRef(
      Array.from(
        {
          length: 4,
        },
        (_e, t) => ({
          get current() {
            return ty.current[t].filterEl;
          },
          set current(el: SVGFilterElement | null) {
            ty.current[t].filterEl = el;
          },
        }),
      ),
    ),
    { w: tA, h: tv } = eR,
    tE = 1 !== G && tA > 0 && tv > 0,
    t$ = tE && !j && !F,
    tC = tE && !!F,
    tk = tE && !!j;

  useLayoutEffect(() => {
    let e = em.current;
    if (!e) return;
    let t = () => {
      let t = e.getBoundingClientRect();
      eS((e) =>
        e.w === t.width && e.h === t.height
          ? e
          : {
            w: t.width,
            h: t.height,
          },
      );
    };
    t();
    let r = new ResizeObserver(t);
    return (
      r.observe(e),
      window.addEventListener("resize", t),
      window.visualViewport?.addEventListener("resize", t),
      () => {
        (r.disconnect(),
          window.removeEventListener("resize", t),
          window.visualViewport?.removeEventListener("resize", t));
      }
    );
  }, []);

  useLayoutEffect(() => {
    if (eo) return;
    let e = em.current;
    if (!e || 0 === tA) return;
    let t = Array.from(
      e.querySelectorAll("[data-refraction-target]"),
    ) as HTMLElement[];
    if (0 === t.length) {
      ((tm.current = []), (tx.current = !1));
      return;
    }
    tx.current = !0;
    let r = () => {
      let r = e.getBoundingClientRect();
      tm.current = t.map((e) => {
        let t = e.getBoundingClientRect();
        return {
          el: e,
          left: t.left - r.left,
          top: t.top - r.top,
          width: t.width,
          height: t.height,
          nested: !1,
          bleed: 0,
          allowBleed: true,
        };
      });
    };
    r();
    let n = new ResizeObserver(r);
    return (
      t.forEach((e) => n.observe(e)),
      () => {
        for (let e of ty.current) releaseLegacyFilterSlot(e);
        n.disconnect();
      }
    );
  }, [tA, tv, eo]);

  useEffect(() => {
    if (ef || eL || er || void 0 !== K) return;
    let e = !1,
      t = performance.now();
    return (
      generateDisplacementMapAsync(
        (!ev.current && (ev.current = document.createElement("canvas")),
          ev.current),
        {
          canvasSize: ed.mapSize,
          lensHalfWidth: ed.lensW,
          lensHalfHeight: ed.lensH,
          borderRadius: ed.borderRadius,
          depth: ed.depth,
          sdfBoundary: ed.sdfBoundary,
          edgeFalloff: ed.edgeFalloff,
          specularRotation: ed.specularRotation,
          glowStrength: ed.glowStrength,
          glowSpread: ed.glowSpread,
          glowExponent: ed.glowExponent,
          edgeStrength: ed.edgeStrength,
          edgeWidth: ed.edgeWidth,
          edgeExponent: ed.edgeExponent,
          domeDepth: ed.domeDepth,
          splayAmount: ed.splayAmount,
        },
      ).then((r) => {
        if (e || !r) return;
        (eA.current && URL.revokeObjectURL(eA.current),
          (eA.current = r),
          eM(r),
          eE.current?.(r));
        let n = performance.now() - t;
        e$.current?.({
          total: n,
          loopMs: n,
          encodeMs: 0,
        });
      }),
      () => {
        e = !0;
      }
    );
  }, [
    ef,
    eL,
    ed.mapSize,
    ed.depth,
    ed.borderRadius,
    ed.lensW,
    ed.lensH,
    ed.sdfBoundary,
    ed.edgeFalloff,
    ed.specularRotation,
    ed.glowStrength,
    ed.glowSpread,
    ed.glowExponent,
    ed.edgeStrength,
    ed.edgeWidth,
    ed.edgeExponent,
    ed.domeDepth,
    ed.splayAmount,
    er,
    K,
  ]);

  useEffect(
    () => () => {
      (eA.current && URL.revokeObjectURL(eA.current),
        eE.current?.(null),
        ev.current &&
        ((ev.current.width = 0),
          (ev.current.height = 0),
          (ev.current = null)));
    },
    [],
  );

  let tj = useRef(new Map()),
    tI = useRef(tR);
  tI.current = tR;

  useEffect(() => {
    if (!er) return;
    let e = !1,
      t = K ?? [],
      r = tj.current;
    for (let n of t) {
      let t = {
        ...DEFAULT_LENS_PARAMS,
        ...n.lens,
      },
        l = JSON.stringify([
          t.mapSize,
          t.borderRadius,
          t.depth,
          t.sdfBoundary,
          t.edgeFalloff,
          t.specularRotation,
          t.glowStrength,
          t.glowSpread,
          t.glowExponent,
          t.edgeStrength,
          t.edgeWidth,
          t.edgeExponent,
          t.domeDepth,
          t.splayAmount,
          n.lensW,
          n.lensH,
        ]);
      r.get(n.id) !== l &&
        (r.set(n.id, l),
          generateDisplacementMapAsync(document.createElement("canvas"), {
            canvasSize: t.mapSize,
            lensHalfWidth: n.lensW,
            lensHalfHeight: n.lensH,
            borderRadius: t.borderRadius,
            depth: t.depth,
            sdfBoundary: t.sdfBoundary,
            edgeFalloff: t.edgeFalloff,
            specularRotation: t.specularRotation,
            glowStrength: t.glowStrength,
            glowSpread: t.glowSpread,
            glowExponent: t.glowExponent,
            edgeStrength: t.edgeStrength,
            edgeWidth: t.edgeWidth,
            edgeExponent: t.edgeExponent,
            domeDepth: t.domeDepth,
            splayAmount: t.splayAmount,
          }).then((t) => {
            if (e || !t) return;
            if (r.get(n.id) !== l) return void URL.revokeObjectURL(t);
            let i = new Image();
            ((i.onload = () => {
              e || r.get(n.id) !== l
                ? URL.revokeObjectURL(t)
                : tS((e) => {
                  let r = new Map(e),
                    l = r.get(n.id);
                  return (l && URL.revokeObjectURL(l), r.set(n.id, t), r);
                });
            }),
              (i.onerror = () => {
                URL.revokeObjectURL(t);
              }),
              (i.src = t));
          }));
    }
    let n = new Set(t.map((e) => e.id));
    for (let e of Array.from(r.keys())) n.has(e) || r.delete(e);
    return () => {
      e = !0;
    };
  }, [er, K]);

  useEffect(
    () => () => {
      for (let e of tI.current.values()) URL.revokeObjectURL(e);
    },
    [],
  );

  useEffect(() => {
    if (er) {
      for (let e of ty.current) releaseLegacyFilterSlot(e);
      (eO.current && clearSvgFilter(eO.current),
        e3.current && clearSvgFilter(e3.current));
    } else for (let e of tb.current) releaseMultiLensFilterSlot(e);
  }, [er]);

  let tT = useRef(K);
  tT.current = K;

  useEffect(() => {
    return installSafariDiagnostics({
      containerRef: em,
      multiLensActive: er,
      lensesRef: tT,
      legacyPoolRef: ty,
      mlPoolRef: tb,
    });
  }, [em, er]);

  const tq = useRef<number[]>([]);
  const layoutCtxRef = useRef<UpdateFilterLayoutContext | null>(null);

  const tF = useCallback(() => {
    if (!layoutCtxRef.current) return;
    updateFilterLayout(layoutCtxRef.current);
  }, []);

  useAnimatedDisplacementMap({
    animated: eL && !ef,
    containerReady: tA > 0 && tv > 0,
    lensW: eC,
    lensH: ek,
    borderRadius: eD as MotionValueOrStatic<number>,
    depth: ej,
    mapSize: ed.mapSize,
    sdfBoundary: ed.sdfBoundary,
    edgeFalloff: ed.edgeFalloff,
    specularRotation: ed.specularRotation,
    glowStrength: ed.glowStrength,
    glowSpread: ed.glowSpread,
    glowExponent: ed.glowExponent,
    edgeStrength: ed.edgeStrength,
    edgeWidth: ed.edgeWidth,
    edgeExponent: ed.edgeExponent,
    domeDepth: ed.domeDepth,
    splayAmount: ed.splayAmount,
    autoBorderRadius: !!C,
    regenSettle: U,
    feImageRef: eG,
    onGenerationTime: e$.current,
    onMapGenerated: (e) => {
      ((eN.current = e),
        (eB.current = !0),
        queueMicrotask(() => eE.current?.(e)),
        ew.current++);
      let t = `${ep}-v${ew.current}`;
      e_.current && (e_.current.id = t);
      for (let t = 0; t < 4; t++) {
        let r = ty.current[t];
        r.assignedTo &&
          r.filterEl &&
          (r.feImageEl && r.feImageEl.setAttribute("href", e),
            r.version++,
            (r.filterEl.id = `${ep}-pool-${t}-v${r.version}`));
      }
      ((tg.current = NaN), tF());
    },
  });

  tl.current = !!eb;
  borderColorRef.current = ed.borderColor ?? DEFAULT_LENS_PARAMS.borderColor;
  borderWidthRef.current = ed.borderWidth ?? DEFAULT_LENS_PARAMS.borderWidth;
  borderOpacityRef.current = ed.borderOpacity ?? DEFAULT_LENS_PARAMS.borderOpacity;
  layoutCtxRef.current = {
    containerRef: em,
    isVisibleRef: ey,
    childrenFilterRef: eO,
    refractionTargetFilterRef: e3,
    scaleXRef: tr,
    scaleYRef: tn,
    chromaScaleXRef: tc,
    chromaScaleYRef: tf,
    chromaAmountRef: e0,
    displacementScalesRef: tq,
    refractionContext: eo,
    contextVersionRef: eu,
    targetVersionRef: ec,
    isMultiLens: er,
    hasRefractionTargetsRef: tx,
    refractionTargetsRef: tm,
    legacyPoolRef: ty,
    mlPoolRef: tb,
    multiLensRuntimeRef: tM,
    lensMapUrls: tR,
    lenses: K,
    idPrefix: ep,
    containerW: tA,
    containerH: tv,
    isIOS: en,
    isSafari: es,
    hasExternalMapUrl: ef,
    externalMapUrl: k,
    mapReadyRef: tl,
    animatedMapReadyRef: eB,
    generatedMapUrlRef: eN,
    mainFilterRef: e_,
    lensElsRef: eW,
    dispElsRef: eU,
    filterResolution: G,
    autoBorderRadius: !!C,
    borderRadiusRef: tt,
    xRef: e7,
    yRef: e6,
    lensHalfWRef: e9,
    lensHalfHRef: te,
    edgeBiasRef: e4,
    zoomRef: ti,
    regionScaleRef: ts,
    regionOriginXRef: ta,
    regionOriginYRef: to,
    onFilterStatsRef: eH,
    lastLensXRef: tg,
    lastLensYRef: th,
    lastDisplScaleRef: tp,
    filterVersionRef: ew,
    outlineRef: ez,
    edgeShadowRef: eY,
    restEdgeShadowRef: eX,
    backdropRef: eP,
    backdropMaskKeyRef: eV,
    brightnessClipRef: eK,
    tintRectRef: eQ,
    tintLayerRef: eJ,
    tintColorRef: eZ as { current: string | undefined },
    tintOpacityRef: e1,
    tintBlurRef: e2,
    edgeShadowOpacityRef: e5,
    restEdgeShadowOpacityRef: e8,
    overlayContainerRef: eq,
    mapMatrixElRef: tu,
    borderRef: eBorder,
    borderColorRef,
    borderWidthRef,
    borderOpacityRef,
  };

  let tD = useCallback(() => {
    td.current ||
      ((td.current = 1),
        queueMicrotask(() => {
          ((td.current = 0), tF());
        }));
  }, [tF]);

  useEffect(() => {
    if (!eo) return;
    return eo.subscribeTargets(() => {
      tg.current = NaN;
      th.current = NaN;
      tF();
    });
  }, [eo, tF]);

  useEffect(() => {
    Q && tF();
  }, [ex, Q, tF]);

  useEffect(() => {
    let r2 = 0;
    let r1 = requestAnimationFrame(() => {
      ((tg.current = NaN), tF());
      r2 = requestAnimationFrame(() => {
        ((tg.current = NaN), tF());
      });
    });
    return () => {
      (cancelAnimationFrame(r1), cancelAnimationFrame(r2));
    };
  }, [tF, tA, tv, eb]);

  useLayoutEffect(() => {
    let e: Array<() => void> = [],
      t = (
        val: MotionValueOrStatic<number | string | null> | undefined,
        r: { current: number | string | null },
        n: number | string | null,
      ) => {
        if (void 0 === val) {
          r.current = n;
          return;
        }
        isMotionValue(val)
          ? ((r.current = val.get() as number),
            e.push(
              val.on("change", (v) => {
                ((r.current = v as number), tD());
              }),
            ))
          : (r.current = val as number);
      },
      r = eo?.activeLens.current;
    return (
      r
        ? ((eu.current = eo!.version.current),
          t(r.x, e7, 0),
          t(r.y, e6, 0),
          t(r.lensW, e9, 0),
          t(r.lensH, te, 0),
          t(r.borderRadius, tt, 0),
          t(r.scaleX, tr, 0),
          t(r.scaleY, tn, 0))
        : (t(a, e7, 0),
          t(g, e6, 0),
          t(eC, e9, 0),
          t(ek, te, 0),
          t(eD, tt, 0),
          t(eg, tr, 0),
          t(eh, tn, 0)),
      t(L, e1, 1),
      t(B, e2, 0),
      t(H, e5, 1),
      t(O, e8, 0),
      t(_, e4, 0.5),
      t(N, ti, 1),
      t(Y, ts, 1),
      t(X, ta, null),
      t(P, to, null),
      tF(),
      () => {
        (e.forEach((e) => e()), (td.current = 0));
      }
    );
  }, [a, g, eC, ek, eD, eg, eh, L, B, H, O, _, N, Y, X, P, tF, tD, eo]);

  useLayoutEffect(() => {
    if (!er) return;
    let e: Array<() => void> = [],
      t = tM.current,
      r = new Set<string>(),
      n = (e: string) => {
        let r = t.get(e);
        return (
          r ||
          ((r = {
            x: 0,
            y: 0,
            regionScale: 1,
            regionOriginX: null,
            regionOriginY: null,
            displScale: 0,
          }),
            t.set(e, r)),
          r
        );
      };
    for (let t of K ?? []) {
      r.add(t.id);
      let l = n(t.id);
      ((l.x = t.x.get()),
        (l.y = t.y.get()),
        (l.regionScale = t.regionScale.get()));
      let i = t.regionOriginX.get(),
        s = t.regionOriginY.get();
      ((l.regionOriginX = Number.isFinite(i) ? i : null),
        (l.regionOriginY = Number.isFinite(s) ? s : null),
        (l.displScale = t.displScale.get()),
        e.push(
          t.x.on("change", (e) => {
            ((l.x = e), tD());
          }),
        ),
        e.push(
          t.y.on("change", (e) => {
            ((l.y = e), tD());
          }),
        ),
        e.push(
          t.regionScale.on("change", (e) => {
            ((l.regionScale = e), tD());
          }),
        ),
        e.push(
          t.regionOriginX.on("change", (e) => {
            ((l.regionOriginX = Number.isFinite(e) ? e : null), tD());
          }),
        ),
        e.push(
          t.regionOriginY.on("change", (e) => {
            ((l.regionOriginY = Number.isFinite(e) ? e : null), tD());
          }),
        ),
        e.push(
          t.displScale.on("change", (e) => {
            ((l.displScale = e), tD());
          }),
        ));
    }
    for (let e of Array.from(t.keys())) r.has(e) || t.delete(e);
    return (
      tD(),
      () => {
        for (let t of e) t();
      }
    );
  }, [er, K, tD]);

  let tL = Math.max(ed.scaleX, ed.scaleY),
    tB = tL > 0 ? ed.scaleX / tL : 0,
    tH = tL > 0 ? ed.scaleY / tL : 0,
    tO = buildColorMatrix(tB, tH),
    t_ = ed.blurAmount > 0,
    tW = 0 !== ed.tint && 0 === tL,
    tU = ed.chromaAmount > 0,
    tG = ed.glowStrength > 0 || ed.edgeStrength > 0,
    tN = 1 === tB && 1 === tH;

  useLayoutEffect(() => {
    if (filterPortalRef.current) return;
    let e = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    e.setAttribute("aria-hidden", "true");
    e.style.cssText = "position:fixed;width:0;height:0;pointer-events:none;opacity:0";
    let t = document.createElementNS("http://www.w3.org/2000/svg", "defs");
    e.appendChild(t);
    document.body.appendChild(e);
    filterPortalRef.current = e;
    filterPortalDefsRef.current = t;
    setFilterPortalReady(true);
    return () => {
      document.body.contains(e) && document.body.removeChild(e);
      filterPortalRef.current = null;
      filterPortalDefsRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    e_.current
      ? ((eW.current = Array.from(
        e_.current.querySelectorAll("[data-lens]"),
      )),
        (eU.current = Array.from(
          e_.current.querySelectorAll("feDisplacementMap"),
        )))
      : ((eW.current = []), (eU.current = []));
    let e = (e: import("../types").LegacyFilterSlot) => {
      e.filterEl &&
        ((e.lensEls = Array.from(
          e.filterEl.querySelectorAll("[data-lens]"),
        )),
          (e.dispEls = Array.from(
            e.filterEl.querySelectorAll("feDisplacementMap"),
          )),
          (e.mapMatrixEl = e.filterEl.querySelector("feColorMatrix")),
          (e.feImageEl = e.filterEl.querySelector("feImage")),
          e.feImageEl &&
          eN.current &&
          e.feImageEl.setAttribute("href", eN.current));
    };
    for (let t of ty.current) e(t);
    ew.current++;
    let t = `${ep}-v${ew.current}`;
    e_.current && (e_.current.id = t);
    for (let e = 0; e < 4; e++) {
      let t = ty.current[e];
      t.filterEl &&
        (t.version++,
          (t.filterEl.id = `${ep}-pool-${e}-v${t.version}`),
          t.assignedTo &&
          setSvgFilter(t.assignedTo, svgFilterUrl(t.filterEl.id)));
    }
    if (eP.current) {
      let e = ed.blurAmount,
        t = e > 0 ? `blur(${e}px)` : "none";
      ((eP.current.style.backdropFilter = t),
        eP.current.style.setProperty("-webkit-backdrop-filter", t));
    }
    ((tg.current = NaN), tF());
  }, [ef, tF, eb, k, tA, tv, tU, t_, tG, tN, ed.specularDark]);

  let tz = ef
    ? null != k && tA > 0 && tv > 0
    : (null != eb || eL) && tA > 0 && tv > 0,
    tY = ef ? k : (eb ?? (eL ? (eN.current ?? void 0) : void 0));

  return (
    <div
      ref={em}
      data-aave-glass-container=""
      className={Z ? `${styles.container} ${Z}` : styles.container}
      style={{
        ...ee,
        ...(t$
          ? {
            minHeight: tv,
          }
          : void 0),
      }}
      {...et}
    >
      {t$
        ? (
          <div
            ref={eO}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: tA * G,
              height: tv * G,
              transform: `scale(${1 / G})`,
              transformOrigin: "top left",
              willChange: "auto",
              zIndex: 1,
            }}
          >
            <div
              style={{
                transform: `scale(${G})`,
                transformOrigin: "top left",
                width: tA,
                height: tv,
              }}
            >
              {children}
            </div>
          </div>
        )
        : (
          <div
            ref={j ? void 0 : eO}
            style={
              j
                ? void 0
                : {
                  width: "100%",
                  height: "100%",
                  willChange: "auto",
                }
            }
          >
            {children}
          </div>
        )}
      {F && tC
        ? (
          <div
            ref={e3}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: tA * G,
              height: tv * G,
              transform: `scale(${1 / G})`,
              transformOrigin: "top left",
              pointerEvents: "none",
              willChange: "filter, clip-path",
              background: "var(--body-bg)",
            }}
          >
            <div
              style={{
                transform: `scale(${G})`,
                transformOrigin: "top left",
                width: tA,
                height: tv,
              }}
            >
              {F}
            </div>
          </div>
        )
        : F
          ? (
            <div
              ref={e3}
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                willChange: "filter, clip-path",
                background: "var(--body-bg)",
              }}
            >
              {F}
            </div>
          )
          : null}
      {j && tk
        ? (
          <div
            ref={eq}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: tA * G,
              height: tv * G,
              transform: `scale(${1 / G})`,
              transformOrigin: "top left",
              pointerEvents: "none",
            }}
          >
            <div
              ref={eO}
              style={{
                willChange: "filter",
                width: "100%",
                height: "100%",
              }}
            >
              <div
                style={{
                  transform: `scale(${G})`,
                  transformOrigin: "top left",
                  width: tA,
                  height: tv,
                }}
              >
                {j}
              </div>
            </div>
            {0 !== ed.brightness && (
              <div
                ref={eK}
                style={{
                  position: "absolute",
                  inset: 0,
                  pointerEvents: "none",
                  background: ed.brightness > 0 ? "white" : "black",
                  opacity: Math.abs(ed.brightness),
                }}
              />
            )}
          </div>
        )
        : j
          ? (
            <div
              ref={eq}
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
              }}
            >
              <div
                ref={eO}
                style={{
                  willChange: "filter",
                }}
              >
                {j}
              </div>
              {0 !== ed.brightness && (
                <div
                  ref={eK}
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    background: ed.brightness > 0 ? "white" : "black",
                    opacity: Math.abs(ed.brightness),
                  }}
                />
              )}
            </div>
          )
          : null}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
        }}
      >
        <svg viewBox={`0 0 ${tA} ${tv}`} width="100%" height="100%">
          <defs>
            <GlassFilter
              filterRef={e_}
              feImageRef={eG}
              mapMatrixRef={tu as React.RefObject<SVGFEColorMatrixElement>}
              isIOS={en}
              isSafari={es}
              filterReady={tz}
              displacementMapHref={tY}
              colorMatrixValues={tO}
              maxScale={tL}
              lensParams={{
                ...ed,
                scaleX: ed.scaleX,
                scaleY: ed.scaleY,
              }}
              containerW={tA}
              containerH={tv}
              hasBlur={t_}
              isUniformScale={tN}
            />
            {er &&
              Array.from({
                length: 8,
              }).map((_e, n) => (
                <filter
                  key={`ml-${n}`}
                  ref={(e) => {
                    tb.current[n].filterEl = e;
                  }}
                  id={`${ep}-ml-${n}`}
                  filterUnits={en || es ? "userSpaceOnUse" : "objectBoundingBox"}
                  primitiveUnits={en || es ? "userSpaceOnUse" : "objectBoundingBox"}
                  colorInterpolationFilters="sRGB"
                  x={0}
                  y={0}
                  width={en || es ? 0 : 1}
                  height={en || es ? 0 : 1}
                >
                  {Array.from({
                    length: 4,
                  }).map((_e, l) => {
                    let i = tb.current[n].subSlots[l].assignedLensId,
                      s = i ? tR.get(i) : void 0;
                    return (
                      <Fragment key={l}>
                        <feImage
                          ref={(e) => {
                            tb.current[n].subSlots[l].feImageEl = e;
                          }}
                          href={s ?? TRANSPARENT_PNG}
                          preserveAspectRatio="none"
                          result={`mlRaw-${l}`}
                        />
                        <feColorMatrix
                          ref={(e) => {
                            tb.current[n].subSlots[l].feColorMatrixEl = e;
                          }}
                          in={`mlRaw-${l}`}
                          type="matrix"
                          values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
                          result={`mlScaled-${l}`}
                        />
                        <feImage
                          ref={(e) => {
                            tb.current[n].subSlots[l].feMaskEl = e;
                          }}
                          href={TRANSPARENT_PNG}
                          preserveAspectRatio="none"
                          result={`mlMaskRaw-${l}`}
                        />
                        <feColorMatrix
                          ref={(e) => {
                            tb.current[n].subSlots[l].feMaskColorMatrixEl = e;
                          }}
                          in={`mlMaskRaw-${l}`}
                          type="matrix"
                          values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
                          result={`mlFlood-${l}`}
                        />
                      </Fragment>
                    );
                  })}
                  <feMerge result="mlMergedMap">
                    <feMergeNode in="mlScaled-0" />
                    <feMergeNode in="mlScaled-1" />
                    <feMergeNode in="mlScaled-2" />
                    <feMergeNode in="mlScaled-3" />
                  </feMerge>
                  <feMerge result="mlUnionMask">
                    <feMergeNode in="mlFlood-0" />
                    <feMergeNode in="mlFlood-1" />
                    <feMergeNode in="mlFlood-2" />
                    <feMergeNode in="mlFlood-3" />
                  </feMerge>
                  <feDisplacementMap
                    ref={(e) => {
                      tb.current[n].feDispEl = e;
                    }}
                    in="SourceGraphic"
                    in2="mlMergedMap"
                    scale={0}
                    xChannelSelector="R"
                    yChannelSelector="G"
                    result="mlLensRaw"
                  />
                  <feComposite
                    in="mlLensRaw"
                    in2="mlUnionMask"
                    operator="in"
                    result="mlLensResult"
                  />
                  <feComposite
                    in="SourceGraphic"
                    in2="mlUnionMask"
                    operator="out"
                    result="mlHoledSG"
                  />
                  <feComposite
                    in="mlLensResult"
                    in2="mlHoledSG"
                    operator="arithmetic"
                    k1="0"
                    k2="1"
                    k3="1"
                    k4="0"
                  />
                </filter>
              ))}
          </defs>
          {tW && (
            <rect
              ref={eQ}
              fill={ed.tint > 0 ? "white" : "black"}
              opacity={Math.abs(ed.tint)}
              pointerEvents="none"
            />
          )}
        </svg>
        {0 !== ed.brightness && !j && (
          <div
            ref={eK}
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              background: ed.brightness > 0 ? "white" : "black",
              opacity: Math.abs(ed.brightness),
            }}
          />
        )}
        {void 0 !== D && (
          <div
            ref={eJ}
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              pointerEvents: "none",
              overflow: "hidden",
              willChange: "transform",
            }}
          />
        )}
      </div>
      <div
        ref={eP}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          pointerEvents: "none",
          willChange: "backdrop-filter, transform",
        }}
      />
      <ShadowLayers
        ref={eY}
        boxShadow={ed.edgeShadow}
        insetShadow={ed.edgeInsetShadow}
      />
      <ShadowLayers
        ref={eX}
        boxShadow={ed.restEdgeShadow}
        insetShadow={ed.restEdgeInsetShadow}
      />
      <div
        ref={eBorder}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          pointerEvents: "none",
          willChange: "transform",
          boxSizing: "border-box",
        }}
      />
      {I && (
        <div
          ref={ez}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            border: "2px solid var(--border-2)",
            pointerEvents: "none",
            willChange: "transform",
            boxSizing: "border-box",
          }}
        />
      )}
      {filterPortalReady && createPortal(
        tw.current.map((_e, n) => (
          <GlassFilter
            key={n}
            filterRef={(el) => {
              ty.current[n].filterEl = el;
            }}
            poolMode
            isIOS={en}
            isSafari={es}
            filterReady={tz}
            displacementMapHref={tY}
            colorMatrixValues={tO}
            maxScale={tL}
            lensParams={{
              ...ed,
              scaleX: ed.scaleX,
              scaleY: ed.scaleY,
            }}
            containerW={tA}
            containerH={tv}
            hasBlur={t_}
            isUniformScale={tN}
          />
        )),
        filterPortalDefsRef.current!,
      )}
    </div>
  );
}
