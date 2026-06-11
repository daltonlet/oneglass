"use client";

import AaveGlass, { type AaveGlassProps } from "@/lib/aave-glass";
import type { ReactNode } from "react";

export interface ControlGlassLayout {
  width: number;
  height: number;
  bleed: number;
  containerW: number;
  containerH: number;
  refractionH: number;
}

export function createControlGlassLayout({
  width,
  height,
  lensHalfW,
  lensHalfH,
  rubberMax = 0,
  extraBleed = 2,
  refractionRatio = 0.75,
}: {
  width: number;
  height: number;
  lensHalfW: number;
  lensHalfH: number;
  rubberMax?: number;
  extraBleed?: number;
  refractionRatio?: number;
}): ControlGlassLayout {
  const bleed = Math.ceil(0.5 * Math.max(lensHalfW / 2, lensHalfH / 2) + rubberMax) + extraBleed;

  return {
    width,
    height,
    bleed,
    containerW: width + 2 * bleed,
    containerH: height + 2 * bleed,
    refractionH: Math.round(refractionRatio * height),
  };
}

export function controlCenterXToNorm(
  layout: ControlGlassLayout,
  centerX: number,
): number {
  return (layout.bleed + centerX) / layout.containerW;
}

export interface GlassControlSurfaceProps
  extends Omit<AaveGlassProps, "children" | "style" | "refractionTarget"> {
  layout: ControlGlassLayout;
  children: ReactNode;
  refractionSource: ReactNode;
}

export function GlassControlSurface({
  layout,
  children,
  refractionSource,
  ...glassProps
}: GlassControlSurfaceProps) {
  return (
    <AaveGlass
      {...glassProps}
      style={{
        width: layout.containerW,
        height: layout.containerH,
        overflow: "visible",
        margin: -layout.bleed,
      }}
      refractionTarget={
        <div
          style={{
            padding: layout.bleed,
            height: layout.height,
            display: "flex",
            alignItems: "center",
            boxSizing: "content-box",
          }}
        >
          {refractionSource}
        </div>
      }
    >
      <div style={{ padding: layout.bleed }}>{children}</div>
    </AaveGlass>
  );
}

export interface GlassInsetSurfaceProps
  extends Omit<AaveGlassProps, "children" | "style" | "refractionTarget"> {
  insetX: number;
  insetY: number;
  children: ReactNode;
  refractionSource: ReactNode;
}

export function GlassInsetSurface({
  insetX,
  insetY,
  children,
  refractionSource,
  ...glassProps
}: GlassInsetSurfaceProps) {
  return (
    <AaveGlass
      {...glassProps}
      style={{
        padding: `${insetY}px ${insetX}px`,
        margin: `${-insetY}px ${-insetX}px`,
        boxSizing: "content-box",
      }}
      refractionTarget={refractionSource}
    >
      {children}
    </AaveGlass>
  );
}
