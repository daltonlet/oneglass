import type { LensParams } from "@/lib/aave-glass";

/** Defaults aligned with the Aave design playground / switch component. */
export const DEMO_LENS: LensParams = {
  lensW: 90,
  lensH: 60,
  borderRadius: 28,
  mapSize: 256,
  depth: 1,
  chromaAmount: 0.2,
  scaleX: 0.1,
  scaleY: 0.1,
  sdfBoundary: true,
  edgeFalloff: true,
  domeDepth: 40,
  splayAmount: 1,
  blurAmount: 0,
  brightness: 0,
  specularStrength: 1,
  specularRotation: 45,
  specularDark: false,
  tint: 0,
  glowStrength: 0.1,
  glowSpread: 0.5,
  glowExponent: 1.5,
  edgeStrength: 0.25,
  edgeWidth: 3,
  edgeExponent: 1.5,
  edgeShadow: "0 2px 6px rgba(0, 0, 0, 0.16)",
  edgeInsetShadow: "0 -4px 10px rgba(0, 0, 0, 0.12)",
  borderColor: "rgba(255, 255, 255, 0.45)",
  borderWidth: 1,
  borderOpacity: 1,
};

export const DEMO_LENS_B: LensParams = {
  ...DEMO_LENS,
  lensW: 70,
  lensH: 70,
  borderRadius: 35,
  scaleX: 0.08,
  scaleY: 0.08,
  domeDepth: 30,
  chromaAmount: 0.35,
};

export const DEMO_LENS_C: LensParams = {
  ...DEMO_LENS,
  lensW: 110,
  lensH: 50,
  borderRadius: 20,
  scaleX: 0.12,
  scaleY: 0.12,
  domeDepth: 50,
  glowStrength: 0.2,
};
