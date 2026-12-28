import type { BackdropReading, Rect, RenderJob } from './types';
import { AMBIENT_REACH, bendReach, type ResolvedMaterial } from './material';

/** Width of the outline outside the glass, in CSS px (iOS's fades out over 0.83 pt). */
const OUTLINE_WIDTH = 0.83;

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Material uniforms shared by every program that shades glass.
const MATERIAL = `
uniform vec4 optics;   // refraction, blur, dispersion, bevel
uniform vec4 shape;    // radius (the largest corner's), curvature, magnify x, magnify y
uniform vec4 tone;     // lift, gain, curve, saturation
uniform vec4 tinting;  // tint, rgb
uniform vec4 gleam;    // specular, width, power, glint
uniform vec4 light;    // angle (radians), sheen, sheen depth, adaptive
uniform vec4 lobes;    // glow, glow spread, rim line, rim line width
uniform vec4 shade;    // inner shadow, inner shadow width, light wrap, ambient rim
uniform vec4 form;     // dome, corner smoothing, tint shade, clarity
uniform vec4 body;     // elevation, shoulder
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// Signed distance to a rounded box centered at the origin, with its outward normal.
// Smoothed corners start their curve earlier (at 1, 1.53 radii from the corner, as iOS's continuous
// corners do) and pass the same point on the diagonal: a superellipse through both.
float roundedBox(vec2 local, vec2 halfSize, float r, float smoothing, out vec2 n) {
  float reach = min(r * (1.0 + 0.528665 * smoothing), max(r, min(halfSize.x, halfSize.y)));
  vec2 q = abs(local) - halfSize + reach;
  float d = max(q.x, q.y) - reach;
  n = q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  if (q.x > 0.0 && q.y > 0.0) {
    if (reach > r * 1.001) {
      float e = -0.69314718 / log(1.0 - 0.29289322 * r / reach);
      vec2 u = q / reach;
      float l = pow(pow(u.x, e) + pow(u.y, e), 1.0 / e);
      vec2 slope = pow(u / l, vec2(e - 1.0));
      n = normalize(slope);
      d = (l - 1.0) * reach / length(slope);
    } else {
      n = normalize(q);
      d = length(q) - reach;
    }
  }
  n *= sign(local + 1e-4);
  return d;
}
// x runs from 0 inside the bevel to 1 at the edge; the bend falls off as x^curvature
// (Rida fits 2.5 for Apple's bar and 8 for the lifted lens, which hugs the rim).
float bevelShare(float depth, vec2 halfSize, float r) {
  float shortHalf = min(halfSize.x, halfSize.y);
  float bevel = optics.w > 0.0 ? optics.w : (r > 0.5 ? r : min(shortHalf, 16.0));
  bevel = clamp(bevel, 1.0, shortHalf);
  return clamp(1.0 - depth / bevel, 0.0, 1.0);
}
// How far the bend has got at x: a power curve, or the slope of a round dome (Apple's).
float bend(float x) {
  return mix(pow(x, shape.y), 1.0 - sqrt(max(1.0 - x * x, 0.0)), form.x);
}
// How far along the outward normal the lens looks, given the share of the rim's bend: the bend itself,
// and what the glass's height adds, seen from where the bend already points (after Moerat).
// A lens several times longer than it is tall is raised across its length only: text runs flat
// through it up to the rim at its ends.
float reached(float profile, float depth, vec2 halfSize, vec2 n) {
  float rim = optics.x * profile;
  if (body.x <= 0.0) return rim;
  float ends = halfSize.x > halfSize.y ? n.x * n.x : n.y * n.y;
  float longer = max(halfSize.x, halfSize.y) / max(min(halfSize.x, halfSize.y), 1.0);
  float raised = body.x * (1.0 - ends * smoothstep(1.7, 2.4, longer));
  float t = clamp(1.0 - (depth - min(rim, 0.0)) / max(min(halfSize.x, halfSize.y), 1.0), 0.0, 1.0);
  return rim + raised * (1.0 - sqrt(max(1.0 - t * t, 0.0)));
}
// Tone (after Rida): remap luminance, keep chroma, then saturate; then tint.
vec3 applyTone(vec3 rgb) {
  float L = dot(rgb, LUMA);
  vec3 toned = rgb + tone.x + L * (tone.y - tone.z * L) - L;
  float L2 = dot(toned, LUMA);
  rgb = clamp(vec3(L2) + (toned - L2) * tone.w, 0.0, 1.0);
  // A shaded tint keeps some of the backdrop's light and dark, as colored glass does.
  return mix(rgb, tinting.yzw * (1.0 - form.z * (1.0 - dot(rgb, LUMA))), tinting.x);
}
vec3 applyFinish(vec3 rgb, vec2 n, float depth, float x, vec2 local, vec2 halfSize) {
  vec2 toward = vec2(sin(light.x), -cos(light.x));
  float facing = dot(n, toward);
  // The shoulder: shaded where the glass turns away under the light, deepest halfway in, and at the ends.
  if (body.y > 0.0) {
    float in01 = depth / max(min(halfSize.x, halfSize.y), 1.0);
    float under = max(facing, 0.0) * smoothstep(0.0, 0.5, in01) * (1.0 - smoothstep(0.5, 0.94, in01));
    float ends = (1.0 - abs(facing)) * (1.0 - smoothstep(0.16, 0.56, in01));
    rgb *= 1.0 - body.y * (under + 0.7 * ends);
  }
  // Bevel gleam: the surface normal tilts to the horizon across the rolled edge.
  float tilt = (1.0 - clamp(depth / max(gleam.y, 0.05), 0.0, 1.0)) * 1.5707963;
  // Light wrap carries a corner's full light onto the sides beside it (iOS 26's rim lit the whole
  // of the top and left sides): facing √2 times as squarely, at most fully.
  float lit = sin(tilt) * clamp(facing * (1.0 + shade.z * 0.41421356), -1.0, 1.0);
  float highlight = gleam.x * (pow(max(lit, 0.0), gleam.z) + gleam.w * pow(max(-lit, 0.0), gleam.z));
  // Corner glow lobe along the light axis (after Aave).
  float axis = abs(dot(clamp(local / halfSize, -1.0, 1.0), toward));
  float sp = max(lobes.y, 0.01) * 1.41421356;
  highlight += lobes.x * pow(clamp((axis - (1.41421356 - sp)) / sp, 0.0, 1.0), 1.5) * x;
  // Adaptive: over bright backdrops the highlight darkens instead of washing out.
  float bright = smoothstep(0.3, 0.7, dot(rgb, LUMA)) * light.w;
  rgb = mix(rgb + highlight, rgb * (1.0 - highlight), bright);
  // Sheen, screen-blended along both lit arcs.
  float arcs = max(facing, 0.0) * max(facing, 0.0) + max(-facing, 0.0) * max(-facing, 0.0);
  float sheen = light.y * arcs * clamp(1.0 - depth / max(light.z, 0.1), 0.0, 1.0);
  rgb = rgb * (1.0 - sheen) + sheen;
  rgb *= 1.0 - shade.x * exp(-depth / max(shade.y, 0.5)) * (0.35 + 0.65 * max(-facing, 0.0));
  // The rim line is white when positive, a dark hairline when negative.
  float line = lobes.z * (1.0 - smoothstep(0.0, max(lobes.w, 0.05), depth));
  return clamp(mix(rgb, vec3(step(0.0, line)), abs(line)), 0.0, 1.0);
}
`;

/*
 * A thick convex slab with a curved bevel. Negative refraction samples inward, magnifying the
 * rim into a rolled lip; positive samples outward, so content enters the glass before it
 * reaches it. All distances are CSS pixels in lens space. The glass shape may be inset from
 * the canvas, leaving room for a layered lens that rises above it.
 */
const fragment = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform sampler2D frost;
uniform vec2 outputPixels, lensSize, sheetSize, origin, frostOrigin, frostSpan;
uniform vec2 outputCorner; // the drawing's bottom left corner on the surface, in pixels
uniform vec4 clipBox;
uniform float inspection, frostOn, frostDecode;
uniform vec4 shapeInset; // canvas beyond the glass shape: top, right, bottom, left
uniform sampler2D softly; // the clear layer's own, lighter frost
uniform float softened;  // whether it has one
uniform vec2 softOrigin, softSpan;
uniform vec2 edging;     // outline, its share along the top and bottom
uniform vec4 corners;    // each corner's radius: top left, top right, bottom right, bottom left
${MATERIAL}
out vec4 color;
vec4 sampleAt(vec2 p) { return texture(backdrop, (origin + p) / sheetSize); }
// The frost texture holds the Gaussian-blurred backdrop around the lens, in the gamma it was
// averaged in; it is decoded once, after the channels are picked.
vec4 frosted(vec2 p) {
  if (frostOn < 0.5) return sampleAt(p);
  return texture(frost, (p - frostOrigin) / frostSpan);
}
vec3 seenAt(vec2 p) {
  vec3 c = frosted(p).rgb;
  return frostOn > 0.5 ? pow(max(c, vec3(0.0)), vec3(frostDecode)) : c;
}
// The clear layer: the backdrop itself, or its lighter frost.
vec3 clearAt(vec2 p) {
  if (softened < 0.5) return sampleAt(p).rgb;
  return pow(max(texture(softly, (p - softOrigin) / softSpan).rgb, vec3(0.0)), vec3(frostDecode));
}
/*
 * Color from just outside the glass lights its rim, as a red button does the bar beside it (after
 * Moerat's Liquid Glass). Only surroundings brighter than what is behind the edge count, and only
 * colorful ones: neutral text would flicker along the rim, and an even backdrop light itself twice.
 */
vec3 ambientRim(vec3 rgb, vec2 edge, vec2 n, float depth) {
  vec2 ray = n * ${AMBIENT_REACH}.0, aside = vec2(-n.y, n.x) * 2.5;
  vec3 near = 0.42 * seenAt(edge + ray * 0.34 - aside) + 0.33 * seenAt(edge + ray * 0.67 + aside);
  vec3 far = seenAt(edge + ray);
  near = max(near + 0.25 * far, 0.6 * far);
  vec3 more = max(near - seenAt(edge), vec3(0.0));
  float peak = max(more.r, max(more.g, more.b));
  // Colorful both as it is and in what it adds: white beside a bluish page is neither.
  float chroma = min(
    max(near.r, max(near.g, near.b)) - min(near.r, min(near.g, near.b)),
    peak - min(more.r, min(more.g, more.b))
  );
  // Dim colors are lifted without changing their hue. Unfrosted glass keeps a gentler response:
  // nothing has smoothed the detail it samples.
  vec3 spill = more * (frostOn > 0.5 ? inversesqrt(0.05 + peak) : 0.6) * smoothstep(0.01, 0.08, chroma);
  float line = 1.0 - smoothstep(0.0, max(gleam.y, 0.05) * 1.5, depth);
  float wash = 1.0 - clamp(depth / 12.0, 0.0, 1.0);
  return rgb + (1.0 - rgb) * spill * min(1.0, shade.w * (0.7 * line + 0.3 * wash * wash));
}
void main() {
  vec2 at = gl_FragCoord.xy - outputCorner;
  vec2 p = vec2(at.x, outputPixels.y - at.y) / outputPixels * lensSize;
  if (any(lessThan(p, clipBox.xy)) || any(greaterThan(p, clipBox.zw))) { color = vec4(0.0); return; }
  vec2 halfSize = (lensSize - vec2(shapeInset.y + shapeInset.w, shapeInset.x + shapeInset.z)) * 0.5;
  vec2 shapeCenter = vec2(shapeInset.w, shapeInset.x) + halfSize;
  // The corner this quarter of the glass has. (Along the middles, where quarters meet, it has no say.)
  vec2 local = p - shapeCenter, n;
  vec2 pair = local.y < 0.0 ? corners.xy : corners.wz;
  vec2 r = min(vec2(local.x < 0.0 ? pair.x : pair.y, shape.x), min(halfSize.x, halfSize.y)); // its own, the largest
  // The outline runs just outside the glass, which makes room for it inside the element's box.
  float room = edging.x > 0.0 && inspection < 0.5 ? min(${OUTLINE_WIDTH}, 0.1 * min(halfSize.x, halfSize.y)) : 0.0;
  halfSize -= room;
  r = max(r - room, 0.0);
  float sd = roundedBox(local, halfSize, r.x, form.y, n);
  float aa = max(fwidth(sd), 0.001);
  float coverage = clamp(0.5 - sd / aa, 0.0, 1.0);
  if (coverage <= 0.0 && sd >= room) { color = vec4(0.0); return; }
  if (inspection > 0.5) { color = sampleAt(p); color.a *= coverage; return; }
  float depth = max(-sd, 0.0);
  float x = bevelShare(depth, halfSize, r.y);
  float profile = bend(x);
  vec2 straight = shapeCenter + local / shape.zw;
  vec2 bent = straight + n * reached(profile, depth, halfSize, n);
  float spread = optics.z * profile;
  // With a clear layer, only that layer bends: the frost lies flat beneath it (Apple's glass).
  float clarity = frostOn > 0.5 ? form.w : 0.0;
  vec2 center = clarity > 0.0 ? mix(bent, straight, min(clarity * 10.0, 1.0)) : bent;
  vec4 base = frosted(center);
  vec3 rgb = base.rgb;
  if (abs(spread) > 0.02 && clarity <= 0.0) {
    rgb.r = frosted(center + n * spread).r;
    rgb.b = frosted(center - n * spread).b;
  }
  if (frostOn > 0.5) rgb = pow(max(rgb, vec3(0.0)), vec3(frostDecode));
  if (clarity > 0.0) {
    vec3 through = clearAt(bent);
    if (abs(spread) > 0.02) {
      through.r = clearAt(bent + n * spread).r;
      through.b = clearAt(bent - n * spread).b;
    }
    rgb = mix(rgb, through, clarity);
  }
  rgb = applyFinish(applyTone(rgb), n, depth, x, local, halfSize);
  if (shade.w > 0.0 && depth < 12.0) rgb = ambientRim(rgb, p + n * depth, n, depth);
  float alpha = coverage * max(base.a, tinting.x);
  // A dark hairline where the glass meets the page, mostly along its sides. It fades on a bright
  // page, unless frosted glass is darker than the page around it. Clear glass (a held thumb) shows the
  // page's own color bent under its rim, so there it fades on any vivid color: a slider's blue rail
  // turned it black.
  float line = 0.0;
  if (room > 0.0 && coverage < 1.0) {
    vec3 around = sampleAt(p).rgb;
    float page = dot(around, LUMA);
    if (frostOn > 0.5) page *= clamp(1.0 - 2.0 * max(page - dot(rgb, LUMA), 0.0), 0.0, 1.0);
    else page = max(around.r, max(around.g, around.b));
    line = edging.x * (1.0 - 0.667 * page) * mix(edging.y, 1.0, n.x * n.x)
      * clamp((room - sd) / (0.8 * room), 0.0, 1.0) * (1.0 - coverage);
  }
  float total = alpha + line;
  color = vec4(total > 0.0 ? rgb * alpha / total : vec3(0.0), total);
}`;

/*
 * Layered composite, after Rida's tab bar: the glass bar is rendered into a layer first, and a
 * selected-tab pill and two-channel glyphs (outline in red, filled in green) are drawn over it.
 * Inside the lens everything is re-evaluated at refracted coordinates, so the lens magnifies
 * the rendered bar, pill, and glyphs rather than the page, and shows the filled glyphs. The
 * material uniforms here describe the lens.
 */
const compositeShader = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform sampler2D layer;
uniform sampler2D glyphs;
uniform vec2 outputPixels, canvasSize, sheetSize, origin;
uniform vec4 glyphRect;   // canvas-local x, y, width, height
uniform vec3 outlineInk, filledInk;
uniform float glyphOn;
uniform vec4 pill;        // center, half size
uniform vec4 pillColor;   // rgb, opacity
uniform float pillRadius;
uniform vec4 lensBox;     // center, half size
uniform float lensPresence;
uniform vec3 lensShadow;  // opacity, sigma, offset
${MATERIAL}
out vec4 color;
float px;
vec4 layerAt(vec2 q) { return texture(layer, vec2(q.x / canvasSize.x, 1.0 - q.y / canvasSize.y)); }
vec3 pageAt(vec2 q) { return texture(backdrop, (origin + q) / sheetSize).rgb; }
float pillCover(vec2 q) {
  if (pillColor.a <= 0.0) return 0.0;
  vec2 n;
  return clamp(0.5 - roundedBox(q - pill.xy, pill.zw, pillRadius, 0.0, n) / px, 0.0, 1.0);
}
vec3 decorated(vec2 q, float filled) {
  vec4 l = layerAt(q);
  vec3 c = mix(pageAt(q), l.rgb, l.a);
  float cover = pillCover(q);
  c = mix(c, pillColor.rgb, cover * pillColor.a);
  if (glyphOn > 0.5) {
    vec2 g = (q - glyphRect.xy) / glyphRect.zw;
    if (all(greaterThanEqual(g, vec2(0.0))) && all(lessThanEqual(g, vec2(1.0)))) {
      vec2 ink = texture(glyphs, g).rg;
      float share = max(filled, smoothstep(0.25, 0.75, cover));
      c = mix(c, mix(outlineInk, filledInk, share), mix(ink.r, ink.g, share));
    }
  }
  return c;
}
float gaussianEdge(float t) {
  // Normal CDF via a smooth erf approximation.
  float x = t * 0.70710678;
  float e = sign(x) * sqrt(1.0 - exp(-x * x * (1.27324 + 0.147 * x * x) / (1.0 + 0.147 * x * x)));
  return 0.5 * (1.0 + e);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, outputPixels.y - gl_FragCoord.y) / outputPixels * canvasSize;
  px = canvasSize.x / outputPixels.x;
  vec3 rgb = decorated(p, 0.0);
  float alpha = layerAt(p).a;
  float lensCover = 0.0, dropShade = 0.0;
  if (lensPresence > 0.0) {
    vec2 lp = p - lensBox.xy, n;
    float r = min(shape.x, min(lensBox.z, lensBox.w));
    float ld = roundedBox(lp, lensBox.zw, r, form.y, n);
    lensCover = clamp(0.5 - ld / px, 0.0, 1.0) * lensPresence;
    if (lensShadow.x > 0.0) {
      vec2 sn;
      float sd = roundedBox(lp - vec2(0.0, lensShadow.z), lensBox.zw, r, form.y, sn);
      dropShade = lensShadow.x * lensPresence * (1.0 - gaussianEdge(sd / max(lensShadow.y, 0.5))) * (1.0 - lensCover);
    }
    if (lensCover > 0.0) {
      float depth = max(-ld, 0.0);
      float x = bevelShare(depth, lensBox.zw, r);
      float profile = bend(x);
      vec2 q = lensBox.xy + lp / shape.zw + n * reached(profile, depth, lensBox.zw, n);
      vec3 seen = decorated(q, 1.0);
      float spread = optics.z * profile;
      if (abs(spread) > 0.02) {
        seen.r = decorated(q + n * spread, 1.0).r;
        seen.b = decorated(q - n * spread, 1.0).b;
      }
      seen = applyFinish(applyTone(seen), n, depth, x, lp, lensBox.zw);
      rgb = mix(rgb, seen, lensCover);
      alpha = mix(alpha, 1.0, lensCover);
    }
  }
  // The lens's shadow darkens the bar and, outside it, the page beneath the canvas.
  float total = alpha + dropShade * (1.0 - alpha);
  color = vec4(total > 0.0 ? rgb * alpha * (1.0 - dropShade) / total : vec3(0.0), total);
}`;

/*
 * Frost: average the backdrop over a grid of small cells, blur the cells with a separable
 * Gaussian, and let the lens read them bilinearly. After Moerat's Liquid Glass, whose frost
 * averages every texel of a cell and stays in the averaging gamma until the lens decodes it once
 * (Rida's frost passes before that took four samples a cell; at 2x a 4 px cell holds 64 texels, so
 * small text slipped between them, and slid in and out of them while scrolling).
 *
 * Ours differs in three ways. Cells are a whole number of texels, each sampled at its center, so a
 * cell's average is exact. They are anchored to the scene rather than to the glass, so content keeps its cells as it
 * scrolls under the glass and the frost doesn't shimmer, and can be kept while the glass moves over
 * still content (`frostPass`). And they are stored as half floats: linear light in 8 bits bands
 * in the darks. Averaging in the material's `frostGamma` lets bright detail bloom, or dark.
 */
const frostSource = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform vec2 sheetSize, first; // the grid's first cell, in CSS px from the sheet's corner
uniform float cell, gamma;
uniform int taps;              // samples per axis, one per texel, so the gamma applies before any mixing
out vec4 color;
void main() {
  vec2 corner = first + (gl_FragCoord.xy - 0.5) * cell;
  float pitch = cell / float(taps);
  vec4 sum = vec4(0.0);
  for (int j = 0; j < taps; j++)
    for (int i = 0; i < taps; i++) {
      vec4 c = texture(backdrop, (corner + (vec2(float(i), float(j)) + 0.5) * pitch) / sheetSize);
      sum += vec4(pow(c.rgb, vec3(gamma)), c.a);
    }
  sum /= float(taps * taps);
#ifdef ENCODED
  sum.rgb = pow(sum.rgb, vec3(1.0 / gamma));
#endif
  color = sum;
}`;
// ENCODED: without half-float targets the cells are 8 bits, gamma-encoded, and decoded per sample.
const frostBlur = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 texels, axis;
uniform float centerWeight, gamma;
uniform int pairs;
uniform float offsets[16];
uniform float weights[16];
out vec4 color;
vec4 cellAt(vec2 uv) {
  vec4 c = texture(source, uv);
#ifdef ENCODED
  c.rgb = pow(c.rgb, vec3(gamma));
#endif
  return c;
}
void main() {
  vec2 uv = gl_FragCoord.xy / texels;
  vec2 stepUv = axis / texels;
  vec4 sum = cellAt(uv) * centerWeight;
  for (int i = 0; i < pairs; i++) {
    vec2 d = stepUv * offsets[i];
    sum += (cellAt(uv + d) + cellAt(uv - d)) * weights[i];
  }
#ifdef ENCODED
  sum.rgb = pow(max(sum.rgb, vec3(0.0)), vec3(1.0 / gamma));
#endif
  color = sum;
}`;
/*
 * Promoted layers (see `compose`): the backdrop around the lens is copied from the resident sheet,
 * then content that moves by itself (an endless marquee) is drawn over it, chunk by chunk, at its
 * transform for this frame. The lens then samples the copy as its sheet.
 */
const backdropCopy = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform vec2 sheetSize, origin;
uniform float scale;
out vec4 color;
void main() { color = texture(backdrop, (origin + gl_FragCoord.xy / scale) / sheetSize); }`;
const chunkVertex = `#version 300 es
uniform vec4 quad;
uniform vec3 placeX, placeY;
uniform vec2 regionSize;
out vec2 uv;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  uv = c;
  vec3 p = vec3(quad.xy + c * quad.zw, 1.0);
  gl_Position = vec4(vec2(dot(placeX, p), dot(placeY, p)) / regionSize * 2.0 - 1.0, 0.0, 1.0);
}`;
/*
 * How much of a layer the `mask-image` of an element around it lets show here: a picture of the mask, which
 * stays where it is as the layer moves.
 */
const layerMask = `uniform sampler2D mask;
uniform vec4 maskAt;
uniform bool masked;
float shown() {
  if (!masked) return 1.0;
  vec2 at = gl_FragCoord.xy * maskAt.zw - maskAt.xy;
  if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) return 0.0;
  return texture(mask, at).a;
}`;
const chunkFragment = `#version 300 es
precision highp float;
uniform sampler2D chunk;
uniform float alpha;
in vec2 uv;
out vec4 color;
${layerMask}
void main() {
  vec4 c = texture(chunk, uv);
  color = vec4(c.rgb * c.a, c.a) * (alpha * shown());
}`;
/*
 * A layer whose element blurs (`filter: blur()` animated: content that fades in from a blur) is
 * blurred as one image before it's drawn, in three steps: its chunks averaged over cells of a third of
 * the blur's deviation (`gather`), a Gaussian across, then one down as it's drawn over the backdrop.
 * Colors are weighted by their alpha throughout, as CSS filters them.
 */
const gatherFragment = `#version 300 es
precision highp float;
uniform sampler2D chunk;
uniform float cell;
in vec2 uv;
out vec4 color;
void main() {
  ivec2 size = textureSize(chunk, 0);
  // (Drawn half a cell past the chunk, so the cells it covers in part are here too, and add up.)
  ivec2 corner = ivec2(floor(uv * (vec2(size) + cell) - cell + 0.5));
  int n = int(cell);
  vec4 sum = vec4(0.0);
  for (int j = 0; j < n; j++)
    for (int i = 0; i < n; i++) {
      ivec2 at = corner + ivec2(i, j);
      if (at.x < 0 || at.y < 0 || at.x >= size.x || at.y >= size.y) continue;
      vec4 c = texelFetch(chunk, at, 0);
      sum += vec4(c.rgb * c.a, c.a);
    }
  color = sum / float(n * n);
}`;
const spreadFragment = `#version 300 es
precision highp float;
uniform sampler2D chunk;
uniform float sigma;
uniform ivec2 size;
out vec4 color;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  int reach = int(ceil(3.0 * sigma));
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -reach; i <= reach; i++) {
    float w = exp(-0.5 * float(i * i) / (sigma * sigma));
    total += w;
    if (at.x + i >= 0 && at.x + i < size.x) sum += w * texelFetch(chunk, ivec2(at.x + i, at.y), 0);
  }
  color = sum / total;
}`;
const settleFragment = `#version 300 es
precision highp float;
uniform sampler2D chunk;
uniform float alpha, sigma;
uniform vec2 size;
in vec2 uv;
out vec4 color;
${layerMask}
void main() {
  vec2 texels = vec2(textureSize(chunk, 0)), at = uv * size;
  int reach = int(ceil(3.0 * sigma));
  vec4 sum = vec4(0.0);
  float total = 0.0;
  for (int i = -reach; i <= reach; i++) {
    float w = exp(-0.5 * float(i * i) / (sigma * sigma)), y = at.y + float(i);
    total += w;
    if (y > 0.0 && y < size.y) sum += w * texture(chunk, clamp(vec2(at.x, y), vec2(0.5), size - 0.5) / texels);
  }
  color = sum / total * (alpha * shown());
}`;
/**
 * What the backdrop is like (see `tone`): one pixel per cell of a grid over the area, from 4 × 4
 * samples in the cell. Red: the mean relative luminance (linear light, Rec. 709 weights) as its
 * square root (finer steps in the darks). Green: how much of the cell was painted at all. Blue:
 * fine detail, the steps in brightness between points 1.5 px apart, high over text and low over
 * photos and flat color (Moerat's measure). Alpha: the shares of the cell that are bright and that
 * are dark, four bits each.
 */
const toneSource = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform vec2 sheetSize, origin, areaSize, grid;
out vec4 color;
void main() {
  vec2 cell = areaSize / grid;
  vec2 corner = (gl_FragCoord.xy - 0.5) * cell;
  const vec3 weights = vec3(0.2126, 0.7152, 0.0722);
  float sum = 0.0, cover = 0.0, detail = 0.0, bright = 0.0, dark = 0.0;
  for (int j = 0; j < 4; j++)
    for (int i = 0; i < 4; i++) {
      vec2 at = origin + corner + (vec2(float(i), float(j)) + 0.5) * 0.25 * cell;
      vec4 c = texture(backdrop, at / sheetSize);
      float l = dot(c.rgb, weights);
      sum += dot(pow(c.rgb, vec3(2.2)), weights) * c.a;
      cover += c.a;
      detail += abs(dot(texture(backdrop, (at + vec2(1.5, 0.0)) / sheetSize).rgb, weights) - l)
              + abs(dot(texture(backdrop, (at + vec2(0.0, 1.5)) / sheetSize).rgb, weights) - l);
      bright += step(0.6, l);
      dark += step(l, 0.4);
    }
  float shares = floor(bright / 16.0 * 15.0 + 0.5) * 16.0 + floor(dark / 16.0 * 15.0 + 0.5);
  color = vec4(sqrt(cover > 0.0 ? sum / cover : 0.0), cover / 16.0, min(detail / 8.0, 1.0), shares / 255.0);
}`;
const MAX_TAPS = 32;
/** The texture a lens's sheet and what's laid over it are composed into. */
const LAID = -2;

/**
 * Normalized one-sided Gaussian weights, with neighboring taps merged into single bilinear
 * fetches at their weighted center so `n` taps cost about `n / 2` texture reads.
 */
export function gaussianKernel(sigma: number) {
  const taps = Math.min(MAX_TAPS, Math.max(1, Math.ceil(sigma * 3)));
  const raw = Array.from({ length: taps + 1 }, (_, k) => (k === 0 ? 1 : Math.exp((-0.5 * k * k) / (sigma * sigma))));
  const total = raw[0] + 2 * raw.slice(1).reduce((a, b) => a + b, 0);
  const w = raw.map((v) => v / total);
  const offsets: number[] = [],
    weights: number[] = [];
  for (let k = 1; k <= taps; k += 2) {
    const a = w[k],
      b = k + 1 <= taps ? w[k + 1] : 0;
    offsets.push(a + b > 0 ? k + b / (a + b) : k);
    weights.push(a + b);
  }
  return { center: w[0], offsets, weights };
}

/**
 * The frost grid for a Gaussian of `sigma` CSS px over a sheet of `scale` texels per CSS px: the
 * cell's side in texels (1, or an even number), and the
 * Gaussian to run over the cells. At least 2.5 cells per sigma and at most 4 CSS px, so no cell
 * shows; wider only where the kernel would run out of taps. The averaging and the bilinear read
 * blur a little themselves, which comes off the Gaussian's variance.
 */
export function frostGrid(sigma: number, scale: number) {
  const texels = sigma * scale;
  let side = Math.min(4 * scale, texels / 2.5);
  side = side < 2 ? 1 : 2 * Math.floor(side / 2);
  const least = (3 * texels) / MAX_TAPS;
  if (side < least) side = 2 * Math.ceil(least / 2);
  const cells = texels / side;
  const own = side > 1 ? (1 - 1 / (side * side)) / 12 + 1 / 6 : 0;
  return { side, cell: side / scale, sigma: Math.sqrt(Math.max(0.01, cells * cells - own)) };
}
/**
 * Backdrop pixels per CSS pixel that are enough for a material: a wide blur leaves nothing finer. A
 * panel's glass frosts all it shows, its clear layer too, so its backdrop is painted and uploaded at
 * a quarter of the pixels or less. (Opening a sheet uploaded 46 MB in Safari, in frames of 35 ms.)
 * Two pixels of blur are enough for that: of the finest detail one pixel per CSS pixel can't hold, less
 * than a millionth gets through. (At four, dark panels, whose clear layer is blurred by 2.2, read four
 * times what light ones did.)
 */
export function backdropDetail(m: ResolvedMaterial) {
  if (m.inspection || m.blur < 0.3) return Infinity;
  return (m.clarity > 0 ? Math.min(m.blur, m.clarityBlur) : m.blur) >= 2 ? 1 : Infinity;
}
/** How far past the glass the frost is kept in the direction the glass moves, in CSS px. */
const FROST_AHEAD = 64;

/** A promoted layer for `compose`: its chunks, where they were read, and how it has moved since. */
export interface ComposeLayer {
  /** Maps scene coordinates when the chunks were read to scene coordinates now: a, b, c, d, e, f. */
  matrix: readonly number[];
  /** Where the layer may show, in scene coordinates now (its ancestors' overflow clip). */
  clip: Rect;
  alpha: number;
  /** The standard deviation of a blur over all of it, in CSS pixels when it was read. */
  blur?: number;
  /** Where all of its content is, in scene coordinates when it was read (needed with `blur`). */
  extent?: Rect;
  chunks: { key: string; rect: Rect }[];
  /** The mask of the elements around it, held as a chunk, and where it lies in scene coordinates now. */
  mask?: { key: string; rect: Rect };
}

export interface TextureSpec {
  width: number;
  height: number;
  /** Address the texture vertically as a ring: a document y coordinate wraps modulo its height. */
  ring?: boolean;
}

/**
 * Start compiling a program; `ready` waits for it and checks it, and `done` asks whether that would
 * wait. Started together, programs compile in parallel where the browser can, and a surface compiles
 * only what it draws with.
 */
function beginProgram(gl: WebGL2RenderingContext, fragmentSource: string, vertexSource = vertex) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
  const program = gl.createProgram()!;
  const shaders = (
    [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ] as const
  ).map(([kind, source]) => {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  function ready() {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(
        shaders.map((shader) => gl.getShaderInfoLog(shader)).find(Boolean) ||
          gl.getProgramInfoLog(program) ||
          'Program link failed',
      );
    for (const shader of shaders) gl.deleteShader(shader);
    const cache = new Map<string, WebGLUniformLocation | null>();
    const at = (key: string) => {
      if (!cache.has(key)) cache.set(key, gl.getUniformLocation(program, key));
      return cache.get(key)!;
    };
    return { program, at };
  }
  const done = () => !parallel || gl.isContextLost() || !!gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR);
  return Object.assign(ready, { done });
}
/**
 * The part of `makeOptics` that takes long the first time a browser sees these shaders: its context
 * and programs, started. Held until `done`, it leaves `makeOptics` nothing to wait for; asked for
 * at once, Safari kept the page waiting 212 ms.
 */
export function startOptics(surface: OffscreenCanvas | HTMLCanvasElement, preserveDrawingBuffer = true) {
  const gl = surface.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer,
  }) as WebGL2RenderingContext | null;
  if (!gl) throw Error('WebGL 2 unavailable');
  // Half floats hold linear light without banding; every WebGL 2 browser we know renders to them.
  const halfFloat = !!(gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float'));
  const frostShader = (source: string) =>
    halfFloat ? source : source.replace('#version 300 es', '#version 300 es\n#define ENCODED');
  const programs = [fragment, frostShader(frostSource), frostShader(frostBlur)].map((source) => beginProgram(gl, source));
  return { gl, halfFloat, programs, done: () => programs.every((program) => program.done()) };
}
export function makeOptics(
  surface: OffscreenCanvas | HTMLCanvasElement,
  preserveDrawingBuffer = true,
  { gl, halfFloat, programs }: Omit<ReturnType<typeof startOptics>, 'done'> = startOptics(surface, preserveDrawingBuffer),
) {
  const begin = (fragmentSource: string, vertexSource?: string) => beginProgram(gl, fragmentSource, vertexSource);
  type Pass = ReturnType<ReturnType<typeof begin>>;
  const [lensPass, sourcePass, blurPass] = programs.map((ready) => ready());
  // Only a tab bar draws with these, or a lens with promoted layers under it.
  let compositePass: Pass | undefined, copyPass: Pass | undefined, chunkPass: Pass | undefined;
  // Linked on first use: most lenses never ask for their tone.
  let tonePass: Pass | undefined;
  // Both, compiling ahead of that (see `start` below).
  let layering: ReturnType<typeof begin>[] | undefined, toning: ReturnType<typeof begin> | undefined;
  const toneTarget = {
    texture: null as WebGLTexture | null,
    buffer: null as WebGLFramebuffer | null,
    width: 0,
    height: 0,
  };
  // Pixel buffers the grid is read into, one per measurement in flight; read once a fence says
  // the GPU is done, so measuring never waits for it.
  const tonePacks: WebGLBuffer[] = [];
  const toneSyncs = new Set<WebGLSync>();
  let disposed = false;
  // Texture units: 0 holds the backdrop, 1 a frost buffer or the bar layer, 2 the glyphs.
  gl.useProgram(lensPass.program);
  gl.uniform1i(lensPass.at('backdrop'), 0);
  gl.uniform1i(lensPass.at('frost'), 1);
  gl.uniform1i(lensPass.at('softly'), 2);
  gl.useProgram(sourcePass.program);
  gl.uniform1i(sourcePass.at('backdrop'), 0);
  gl.useProgram(blurPass.program);
  gl.uniform1i(blurPass.at('source'), 1);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
  const textures = new Map<number, WebGLTexture>();
  function drop(id: number) {
    gl.deleteTexture(textures.get(id) ?? null);
    textures.delete(id);
  }
  function configure(texture: WebGLTexture, ring = false) {
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, ring ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
  }
  function create(id: number, ring = false) {
    drop(id);
    const texture = gl.createTexture()!;
    textures.set(id, texture);
    gl.activeTexture(gl.TEXTURE0);
    configure(texture, ring);
    return texture;
  }
  /** Texture `id` holds all of `source`, and is bound. */
  function resident(id: number, source: TexImageSource) {
    thaw();
    const texture = textures.get(id) ?? create(id);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    return texture;
  }
  // Two frosts: the glass's own, and the lighter one of a softened clear layer. Each has two buffers
  // (the blurred cells, and the pass between) with room for the region around the lens. Lenses of
  // different sizes take turns with them, so they grow to the largest: fitted to each in turn, three
  // lenses in motion reallocated them 350 times a second (120 ms of it in Safari).
  const makeFrost = () => {
    const [cells, between] = [0, 1].map(() => {
      const texture = gl.createTexture()!;
      const buffer = gl.createFramebuffer()!;
      return { texture, buffer, width: 0, height: 0 };
    });
    return {
      buffers: [cells, between],
      sigma: NaN,
      kernel: gaussianKernel(1),
      // What the cells hold: which backdrop and blur (`key`), and which cells of the scene's grid are
      // good to read (left, top, right, bottom); the buffer's first cell is `x`, `y`.
      held: undefined as { key: string; good: number[]; x: number; y: number } | undefined,
      // Where the lens was last.
      from: undefined as { id: number; x: number; y: number } | undefined,
    };
  };
  type Frost = ReturnType<typeof makeFrost>;
  const frost = makeFrost(),
    softFrost = makeFrost();
  /** The backdrop's pixels have changed: neither frost can be kept. */
  const thaw = () => (frost.held = softFrost.held = undefined);
  /** Room for `width` by `height` cells in a frost's buffers. */
  function sizeFrost({ buffers }: Frost, width: number, height: number) {
    const [now] = buffers,
      wasteful = now.width * now.height > 8 * width * height;
    if (!wasteful) {
      width = Math.max(width, now.width);
      height = Math.max(height, now.height);
    }
    for (const f of buffers) {
      if (f.width === width && f.height === height) continue;
      gl.activeTexture(gl.TEXTURE1);
      configure(f.texture);
      if (halfFloat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f.buffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.texture, 0);
      f.width = width;
      f.height = height;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // The bar layer for layered surfaces, and the glyph texture.
  const layer = {
    texture: gl.createTexture()!,
    buffer: gl.createFramebuffer()!,
    width: 0,
    height: 0,
  };
  function sizeLayer(width: number, height: number) {
    if (layer.width === width && layer.height === height) return;
    gl.activeTexture(gl.TEXTURE1);
    configure(layer.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, layer.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, layer.texture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    layer.width = width;
    layer.height = height;
  }
  // Chunks of promoted layers, and the backdrop they're composed into.
  // (`upsideDown`: copied from the drawing buffer, whose rows go up.)
  interface Chunk {
    texture: WebGLTexture;
    width: number;
    height: number;
    upsideDown: boolean;
  }
  const chunks = new Map<string, Chunk>();
  function chunkFor(key: string) {
    let chunk = chunks.get(key);
    gl.activeTexture(gl.TEXTURE0);
    if (!chunk) {
      chunk = { texture: gl.createTexture()!, width: 0, height: 0, upsideDown: false };
      chunks.set(key, chunk);
      configure(chunk.texture);
    } else gl.bindTexture(gl.TEXTURE_2D, chunk.texture);
    return chunk;
  }
  const composed = { texture: null as WebGLTexture | null, buffer: gl.createFramebuffer()!, width: 0, height: 0 };
  let gatherPass: Pass | undefined, spreadPass: Pass | undefined, settlePass: Pass | undefined;
  let softening: (() => Pass)[] | undefined;
  // Two pictures a blurred layer goes through; they grow to the largest.
  const soft = [0, 1].map(() => ({ texture: null as WebGLTexture | null, buffer: null as WebGLFramebuffer | null, width: 0, height: 0 }));
  /**
   * A layer's chunks, gathered into cells and blurred across. Returns where the picture lies in the
   * coordinates its chunks were read in, its size and the blur in its own pixels, or undefined when it
   * can't be held.
   */
  function soften(layer: ComposeLayer, scale: number) {
    const sigma = layer.blur! * scale,
      { extent } = layer;
    if (!extent) return;
    const n = Math.max(1, Math.min(16, Math.floor(sigma / 3))),
      cell = n / scale;
    // What averaging over the cells and smoothing between them blurs already.
    const own = Math.sqrt(Math.max(0.05, (sigma / n) ** 2 - (1 - 1 / (n * n)) / 12 - 1 / 6));
    const room = Math.ceil((3 * sigma) / n) + 1;
    // Only what the chunks hold, on the cells of the whole layer.
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity;
    for (const { rect } of layer.chunks) {
      x0 = Math.min(x0, rect.x);
      y0 = Math.min(y0, rect.y);
      x1 = Math.max(x1, rect.x + rect.width);
      y1 = Math.max(y1, rect.y + rect.height);
    }
    const left = Math.floor((x0 - extent.x) / cell) - room,
      top = Math.floor((y0 - extent.y) / cell) - room;
    const width = Math.ceil((x1 - extent.x) / cell) + room - left,
      height = Math.ceil((y1 - extent.y) / cell) + room - top;
    if (!(width > 0 && height > 0) || width > 2048 || height > 2048) return;
    if (!gatherPass || !spreadPass || !settlePass) {
      softening ??= [begin(gatherFragment, chunkVertex), begin(spreadFragment), begin(settleFragment, chunkVertex)];
      [gatherPass, spreadPass, settlePass] = softening.map((ready) => ready());
      for (const pass of [gatherPass, spreadPass, settlePass]) {
        gl.useProgram(pass.program);
        gl.uniform1i(pass.at('chunk'), 0);
      }
    }
    gl.activeTexture(gl.TEXTURE0);
    for (const target of soft)
      if (target.width < width || target.height < height) {
        if (target.texture) gl.deleteTexture(target.texture);
        target.texture = gl.createTexture()!;
        target.buffer ??= gl.createFramebuffer()!;
        target.width = Math.max(width, target.width);
        target.height = Math.max(height, target.height);
        configure(target.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, target.width, target.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target.texture, 0);
      }
    const rect = { x: extent.x + left * cell, y: extent.y + top * cell, width: width * cell, height: height * cell };
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, width, height);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft[0].buffer);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(gatherPass.program);
    gl.uniform1f(gatherPass.at('cell'), n);
    gl.uniform2f(gatherPass.at('regionSize'), rect.width, rect.height);
    gl.uniform3f(gatherPass.at('placeX'), 1, 0, -rect.x);
    gl.uniform3f(gatherPass.at('placeY'), 0, 1, -rect.y);
    for (const chunk of layer.chunks) {
      const held = chunks.get(chunk.key);
      if (!held) continue;
      gl.bindTexture(gl.TEXTURE_2D, held.texture);
      gl.uniform4f(
        gatherPass.at('quad'),
        chunk.rect.x - cell / 2,
        chunk.rect.y - cell / 2,
        chunk.rect.width + cell,
        chunk.rect.height + cell,
      );
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindFramebuffer(gl.FRAMEBUFFER, soft[1].buffer);
    gl.useProgram(spreadPass.program);
    gl.bindTexture(gl.TEXTURE_2D, soft[0].texture);
    gl.uniform1f(spreadPass.at('sigma'), own);
    gl.uniform2i(spreadPass.at('size'), width, height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { rect, width, height, sigma: own, pass: settlePass };
  }
  const glyphTexture = gl.createTexture()!;
  let hasGlyphs = false,
    layerKey = '';
  function setMaterial(at: (key: string) => WebGLUniformLocation | null, m: ResolvedMaterial) {
    gl.uniform4f(at('optics'), m.refraction, m.blur, m.dispersion, m.bevel);
    gl.uniform4fv(at('corners'), m.corners ?? [m.radius, m.radius, m.radius, m.radius]);
    gl.uniform4f(at('shape'), m.radius, m.curvature, m.magnify, m.magnifyY || m.magnify);
    gl.uniform4f(at('tone'), m.lift, m.gain, m.curve, m.saturation);
    gl.uniform4f(at('tinting'), m.tint, ...m.tintRGB);
    gl.uniform4f(at('gleam'), m.specular, m.specularWidth, m.specularPower, m.glint);
    gl.uniform4f(at('light'), (m.lightAngle * Math.PI) / 180, m.sheen, m.sheenDepth, m.adaptive);
    gl.uniform4f(at('lobes'), m.glow, m.glowSpread, m.rimLine, m.rimLineWidth);
    gl.uniform4f(at('shade'), m.innerShadow, m.innerShadowWidth, m.lightWrap, m.ambient);
    gl.uniform4f(at('form'), m.dome, m.smoothing, m.tintShade, m.clarity);
    gl.uniform4f(at('body'), m.elevation, m.shoulder, 0, 0);
  }
  // The Gaussian the blur program holds.
  let kernelSigma = NaN;
  type FrostBuffer = Frost['buffers'][number];
  /** Blur `from` into the cells `box` (x, y, width, height) of `to`. */
  function blur(from: FrostBuffer, to: FrostBuffer, box: number[], x: number, y: number) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.buffer);
    gl.viewport(box[0], box[1], box[2], box[3]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform2f(blurPass.at('axis'), x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const frosts = { drawn: 0, kept: 0 };
  /**
   * Blur the backdrop around the lens by `amount` (CSS px), or keep the last blur when it still covers
   * what the lens reads. The cells belong to the scene, so while the backdrop stays the same the frost does too,
   * wherever the glass moves: a bar over a scrolling page, or a lens being dragged, draws its frost
   * once every few frames, with some to spare in the direction it moves. Returns the frost
   * buffer's lens-space origin and extent.
   */
  function frostPass(into: Frost, amount: number, job: RenderJob, m: RenderJob['material']) {
    const { lens, sheet } = job;
    const { side, cell, sigma } = frostGrid(amount, job.scale);
    const least = Math.min(m.magnify, m.magnifyY || m.magnify);
    const zoom = least < 1 ? ((1 / least - 1) * Math.max(lens.width, lens.height)) / 2 : 0;
    // What the lens reads, and a cell more for its bilinear samples.
    const reach = Math.max(bendReach(m, lens) + zoom, m.ambient ? AMBIENT_REACH + 3 : 0) + cell;
    const reads = [
      Math.floor((lens.x - reach) / cell),
      Math.floor((lens.y - reach) / cell),
      Math.ceil((lens.x + lens.width + reach) / cell),
      Math.ceil((lens.y + lens.height + reach) / cell),
    ];
    const key = [
      job.id,
      job.revision,
      amount,
      m.frostGamma,
      job.scale,
      sheet.x,
      sheet.y,
      sheet.width,
      sheet.height,
    ].join('/');
    const still = into.held?.key === key;
    const covers = (outer: number[], inner: number[]) =>
      outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3];
    const placed = () => ({
      texture: into.buffers[0].texture,
      x: into.held!.x * cell - lens.x,
      y: into.held!.y * cell - lens.y,
      width: into.buffers[0].width * cell,
      height: into.buffers[0].height * cell,
    });
    const from = into.from?.id === job.id ? into.from : undefined;
    into.from = { id: job.id, x: lens.x, y: lens.y };
    if (still && covers(into.held!.good, reads)) {
      frosts.kept++;
      return placed();
    }
    if (sigma !== into.sigma) into.kernel = gaussianKernel((into.sigma = sigma));
    const { kernel } = into;
    // Cells the Gaussian reads past the ones it writes.
    const taps = Math.min(MAX_TAPS, Math.max(1, Math.ceil(sigma * 3))) + 1;
    // Every buffer has room for the cells ahead, so moving doesn't reallocate it.
    const ahead = Math.ceil(FROST_AHEAD / cell);
    const width = Math.ceil((lens.width + 2 * reach) / cell) + 2 + ahead + 2 * taps,
      height = Math.ceil((lens.height + 2 * reach) / cell) + 2 + ahead + 2 * taps;
    if (width > maxTextureSize || height > maxTextureSize) return;
    // The backdrop changes under the glass, so cells ahead would be thrown away: only once it holds
    // still, and only where the backdrop is known to be painted.
    let good = reads;
    if (still && from) {
      const dx = Math.sign(lens.x - from.x) * ahead,
        dy = Math.sign(lens.y - from.y) * ahead;
      const further = [
        reads[0] + Math.min(0, dx),
        reads[1] + Math.min(0, dy),
        reads[2] + Math.max(0, dx),
        reads[3] + Math.max(0, dy),
      ];
      const painted = job.painted ?? sheet;
      if (
        covers(
          [painted.x, painted.y, painted.x + painted.width, painted.y + painted.height],
          [
            (further[0] - taps) * cell,
            (further[1] - taps) * cell,
            (further[2] + taps) * cell,
            (further[3] + taps) * cell,
          ],
        )
      )
        good = further;
    }
    sizeFrost(into, width, height);
    const [cells, between] = into.buffers;
    const x = good[0] - taps,
      y = good[1] - taps,
      w = good[2] - good[0],
      h = good[3] - good[1];
    gl.useProgram(sourcePass.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, cells.buffer);
    gl.viewport(0, 0, w + 2 * taps, h + 2 * taps);
    gl.uniform2f(sourcePass.at('sheetSize'), sheet.width, sheet.height);
    gl.uniform2f(sourcePass.at('first'), x * cell - sheet.x, y * cell - sheet.y);
    gl.uniform1f(sourcePass.at('cell'), cell);
    gl.uniform1i(sourcePass.at('taps'), side);
    gl.uniform1f(sourcePass.at('gamma'), m.frostGamma);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(blurPass.program);
    if (sigma !== kernelSigma) {
      kernelSigma = sigma;
      gl.uniform1f(blurPass.at('centerWeight'), kernel.center);
      gl.uniform1i(blurPass.at('pairs'), kernel.offsets.length);
      gl.uniform1fv(blurPass.at('offsets[0]'), kernel.offsets);
      gl.uniform1fv(blurPass.at('weights[0]'), kernel.weights);
    }
    gl.uniform2f(blurPass.at('texels'), cells.width, cells.height);
    if (!halfFloat) gl.uniform1f(blurPass.at('gamma'), m.frostGamma);
    blur(cells, between, [taps, 0, w, h + 2 * taps], 1, 0);
    blur(between, cells, [taps, taps, w, h], 0, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    into.held = { key, good, x, y };
    frosts.drawn++;
    return placed();
  }
  const renderer = {
    maxTextureSize,
    /**
     * Start compiling what `compose` and `tone` draw with; their first use waits for what's left of
     * it. Whether it's done.
     */
    start() {
      layering ??= [begin(backdropCopy), begin(chunkFragment, chunkVertex)];
      toning ??= begin(toneSource);
      return [...layering, toning].every((program) => program.done());
    },
    /** Frosts drawn, and frames that kept the last one, for tests and benchmarks. */
    frosts,
    lost: () => gl.isContextLost(),
    /** Allocate a resident texture that `upload` fills in parts. */
    allocate(id: number, spec: TextureSpec) {
      create(id, spec.ring);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, spec.width, spec.height);
    },
    upload(id: number, x: number, y: number, source: TexImageSource) {
      const texture = textures.get(id);
      if (!texture) return false;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, source);
      thaw();
      return true;
    },
    /** Store (or replace) a promoted layer's chunk. */
    chunk(key: string, source: TexImageSource) {
      Object.assign(chunkFor(key), { width: 0, height: 0, upsideDown: false });
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    /**
     * Keep the glass just drawn `top` pixels down the surface as a chunk, for glass that lies on it:
     * a copy inside the GPU, where reading it through a 2D canvas and uploading that waits for it.
     */
    capture(key: string, width: number, height: number, top: number) {
      const chunk = chunkFor(key),
        y = surface.height - top - height;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (chunk.width === width && chunk.height === height)
        gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, y, width, height);
      else gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, y, width, height, 0);
      Object.assign(chunk, { width, height, upsideDown: true });
    },
    /** Hold a sheet for `draw` to start from (`RenderJob.laid`'s `base`). */
    hold: (id: number, source: TexImageSource) => void resident(id, source),
    hasChunk: (key: string) => chunks.has(key),
    dropChunk(key: string) {
      gl.deleteTexture(chunks.get(key)?.texture ?? null);
      chunks.delete(key);
    },
    /**
     * Draw the backdrop for `region` (scene coordinates) into texture `id` at `scale`: the resident
     * sheet `base` copied, then each promoted layer's chunks at their transform, clipped to the
     * layer's clip, in order. `draw` then samples texture `id`. Returns the sheet that texture stands
     * for, of which `region` is painted (lenses of different sizes take turns with it, so it grows to
     * the largest), or undefined when the region is too large to hold.
     */
    compose(
      id: number,
      region: Rect,
      scale: number,
      base: { id: number; sheet: Rect },
      layers: ComposeLayer[],
      /** A chunk that shows through the base, where that has nothing. */
      beneath?: { key: string; rect: Rect },
    ) {
      const width = Math.max(1, Math.round(region.width * scale)),
        height = Math.max(1, Math.round(region.height * scale));
      const source = textures.get(base.id);
      if (!source || width > maxTextureSize || height > maxTextureSize) return undefined;
      const wasteful = composed.width * composed.height > 8 * width * height;
      if (!composed.texture || composed.width < width || composed.height < height || wasteful) {
        const room = { width: Math.max(width, wasteful ? 0 : composed.width), height: Math.max(height, wasteful ? 0 : composed.height) };
        if (composed.texture) gl.deleteTexture(composed.texture);
        const texture = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0);
        configure(texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, room.width, room.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, composed.buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        Object.assign(composed, { texture, ...room });
      }
      if (textures.get(id) !== composed.texture) textures.set(id, composed.texture!);
      if (!copyPass || !chunkPass) {
        layering ??= [begin(backdropCopy), begin(chunkFragment, chunkVertex)];
        [copyPass, chunkPass] = layering.map((ready) => ready());
        gl.useProgram(copyPass.program);
        gl.uniform1i(copyPass.at('backdrop'), 0);
        gl.useProgram(chunkPass.program);
        gl.uniform1i(chunkPass.at('chunk'), 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, composed.buffer);
      gl.viewport(0, 0, width, height);
      const ground = beneath && chunks.get(beneath.key);
      if (ground) {
        const { x, y, width: w, height: h } = beneath.rect;
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(chunkPass.program);
        gl.uniform2f(chunkPass.at('regionSize'), region.width, region.height);
        gl.uniform3f(chunkPass.at('placeX'), 1, 0, -region.x);
        gl.uniform3f(chunkPass.at('placeY'), 0, 1, -region.y);
        gl.uniform1f(chunkPass.at('alpha'), 1);
        gl.uniform1i(chunkPass.at('masked'), 0);
        gl.uniform1i(chunkPass.at('mask'), 0);
        gl.uniform4f(chunkPass.at('quad'), x, ground.upsideDown ? y + h : y, w, ground.upsideDown ? -h : h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, ground.texture);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      gl.useProgram(copyPass.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, source);
      gl.uniform2f(copyPass.at('sheetSize'), base.sheet.width, base.sheet.height);
      gl.uniform2f(copyPass.at('origin'), region.x - base.sheet.x, region.y - base.sheet.y);
      gl.uniform1f(copyPass.at('scale'), width / region.width);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(chunkPass.program);
      gl.uniform2f(chunkPass.at('regionSize'), region.width, region.height);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.enable(gl.SCISSOR_TEST);
      const sx = width / region.width,
        sy = height / region.height;
      for (const layer of layers) {
        const c = layer.clip;
        const x0 = Math.max(0, Math.floor((c.x - region.x) * sx)),
          y0 = Math.max(0, Math.floor((c.y - region.y) * sy)),
          x1 = Math.min(width, Math.ceil((c.x + c.width - region.x) * sx)),
          y1 = Math.min(height, Math.ceil((c.y + c.height - region.y) * sy));
        if (x1 <= x0 || y1 <= y0) continue;
        const [a, b, cc, d, e, f] = layer.matrix;
        const mask = layer.mask && chunks.get(layer.mask.key);
        const under = (pass: Pass) => {
          gl.uniform1i(pass.at('masked'), mask ? 1 : 0);
          // (A sampler has to name a texture that is there, used or not.)
          gl.uniform1i(pass.at('mask'), mask ? 1 : 0);
          if (!mask) return;
          const { rect } = layer.mask!;
          gl.uniform4f(
            pass.at('maskAt'),
            (rect.x - region.x) / rect.width,
            (rect.y - region.y) / rect.height,
            1 / (sx * rect.width),
            1 / (sy * rect.height),
          );
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, mask.texture);
          gl.activeTexture(gl.TEXTURE0);
        };
        // (A blur of a third of a pixel can't be seen.)
        const blurred = (layer.blur ?? 0) * scale > 0.33 && soften(layer, scale);
        if (blurred) {
          const { pass, rect } = blurred;
          gl.bindFramebuffer(gl.FRAMEBUFFER, composed.buffer);
          gl.viewport(0, 0, width, height);
          gl.enable(gl.BLEND);
          gl.enable(gl.SCISSOR_TEST);
          gl.scissor(x0, y0, x1 - x0, y1 - y0);
          gl.useProgram(pass.program);
          gl.bindTexture(gl.TEXTURE_2D, soft[1].texture);
          gl.uniform2f(pass.at('regionSize'), region.width, region.height);
          gl.uniform3f(pass.at('placeX'), a, cc, e - region.x);
          gl.uniform3f(pass.at('placeY'), b, d, f - region.y);
          gl.uniform4f(pass.at('quad'), rect.x, rect.y, rect.width, rect.height);
          gl.uniform1f(pass.at('alpha'), layer.alpha);
          gl.uniform1f(pass.at('sigma'), blurred.sigma);
          gl.uniform2f(pass.at('size'), blurred.width, blurred.height);
          under(pass);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          gl.useProgram(chunkPass.program);
          continue;
        }
        gl.scissor(x0, y0, x1 - x0, y1 - y0);
        gl.uniform3f(chunkPass.at('placeX'), a, cc, e - region.x);
        gl.uniform3f(chunkPass.at('placeY'), b, d, f - region.y);
        gl.uniform1f(chunkPass.at('alpha'), layer.alpha);
        under(chunkPass);
        for (const chunk of layer.chunks) {
          const held = chunks.get(chunk.key);
          if (!held) continue;
          const { x, y, width, height } = chunk.rect;
          gl.bindTexture(gl.TEXTURE_2D, held.texture);
          if (held.upsideDown) gl.uniform4f(chunkPass.at('quad'), x, y + height, width, -height);
          else gl.uniform4f(chunkPass.at('quad'), x, y, width, height);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { x: region.x, y: region.y, width: composed.width / sx, height: composed.height / sy };
    },
    /**
     * Measure the backdrop under the lens (inside its clip): how light it is, how busy, and how much
     * of it is bright or dark, from texture `job.id`; `done` receives it a frame or two later, or undefined when nothing there is
     * painted. A small grid (about 64 cells of 16 samples) is drawn and copied into a pixel buffer
     * behind a fence, and read when the fence has passed: a synchronous `readPixels` waited for the
     * GPU to finish the frame, 1.5 ms on average and up to 6 ms on the page thread in Safari.
     */
    tone(job: Pick<RenderJob, 'id' | 'sheet' | 'lens' | 'clip'>, done: (reading: BackdropReading | undefined) => void) {
      const texture = textures.get(job.id);
      if (!texture || gl.isContextLost()) return done(undefined);
      const { lens, clip, sheet } = job;
      const x0 = Math.max(lens.x, clip.x),
        y0 = Math.max(lens.y, clip.y),
        x1 = Math.min(lens.x + lens.width, clip.x + clip.width),
        y1 = Math.min(lens.y + lens.height, clip.y + clip.height);
      if (x1 <= x0 || y1 <= y0) return done(undefined);
      const aspect = Math.sqrt((x1 - x0) / (y1 - y0));
      const columns = Math.max(1, Math.min(32, Math.round(8 * aspect))),
        rows = Math.max(1, Math.min(32, Math.round(8 / aspect)));
      tonePass ??= (toning ??= begin(toneSource))();
      if (!toneTarget.buffer) {
        // Room for any grid: lenses of different shapes take turns with it.
        toneTarget.texture = gl.createTexture()!;
        toneTarget.buffer = gl.createFramebuffer()!;
        gl.activeTexture(gl.TEXTURE0);
        configure(toneTarget.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, toneTarget.buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, toneTarget.texture, 0);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, toneTarget.buffer);
      gl.viewport(0, 0, columns, rows);
      gl.useProgram(tonePass.program);
      gl.uniform1i(tonePass.at('backdrop'), 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform2f(tonePass.at('sheetSize'), sheet.width, sheet.height);
      gl.uniform2f(tonePass.at('origin'), x0 - sheet.x, y0 - sheet.y);
      gl.uniform2f(tonePass.at('areaSize'), x1 - x0, y1 - y0);
      gl.uniform2f(tonePass.at('grid'), columns, rows);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const cells = new Uint8Array(columns * rows * 4);
      // Room for the largest grid, 32 x 32. (Asking a buffer for its size waits for the GPU: about
      // 1 ms each time in Safari.) A reused buffer gets new storage, or Chrome logs a performance
      // warning each time, though the last measurement was read; it costs nothing measurable.
      const pack = tonePacks.pop() ?? gl.createBuffer()!;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, 4096, gl.STREAM_READ);
      gl.readPixels(0, 0, columns, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        tonePacks.push(pack);
        return done(undefined);
      }
      toneSyncs.add(sync);
      let waited = 0;
      // A fence's state changes only between tasks, so it is polled from timers. Nothing here may
      // throw: in a worker, an uncaught error would take the renderer down with it.
      const check = () => {
        if (disposed || gl.isContextLost()) return done(undefined);
        try {
          if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED && waited++ < 50) {
            setTimeout(check, 4);
            return;
          }
          toneSyncs.delete(sync);
          gl.deleteSync(sync);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, cells);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          tonePacks.push(pack);
        } catch {
          return done(undefined);
        }
        let luminance = 0,
          detail = 0,
          bright = 0,
          dark = 0,
          cover = 0;
        for (let i = 0; i < cells.length; i += 4) {
          const root = cells[i] / 255,
            weight = cells[i + 1] / 255;
          luminance += root * root * weight;
          detail += (cells[i + 2] / 255) * weight;
          bright += ((cells[i + 3] >> 4) / 15) * weight;
          dark += ((cells[i + 3] & 15) / 15) * weight;
          cover += weight;
        }
        if (!cover) return done(undefined);
        done({ luminance: luminance / cover, detail: detail / cover, bright: bright / cover, dark: dark / cover });
      };
      setTimeout(check, 0);
    },
    /** Replace the glyph texture used by layered surfaces. */
    glyphs(source: TexImageSource) {
      gl.activeTexture(gl.TEXTURE2);
      configure(glyphTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      hasGlyphs = true;
    },
    /**
     * `source` replaces the whole texture; omit it to sample the resident one. The surface takes the
     * lens's size, unless `top` is given: then the lens is drawn that many pixels down a surface the
     * caller has sized, beside others (not for layered surfaces). Returns the job as drawn, for `tone`:
     * with something laid over its sheet (`job.laid`), it samples the two composed.
     */
    draw(given: RenderJob, source?: TexImageSource, top?: number): RenderJob {
      if (gl.isContextLost()) throw Error('WebGL context lost');
      let job = given;
      if (given.laid) {
        const { need, layers, base = given } = given.laid,
          { sheet } = base,
          { scale } = given;
        if (source) resident(given.id, source);
        // Aligned to the sheet's pixels, so the copy is exact.
        const x = sheet.x + Math.floor((need.x - sheet.x) * scale) / scale,
          y = sheet.y + Math.floor((need.y - sheet.y) * scale) / scale,
          width = Math.ceil((need.x + need.width - x) * scale) / scale,
          height = Math.ceil((need.y + need.height - y) * scale) / scale;
        const region = { x, y, width, height };
        const composed = renderer.compose(LAID, region, scale, base, layers);
        thaw();
        source = undefined;
        job = { ...given, laid: undefined, ...(composed && { id: LAID, sheet: composed, painted: region }) };
      }
      const { lens, sheet, material: m, clip } = job;
      const outputScale = job.outputScale ?? job.scale;
      const width = job.pixels?.width ?? Math.max(1, Math.round(lens.width * outputScale)),
        height = job.pixels?.height ?? Math.max(1, Math.round(lens.height * outputScale));
      if (top === undefined) {
        if (surface.width !== width) surface.width = width;
        if (surface.height !== height) surface.height = height;
      }
      const corner = top === undefined ? 0 : surface.height - top - height;
      let texture = textures.get(job.id);
      gl.activeTexture(gl.TEXTURE0);
      if (source || !texture) {
        if (!source) throw Error('Missing backdrop texture');
        texture = resident(job.id, source);
      } else gl.bindTexture(gl.TEXTURE_2D, texture);
      const layers = job.layers;
      // A layered surface keeps its bar layer while only the pill, glyphs, or lens change, as
      // during a tab drag: the frost and bar passes then rerun only when their inputs do.
      const key = layers ? JSON.stringify([job.revision, lens, clip, sheet, width, height, layers.inset, m]) : '';
      const reuse = !!layers && key === layerKey && layer.width === width && layer.height === height;
      if (!reuse) barPass();
      layerKey = key;
      if (!layers) return job;
      composite();
      return job;
      function barPass() {
        const frosted = !m.inspection && m.blur >= 0.3 ? frostPass(frost, m.blur, job, m) : undefined;
        const soft =
          frosted && m.clarity > 0 && m.clarityBlur >= 0.3 ? frostPass(softFrost, m.clarityBlur, job, m) : undefined;
        if (layers) sizeLayer(width, height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, layers ? layer.buffer : null);
        gl.viewport(0, corner, width, height);
        gl.useProgram(lensPass.program);
        const at = lensPass.at;
        gl.uniform2f(at('outputCorner'), 0, corner);
        // Unit 1 may still hold the bar layer from the last composite. Sampling it while
        // rendering into it is a feedback loop that WebGL rejects, so bind the frost or nothing.
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, frosted?.texture ?? null);
        if (frosted) {
          gl.uniform2f(at('frostOrigin'), frosted.x, frosted.y);
          gl.uniform2f(at('frostSpan'), frosted.width, frosted.height);
        }
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, soft?.texture ?? null);
        gl.uniform1f(at('softened'), soft ? 1 : 0);
        if (soft) {
          gl.uniform2f(at('softOrigin'), soft.x, soft.y);
          gl.uniform2f(at('softSpan'), soft.width, soft.height);
        }
        gl.uniform2f(at('edging'), m.outline, m.outlineEven);
        gl.uniform1f(at('frostOn'), frosted ? 1 : 0);
        gl.uniform1f(at('frostDecode'), halfFloat ? 1 / m.frostGamma : 1);
        gl.uniform2f(at('outputPixels'), width, height);
        gl.uniform2f(at('lensSize'), lens.width, lens.height);
        gl.uniform2f(at('sheetSize'), sheet.width, sheet.height);
        gl.uniform2f(at('origin'), lens.x - sheet.x, lens.y - sheet.y);
        gl.uniform4f(
          at('clipBox'),
          clip.x - lens.x,
          clip.y - lens.y,
          clip.x + clip.width - lens.x,
          clip.y + clip.height - lens.y,
        );
        setMaterial(at, m);
        gl.uniform1f(at('inspection'), Number(m.inspection));
        const inset = layers?.inset ?? [0, 0, 0, 0];
        gl.uniform4f(at('shapeInset'), inset[0], inset[1], inset[2], inset[3]);
        if (layers) gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      function composite() {
        if (!layers) return;
        if (!compositePass) {
          compositePass = begin(compositeShader)();
          gl.useProgram(compositePass.program);
          gl.uniform1i(compositePass.at('backdrop'), 0);
          gl.uniform1i(compositePass.at('layer'), 1);
          gl.uniform1i(compositePass.at('glyphs'), 2);
        }
        // Composite the layer, pill, glyphs, and lens to the canvas.
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width, height);
        gl.useProgram(compositePass.program);
        const c = compositePass.at;
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, layer.texture);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, glyphTexture);
        gl.uniform2f(c('outputPixels'), width, height);
        gl.uniform2f(c('canvasSize'), lens.width, lens.height);
        gl.uniform2f(c('sheetSize'), sheet.width, sheet.height);
        gl.uniform2f(c('origin'), lens.x - sheet.x, lens.y - sheet.y);
        // Layer coordinates are element-local; the canvas starts `inset` above and left of it.
        const ox = layers.inset[3],
          oy = layers.inset[0];
        const g = layers.glyphRect;
        gl.uniform1f(c('glyphOn'), hasGlyphs && g ? 1 : 0);
        if (g) gl.uniform4f(c('glyphRect'), g.x + ox, g.y + oy, g.width, g.height);
        gl.uniform3f(c('outlineInk'), ...(layers.outlineInk ?? [0.05, 0.05, 0.05]));
        gl.uniform3f(c('filledInk'), ...(layers.filledInk ?? [0.02, 0.02, 0.02]));
        const pill = layers.pill;
        gl.uniform4f(
          c('pill'),
          pill ? pill.x + ox + pill.width / 2 : 0,
          pill ? pill.y + oy + pill.height / 2 : 0,
          pill ? pill.width / 2 : 0,
          pill ? pill.height / 2 : 0,
        );
        gl.uniform4f(c('pillColor'), ...(pill?.color ?? [0, 0, 0, 0]));
        gl.uniform1f(c('pillRadius'), pill ? Math.min(pill.radius, pill.width / 2, pill.height / 2) : 0);
        const l = layers.lens;
        gl.uniform1f(c('lensPresence'), l && l.width > 0 && l.height > 0 ? l.presence : 0);
        if (l) {
          gl.uniform4f(c('lensBox'), l.x + ox + l.width / 2, l.y + oy + l.height / 2, l.width / 2, l.height / 2);
          gl.uniform3f(c('lensShadow'), ...(l.shadow ?? [0, 1, 0]));
          setMaterial(c, l.material);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    },
    drop,
    dispose() {
      for (const id of [...textures.keys()]) drop(id);
      for (const f of [...frost.buffers, ...softFrost.buffers]) {
        gl.deleteFramebuffer(f.buffer);
        gl.deleteTexture(f.texture);
      }
      gl.deleteFramebuffer(layer.buffer);
      gl.deleteTexture(layer.texture);
      gl.deleteTexture(glyphTexture);
      for (const { texture } of chunks.values()) gl.deleteTexture(texture);
      chunks.clear();
      gl.deleteFramebuffer(composed.buffer);
      gl.deleteFramebuffer(toneTarget.buffer);
      gl.deleteTexture(toneTarget.texture);
      disposed = true;
      for (const sync of toneSyncs) gl.deleteSync(sync);
      for (const pack of tonePacks) gl.deleteBuffer(pack);
      for (const pass of [lensPass, sourcePass, blurPass, compositePass, copyPass, chunkPass, tonePass])
        if (pass) gl.deleteProgram(pass.program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
  return renderer;
}
export type Optics = ReturnType<typeof makeOptics>;
