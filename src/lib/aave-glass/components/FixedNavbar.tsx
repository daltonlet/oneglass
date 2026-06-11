"use client";

import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { LensParams } from "../types";
import { AaveGlass, type AaveGlassProps } from "./AaveGlass";

export interface FixedNavbarProps
  extends Omit<
    AaveGlassProps,
    | "children"
    | "className"
    | "style"
    | "x"
    | "y"
    | "lensW"
    | "lensH"
    | "borderRadius"
  > {
  children: ReactNode;
  top?: CSSProperties["top"];
  width?: CSSProperties["width"];
  height?: CSSProperties["height"];
  zIndex?: CSSProperties["zIndex"];
  className?: string;
  style?: CSSProperties;
  surfaceClassName?: string;
  surfaceStyle?: CSSProperties;
  glassClassName?: string;
  glassStyle?: CSSProperties;
  contentClassName?: string;
  contentStyle?: CSSProperties;
}

export function FixedNavbar({
  children,
  top = 0,
  width = "100%",
  height = 64,
  zIndex = 30,
  className,
  style,
  surfaceClassName,
  surfaceStyle,
  glassClassName,
  glassStyle,
  contentClassName,
  contentStyle,
  lens,
  ...glassProps
}: FixedNavbarProps) {
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      setSize((current) =>
        current.w === rect.width && current.h === rect.height
          ? current
          : { w: rect.width, h: rect.height },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sizedLens = useMemo<LensParams>(() => {
    const measuredW = size.w > 0 ? size.w : 240;
    const measuredH = size.h > 0 ? size.h : 64;
    return {
      ...lens,
      lensW: lens?.lensW ?? Math.max(120, measuredW / 2),
      lensH: lens?.lensH ?? Math.max(24, measuredH / 2),
      borderRadius: lens?.borderRadius ?? Math.min(28, measuredH / 2),
    };
  }, [lens, size]);

  return (
    <div
      className={className}
      style={{
        position: "fixed",
        top,
        left: 0,
        right: 0,
        zIndex,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        ...style,
      }}
    >
      <div
        ref={surfaceRef}
        className={surfaceClassName}
        style={{
          width,
          height,
          pointerEvents: "auto",
          ...surfaceStyle,
        }}
      >
        <AaveGlass
          {...glassProps}
          className={glassClassName}
          lens={sizedLens}
          x={0.5}
          y={0.5}
          style={{
            width: "100%",
            height: "100%",
            ...glassStyle,
          }}
        >

          <div
            className={contentClassName}
            style={{
              position: "relative",
              width: "100%",
              height: "100%",
              zIndex: 5,
              ...contentStyle,
            }}
          >
            {children}

          </div>
        </AaveGlass>
      </div>
    </div>
  );
}
