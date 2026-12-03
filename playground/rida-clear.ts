import type { GlassMaterial } from 'oneglass';

/**
 * Rida's clear scroll-track glass, the device-test default before `clear` became Apple's: untinted
 * and unfrosted, with a light inward rim and 0.22 aberration. Kept here so the tab bar demos and
 * the benchmark compare with earlier runs.
 */
// prettier-ignore
export const ridaClear: GlassMaterial = {
  refraction: -9, bevel: 15, curvature: 2.5, dispersion: 2, blur: 0,
  lift: 0, gain: 1, curve: 0, saturation: 1, tint: 0,
  lightAngle: 0, specular: 0.125, specularWidth: 1.2, specularPower: 3, glint: 1, sheen: 0.075, sheenDepth: 6,
};
