"use client";

import type { MotionValue } from "framer-motion";
import { useTransform } from "framer-motion";
import { motion } from "framer-motion";

export interface LensHandleProps
  extends Pick<
    React.HTMLAttributes<HTMLDivElement>,
    | "onPointerDown"
    | "onPointerMove"
    | "onPointerUp"
    | "onPointerCancel"
  > {
  x: MotionValue<number>;
  y: MotionValue<number>;
  lensW: number;
  lensH: number;
  borderRadius: number;
  label?: string;
  active?: boolean;
  color?: string;
}

export function LensHandle({
  x,
  y,
  lensW,
  lensH,
  borderRadius,
  label,
  active = false,
  color = "rgba(255,255,255,0.9)",
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: LensHandleProps) {
  const left = useTransform(x, (v) => `calc(${v * 100}% - ${lensW}px)`);
  const top = useTransform(y, (v) => `calc(${v * 100}% - ${lensH}px)`);

  return (
    <motion.div
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      style={{
        position: "absolute",
        left,
        top,
        width: lensW * 2,
        height: lensH * 2,
        borderRadius,
        border: `2px solid ${active ? color : "rgba(255,255,255,0.35)"}`,
        boxShadow: active
          ? `0 0 0 1px rgba(0,0,0,0.2), 0 8px 32px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.25)`
          : `0 4px 16px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.12)`,
        pointerEvents: onPointerDown ? "auto" : "none",
        cursor: onPointerDown ? "grab" : "default",
        touchAction: "none",
        zIndex: active ? 12 : 10,
        transition: "border-color 0.15s, box-shadow 0.15s",
        background:
          "linear-gradient(135deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.02) 100%)",
      }}
      whileTap={onPointerDown ? { scale: 0.98 } : undefined}
    >
      {label && (
        <span
          style={{
            position: "absolute",
            top: -22,
            left: 0,
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: "0.04em",
            color: active ? color : "rgba(255,255,255,0.6)",
            textTransform: "uppercase",
            pointerEvents: "none",
            whiteSpace: "nowrap",
          }}
        >
          {label}
        </span>
      )}
    </motion.div>
  );
}
