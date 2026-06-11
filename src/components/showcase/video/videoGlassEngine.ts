/** WebGL engine ported from reference/3963356e871bc455.js */

const VERTEX = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const BLUR_FRAG = `
precision highp float;
uniform sampler2D u_source;
uniform vec2 u_dir;
varying vec2 v_uv;
void main() {
  vec4 c = texture2D(u_source, v_uv) * 0.2042;
  c += (texture2D(u_source, v_uv + 1.0 * u_dir) + texture2D(u_source, v_uv - 1.0 * u_dir)) * 0.1801;
  c += (texture2D(u_source, v_uv + 2.0 * u_dir) + texture2D(u_source, v_uv - 2.0 * u_dir)) * 0.1240;
  c += (texture2D(u_source, v_uv + 3.0 * u_dir) + texture2D(u_source, v_uv - 3.0 * u_dir)) * 0.0663;
  c += (texture2D(u_source, v_uv + 4.0 * u_dir) + texture2D(u_source, v_uv - 4.0 * u_dir)) * 0.0276;
  gl_FragColor = c;
}
`;

const MAIN_FRAG = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform sampler2D u_video;
uniform sampler2D u_map;
uniform sampler2D u_blurred;
uniform float u_baseScale[3];
uniform float u_ratioX[3];
uniform float u_ratioY[3];
uniform float u_chromaAmount;
uniform float u_specStrength;
uniform float u_adaptStrength;
uniform float u_specLumaLow;
uniform float u_specLumaHigh;
uniform float u_hasBlur;
uniform vec4 u_bbox;
uniform vec3 u_circles[3];
uniform float u_scale[3];
uniform vec4 u_bar;
uniform float u_barRadius;
uniform float u_barBaseScale;
uniform float u_barRatioX;
uniform float u_barRatioY;
uniform vec2 u_bboxSize;
varying vec2 v_uv;
void main() {
  vec2 uv = v_uv;
  vec2 bMin = u_bbox.xy;
  vec2 bSize = u_bbox.zw;
  vec2 bMax = bMin + bSize;
  if (uv.x < bMin.x || uv.x > bMax.x || uv.y < bMin.y || uv.y > bMax.y) {
    gl_FragColor = texture2D(u_video, uv);
    return;
  }
  vec2 mUV = (uv - bMin) / bSize;
  vec2 pxPos = mUV * u_bboxSize;
  float mask = 0.0;
  float baseScale = 0.0;
  float ratioX = 0.0;
  float ratioY = 0.0;
  vec2 domCenter = pxPos;
  float domScale = 1.0;
  float domDist = 1.0;
  for (int i = 0; i < 3; i++) {
    if (u_circles[i].z < 0.1) continue;
    float s = max(u_scale[i], 0.001);
    float R = u_circles[i].z;
    float rho = length(pxPos - u_circles[i].xy);
    float dist = rho - R * s;
    float aa = fwidth(dist);
    float m = 1.0 - smoothstep(-aa, aa, dist);
    if (m > mask) {
      mask = m;
      baseScale = u_baseScale[i];
      ratioX = u_ratioX[i];
      ratioY = u_ratioY[i];
    }
    float nd = rho / (R * max(1.0, s) + 4.0);
    if (nd < domDist) {
      domDist = nd;
      domCenter = u_circles[i].xy;
      domScale = s;
    }
  }
  if (u_bar.z > 0.1 && u_bar.w > 0.1) {
    vec2 q = abs(pxPos - u_bar.xy) - u_bar.zw * 0.5 + vec2(u_barRadius);
    float barDist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - u_barRadius;
    float aaBar = fwidth(barDist);
    float mBar = 1.0 - smoothstep(-aaBar, aaBar, barDist);
    if (mBar > mask) {
      mask = mBar;
      baseScale = u_barBaseScale;
      ratioX = u_barRatioX;
      ratioY = u_barRatioY;
    }
  }
  vec2 scaledPx = domCenter + (pxPos - domCenter) / domScale;
  vec4 d = texture2D(u_map, scaledPx / u_bboxSize);
  float sr = d.r * ratioX + 0.5 * (1.0 - ratioX);
  float sg = d.g * ratioY + 0.5 * (1.0 - ratioY);
  vec2 off = vec2(sr - 0.5, sg - 0.5) * baseScale;
  vec4 color;
  if (u_chromaAmount > 0.001) {
    float sR = 1.0 + u_chromaAmount * 0.2;
    float sG = 1.0 + u_chromaAmount * 0.1;
    if (u_hasBlur > 0.5) {
      color.r = mix(texture2D(u_video, clamp(uv + off * sR, 0.0, 1.0)).r, texture2D(u_blurred, clamp(uv + off * sR, 0.0, 1.0)).r, mask);
      color.g = mix(texture2D(u_video, clamp(uv + off * sG, 0.0, 1.0)).g, texture2D(u_blurred, clamp(uv + off * sG, 0.0, 1.0)).g, mask);
      color.b = mix(texture2D(u_video, clamp(uv + off, 0.0, 1.0)).b, texture2D(u_blurred, clamp(uv + off, 0.0, 1.0)).b, mask);
    } else {
      color.r = texture2D(u_video, clamp(uv + off * sR, 0.0, 1.0)).r;
      color.g = texture2D(u_video, clamp(uv + off * sG, 0.0, 1.0)).g;
      color.b = texture2D(u_video, clamp(uv + off, 0.0, 1.0)).b;
    }
    color.a = 1.0;
  } else {
    vec2 duv = clamp(uv + off, 0.0, 1.0);
    color = u_hasBlur > 0.5
      ? mix(texture2D(u_video, duv), texture2D(u_blurred, duv), mask)
      : texture2D(u_video, duv);
  }
  float luma = dot(color.rgb, vec3(0.299, 0.587, 0.114));
  float spec = d.b - 0.502;
  float lumaLo = min(u_specLumaLow, u_specLumaHigh);
  float lumaHi = max(u_specLumaLow, u_specLumaHigh);
  float darkBlend = smoothstep(lumaLo, lumaHi, luma);
  vec3 specAdd = color.rgb + spec * u_specStrength;
  vec3 specMul = color.rgb * (1.0 - spec * u_specStrength);
  color.rgb = mix(specAdd, specMul, darkBlend);
  color.rgb = max(color.rgb, vec3(0.0));
  float correction = (0.5 - luma) * u_adaptStrength * mask;
  color.rgb += correction;
  gl_FragColor = color;
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error("Shader compile:", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function linkProgram(
  gl: WebGLRenderingContext,
  vert: string,
  frag: string,
) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vert);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.detachShader(prog, vs);
  gl.detachShader(prog, fs);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("Program link:", gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function makeTex(gl: WebGLRenderingContext) {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return tex;
}

function makeFbo(gl: WebGLRenderingContext, tex: WebGLTexture) {
  const fbo = gl.createFramebuffer();
  if (!fbo) return null;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    tex,
    0,
  );
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return fbo;
}

export type VideoGlassRenderParams = {
  scaleX: number[];
  scaleY: number[];
  barScaleX: number;
  barScaleY: number;
  bar: [number, number, number, number, number] | null;
  chromaAmount: number;
  blurAmount: number;
  specularStrength: number;
  adaptStrength: number;
  specLumaLow: number;
  specLumaHigh: number;
  bbox: [number, number, number, number];
  containerW: number;
  displayW: number;
  displayH: number;
  circles: [number, number, number][];
  scale: [number, number, number];
  bboxSize: [number, number];
};

export type VideoGlassEngine = {
  updateMap: (data: ImageData) => void;
  render: (video: HTMLVideoElement, params: VideoGlassRenderParams) => void;
  destroy: () => void;
};

export function createVideoGlassEngine(
  canvas: HTMLCanvasElement,
): VideoGlassEngine | null {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    premultipliedAlpha: false,
    antialias: false,
  });
  if (!gl) return null;

  gl.getExtension("OES_standard_derivatives");
  const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;

  const mainProg = linkProgram(gl, VERTEX, MAIN_FRAG);
  const blurProg = linkProgram(gl, VERTEX, BLUR_FRAG);
  if (!mainProg || !blurProg) return null;

  const videoTex = makeTex(gl);
  const mapTex = makeTex(gl);
  const blurA = makeTex(gl);
  const blurB = makeTex(gl);
  if (!videoTex || !mapTex || !blurA || !blurB) return null;

  const fboA = makeFbo(gl, blurA);
  const fboB = makeFbo(gl, blurB);
  if (!fboA || !fboB) return null;

  const buf = gl.createBuffer();
  if (!buf) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );

  const mainPos = gl.getAttribLocation(mainProg, "a_pos");
  const blurPos = gl.getAttribLocation(blurProg, "a_pos");

  gl.useProgram(mainProg);
  const u = {
    video: gl.getUniformLocation(mainProg, "u_video"),
    map: gl.getUniformLocation(mainProg, "u_map"),
    blurred: gl.getUniformLocation(mainProg, "u_blurred"),
    baseScale: gl.getUniformLocation(mainProg, "u_baseScale"),
    ratioX: gl.getUniformLocation(mainProg, "u_ratioX"),
    ratioY: gl.getUniformLocation(mainProg, "u_ratioY"),
    chromaAmount: gl.getUniformLocation(mainProg, "u_chromaAmount"),
    specStrength: gl.getUniformLocation(mainProg, "u_specStrength"),
    adaptStrength: gl.getUniformLocation(mainProg, "u_adaptStrength"),
    specLumaLow: gl.getUniformLocation(mainProg, "u_specLumaLow"),
    specLumaHigh: gl.getUniformLocation(mainProg, "u_specLumaHigh"),
    hasBlur: gl.getUniformLocation(mainProg, "u_hasBlur"),
    bbox: gl.getUniformLocation(mainProg, "u_bbox"),
    circles: [0, 1, 2].map((i) =>
      gl.getUniformLocation(mainProg, `u_circles[${i}]`),
    ),
    scale: gl.getUniformLocation(mainProg, "u_scale"),
    bar: gl.getUniformLocation(mainProg, "u_bar"),
    barRadius: gl.getUniformLocation(mainProg, "u_barRadius"),
    barBaseScale: gl.getUniformLocation(mainProg, "u_barBaseScale"),
    barRatioX: gl.getUniformLocation(mainProg, "u_barRatioX"),
    barRatioY: gl.getUniformLocation(mainProg, "u_barRatioY"),
    bboxSize: gl.getUniformLocation(mainProg, "u_bboxSize"),
  };
  const blurU = {
    source: gl.getUniformLocation(blurProg, "u_source"),
    dir: gl.getUniformLocation(blurProg, "u_dir"),
  };

  gl.uniform1i(u.video, 0);
  gl.uniform1i(u.map, 1);
  gl.uniform1i(u.blurred, 2);

  let canvasW = 0;
  let canvasH = 0;
  let blurW = 0;
  let blurH = 0;

  const draw = (attr: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  const renderFrame = (
    source: TexImageSource,
    sw: number,
    sh: number,
    p: VideoGlassRenderParams,
  ) => {
    const dw = p.displayW > 0 ? p.displayW : sw;
    const dh = p.displayH > 0 ? p.displayH : sh;
    const cw = Math.min(dw, maxTex);
    const ch = Math.min(dh, maxTex);
    if (cw !== canvasW || ch !== canvasH) {
      canvasW = cw;
      canvasH = ch;
      canvas.width = cw;
      canvas.height = ch;
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, videoTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);

    const hasBlur = p.blurAmount > 0.001;
    if (hasBlur) {
      const bw = (cw >> 1) || 1;
      const bh = (ch >> 1) || 1;
      if (bw !== blurW || bh !== blurH) {
        blurW = bw;
        blurH = bh;
        for (const tex of [blurA, blurB]) {
          gl.activeTexture(gl.TEXTURE3);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            bw,
            bh,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null,
          );
        }
      }
      const blurPx = (p.blurAmount * (cw / (p.containerW || cw))) / 2;
      gl.useProgram(blurProg);
      gl.uniform1i(blurU.source, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboA);
      gl.viewport(0, 0, blurW, blurH);
      gl.uniform2f(blurU.dir, blurPx / cw, 0);
      draw(blurPos);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, blurA);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fboB);
      gl.uniform2f(blurU.dir, 0, blurPx / ch);
      draw(blurPos);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, videoTex);
    }

    gl.viewport(0, 0, cw, ch);
    gl.useProgram(mainProg);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, hasBlur ? blurB : videoTex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, mapTex);

    const base = new Float32Array(3);
    const rx = new Float32Array(3);
    const ry = new Float32Array(3);
    for (let i = 0; i < 3; i++) {
      const sx = p.scaleX[i] ?? 0;
      const sy = p.scaleY[i] ?? 0;
      const m = Math.max(sx, sy);
      base[i] = m;
      rx[i] = m > 0 ? sx / m : 0;
      ry[i] = m > 0 ? sy / m : 0;
    }
    gl.uniform1fv(u.baseScale, base);
    gl.uniform1fv(u.ratioX, rx);
    gl.uniform1fv(u.ratioY, ry);
    gl.uniform1f(u.chromaAmount, p.chromaAmount);
    gl.uniform1f(u.specStrength, p.specularStrength);
    gl.uniform1f(u.adaptStrength, p.adaptStrength);
    gl.uniform1f(u.specLumaLow, p.specLumaLow);
    gl.uniform1f(u.specLumaHigh, p.specLumaHigh);
    gl.uniform1f(u.hasBlur, hasBlur ? 1 : 0);
    gl.uniform4f(u.bbox, p.bbox[0], p.bbox[1], p.bbox[2], p.bbox[3]);
    for (let i = 0; i < 3; i++) {
      const c = p.circles[i] ?? [0, 0, 0];
      if (u.circles[i]) gl.uniform3f(u.circles[i], c[0], c[1], c[2]);
    }
    gl.uniform1fv(
      u.scale,
      new Float32Array([p.scale[0], p.scale[1], p.scale[2]]),
    );
    if (p.bar) {
      gl.uniform4f(u.bar, p.bar[0], p.bar[1], p.bar[2], p.bar[3]);
      gl.uniform1f(u.barRadius, p.bar[4]);
      const bm = Math.max(p.barScaleX, p.barScaleY);
      gl.uniform1f(u.barBaseScale, bm);
      gl.uniform1f(u.barRatioX, bm > 0 ? p.barScaleX / bm : 0);
      gl.uniform1f(u.barRatioY, bm > 0 ? p.barScaleY / bm : 0);
    } else {
      gl.uniform4f(u.bar, 0, 0, 0, 0);
      gl.uniform1f(u.barRadius, 0);
      gl.uniform1f(u.barBaseScale, 0);
      gl.uniform1f(u.barRatioX, 0);
      gl.uniform1f(u.barRatioY, 0);
    }
    gl.uniform2f(u.bboxSize, p.bboxSize[0], p.bboxSize[1]);
    draw(mainPos);
  };

  return {
    updateMap(data: ImageData) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, mapTex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        data,
      );
    },
    render(video: HTMLVideoElement, params: VideoGlassRenderParams) {
      if (video.videoWidth === 0 || video.videoHeight === 0) return;
      renderFrame(video, video.videoWidth, video.videoHeight, params);
    },
    destroy() {
      gl.deleteTexture(videoTex);
      gl.deleteTexture(mapTex);
      gl.deleteTexture(blurA);
      gl.deleteTexture(blurB);
      gl.deleteFramebuffer(fboA);
      gl.deleteFramebuffer(fboB);
      gl.deleteBuffer(buf);
      gl.deleteProgram(mainProg);
      gl.deleteProgram(blurProg);
    },
  };
}
