"use client";

/**
 * Ported from reference module 2267 (77837f59d698aeb9.js).
 */
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
} from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cls } from "./classes";
import { SWITCH_LENS_BASE, SWITCH_THEME } from "./lensPresets";
import {
  controlCenterXToNorm,
  createControlGlassLayout,
  GlassControlSurface,
} from "./shared/GlassControlSurface";
import {
  animateGlassCollapse,
  animateGlassExpand,
  rubberOffset,
  TOGGLE_SPRING,
} from "./shared/glassMotion";
import { useDragSquish } from "./shared/useDragSquish";

const DEFAULT_W = 74;
const DEFAULT_H = 28;
const DEFAULT_RUBBER = 0.15;
const DEFAULT_DAMP = 10;
const TINT_BLUR = 4;
const FILTER_RES = 2;

export function GlassSwitch({
  checked,
  onChange,
  disabled,
  width = DEFAULT_W,
  height = DEFAULT_H,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  width?: number;
  height?: number;
}) {
  const thumbW = 44;
  const thumbH = 22;
  const travel = width - thumbW;
  const rubberMax = width * DEFAULT_RUBBER;
  const rubberDamp = rubberMax * DEFAULT_DAMP;
  const trackRadius = height * 4;
  const layout = useMemo(
    () =>
      createControlGlassLayout({
        width,
        height,
        lensHalfW: thumbW,
        lensHalfH: thumbH,
        rubberMax,
      }),
    [height, rubberMax, thumbH, thumbW, width],
  );

  const thumbX = useMotionValue(checked ? travel : 0);
  const normX = useTransform(
    thumbX,
    (v) => controlCenterXToNorm(layout, 3 + thumbW / 2 + v),
  );

  const lensW = useMotionValue(thumbW);
  const lensH = useMotionValue(thumbH);
  const borderRadius = useMotionValue(trackRadius);
  const tintOpacity = useMotionValue(1);
  const tintBlur = useMotionValue(TINT_BLUR);
  const scaleX = useMotionValue(0.85);
  const scaleY = useMotionValue(0.525);
  const shadowOpacity = useMotionValue(0);
  const squish = useMotionValue(0);
  const edgeBias = useTransform(tintOpacity, (v) => 0.5 * v);

  const animLensW = useTransform(() => lensW.get() * (1 - 0.2 * squish.get()));
  const animLensH = useTransform(() => lensH.get() * (1 + 0.4 * squish.get()));

  const wrapperRef = useRef<HTMLLabelElement>(null);
  const hitRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const dragStartX = useRef(0);
  const dragStartThumb = useRef(0);
  const didDrag = useRef(false);
  const [dragging, setDragging] = useState(false);
  const interaction = useRef<"idle" | "pending" | "hold" | "tap">("idle");
  const holdTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const collapseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const squishHold = useRef(0);
  const squishKick = useRef<() => void>(() => { });

  const lens = useMemo(
    () => ({
      ...SWITCH_LENS_BASE,
      ...SWITCH_THEME.light,
      specularDark: false,
    }),
    [],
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
      baseLensW: thumbW,
      baseLensH: thumbH,
      baseRadius: trackRadius * 4,
      storedTintBlur: TINT_BLUR,
    });
  }, [
    thumbW,
    thumbH,
    trackRadius,
    lensW,
    lensH,
    borderRadius,
    tintOpacity,
    tintBlur,
    scaleX,
    scaleY,
    shadowOpacity,
  ]);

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
      baseLensW: thumbW,
      baseLensH: thumbH,
      baseRadius: trackRadius * 4,
      storedTintBlur: TINT_BLUR,
    });
  }, [
    thumbW,
    thumbH,
    trackRadius,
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
    kickRef: squishKick,
  });

  useEffect(() => {
    if (!dragging) {
      animate(thumbX, checked ? travel : 0, TOGGLE_SPRING);
    }
  }, [checked, dragging, thumbX, travel]);

  useEffect(() => {
    const setProgress = (v: number) => {
      wrapperRef.current?.style.setProperty(
        "--switch-progress",
        String(travel > 0 ? Math.max(0, Math.min(1, v / travel)) : 0),
      );
    };
    setProgress(thumbX.get());
    return thumbX.on("change", setProgress);
  }, [thumbX, travel]);

  const commitToggle = (next: boolean) => {
    onChange(next);
    animate(thumbX, next ? travel : 0, {
      ...TOGGLE_SPRING,
      onComplete: () => {
        if (interaction.current === "tap") interaction.current = "idle";
      },
    });
  };

  return (
    <label
      ref={wrapperRef}
      className={cls.switch.wrapper}
      style={{
        flexShrink: 0,
        width,
        height,
        overflow: "visible",
      }}
    >
      <input
        type="checkbox"
        role="switch"
        className={cls.switch.input}
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          if (didDrag.current) {
            e.preventDefault();
            return;
          }
          interaction.current = "tap";
          expand();
          clearTimeout(collapseTimer.current);
          collapseTimer.current = setTimeout(collapse, 330);
          commitToggle(e.target.checked);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitToggle(!checked);
          }
        }}
      />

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
        edgeBias={edgeBias}
        filterResolution={FILTER_RES}
        refractionSource={
          <motion.div
            style={{
              width,
              height: layout.refractionH,
              borderRadius: layout.refractionH / 2,
              background:
                "color-mix(in srgb, var(--bg-4), var(--primary) calc(var(--switch-progress) * 100%))",
              scaleX,
              scaleY,
            }}
          />
        }
      >
        <div
          className={cls.switch.root}
          aria-hidden
          style={{ width, height, borderRadius: trackRadius }}
        >
          <motion.div
            ref={hitRef}
            className={cls.switch.thumbHitArea}
            style={{
              x: thumbX,
              width: thumbW,
              height: thumbH,
              top: 3,
              left: 3,
              touchAction: "none",
            }}
            onPointerDown={(e) => {
              if (disabled || pointerId.current !== null) return;
              pointerId.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              dragStartX.current = e.clientX;
              dragStartThumb.current = thumbX.get();
              didDrag.current = false;
              setDragging(true);
              interaction.current = "pending";
              holdTimer.current = setTimeout(() => {
                if (interaction.current === "pending") {
                  interaction.current = "hold";
                  expand();
                  squishHold.current = 0.175;
                  squishKick.current();
                }
              }, 200);
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== pointerId.current) return;
              const dx = e.clientX - dragStartX.current;
              if (!didDrag.current && Math.abs(dx) < 3) return;
              if (!didDrag.current) {
                didDrag.current = true;
                clearTimeout(holdTimer.current);
                dragStartThumb.current = thumbX.get();
                dragStartX.current = e.clientX;
                if (interaction.current !== "hold") {
                  interaction.current = "hold";
                  expand();
                }
                squishHold.current = 0;
              }
              let next = dragStartThumb.current + (e.clientX - dragStartX.current);
              if (next < 0) next = -rubberOffset(-next, rubberMax, rubberDamp);
              else if (next > travel)
                next = travel + rubberOffset(next - travel, rubberMax, rubberDamp);
              thumbX.set(next);
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== pointerId.current) return;
              pointerId.current = null;
              clearTimeout(holdTimer.current);
              setDragging(false);
              squishHold.current = 0;

              if (didDrag.current) {
                interaction.current = "idle";
                collapse();
                const snap = thumbX.get() > travel / 2;
                animate(thumbX, snap ? travel : 0, TOGGLE_SPRING);
                if (snap !== checked) onChange(snap);
                requestAnimationFrame(() => {
                  didDrag.current = false;
                });
              } else if (
                interaction.current === "pending" ||
                interaction.current === "tap"
              ) {
                interaction.current = "tap";
                didDrag.current = false;
                expand();
                clearTimeout(collapseTimer.current);
                collapseTimer.current = setTimeout(collapse, 330);
                commitToggle(!checked);
              } else {
                interaction.current = "idle";
                collapse();
                animate(thumbX, checked ? travel : 0, TOGGLE_SPRING);
                didDrag.current = false;
              }
            }}
            onPointerCancel={(e) => {
              if (e.pointerId !== pointerId.current) return;
              pointerId.current = null;
              clearTimeout(holdTimer.current);
              setDragging(false);
              squishHold.current = 0;
              interaction.current = "idle";
              collapse();
              animate(thumbX, checked ? travel : 0, TOGGLE_SPRING);
              didDrag.current = false;
            }}
            onDragStart={(e) => e.preventDefault()}
          />
        </div>
      </GlassControlSurface>
    </label>
  );
}
