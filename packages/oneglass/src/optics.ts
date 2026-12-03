import type { Rect, RenderJob } from './types';
import type { ResolvedMaterial } from './material';

const vertex = `#version 300 es
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

// Material uniforms shared by every program that shades glass.
const MATERIAL = `
uniform vec4 optics;   // refraction, blur, dispersion, bevel
uniform vec4 shape;    // radius, curvature, magnify x, magnify y
uniform vec4 tone;     // lift, gain, curve, saturation
uniform vec4 tinting;  // tint, rgb
uniform vec4 gleam;    // specular, width, power, glint
uniform vec4 light;    // angle (radians), sheen, sheen depth, adaptive
uniform vec4 lobes;    // glow, glow spread, rim line, rim line width
uniform vec4 shade;    // inner shadow, inner shadow width, light wrap
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
// Signed distance to a rounded box centered at the origin, with its outward normal.
float roundedBox(vec2 local, vec2 halfSize, float r, out vec2 n) {
  vec2 q = abs(local) - halfSize + r;
  n = (q.x > 0.0 && q.y > 0.0) ? normalize(q) : (q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  n *= sign(local + 1e-4);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// x runs from 0 inside the bevel to 1 at the edge; the bend falls off as x^curvature
// (Rida fits 2.5 for Apple's bar and 8 for the lifted lens, which hugs the rim).
float bevelShare(float depth, vec2 halfSize, float r) {
  float shortHalf = min(halfSize.x, halfSize.y);
  float bevel = optics.w > 0.0 ? optics.w : (r > 0.5 ? r : min(shortHalf, 16.0));
  bevel = clamp(bevel, 1.0, shortHalf);
  return clamp(1.0 - depth / bevel, 0.0, 1.0);
}
// Tone (after Rida): remap luminance, keep chroma, then saturate; then tint.
vec3 applyTone(vec3 rgb) {
  float L = dot(rgb, LUMA);
  vec3 toned = rgb + tone.x + L * (tone.y - tone.z * L) - L;
  float L2 = dot(toned, LUMA);
  rgb = clamp(vec3(L2) + (toned - L2) * tone.w, 0.0, 1.0);
  return mix(rgb, tinting.yzw, tinting.x);
}
vec3 applyFinish(vec3 rgb, vec2 n, float depth, float x, vec2 local, vec2 halfSize) {
  vec2 toward = vec2(sin(light.x), -cos(light.x));
  float facing = dot(n, toward);
  // Bevel gleam: the surface normal tilts to the horizon across the rolled edge.
  float tilt = (1.0 - clamp(depth / max(gleam.y, 0.05), 0.0, 1.0)) * 1.5707963;
  // Light wrap carries a corner's full light onto the sides beside it (iOS's rim lights the whole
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
uniform vec4 clipBox;
uniform float inspection, frostOn;
uniform vec4 shapeInset; // canvas beyond the glass shape: top, right, bottom, left
${MATERIAL}
out vec4 color;
vec4 sampleAt(vec2 p) { return texture(backdrop, (origin + p) / sheetSize); }
// The frost texture holds the Gaussian-blurred backdrop around the lens.
vec4 frosted(vec2 p) {
  if (frostOn < 0.5) return sampleAt(p);
  return texture(frost, (p - frostOrigin) / frostSpan);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, outputPixels.y - gl_FragCoord.y) / outputPixels * lensSize;
  if (any(lessThan(p, clipBox.xy)) || any(greaterThan(p, clipBox.zw))) { color = vec4(0.0); return; }
  vec2 halfSize = (lensSize - vec2(shapeInset.y + shapeInset.w, shapeInset.x + shapeInset.z)) * 0.5;
  vec2 shapeCenter = vec2(shapeInset.w, shapeInset.x) + halfSize;
  float r = min(shape.x, min(halfSize.x, halfSize.y));
  vec2 local = p - shapeCenter, n;
  float sd = roundedBox(local, halfSize, r, n);
  float aa = max(fwidth(sd), 0.001);
  float coverage = clamp(0.5 - sd / aa, 0.0, 1.0);
  if (coverage <= 0.0) { color = vec4(0.0); return; }
  if (inspection > 0.5) { color = sampleAt(p); color.a *= coverage; return; }
  float depth = max(-sd, 0.0);
  float x = bevelShare(depth, halfSize, r);
  float profile = pow(x, shape.y);
  vec2 center = shapeCenter + local / shape.zw + n * (optics.x * profile);
  vec4 base = frosted(center);
  vec3 rgb = base.rgb;
  float spread = optics.z * profile;
  if (abs(spread) > 0.02) {
    rgb.r = frosted(center + n * spread).r;
    rgb.b = frosted(center - n * spread).b;
  }
  rgb = applyFinish(applyTone(rgb), n, depth, x, local, halfSize);
  color = vec4(rgb, coverage * max(base.a, tinting.x));
}`;

/*
 * Layered composite, after Rida's tab bar: the glass bar is rendered into a layer first, and a
 * selected-tab pill and two-channel glyphs (outline in red, filled in green) are drawn over it.
 * Inside the lens everything is re-evaluated at refracted coordinates, so the lens magnifies
 * the rendered bar, pill, and glyphs rather than the page, and shows the filled glyphs. The
 * material uniforms here describe the lens.
 */
const composite = `#version 300 es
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
  return clamp(0.5 - roundedBox(q - pill.xy, pill.zw, pillRadius, n) / px, 0.0, 1.0);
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
    float ld = roundedBox(lp, lensBox.zw, r, n);
    lensCover = clamp(0.5 - ld / px, 0.0, 1.0) * lensPresence;
    if (lensShadow.x > 0.0) {
      vec2 sn;
      float sd = roundedBox(lp - vec2(0.0, lensShadow.z), lensBox.zw, r, sn);
      dropShade = lensShadow.x * lensPresence * (1.0 - gaussianEdge(sd / max(lensShadow.y, 0.5))) * (1.0 - lensCover);
    }
    if (lensCover > 0.0) {
      float depth = max(-ld, 0.0);
      float x = bevelShare(depth, lensBox.zw, r);
      float profile = pow(x, shape.y);
      vec2 q = lensBox.xy + lp / shape.zw + n * (optics.x * profile);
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
 * Frost, after Rida's frost passes: resample the backdrop around the lens into a coarser grid
 * with 2 x 2 supersampling, then apply a separable Gaussian horizontally and vertically.
 * Averaging happens in linear light (pow gamma) so bright detail blooms instead of graying;
 * each pass stores gamma-encoded values to keep 8-bit storage free of banding.
 */
const frostSource = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform vec2 sheetSize, origin, frostOrigin;
uniform float frostScale, gamma;
out vec4 color;
void main() {
  vec2 cell = vec2(1.0 / frostScale);
  vec2 corner = frostOrigin + (gl_FragCoord.xy - 0.5) * cell;
  vec4 sum = vec4(0.0);
  for (int j = 0; j < 2; j++)
    for (int i = 0; i < 2; i++) {
      vec2 p = corner + (vec2(float(i), float(j)) + 0.5) * 0.5 * cell;
      vec4 c = texture(backdrop, (origin + p) / sheetSize);
      sum += vec4(pow(c.rgb, vec3(gamma)), c.a);
    }
  sum *= 0.25;
  color = vec4(pow(sum.rgb, vec3(1.0 / gamma)), sum.a);
}`;
const frostBlur = `#version 300 es
precision highp float;
uniform sampler2D source;
uniform vec2 texels, axis;
uniform float centerWeight, gamma;
uniform int pairs;
uniform float offsets[16];
uniform float weights[16];
out vec4 color;
vec3 decode(vec3 c) { return pow(c, vec3(gamma)); }
void main() {
  vec2 uv = gl_FragCoord.xy / texels;
  vec2 stepUv = axis / texels;
  vec4 c = texture(source, uv);
  vec3 sum = decode(c.rgb) * centerWeight;
  float alpha = c.a * centerWeight;
  for (int i = 0; i < pairs; i++) {
    vec2 d = stepUv * offsets[i];
    vec4 a = texture(source, uv + d), b = texture(source, uv - d);
    sum += (decode(a.rgb) + decode(b.rgb)) * weights[i];
    alpha += (a.a + b.a) * weights[i];
  }
  color = vec4(pow(max(sum, vec3(0.0)), vec3(1.0 / gamma)), alpha);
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
const chunkFragment = `#version 300 es
precision highp float;
uniform sampler2D chunk;
uniform float alpha;
in vec2 uv;
out vec4 color;
void main() {
  vec4 c = texture(chunk, uv);
  color = vec4(c.rgb * c.a, c.a) * alpha;
}`;
/**
 * The backdrop's tone (see `tone`): one pixel per cell of a grid over the area, holding the mean
 * relative luminance (linear light, Rec. 709 weights) of 4 × 4 samples in the cell as its square
 * root (finer steps in the darks), and in green how much of the cell was painted at all.
 */
const toneSource = `#version 300 es
precision highp float;
uniform sampler2D backdrop;
uniform vec2 sheetSize, origin, areaSize, grid;
out vec4 color;
void main() {
  vec2 cell = areaSize / grid;
  vec2 corner = (gl_FragCoord.xy - 0.5) * cell;
  float sum = 0.0, cover = 0.0;
  for (int j = 0; j < 4; j++)
    for (int i = 0; i < 4; i++) {
      vec4 c = texture(backdrop, (origin + corner + (vec2(float(i), float(j)) + 0.5) * 0.25 * cell) / sheetSize);
      sum += dot(pow(c.rgb, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)) * c.a;
      cover += c.a;
    }
  color = vec4(sqrt(cover > 0.0 ? sum / cover : 0.0), cover / 16.0, 0.0, 1.0);
}`;
const MAX_TAPS = 32;

/**
 * Normalized one-sided Gaussian weights, with neighboring taps merged into single bilinear
 * fetches at their weighted center so `n` taps cost about `n / 2` texture reads.
 */
export function gaussianKernel(sigma: number) {
  const taps = Math.min(MAX_TAPS, Math.max(1, Math.ceil(sigma * 3)));
  const raw = Array.from({ length: taps + 1 }, (_, k) =>
    k === 0 ? 1 : Math.exp((-0.5 * k * k) / (sigma * sigma)),
  );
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

/** A promoted layer for `compose`: its chunks, where they were read, and how it has moved since. */
export interface ComposeLayer {
  /** Maps scene coordinates when the chunks were read to scene coordinates now: a, b, c, d, e, f. */
  matrix: readonly number[];
  /** Where the layer may show, in scene coordinates now (its ancestors' overflow clip). */
  clip: Rect;
  alpha: number;
  chunks: { key: string; rect: Rect }[];
}

export interface TextureSpec {
  width: number;
  height: number;
  /** Address the texture vertically as a ring: a document y coordinate wraps modulo its height. */
  ring?: boolean;
}

export function makeOptics(surface: OffscreenCanvas | HTMLCanvasElement, preserveDrawingBuffer = true) {
  const context = surface.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'low-power',
    preserveDrawingBuffer,
  }) as WebGL2RenderingContext | null;
  if (!context) throw Error('WebGL 2 unavailable');
  const gl = context;
  function link(fragmentSource: string, vertexSource = vertex) {
    const program = gl.createProgram()!;
    for (const [kind, source] of [
      [gl.VERTEX_SHADER, vertexSource],
      [gl.FRAGMENT_SHADER, fragmentSource],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(shader) ?? 'Shader compile failed');
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error(gl.getProgramInfoLog(program) ?? 'Program link failed');
    const cache = new Map<string, WebGLUniformLocation | null>();
    const at = (key: string) => {
      if (!cache.has(key)) cache.set(key, gl.getUniformLocation(program, key));
      return cache.get(key)!;
    };
    return { program, at };
  }
  const lensPass = link(fragment),
    sourcePass = link(frostSource),
    blurPass = link(frostBlur),
    compositePass = link(composite),
    copyPass = link(backdropCopy),
    chunkPass = link(chunkFragment, chunkVertex);
  // Linked on first use: most lenses never ask for their tone.
  let tonePass: ReturnType<typeof link> | undefined;
  const toneTarget = { texture: null as WebGLTexture | null, buffer: null as WebGLFramebuffer | null, width: 0, height: 0 };
  // Pixel buffers the grid is read into, one per measurement in flight; read once a fence says
  // the GPU is done, so measuring never waits for it.
  const tonePacks: WebGLBuffer[] = [];
  const toneSyncs = new Set<WebGLSync>();
  let disposed = false;
  // Texture units: 0 holds the backdrop, 1 a frost buffer or the bar layer, 2 the glyphs.
  gl.useProgram(lensPass.program);
  gl.uniform1i(lensPass.at('backdrop'), 0);
  gl.uniform1i(lensPass.at('frost'), 1);
  gl.useProgram(compositePass.program);
  gl.uniform1i(compositePass.at('backdrop'), 0);
  gl.uniform1i(compositePass.at('layer'), 1);
  gl.uniform1i(compositePass.at('glyphs'), 2);
  gl.useProgram(sourcePass.program);
  gl.uniform1i(sourcePass.at('backdrop'), 0);
  gl.useProgram(blurPass.program);
  gl.uniform1i(blurPass.at('source'), 1);
  gl.useProgram(copyPass.program);
  gl.uniform1i(copyPass.at('backdrop'), 0);
  gl.useProgram(chunkPass.program);
  gl.uniform1i(chunkPass.at('chunk'), 0);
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
    for (const key of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, key, gl.LINEAR);
  }
  function create(id: number, ring = false) {
    drop(id);
    const texture = gl.createTexture()!;
    textures.set(id, texture);
    gl.activeTexture(gl.TEXTURE0);
    configure(texture, ring);
    return texture;
  }
  // Two ping-pong frost buffers, resized to the region around the lens.
  const frost = [0, 1].map(() => {
    const texture = gl.createTexture()!;
    const buffer = gl.createFramebuffer()!;
    return { texture, buffer, width: 0, height: 0 };
  });
  function sizeFrost(width: number, height: number) {
    for (const f of frost) {
      if (f.width === width && f.height === height) continue;
      gl.activeTexture(gl.TEXTURE1);
      configure(f.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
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
  const chunks = new Map<string, WebGLTexture>();
  const composed = { texture: null as WebGLTexture | null, buffer: gl.createFramebuffer()!, width: 0, height: 0 };
  const glyphTexture = gl.createTexture()!;
  let hasGlyphs = false,
    layerKey = '';
  function setMaterial(at: (key: string) => WebGLUniformLocation | null, m: ResolvedMaterial) {
    gl.uniform4f(at('optics'), m.refraction, m.blur, m.dispersion, m.bevel);
    gl.uniform4f(at('shape'), m.radius, m.curvature, m.magnify, m.magnifyY || m.magnify);
    gl.uniform4f(at('tone'), m.lift, m.gain, m.curve, m.saturation);
    gl.uniform4f(at('tinting'), m.tint, ...m.tintRGB);
    gl.uniform4f(at('gleam'), m.specular, m.specularWidth, m.specularPower, m.glint);
    gl.uniform4f(at('light'), (m.lightAngle * Math.PI) / 180, m.sheen, m.sheenDepth, m.adaptive);
    gl.uniform4f(at('lobes'), m.glow, m.glowSpread, m.rimLine, m.rimLineWidth);
    gl.uniform4f(at('shade'), m.innerShadow, m.innerShadowWidth, m.lightWrap, 0);
  }
  let kernelSigma = NaN,
    kernel = gaussianKernel(1);
  function blur(from: (typeof frost)[number], to: (typeof frost)[number], x: number, y: number) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.buffer);
    gl.viewport(0, 0, to.width, to.height);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, from.texture);
    gl.uniform2f(blurPass.at('axis'), x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /**
   * Blur the backdrop around the lens. Returns the frost grid's lens-space origin and extent.
   * The grid is coarser than the backdrop when the blur is wide: the Gaussian hides the
   * difference, and the passes stay within the tap limit.
   */
  function frostPass(job: RenderJob, m: RenderJob['material']) {
    const sigma = m.blur;
    const least = Math.min(m.magnify, m.magnifyY || m.magnify);
    const zoom = least < 1 ? ((1 / least - 1) * Math.max(job.lens.width, job.lens.height)) / 2 : 0;
    const pad = Math.abs(m.refraction) + m.dispersion + sigma * 3 + zoom + 2;
    let scale = Math.min(job.scale, Math.max(0.25, 2.5 / sigma));
    if (sigma * scale * 3 > MAX_TAPS) scale = MAX_TAPS / (3 * sigma);
    const width = Math.max(1, Math.ceil((job.lens.width + 2 * pad) * scale)),
      height = Math.max(1, Math.ceil((job.lens.height + 2 * pad) * scale));
    if (width > maxTextureSize || height > maxTextureSize) return;
    sizeFrost(width, height);
    gl.useProgram(sourcePass.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frost[0].buffer);
    gl.viewport(0, 0, width, height);
    gl.uniform2f(sourcePass.at('sheetSize'), job.sheet.width, job.sheet.height);
    gl.uniform2f(sourcePass.at('origin'), job.lens.x - job.sheet.x, job.lens.y - job.sheet.y);
    gl.uniform2f(sourcePass.at('frostOrigin'), -pad, -pad);
    gl.uniform1f(sourcePass.at('frostScale'), scale);
    gl.uniform1f(sourcePass.at('gamma'), m.frostGamma);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(blurPass.program);
    const texelSigma = sigma * scale;
    if (texelSigma !== kernelSigma) {
      kernelSigma = texelSigma;
      kernel = gaussianKernel(texelSigma);
      gl.uniform1f(blurPass.at('centerWeight'), kernel.center);
      gl.uniform1i(blurPass.at('pairs'), kernel.offsets.length);
      gl.uniform1fv(blurPass.at('offsets[0]'), kernel.offsets);
      gl.uniform1fv(blurPass.at('weights[0]'), kernel.weights);
    }
    gl.uniform2f(blurPass.at('texels'), width, height);
    gl.uniform1f(blurPass.at('gamma'), m.frostGamma);
    blur(frost[0], frost[1], 1, 0);
    blur(frost[1], frost[0], 0, 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { x: -pad, y: -pad, width: width / scale, height: height / scale };
  }
  return {
    maxTextureSize,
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
      return true;
    },
    /** Store (or replace) a promoted layer's chunk. */
    chunk(key: string, source: TexImageSource) {
      let texture = chunks.get(key);
      gl.activeTexture(gl.TEXTURE0);
      if (!texture) {
        texture = gl.createTexture()!;
        chunks.set(key, texture);
      }
      configure(texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },
    hasChunk: (key: string) => chunks.has(key),
    dropChunk(key: string) {
      gl.deleteTexture(chunks.get(key) ?? null);
      chunks.delete(key);
    },
    /**
     * Draw the backdrop for `region` (scene coordinates) into texture `id` at `scale`: the resident
     * sheet `base` copied, then each promoted layer's chunks at their transform, clipped to the
     * layer's clip, in order. `draw` then samples texture `id` with `region` as its sheet. Returns
     * false when the region is too large to hold.
     */
    compose(id: number, region: Rect, scale: number, base: { id: number; sheet: Rect }, layers: ComposeLayer[]) {
      const width = Math.max(1, Math.round(region.width * scale)),
        height = Math.max(1, Math.round(region.height * scale));
      const source = textures.get(base.id);
      if (!source || width > maxTextureSize || height > maxTextureSize) return false;
      if (!composed.texture || composed.width !== width || composed.height !== height) {
        if (composed.texture) gl.deleteTexture(composed.texture);
        const texture = gl.createTexture()!;
        gl.activeTexture(gl.TEXTURE0);
        configure(texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, composed.buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        Object.assign(composed, { texture, width, height });
      }
      if (textures.get(id) !== composed.texture) textures.set(id, composed.texture!);
      gl.bindFramebuffer(gl.FRAMEBUFFER, composed.buffer);
      gl.viewport(0, 0, width, height);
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
        gl.scissor(x0, y0, x1 - x0, y1 - y0);
        const [a, b, cc, d, e, f] = layer.matrix;
        gl.uniform3f(chunkPass.at('placeX'), a, cc, e - region.x);
        gl.uniform3f(chunkPass.at('placeY'), b, d, f - region.y);
        gl.uniform1f(chunkPass.at('alpha'), layer.alpha);
        for (const chunk of layer.chunks) {
          const texture = chunks.get(chunk.key);
          if (!texture) continue;
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.uniform4f(chunkPass.at('quad'), chunk.rect.x, chunk.rect.y, chunk.rect.width, chunk.rect.height);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
      gl.disable(gl.SCISSOR_TEST);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    },
    /**
     * Measure the mean relative luminance of the backdrop under the lens (inside its clip), from
     * texture `job.id`; `done` receives it a frame or two later, or undefined when nothing there is
     * painted. A small grid (about 64 cells of 16 samples) is drawn and copied into a pixel buffer
     * behind a fence, and read when the fence has passed: a synchronous `readPixels` waited for the
     * GPU to finish the frame, 1.5 ms on average and up to 6 ms on the page thread in Safari.
     */
    tone(job: Pick<RenderJob, 'id' | 'sheet' | 'lens' | 'clip'>, done: (luminance: number | undefined) => void) {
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
      tonePass ??= link(toneSource);
      if (!toneTarget.buffer || toneTarget.width !== columns || toneTarget.height !== rows) {
        if (toneTarget.texture) gl.deleteTexture(toneTarget.texture);
        toneTarget.texture = gl.createTexture()!;
        toneTarget.buffer ??= gl.createFramebuffer()!;
        gl.activeTexture(gl.TEXTURE0);
        configure(toneTarget.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, columns, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, toneTarget.buffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, toneTarget.texture, 0);
        toneTarget.width = columns;
        toneTarget.height = rows;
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
      const pack = tonePacks.pop() ?? gl.createBuffer()!;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
      // The grid is at most 32 x 32: every buffer is made that size once.
      if (gl.getBufferParameter(gl.PIXEL_PACK_BUFFER, gl.BUFFER_SIZE) !== 4096)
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
        let sum = 0,
          cover = 0;
        for (let i = 0; i < cells.length; i += 4) {
          const root = cells[i] / 255,
            weight = cells[i + 1] / 255;
          sum += root * root * weight;
          cover += weight;
        }
        done(cover > 0 ? sum / cover : undefined);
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
    /** `source` replaces the whole texture; omit it to sample the resident one. */
    draw(job: RenderJob, source?: TexImageSource) {
      if (gl.isContextLost()) throw Error('WebGL context lost');
      const { lens, sheet, material: m, clip } = job;
      const outputScale = job.outputScale ?? job.scale;
      const width = Math.max(1, Math.round(lens.width * outputScale)),
        height = Math.max(1, Math.round(lens.height * outputScale));
      if (surface.width !== width) surface.width = width;
      if (surface.height !== height) surface.height = height;
      let texture = textures.get(job.id);
      gl.activeTexture(gl.TEXTURE0);
      if (source || !texture) {
        if (!source) throw Error('Missing backdrop texture');
        texture ??= create(job.id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      } else gl.bindTexture(gl.TEXTURE_2D, texture);
      const layers = job.layers;
      // A layered surface keeps its bar layer while only the pill, glyphs, or lens change, as
      // during a tab drag: the frost and bar passes then rerun only when their inputs do.
      const key = layers
        ? JSON.stringify([job.revision, lens, clip, sheet, width, height, layers.inset, m])
        : '';
      const reuse = !!layers && key === layerKey && layer.width === width && layer.height === height;
      if (!reuse) barPass();
      layerKey = key;
      if (!layers) return;
      composite();
      function barPass() {
        const frosted = !m.inspection && m.blur >= 0.3 ? frostPass(job, m) : undefined;
        if (layers) sizeLayer(width, height);
        gl.bindFramebuffer(gl.FRAMEBUFFER, layers ? layer.buffer : null);
        gl.viewport(0, 0, width, height);
        gl.useProgram(lensPass.program);
        const at = lensPass.at;
        // Unit 1 may still hold the bar layer from the last composite. Sampling it while
        // rendering into it is a feedback loop that WebGL rejects, so bind the frost or nothing.
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, frosted ? frost[0].texture : null);
        if (frosted) {
          gl.uniform2f(at('frostOrigin'), frosted.x, frosted.y);
          gl.uniform2f(at('frostSpan'), frosted.width, frosted.height);
        }
        gl.uniform1f(at('frostOn'), frosted ? 1 : 0);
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
      for (const f of frost) {
        gl.deleteFramebuffer(f.buffer);
        gl.deleteTexture(f.texture);
      }
      gl.deleteFramebuffer(layer.buffer);
      gl.deleteTexture(layer.texture);
      gl.deleteTexture(glyphTexture);
      for (const texture of chunks.values()) gl.deleteTexture(texture);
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
}
export type Optics = ReturnType<typeof makeOptics>;
