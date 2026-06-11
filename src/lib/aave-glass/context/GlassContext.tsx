"use client";

import { createContext, type MutableRefObject } from "react";
import type { MotionValueOrStatic, RefractionTargetRect } from "../types";

export interface ActiveLensRegistration {
  x: MotionValueOrStatic<number>;
  y: MotionValueOrStatic<number>;
  lensW: MotionValueOrStatic<number>;
  lensH: MotionValueOrStatic<number>;
  borderRadius: MotionValueOrStatic<number>;
  scaleX: MotionValueOrStatic<number>;
  scaleY: MotionValueOrStatic<number>;
}

export interface GlassContextValue {
  register: (lens: ActiveLensRegistration) => void;
  deregister: () => void;
  activeLens: MutableRefObject<ActiveLensRegistration | null>;
  version: MutableRefObject<number>;
  upsertTarget: (el: HTMLElement, rect: RefractionTargetRect) => void;
  deregisterTarget: (el: HTMLElement) => void;
  invalidateTargets: () => void;
  subscribeTargets: (listener: () => void) => () => void;
  targets: MutableRefObject<Map<HTMLElement, RefractionTargetRect>>;
  targetVersion: MutableRefObject<number>;
  bleedRef: MutableRefObject<number>;
}

export const GlassContext = createContext<GlassContextValue | null>(null);
