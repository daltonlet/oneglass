import type { MotionValue } from "framer-motion";

export interface LensParams {
  lensW?: number;
  lensH?: number;
  depth?: number;
  chromaAmount?: number;
  scaleX?: number;
  scaleY?: number;
  mapSize?: number;
  borderRadius?: number;
  blurAmount?: number;
  sdfBoundary?: boolean;
  edgeFalloff?: boolean;
  brightness?: number;
  specularStrength?: number;
  specularRotation?: number;
  glowStrength?: number;
  glowSpread?: number;
  glowExponent?: number;
  tint?: number;
  edgeStrength?: number;
  edgeWidth?: number;
  edgeExponent?: number;
  specularDark?: boolean;
  domeDepth?: number;
  splayAmount?: number;
  edgeShadow?: string;
  edgeInsetShadow?: string;
  restEdgeShadow?: string;
  restEdgeInsetShadow?: string;
  /** CSS border color on the lens rim (set width to 0 to hide). */
  borderColor?: string;
  borderWidth?: number;
  borderOpacity?: number;
}

export interface ActiveLensRegistration {
  x: MotionValueOrStatic<number>;
  y: MotionValueOrStatic<number>;
  lensW: MotionValueOrStatic<number>;
  lensH: MotionValueOrStatic<number>;
  borderRadius: MotionValueOrStatic<number>;
  scaleX: MotionValueOrStatic<number>;
  scaleY: MotionValueOrStatic<number>;
}

export type { GlassContextValue as RefractionContextValue } from "./context/GlassContext";
export type { RefractionGroupContextValue } from "./context/RefractionGroupContext";

export interface DisplacementMapParams {
  canvasSize: number;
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

export interface GenerationTimeStats {
  total: number;
  loopMs: number;
  encodeMs: number;
}

export interface FilterStats {
  activeTargets: number;
  totalPixels: number;
}

export interface MotionValueLike<T = number> {
  get: () => T;
  on: (
    event: "change",
    callback: (value: T) => void,
  ) => () => void;
}

export type MotionValueOrStatic<T> = T | MotionValue<T> | MotionValueLike<T>;

export interface MultiLensEntry {
  id: string;
  lensW: number;
  lensH: number;
  lens: LensParams;
  x: MotionValue<number> | MotionValueLike<number>;
  y: MotionValue<number> | MotionValueLike<number>;
  regionScale: MotionValue<number> | MotionValueLike<number>;
  regionOriginX: MotionValue<number> | MotionValueLike<number>;
  regionOriginY: MotionValue<number> | MotionValueLike<number>;
  displScale: MotionValue<number> | MotionValueLike<number>;
  maxDisplScale?: number;
}

export interface RefractionTargetRect {
  el: HTMLElement;
  left: number;
  top: number;
  width: number;
  height: number;
  nested: boolean;
  bleed?: number;
  allowBleed?: boolean;
}

export interface AaveGlassSelector {
  container: string;
  target: string;
}

export interface RoundedRectMask {
  uri: string;
  key: string;
}

export interface LegacyFilterSlot {
  filterEl: SVGFilterElement | null;
  lensEls: Element[];
  dispEls: Element[];
  mapMatrixEl: Element | null;
  feImageEl: Element | null;
  version: number;
  assignedTo: HTMLElement | null;
  assignedRect: RefractionTargetRect | null;
}

export interface DisplacementSubSlot {
  feImageEl: Element | null;
  feColorMatrixEl: Element | null;
  feMaskEl: Element | null;
  feMaskColorMatrixEl: Element | null;
  assignedLensId: string | null;
  lastHref: string;
  lastX: string;
  lastY: string;
  lastW: string;
  lastH: string;
  lastColorMatrix: string;
  lastMaskKey: string;
  lastMaskColorMatrix: string;
}

export interface MultiLensFilterSlot {
  filterEl: SVGFilterElement | null;
  feDispEl: Element | null;
  subSlots: DisplacementSubSlot[];
  assignedTo: HTMLElement | null;
  version: number;
  lastDispScale: string;
  lastFilterW: string;
  lastFilterH: string;
}

export interface MultiLensRuntimeState {
  x: number;
  y: number;
  regionScale: number;
  regionOriginX: number | null;
  regionOriginY: number | null;
  displScale: number;
}

export interface LensGeometry {
  id: string;
  imgX: number;
  imgY: number;
  fullW: number;
  fullH: number;
  displScale: number;
  pad: number;
  mapUrl: string;
  borderRadius: number;
  maxDisplScale: number;
}

export interface SafariDiagRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

declare global {
  interface Window {
    __diagDropdown?: (id: string) => void;
    __diagFilterState?: (selector: string) => void;
    __diagPool?: () => void;
    __diagLayerInfo?: (selector: string) => void;
    __diagClear?: () => void;
    __diagAllFilters?: () => void;
    __diagFiltersInDom?: () => void;
    __diagInvert?: (selector: string, absoluteUrl?: boolean) => void;
    __diagDisplace?: (selector: string) => void;
    __diagClearTest?: (selector: string) => void;
  }
}
