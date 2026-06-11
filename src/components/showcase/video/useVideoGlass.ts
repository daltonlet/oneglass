"use client";

import type { MotionValue } from "framer-motion";
import { useCallback, useEffect, useRef } from "react";
import { generateVideoDisplacementMap } from "./generateVideoMap";
import {
  createVideoGlassEngine,
  type VideoGlassEngine,
  type VideoGlassRenderParams,
} from "./videoGlassEngine";

const DPR = () =>
  typeof devicePixelRatio === "number" ? Math.min(devicePixelRatio, 3) : 1;

const LENS = {
  scaleX: 0.07,
  scaleY: 0.07,
  depth: 0.16,
  curvature: 35,
  specularRotation: 30,
  glowStrength: 0,
  glowSpread: 0.5,
  edgeStrength: 0.5,
  edgeWidth: 2.5,
};

const SIDE = {
  scaleX: 0.04,
  scaleY: 0.04,
  depth: 0.14,
  curvature: 40,
  specularRotation: 30,
  glowStrength: 0,
  glowSpread: 0.5,
  edgeStrength: 0.49,
  edgeWidth: 2,
};

const BAR_LENS = {
  scaleX: 0.04,
  scaleY: 0.04,
  depth: 0.5,
  specularRotation: 30,
  glowStrength: 0,
  glowSpread: 0.5,
  edgeStrength: 0.25,
  edgeWidth: 2,
};

type Layout = {
  bbox: { left: number; top: number; width: number; height: number } | null;
  normBBox: [number, number, number, number] | null;
  localRegions: Array<
    | { cx: number; cy: number; radius: number }
    | {
        shape: "rect";
        cx: number;
        cy: number;
        width: number;
        height: number;
        cornerRadius: number;
      }
  >;
  mapSize: number;
};

function computeLayout(
  w: number,
  h: number,
  playSize: number,
  skipSize: number,
  gap: number,
  showSkip: boolean,
  showBar: boolean,
): Layout {
  if (w <= 0 || h <= 0) {
    return { bbox: null, normBBox: null, localRegions: [], mapSize: 128 };
  }

  const marginX = 0.05 * w;
  const barH = 30;
  const barLayout = showBar
    ? {
        height: barH,
        marginX,
        marginY: 0.05 * h,
        cornerRadius: barH / 2,
      }
    : undefined;

  const cx = w / 2;
  const cy = h / 2;
  const playR = playSize / 2;
  const skipR = skipSize / 2;
  const regions: Array<{
    cx: number;
    cy: number;
    radius?: number;
    shape?: "rect";
    width?: number;
    height?: number;
    cornerRadius?: number;
  }> = [];

  if (showSkip) {
    regions.push(
      { cx: cx - playR - gap - skipR, cy, radius: skipR },
      { cx, cy, radius: playR },
      { cx: cx + playR + gap + skipR, cy, radius: skipR },
    );
  } else {
    regions.push({ cx, cy, radius: playR });
  }

  if (barLayout) {
    const barW = Math.max(0, w - 2 * barLayout.marginX);
    regions.push({
      shape: "rect",
      cx: w / 2,
      cy: h - barLayout.marginY - barLayout.height / 2,
      width: barW,
      height: barLayout.height,
      cornerRadius: barLayout.cornerRadius,
    });
  }

  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const r of regions) {
    const hw = r.shape === "rect" ? r.width! / 2 : r.radius!;
    const hh = r.shape === "rect" ? r.height! / 2 : r.radius!;
    left = Math.min(left, r.cx - hw - 4);
    top = Math.min(top, r.cy - hh - 4);
    right = Math.max(right, r.cx + hw + 4);
    bottom = Math.max(bottom, r.cy + hh + 4);
  }

  if (showBar && barLayout) {
    const stretch = Math.min(marginX, 48);
    if (stretch > 0) {
      const nl = Math.max(0, left - stretch);
      const nr = Math.min(w, left + (right - left) + stretch);
      left = nl;
      right = nr;
    }
  }

  const bbox = { left, top, width: right - left, height: bottom - top };
  const normBBox: [number, number, number, number] = [
    bbox.left / w,
    bbox.top / h,
    bbox.width / w,
    bbox.height / h,
  ];
  const localRegions = regions.map((r) =>
    r.shape === "rect"
      ? {
          shape: "rect" as const,
          cx: r.cx - bbox.left,
          cy: r.cy - bbox.top,
          width: r.width!,
          height: r.height!,
          cornerRadius: r.cornerRadius!,
        }
      : {
          cx: r.cx - bbox.left,
          cy: r.cy - bbox.top,
          radius: r.radius!,
        },
  );
  const mapSize = Math.max(128, Math.round(bbox.width * DPR() * 1.25));

  return { bbox, normBBox, localRegions, mapSize };
}

export function useVideoGlass(opts: {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  size: { w: number; h: number };
  playSize: number;
  skipSize: number;
  gap: number;
  showSkip: boolean;
  showBar: boolean;
  onReady: () => void;
  onFail: () => void;
  barStretch: MotionValue<number>;
  controlsAlpha: MotionValue<number>;
}) {
  const engineRef = useRef<VideoGlassEngine | null>(null);
  const mapRef = useRef<ImageData | null>(null);
  const scalesRef = useRef<[number, number, number]>([1, 1, 1]);
  const layoutRef = useRef<Layout>({
    bbox: null,
    normBBox: null,
    localRegions: [],
    mapSize: 128,
  });

  useEffect(() => {
    const canvas = opts.canvasRef.current;
    if (!canvas) return;
    const engine = createVideoGlassEngine(canvas);
    if (!engine) {
      opts.onFail();
      return;
    }
    engineRef.current = engine;
    opts.onReady();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [opts.canvasRef, opts.onReady, opts.onFail]);

  useEffect(() => {
    layoutRef.current = computeLayout(
      opts.size.w,
      opts.size.h,
      opts.playSize,
      opts.skipSize,
      opts.gap,
      opts.showSkip,
      opts.showBar,
    );
  }, [
    opts.size.w,
    opts.size.h,
    opts.playSize,
    opts.skipSize,
    opts.gap,
    opts.showSkip,
    opts.showBar,
  ]);

  const updateMap = useCallback(() => {
    const layout = layoutRef.current;
    const bbox = layout.bbox;
    if (!bbox) return;

    const alpha = opts.controlsAlpha.get();
    const regions = layout.localRegions.map((region, idx) => {
      if ("shape" in region) {
        return {
          shape: "rect" as const,
          cx: region.cx,
          cy: region.cy,
          width: region.width,
          height: region.height,
          cornerRadius: region.cornerRadius,
          depthRatio: BAR_LENS.depth * alpha,
          specularRotation: BAR_LENS.specularRotation,
          glowStrength: BAR_LENS.glowStrength,
          glowSpread: BAR_LENS.glowSpread * alpha,
          edgeStrength: BAR_LENS.edgeStrength,
          edgeWidth: BAR_LENS.edgeWidth,
        };
      }
      const isPlay = opts.showSkip ? idx === 1 : idx === 0;
      const cfg = isPlay ? LENS : SIDE;
      return {
        cx: region.cx,
        cy: region.cy,
        radius: region.radius,
        depthRatio: cfg.depth * alpha,
        domeDepth: cfg.curvature,
        specularRotation: cfg.specularRotation,
        glowStrength: cfg.glowStrength,
        glowSpread: cfg.glowSpread * alpha,
        edgeStrength: cfg.edgeStrength,
        edgeWidth: cfg.edgeWidth,
      };
    });

    const map = generateVideoDisplacementMap({
      containerW: bbox.width,
      containerH: bbox.height,
      regions,
      mapSize: layout.mapSize,
    });
    if (map) {
      mapRef.current = map;
      engineRef.current?.updateMap(map);
    }
  }, [opts.controlsAlpha, opts.showSkip]);

  const setScales = useCallback((s: [number, number, number]) => {
    scalesRef.current = s;
  }, []);

  const render = useCallback(() => {
    const engine = engineRef.current;
    const video = opts.videoRef.current;
    const layout = layoutRef.current;
    if (!engine || !video || !layout.normBBox || !layout.bbox) return;

    const alpha = opts.controlsAlpha.get();
    const dpr = DPR();
    const mainScale = LENS.scaleX * alpha;
    const sideScale = SIDE.scaleX * alpha;
    const barScale = BAR_LENS.scaleX * alpha;

    const circles = layout.localRegions
      .filter((r) => !("shape" in r))
      .map((r) => {
        const c = r as { cx: number; cy: number; radius: number };
        return [c.cx, c.cy, c.radius] as [number, number, number];
      });

    while (circles.length < 3) circles.push([0, 0, 0]);

    const barRegion = layout.localRegions.find((r) => "shape" in r) as
      | {
          shape: "rect";
          cx: number;
          cy: number;
          width: number;
          height: number;
          cornerRadius: number;
        }
      | undefined;

    const params: VideoGlassRenderParams = {
      scaleX: opts.showSkip
        ? [sideScale, mainScale, sideScale]
        : [mainScale, 0, 0],
      scaleY: opts.showSkip
        ? [SIDE.scaleY * alpha, LENS.scaleY * alpha, SIDE.scaleY * alpha]
        : [LENS.scaleY * alpha, 0, 0],
      barScaleX: barScale,
      barScaleY: BAR_LENS.scaleY * alpha,
      bar: barRegion
        ? [
            barRegion.cx,
            barRegion.cy,
            barRegion.width,
            barRegion.height,
            barRegion.cornerRadius,
          ]
        : null,
      chromaAmount: 0,
      blurAmount: 0.3 * alpha,
      specularStrength: 1,
      adaptStrength: 0.5 * 0.4 * alpha,
      specLumaLow: 0.3,
      specLumaHigh: 0.7,
      bbox: layout.normBBox,
      containerW: opts.size.w,
      displayW: Math.round(opts.size.w * dpr),
      displayH: Math.round(opts.size.h * dpr),
      circles,
      scale: scalesRef.current,
      bboxSize: [layout.bbox.width, layout.bbox.height],
    };

    engine.render(video, params);
  }, [opts.videoRef, opts.controlsAlpha, opts.size, opts.showSkip]);

  return { updateMap, render, setScales };
}
