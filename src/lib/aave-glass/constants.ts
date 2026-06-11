export const DEFAULT_LENS_PARAMS = {
  lensW: 90,
  lensH: 60,
  depth: 0,
  chromaAmount: 0,
  scaleX: 0,
  scaleY: 0,
  mapSize: 256,
  borderRadius: 0,
  blurAmount: 0,
  sdfBoundary: false,
  edgeFalloff: false,
  brightness: 0,
  specularStrength: 0,
  specularRotation: 0,
  glowStrength: 0,
  glowSpread: 1,
  glowExponent: 1.5,
  tint: 0,
  edgeStrength: 0,
  edgeWidth: 3,
  edgeExponent: 1.5,
  specularDark: false,
  domeDepth: 0,
  splayAmount: 0,
  borderColor: "rgba(255, 255, 255, 0.45)",
  borderWidth: 1,
  borderOpacity: 1,
} as const;

export const AAVE_GLASS_SELECTOR = {
  container: "[data-aave-glass-container]",
  target: "[data-refraction-target]",
} as const;

export const TRANSPARENT_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
