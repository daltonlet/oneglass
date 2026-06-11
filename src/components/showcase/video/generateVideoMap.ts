import { computeDomeConstants, domeGradient } from "@/lib/aave-glass/utils/dome";
import { erf } from "@/lib/aave-glass/utils/erf";

export type VideoRegion =
  | {
      shape?: "circle";
      cx: number;
      cy: number;
      radius: number;
      depthRatio?: number;
      domeDepth?: number;
      specularRotation?: number;
      glowStrength?: number;
      glowSpread?: number;
      glowExponent?: number;
      edgeStrength?: number;
      edgeWidth?: number;
      edgeExponent?: number;
    }
  | {
      shape: "rect";
      cx: number;
      cy: number;
      width: number;
      height: number;
      cornerRadius?: number;
      depthRatio?: number;
      domeDepth?: number;
      specularRotation?: number;
      glowStrength?: number;
      glowSpread?: number;
      glowExponent?: number;
      edgeStrength?: number;
      edgeWidth?: number;
      edgeExponent?: number;
    };

export function generateVideoDisplacementMap(opts: {
  containerW: number;
  containerH: number;
  regions: VideoRegion[];
  mapSize?: number;
  depthRatio?: number;
  specularRotation?: number;
  glowStrength?: number;
  glowSpread?: number;
  glowExponent?: number;
  edgeStrength?: number;
  edgeWidth?: number;
  edgeExponent?: number;
  domeDepth?: number;
}): ImageData | null {
  const {
    containerW: t,
    containerH: a,
    regions: r,
    mapSize: p = 512,
    depthRatio: n = 0.125,
    specularRotation: o = 45,
    glowStrength: i = 0,
    glowSpread: l = 1,
    glowExponent: u = 1.5,
    edgeStrength: s = 0,
    edgeWidth: h = 3,
    edgeExponent: m = 1.5,
    domeDepth: g = 0,
  } = opts;

  if (t <= 0 || a <= 0) return null;

  const f = Math.round((a / t) * p);
  const data = new ImageData(p, f);

  const specs = r.map((region) => {
    const isRect = region.shape === "rect";
    const hw = isRect ? region.width / 2 : region.radius;
    const hh = isRect ? region.height / 2 : region.radius;
    const minHalf = Math.min(hw, hh);
    const cornerRadius = isRect ? (region.cornerRadius ?? minHalf) : 0;
    const depth = minHalf * (region.depthRatio ?? n);
    const innerHalf = Math.max(0, minHalf - depth);
    const invSigma = depth > 0 ? 1 / (depth * Math.SQRT2) : 1e6;
    const domeDepth = region.domeDepth ?? g;
    const dome =
      !isRect && domeDepth > 0
        ? computeDomeConstants(domeDepth, hw, hh)
        : null;
    const rot = ((region.specularRotation ?? o) * Math.PI) / 180;
    const glowStr = region.glowStrength ?? i;
    const glowExp = region.glowExponent ?? u;
    const edgeStr = region.edgeStrength ?? s;
    const edgeW = region.edgeWidth ?? h;
    const edgeExp = region.edgeExponent ?? m;
    const spread = region.glowSpread ?? l;
    const spreadThreshold = glowStr > 0 ? (1 - spread) * Math.SQRT2 : 0;
    const spreadRange = glowStr > 0 ? spread * Math.SQRT2 : 0;

    return {
      isRect,
      cx: region.cx,
      cy: region.cy,
      hw,
      hh,
      minHalf,
      cornerRadius,
      depth,
      innerHalf,
      invSigma,
      dome,
      dirX: Math.cos(rot),
      dirY: Math.sin(rot),
      glowStrength: glowStr,
      glowExponent: glowExp,
      edgeStrength: edgeStr,
      edgeWidth: edgeW,
      edgeExponent: edgeExp,
      hasSpecular: glowStr > 0 || edgeStr > 0,
      spreadThreshold,
      spreadRange,
    };
  });

  for (let row = 0; row < f; row++) {
    for (let col = 0; col < p; col++) {
      const idx = (row * p + col) * 4;
      const px = ((col + 0.5) / p) * t;
      const py = ((row + 0.5) / f) * a;
      let hit = false;

      for (const spec of specs) {
        const dx = px - spec.cx;
        const dy = py - spec.cy;
        const boundX = spec.hw + spec.depth;
        const boundY = spec.hh + spec.depth;
        if (Math.abs(dx) > boundX || Math.abs(dy) > boundY) continue;

        let dist: number;
        let normX: number;
        let normY: number;

        if (spec.isRect) {
          const ix = Math.abs(dx) - spec.hw + spec.cornerRadius;
          const iy = Math.abs(dy) - spec.hh + spec.cornerRadius;
          const ox = Math.max(ix, 0);
          const oy = Math.max(iy, 0);
          const cornerDist = Math.sqrt(ox * ox + oy * oy);
          dist = cornerDist + Math.min(Math.max(ix, iy), 0) - spec.cornerRadius;
          if (dist >= 0) continue;

          let nx: number;
          let ny: number;
          if (ix > 0 || iy > 0) {
            nx = (ox / Math.max(cornerDist, 1e-6)) * Math.sign(dx);
            ny = (oy / Math.max(cornerDist, 1e-6)) * Math.sign(dy);
          } else if (ix > iy) {
            nx = Math.sign(dx);
            ny = 0;
          } else {
            nx = 0;
            ny = Math.sign(dy);
          }
          const fade =
            spec.minHalf > 0
              ? Math.max(0, Math.min(1, (spec.minHalf + dist) / spec.minHalf))
              : 0;
          normX = nx * fade;
          normY = ny * fade;
        } else {
          dist = Math.sqrt(dx * dx + dy * dy) - spec.hw;
          if (dist >= 0) continue;
          normX = Math.max(-1, Math.min(1, dx / spec.hw));
          normY = Math.max(-1, Math.min(1, dy / spec.hh));
        }

        let gradX: number;
        let gradY: number;
        if (spec.dome && !spec.isRect) {
          const rho = Math.sqrt(dx * dx + dy * dy);
          if (rho > 0.001) {
            const g = domeGradient(rho, spec.dome.Rx, spec.dome.scaleX);
            gradX = (dx / rho) * g;
            gradY = (dy / rho) * g;
          } else {
            gradX = normX;
            gradY = normY;
          }
        } else {
          gradX = normX;
          gradY = normY;
        }

        const sdf = dist + spec.depth;
        const sigma = 0.5 * (1 + erf(sdf * spec.invSigma));
        data.data[idx] = Math.round(
          Math.max(0, Math.min(255, (0.5 - 0.5 * gradX * sigma) * 255)),
        );
        data.data[idx + 1] = Math.round(
          Math.max(0, Math.min(255, (0.5 - 0.5 * gradY * sigma) * 255)),
        );

        if (spec.hasSpecular) {
          const align = Math.abs(normX * spec.dirX + normY * spec.dirY);
          let specVal = 0;
          if (spec.glowStrength > 0) {
            const tSpread =
              spec.spreadRange > 0.001
                ? Math.min(
                    1,
                    Math.max(0, align - spec.spreadThreshold) /
                      spec.spreadRange,
                  )
                : 0;
            specVal +=
              spec.glowStrength * Math.pow(tSpread, spec.glowExponent) * sigma;
          }
          if (spec.edgeStrength > 0) {
            const edgeT =
              dist < 0 ? Math.max(0, 1 + dist / spec.edgeWidth) : 0;
            specVal +=
              spec.edgeStrength * edgeT * Math.pow(align, spec.edgeExponent);
          }
          data.data[idx + 2] = Math.round(127 * Math.min(1, specVal) + 128);
        } else {
          data.data[idx + 2] = 128;
        }
        data.data[idx + 3] = 255;
        hit = true;
        break;
      }

      if (!hit) {
        data.data[idx] = 128;
        data.data[idx + 1] = 128;
        data.data[idx + 2] = 128;
        data.data[idx + 3] = 0;
      }
    }
  }

  return data;
}
