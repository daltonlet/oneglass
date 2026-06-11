"use client";

/**
 * Ported from reference module 94743 (77837f59d698aeb9.js).
 */
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
} from "framer-motion";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { cls } from "./classes";
import { SLIDER_LENS_BASE, SLIDER_THEME } from "./lensPresets";
import {
  controlCenterXToNorm,
  createControlGlassLayout,
  GlassControlSurface,
} from "./shared/GlassControlSurface";
import {
  animateGlassCollapse,
  animateGlassExpand,
  COLLAPSE_ANIM,
  rubberOffset,
} from "./shared/glassMotion";
import { useLensOverrides } from "./shared/useLensOverrides";
import { useDragSquish } from "./shared/useDragSquish";

const DEFAULT_W = 380;
const THUMB_H = 12;
const TRACK_H = 6;
const THUMB_W = 20;
const RUBBER = 0.5;
const DAMP = 30;
const TINT_BLUR = 4;
const FILTER_RES = 2;

export function GlassSlider({
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  width = DEFAULT_W,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  width?: number;
}) {
  const travel = width - THUMB_W;
  const trackRadius = TRACK_H * 4;
  const rubberMax = width * RUBBER;
  const rubberDamp = rubberMax * DAMP;
  const layout = useMemo(
    () =>
      createControlGlassLayout({
        width,
        height: THUMB_H,
        lensHalfW: THUMB_W,
        lensHalfH: THUMB_H,
        rubberMax,
      }),
    [rubberMax, width],
  );

  const valueToThumb = useCallback(
    (v: number) => (max > min ? ((v - min) / (max - min)) * travel : 0),
    [min, max, travel],
  );

  const thumbToValue = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(travel, t));
      const raw = travel > 0 ? min + (clamped / travel) * (max - min) : min;
      return step > 0
        ? Math.round((raw - min) / step) * step + min
        : raw;
    },
    [min, max, travel, step],
  );

  const thumbX = useMotionValue(valueToThumb(value));
  const normX = useTransform(
    thumbX,
    (v) => controlCenterXToNorm(layout, THUMB_W / 2 + v),
  );

  const lensW = useMotionValue(THUMB_W);
  const lensH = useMotionValue(THUMB_H);
  const borderRadius = useMotionValue(THUMB_H / 4);
  const tintOpacity = useMotionValue(1);
  const tintBlur = useMotionValue(TINT_BLUR);
  const scaleX = useMotionValue(0.85);
  const scaleY = useMotionValue(0.525);
  const shadowOpacity = useMotionValue(0);
  const restShadowOpacity = useTransform(shadowOpacity, (v) => 1 - v);
  const edgeBias = useTransform(tintOpacity, (v) => 0.5 * v);
  const squish = useMotionValue(0);

  const animLensW = useTransform(() => lensW.get() * (1 - 0.2 * squish.get()));
  const animLensH = useTransform(() => lensH.get() * (1 + 0.4 * squish.get()));

  const wrapperRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const dragStartX = useRef(0);
  const dragStartThumb = useRef(0);
  const squishHold = useRef(0);

  const overrides = useLensOverrides(SLIDER_THEME, "light");
  const lens = useMemo(
    () => ({
      ...SLIDER_LENS_BASE,
      ...overrides,
      specularDark: false,
    }),
    [overrides],
  );

  const expand = useCallback(() => {
    animateGlassExpand({
      lensW,
      lensH,
      borderRadius,
      tintOpacity,
      tintBlur,
      scaleX,
      scaleY,
      shadowOpacity,
      baseLensW: THUMB_W,
      baseLensH: THUMB_H,
      baseRadius: THUMB_H * 4,
      storedTintBlur: TINT_BLUR,
    });
  }, [
    lensW,
    lensH,
    borderRadius,
    tintOpacity,
    tintBlur,
    scaleX,
    scaleY,
    shadowOpacity,
  ]);

  useDragSquish({
    value: thumbX,
    squish,
    holdRef: squishHold,
  });

  const collapse = useCallback(() => {
    animateGlassCollapse({
      lensW,
      lensH,
      borderRadius,
      tintOpacity,
      tintBlur,
      scaleX,
      scaleY,
      shadowOpacity,
      baseLensW: THUMB_W,
      baseLensH: THUMB_H,
      baseRadius: THUMB_H * 4,
      storedTintBlur: TINT_BLUR,
    });
  }, [
    lensW,
    lensH,
    borderRadius,
    tintOpacity,
    tintBlur,
    scaleX,
    scaleY,
    shadowOpacity,
  ]);

  useEffect(() => {
    thumbX.set(valueToThumb(value));
  }, [value, valueToThumb, thumbX]);

  useEffect(() => {
    const updateCss = (v: number) => {
      if (!wrapperRef.current) return;
      const fill = THUMB_W / 2 + v;
      const progress = travel > 0 ? v / travel : 0;
      wrapperRef.current.style.setProperty("--slider-fill", `${fill}px`);
      wrapperRef.current.style.setProperty(
        "--slider-progress",
        String(Math.max(0, Math.min(1, progress))),
      );
    };
    updateCss(thumbX.get());
    return thumbX.on("change", updateCss);
  }, [thumbX, travel]);

  return (
    <div
      ref={wrapperRef}
      className={cls.slider.wrapper}
      style={{ flexShrink: 0, width, height: THUMB_H, overflow: "visible" }}
    >
      <GlassControlSurface
        layout={layout}
        lens={lens}
        x={normX}
        y={0.5}
        lensW={animLensW}
        lensH={animLensH}
        borderRadius={borderRadius}
        tintColor="white"
        tintOpacity={tintOpacity}
        tintBlur={tintBlur}
        shadowOpacity={shadowOpacity}
        restShadowOpacity={restShadowOpacity}
        edgeBias={edgeBias}
        filterResolution={FILTER_RES}
        refractionSource={
          <motion.div
            style={{
              position: "relative",
              width,
              height: layout.refractionH,
              borderRadius: layout.refractionH * 4,
              overflow: "hidden",
              scaleX,
              scaleY,
            }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "var(--bg-4)",
              }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "var(--primary)",
                borderRadius: "inherit",
                transform:
                  "translateX(calc((var(--slider-progress, 0) - 1) * 100%))",
              }}
            />
          </motion.div>
        }
      >
        <input
          type="range"
          className={cls.slider.input}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <div
          ref={rootRef}
          className={cls.slider.root}
          aria-hidden
          style={{ width, height: THUMB_H }}
          onPointerDown={(e) => {
            if (pointerId.current !== null) return;
            pointerId.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = rootRef.current?.getBoundingClientRect();
            const local = rect ? e.clientX - rect.left - THUMB_W / 2 : 0;
            const clamped = Math.max(0, Math.min(travel, local));
            thumbX.set(clamped);
            onChange(thumbToValue(clamped));
            dragStartX.current = e.clientX;
            dragStartThumb.current = clamped;
            expand();
            squishHold.current = 0.175;
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== pointerId.current) return;
            let next =
              dragStartThumb.current + (e.clientX - dragStartX.current);
            if (next < 0) next = -rubberOffset(-next, rubberMax, rubberDamp);
            else if (next > travel)
              next = travel + rubberOffset(next - travel, rubberMax, rubberDamp);
            thumbX.set(next);
            onChange(thumbToValue(Math.max(0, Math.min(travel, next))));
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== pointerId.current) return;
            pointerId.current = null;
            squishHold.current = 0;
            const clamped = Math.max(0, Math.min(travel, thumbX.get()));
            animate(thumbX, clamped, COLLAPSE_ANIM);
            collapse();
          }}
          onPointerCancel={(e) => {
            if (e.pointerId !== pointerId.current) return;
            pointerId.current = null;
            squishHold.current = 0;
            const clamped = Math.max(0, Math.min(travel, thumbX.get()));
            animate(thumbX, clamped, COLLAPSE_ANIM);
            collapse();
          }}
          onDragStart={(e) => e.preventDefault()}
        >
          <div
            className={cls.slider.track}
            style={{ height: TRACK_H, borderRadius: trackRadius * 4 }}
          >
            <div
              style={{
                position: "absolute",
                inset: 0,
                background: "var(--bg-4)",
                borderRadius: "inherit",
              }}
            />
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                bottom: 0,
                width: "var(--slider-fill)",
                background: "var(--primary)",
                borderRadius: trackRadius * 4,
              }}
            />
          </div>
          <motion.div
            className={cls.slider.thumbHitArea}
            style={{ x: thumbX, width: THUMB_W, height: THUMB_H }}
          />
        </div>
      </GlassControlSurface>
    </div>
  );
}
