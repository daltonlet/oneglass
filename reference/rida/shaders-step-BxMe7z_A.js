import{O as e,Tt as t,a as n}from"./qr-image-CGIoLLUl.js";import{n as r}from"./first-present-ByZBIN_2.js";import{t as i}from"./document-refraction-CiYeEGXg.js";import{t as a}from"./refraction-port-DYBiMZWm.js";import{r as o}from"./viewport-config-s4ktKV8E.js";import{i as s,t as c}from"./dock-input-DdpVca8q.js";import{t as l}from"./dock-DRvV74Mp.js";import{n as u,r as d}from"./label-tint-C6DscD5E.js";import{t as f}from"./stage-canvas-D_4UUZsM.js";import{n as p,t as m}from"./step-boot-B1C5iNlJ.js";import{t as h}from"./tab-strip-B4zg4G3F.js";import{n as g,t as _}from"./document-page-speed-DdD5wEer.js";import{t as v}from"./demo-presence-Y-dHXK4E.js";var y=`
uniform vec2 articlePan;

uniform vec2 articleWrap;
uniform vec3 articleBand;
uniform float articleRing;
uniform vec2 articleSize;
uniform vec3 sceneGround;
uniform sampler2D article;

vec4 articleInk(vec2 panned) {
  if (articleBand.x <= 0.0) {
    vec2 uv = (panned - articleWrap * step(articleSize, panned)) / articleSize;
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) return texture(article, uv);
    return vec4(0.0);
  }
  float band = floor(panned.y / articleBand.x);
  if (panned.x < 0.0 || panned.x >= articleSize.x || band < 0.0 || band >= articleBand.y) return vec4(0.0);
  float across = clamp(panned.x, articleBand.z, articleSize.x - articleBand.z);
  float down = clamp(panned.y - band * articleBand.x, articleBand.z, articleBand.x - articleBand.z);
  float wrapped = articleRing > 0.0 ? mod(down + articleRing, articleBand.x) : down;
  return texture(article, vec2((across + band * articleSize.x) / (articleSize.x * articleBand.y), wrapped / articleBand.x));
}

vec3 scene(vec2 p) {
  vec4 ink = articleInk(p + articlePan);
  return mix(sceneGround, ink.rgb, ink.a);
}
`,b=`
uniform vec2 view;
uniform float scale;
uniform float dockCorner;
uniform vec4 contentLayers;
uniform vec2 contentScroll;
uniform vec4 contentBounds;
uniform vec2 contentRest;
uniform vec4 contentPlace;
uniform vec4 contentFlex;
uniform vec2 contentFlexFrom;
uniform sampler2D labelTexture;
uniform vec4 contentTint[2];
uniform vec4 revealedTint[2];
uniform vec2 iconOrigin;
uniform vec2 iconTexel;
uniform vec2 pillCenter;
uniform vec2 pillSize;
uniform float pillRadius;
uniform float pillRim;
uniform float pillAlpha;
uniform vec4 pillColor;
uniform vec4 pillRimColor;
uniform float pillGradient;
uniform vec2 dockCenter;
uniform vec2 dockSize;
uniform vec2 buttonCenter;
uniform vec2 buttonSize;
uniform vec2 barGrow;
uniform vec2 buttonGrow;
uniform vec3 iconSplit;
uniform vec2 dockRest;
uniform vec2 buttonRest;
uniform vec4 appearDissolve;

vec4 contentAt(vec2 uv) {
  vec2 c = textureLod(labelTexture, uv, 0.0).rg;
  return contentTint[0] * c.r + contentTint[1] * c.g;
}

vec4 revealedAt(vec2 uv) {
  vec2 c = textureLod(labelTexture, uv, 0.0).rg;
  return revealedTint[0] * c.r + revealedTint[1] * c.g;
}

vec4 softContentAt(vec2 uv, float level) {
  vec2 c = textureLod(labelTexture, uv, level).rg;
  return contentTint[0] * c.r + contentTint[1] * c.g;
}

vec4 softLayerAt(vec2 uv, float level, float inside) {
  vec2 c = textureLod(labelTexture, uv, level).rg;
  return mix(contentTint[0] * c.r + contentTint[1] * c.g, revealedTint[0] * c.r + revealedTint[1] * c.g, inside);
}

float insetCover(float d, float feather) {
  return clamp((0.5 - d) / (1.0 + feather), 0.0, 1.0);
}

float capsule(vec2 p, vec2 halfSize, float radius) {
  vec2 q = abs(p) - (halfSize - radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float dockInset(vec2 at) {
  vec2 halfSize = dockSize * 0.5;
  return -capsule(at - dockCenter, halfSize, min(min(halfSize.x, halfSize.y), dockCorner));
}

float dockCover(vec2 at) {
  return clamp(0.5 + dockInset(at), 0.0, 1.0);
}

vec4 dockLayerAt(vec2 at, float inside, float inset) {
  if (inset <= 0.0) return vec4(0.0);
  vec2 unflexed = contentFlexFrom + (at - contentFlex.xy) / contentFlex.zw;
  vec2 scrolled = contentRest + (unflexed - contentPlace.xy) / contentPlace.z + contentScroll;
  if (scrolled.x < contentBounds.x || scrolled.y < contentBounds.y || scrolled.x > contentBounds.z || scrolled.y > contentBounds.w) return vec4(0.0);
  vec2 coordinate = (scrolled - iconOrigin) * iconTexel;
  vec4 layer = softLayerAt(coordinate, contentPlace.w, clamp(inside, 0.0, 1.0));
  return layer * contentLayers.y * smoothstep(0.0, max(contentLayers.w, 0.001), inset);
}

vec4 dockLayerAt(vec2 at, float inside) {
  return dockLayerAt(at, inside, dockInset(at));
}

vec4 buttonLayerAt(vec2 at, float buttonDistance) {
  float cover = insetCover(buttonDistance, appearDissolve.x);
  if (cover <= 0.0) return vec4(0.0);
  vec2 coordinate = (buttonRest + (at - buttonCenter) / buttonGrow - iconOrigin) * iconTexel;
  return softContentAt(coordinate, appearDissolve.w) * contentLayers.z * cover;
}

vec4 iconsAt(vec2 at, float inside, float dockDistance, float buttonDistance) {
  if (contentLayers.x > 0.5) {
    vec4 dockLayer = dockLayerAt(at, inside, -dockDistance);
    return dockLayer + buttonLayerAt(at, buttonDistance) * (1.0 - dockLayer.a);
  }
  bool beside = dot(at, iconSplit.xy) > iconSplit.z;
  vec2 anchor = beside ? buttonCenter : dockCenter;
  vec2 grown = beside ? buttonGrow : barGrow;
  vec2 rest = beside ? buttonRest : dockRest;
  vec2 coordinate = (rest + (at - anchor) / grown - iconOrigin) * iconTexel;
  vec4 base = contentAt(coordinate);
  if (inside <= 0.0) return base;
  return mix(base, revealedAt(coordinate), inside);
}

float pillCoverage(vec2 at) {
  if (pillSize.x <= 0.0) return 0.0;
  vec2 halfSize = pillSize * 0.5;
  float radius = min(pillRadius, min(halfSize.x, halfSize.y));
  return clamp(0.5 - capsule(at - pillCenter, halfSize, radius), 0.0, 1.0);
}

vec4 pillAt(vec2 at) {
  if (pillAlpha <= 0.0) return vec4(0.0);
  float clip = contentLayers.x > 0.5 ? dockCover(at) : 1.0;
  if (clip <= 0.0) return vec4(0.0);
  vec2 halfSize = pillSize * 0.5;
  float radius = min(pillRadius, min(halfSize.x, halfSize.y));
  float d = capsule(at - pillCenter, halfSize, radius);
  float outer = clamp(0.5 - d, 0.0, 1.0);
  if (outer <= 0.0) return vec4(0.0);
  float inner = pillRim > 0.0 ? clamp(0.5 - (d + pillRim), 0.0, 1.0) : outer;
  float lift = 1.0 + pillGradient * clamp(-(at.y - pillCenter.y) / max(halfSize.y, 1.0), -1.0, 1.0);
  return (pillColor * inner * lift + pillRimColor * (outer - inner)) * pillAlpha * clip;
}

vec4 overPill(vec4 ground, vec2 at) {
  vec4 pill = pillAt(at);
  return pill + ground * (1.0 - pill.a);
}
`,x=`
uniform float swirlAmount;
uniform float mergeRadius;
uniform vec2 dockTouch;
uniform float dockGlow;
uniform float buttonGlow;
uniform float dockLit;
uniform float buttonLit;
uniform vec2 buttonTouch;
uniform float buttonSpot;
uniform float swirlShare;
uniform float barEdgeScale;
uniform float barEdgeFalloff;
uniform float barBezel;
uniform float barAberration;
uniform float barFringe;

uniform vec3 glassLight;
uniform vec2 glassLightAxis;
uniform float glassBevel;
uniform float glassBevelCurve;
uniform float glassShine;
uniform float glassShinePower;
uniform float glassGlint;
uniform float glassEdge;
uniform float glassEdgeCap;
uniform float glassEdgeWidth;
uniform float glassEdgeFocus;
uniform float glassShade;
uniform float glassShadeStart;
uniform float glassShadePeak;
uniform float glassShadeEnd;
uniform float glassSideShade;
uniform float glassSideShadeStart;
uniform float glassSideShadeEnd;
uniform float glassSheen;
uniform float glassExitSheen;
uniform float glassSheenDepth;
uniform float glassSheenFalloff;
uniform float barShadow;
uniform float barShadowRadius;
uniform float barShadowOffset;
uniform int trackFrostLive;
uniform float trackFrostShare;
uniform vec2 trackCenter;
uniform vec2 trackSize;
uniform float trackCorner;
uniform float trackAlpha;
uniform vec3 trackLift;
uniform float trackGain;
uniform float trackCurve;
uniform float trackSaturation;
uniform float trackSoftness;
uniform float trackRefraction;
uniform float trackEdgeScale;
uniform int trackSharesFrost;
uniform float trackAberration;
uniform float trackFringe;
uniform vec3 trackShadow;
uniform vec3 trackDissolve;
uniform vec2 alertCenter;
uniform vec2 alertSize;
uniform float alertCorner;
uniform float alertMerge;
uniform vec2 alertFade;
uniform float alertLit;
uniform float alertSpot;
uniform vec2 alertTouch;
uniform float alertGlow;
uniform vec4 alertGlyph;
uniform vec4 alertMark;
uniform vec3 alertInk;
uniform vec2 materialScale;

float inkShown() {
#ifdef GROUND_FILL
  return materialScale.x < 1.0 ? 0.0 : 1.0;
#else
  return 1.0;
#endif
}

const float uncornered = 1e9;

float segmentDistance(vec2 p, vec2 a, vec2 b) {
  vec2 along = b - a;
  return length(p - a - along * clamp(dot(p - a, along) / dot(along, along), 0.0, 1.0));
}

float bevelGleam(vec2 normal, float tilt, vec3 light) {
  vec3 surface = vec3(normal * sin(tilt), cos(tilt));
  return pow(max(dot(surface, light), 0.0), glassShinePower);
}

void glassFinishAffine(vec2 normal, float within, float amount, out float mul, out float add) {
  mul = 1.0;
  add = 0.0;
  if (amount <= 0.0) return;
  float reach = max(max(glassShadeEnd, glassSideShadeEnd), max(glassBevel, glassSheenDepth));
  if (within >= reach) {
    if (glassLight.z > 0.0) {
      add = (glassShine + glassGlint) * pow(glassLight.z, glassShinePower) * amount;
    }
    return;
  }
  float facing = dot(normal, glassLightAxis);
  float darken = 0.0;
  if (within < glassShadeEnd && facing > 0.0) {
    float bump = smoothstep(glassShadeStart, glassShadePeak, within) * (1.0 - smoothstep(glassShadePeak, glassShadeEnd, within));
    darken += glassShade * facing * bump;
  }
  if (within < glassSideShadeEnd) {
    float flank = 1.0 - abs(facing);
    float flankBand = 1.0 - smoothstep(glassSideShadeStart, glassSideShadeEnd, within);
    darken += glassSideShade * flank * flankBand;
  }
  if (darken > 0.0) {
    mul *= 1.0 - clamp(amount * darken, 0.0, 1.0);
  }
  if (within < glassSheenDepth) {
    float entry = facing > 0.0 ? pow(facing, glassShinePower) : 0.0;
    float exit = facing < 0.0 ? pow(-facing, glassShinePower) : 0.0;
    float carried = pow(1.0 - clamp(within / max(glassSheenDepth, 0.001), 0.0, 1.0), glassSheenFalloff);
    float sheen = (glassSheen * entry + glassExitSheen * exit) * carried;
    float s = clamp(sheen * amount, 0.0, 1.0);
    mul *= (1.0 - s);
    add = add * (1.0 - s) + s;
  }
  float gleam = 0.0;
  if (within < glassBevel) {
    float tilt = pow(1.0 - clamp(within / max(glassBevel, 0.001), 0.0, 1.0), glassBevelCurve) * 1.5707963;
    gleam = glassShine * bevelGleam(normal, tilt, glassLight) + glassGlint * bevelGleam(normal, tilt, vec3(-glassLight.xy, glassLight.z));
  } else if (glassLight.z > 0.0) {
    gleam = (glassShine + glassGlint) * pow(glassLight.z, glassShinePower);
  }
  add += gleam * amount;
}

vec3 glassFinish(vec3 seen, vec2 normal, float within, float amount) {
  if (amount <= 0.0) return seen;
  float mul;
  float add;
  glassFinishAffine(normal, within, amount, mul, add);
  return min(seen * mul + add, vec3(1.0));
}

float glassHairline(vec2 normal, float outside) {
  if (inkShown() <= 0.0 || outside <= -0.5 || outside >= max(glassEdgeWidth, 0.001)) return 0.0;
  float flank = 1.0 - abs(dot(normal, glassLightAxis));
  float band = clamp(outside + 0.5, 0.0, 1.0) * (1.0 - smoothstep(0.0, max(glassEdgeWidth, 0.001), outside));
  return clamp(glassEdge * mix(glassEdgeCap, 1.0, pow(flank, glassEdgeFocus)) * band, 0.0, 1.0);
}

float gaussianEdge(float x) {
  float a = abs(x) * 0.70710678;
  float t = 1.0 + a * (0.278393 + a * (0.230389 + a * (0.000972 + a * 0.078108)));
  float e = 1.0 - 1.0 / (t * t * t * t);
  return 0.5 * (1.0 + sign(x) * e);
}

float blurredCover(float d, float halfThickness, float sigma) {
  if (sigma <= 0.0) return clamp(0.5 - d, 0.0, 1.0);
  float spread = sqrt(sigma * sigma + 0.083);
  return clamp(gaussianEdge(-d / spread) + gaussianEdge((2.0 * halfThickness + d) / spread) - 1.0, 0.0, 1.0);
}

struct NavShape {
  float d;
  vec2 normal;
  vec2 center;
  vec2 halfSize;
  vec2 touch;
  float glow;
  float radius;
  float lit;
  float spot;
  float share;
  float navShare;
  float dockDistance;
  float buttonDistance;
};

float shapeDistance(vec2 p, vec2 halfSize, float corner, out vec2 normal) {
  float radius = min(min(halfSize.x, halfSize.y), corner);
  vec2 q = abs(p) - (halfSize - radius);
  vec2 spine = max(q, 0.0);
  normal = vec2(0.0, 1.0);
  if (length(spine) > 0.0001) {
    normal = normalize(spine) * sign(p + vec2(0.00001));
  } else if (q.x > q.y) {
    normal = vec2(sign(p.x + 0.00001), 0.0);
  } else {
    normal = vec2(0.0, sign(p.y + 0.00001));
  }
  return length(spine) + min(max(q.x, q.y), 0.0) - radius;
}

float trackSoftening() {
  return max(trackDissolve.x, appearDissolve.x);
}

float trackBend() {
  return (1.0 - max(trackDissolve.y, appearDissolve.y)) * trackRefraction;
}

vec2 barLens() {
  return vec2(barEdgeScale, barAberration);
}

vec2 trackLens() {
  return vec2(trackEdgeScale, trackAberration);
}

vec3 boundedFringe(vec3 split, vec3 middle, float limit) {
  return middle + clamp(split - middle, -limit, limit);
}

void glassRefraction(vec2 p, vec2 normal, float within, float radius, float bend, vec2 lens, out vec2 shiftGreen, out float spread, out float edge) {
  float band = clamp(barBezel, 1.0, radius);
  edge = 1.0 - clamp(within / band, 0.0, 1.0);
  shiftGreen = vec2(0.0);
  spread = 0.0;
  if (edge > 0.0 && bend > 0.0) {
    float curve = pow(edge, barEdgeFalloff);
    float pull = radius * (lens.x - 1.0) * curve * bend;
    spread = lens.y * curve * bend;
    vec2 tangent = vec2(-normal.y, normal.x);
    float swirl = swirlAmount != 0.0 ? swirlAmount * sin(dot(p, tangent) / max(radius, 1.0) * 3.14159) * curve : 0.0;
    shiftGreen = normal * pull + tangent * swirl * pull * swirlShare;
  }
}

bool hasAlert() {
  return alertSize.x > 0.0;
}

float alertDistance(vec2 at, out vec2 normal) {
  return shapeDistance(at - alertCenter, alertSize * 0.5, alertCorner, normal);
}

float alertJoin(float alertD, float d) {
  return clamp(0.5 + 0.5 * (alertD - d) / max(alertMerge, 0.001), 0.0, 1.0);
}

float joinedWithAlert(float alertD, float d, float share) {
  return mix(alertD, d, share) - alertMerge * share * (1.0 - share);
}

float equilateralDistance(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r;
  p.y = p.y + r / k;
  if (p.x + k * p.y > 0.0) p = vec2(p.x - k * p.y, -k * p.x - p.y) / 2.0;
  p.x -= clamp(p.x, -2.0 * r, 0.0);
  return -length(p) * sign(p.y);
}

float alertGlyphCover(vec2 at) {
  float stroke = alertGlyph.y;
  if (alertGlyph.x <= 0.0 || alertGlyph.z <= 0.0) return 0.0;
  vec2 p = vec2(at.x - alertCenter.x, alertCenter.y - at.y);
  float outline = abs(equilateralDistance(p + vec2(0.0, alertGlyph.w), alertGlyph.z) - stroke) - stroke * 0.5;
  float bar = segmentDistance(p, vec2(0.0, alertMark.x), vec2(0.0, alertMark.y)) - stroke * 0.5;
  float point = length(p - vec2(0.0, alertMark.z)) - alertMark.w;
  float d = min(outline, min(bar, point));
  return clamp(0.5 - d, 0.0, 1.0) * alertGlyph.x * inkShown();
}

float barCast(vec2 at) {
  if (barShadow <= 0.0) return 0.0;
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  vec2 lift = vec2(0.0, barShadowOffset);
  float dockCast = capsule(at - dockCenter - lift, dockHalf, min(min(dockHalf.x, dockHalf.y), dockCorner));
  float buttonCast = capsule(at - buttonCenter - lift, buttonHalf, min(buttonHalf.x, buttonHalf.y));
  float castShare = buttonSize.x > 0.0 ? clamp(0.5 + 0.5 * (buttonCast - dockCast) / max(mergeRadius, 0.001), 0.0, 1.0) : 1.0;
  float castDistance = mix(buttonCast, dockCast, castShare) - mergeRadius * castShare * (1.0 - castShare);
  float shade = barShadow * (1.0 - gaussianEdge(castDistance / max(barShadowRadius, 0.001)));
  if (!hasAlert()) return shade;
  vec2 alertHalf = alertSize * 0.5;
  float alertCast = capsule(at - alertCenter - lift, alertHalf, min(min(alertHalf.x, alertHalf.y), alertCorner));
  return max(shade, barShadow * alertFade.x * (1.0 - gaussianEdge(alertCast / max(barShadowRadius, 0.001))));
}

NavShape navShapeAt(vec2 at) {
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  vec2 dockNormal;
  vec2 buttonNormal;
  float dockDistance = shapeDistance(at - dockCenter, dockHalf, dockCorner, dockNormal);
  float buttonDistance = shapeDistance(at - buttonCenter, buttonHalf, uncornered, buttonNormal);
  float reach = max(mergeRadius, 0.001);
  float share = buttonSize.x > 0.0 ? clamp(0.5 + 0.5 * (buttonDistance - dockDistance) / reach, 0.0, 1.0) : 1.0;
  float d = mix(buttonDistance, dockDistance, share) - mergeRadius * share * (1.0 - share);
  vec2 blended = mix(buttonNormal, dockNormal, share);
  vec2 shapeCenter = mix(buttonCenter, dockCenter, share);
  vec2 halfSize = mix(buttonHalf, dockHalf, share);
  vec2 touch = mix(buttonTouch, dockTouch, share);
  float glow = mix(buttonGlow, dockGlow, share);
  float radius = min(min(halfSize.x, halfSize.y), mix(min(buttonHalf.x, buttonHalf.y), dockCorner, share));
  float litShare = mix(buttonLit, dockLit, share);
  float spotShare = buttonSpot * (1.0 - share);
  float navShare = 1.0;
  if (hasAlert()) {
    vec2 alertNormal;
    float alertD = alertDistance(at, alertNormal);
    vec2 alertHalf = alertSize * 0.5;
    navShare = alertJoin(alertD, d);
    d = joinedWithAlert(alertD, d, navShare);
    blended = mix(alertNormal, blended, navShare);
    shapeCenter = mix(alertCenter, shapeCenter, navShare);
    halfSize = mix(alertHalf, halfSize, navShare);
    touch = mix(alertTouch, touch, navShare);
    glow = mix(alertGlow, glow, navShare);
    radius = mix(min(min(alertHalf.x, alertHalf.y), alertCorner), radius, navShare);
    litShare = mix(alertLit, litShare, navShare);
    spotShare = mix(alertSpot, spotShare, navShare);
    share *= navShare;
  }
  vec2 normal = length(blended) > 0.0001 ? normalize(blended) : dockNormal;
  return NavShape(d, normal, shapeCenter, halfSize, touch, glow, radius, litShare, spotShare, share, navShare, dockDistance, buttonDistance);
}
`,S=e=>`#version 300 es
${e}
precision highp float;
out vec4 outColor;
${b}
${y}
${x}
uniform float opaqueGround;
uniform vec2 center;
uniform vec2 size;
uniform float strength;
uniform vec2 centerScale;
uniform float edgeScale;
uniform float centerFade;
uniform float edgeFalloff;
uniform float bezel;
uniform float aberration;
uniform float rim;
uniform float pixel;
uniform float underlay;
uniform float dark;
uniform float tint;
uniform float highlight;
uniform float shadow;
uniform float shadowRadius;
uniform float shadowBand;
uniform float shadowOffset;
uniform float presence;
uniform float shade;
uniform float blur;
uniform vec2 lensRest;
uniform vec2 lensGrow;
uniform vec3 slots;
uniform float fringeReach;
uniform vec2 plainGrow;
uniform float dockBarLift;
uniform vec4 pressLight;
uniform float pressSpot;
uniform float pressRimWidth;
uniform float glowFalloff;
uniform float glowReach;
uniform float dockGain;
uniform vec3 dockPress;
uniform float dockProgress;
uniform float dockFalloff;
uniform float dockReach;
uniform vec3 barLift;
uniform float barGain;
uniform float barCurve;
uniform float barSaturation;
uniform float barSoftness;
uniform float barCenterScale;
uniform int frostLive;
uniform float frostShare;
uniform sampler2D frostTexture;
uniform vec2 frostOrigin;
uniform vec2 frostSize;
uniform float frostRing;
uniform sampler2D trackFrostTexture;
uniform vec2 trackFrostOrigin;
uniform vec2 trackFrostSize;
uniform vec4 trackGroove;
uniform float trackFillEnd;
uniform vec4 trackFill;
uniform vec4 trackGrooveColor;
uniform float appearAlpha;

const int barMaterial = 0;
const int trackMaterial = 1;

vec4 surfaceAt(vec2 at) {
  return vec4(scene(at / scale), 1.0);
}

vec3 frostedBehind(vec2 base, vec2 shiftRed, vec2 shiftGreen, vec2 shiftBlue, float spread, float fringe, int material) {
  bool isTrack = material == trackMaterial && trackSharesFrost == 0;
  vec2 origin = isTrack ? trackFrostOrigin : frostOrigin;
  vec2 span = isTrack ? trackFrostSize : frostSize;
  float ring = isTrack ? 0.0 : frostRing;
  if (spread > 0.0) {
    vec2 pR = ((base + shiftRed) / scale - origin) / span;
    vec2 pG = ((base + shiftGreen) / scale - origin) / span;
    vec2 pB = ((base + shiftBlue) / scale - origin) / span;
    float vR = ring > 0.0 ? fract(1.0 - (pR.y + ring)) : 1.0 - pR.y;
    float vG = ring > 0.0 ? fract(1.0 - (pG.y + ring)) : 1.0 - pG.y;
    float vB = ring > 0.0 ? fract(1.0 - (pB.y + ring)) : 1.0 - pB.y;
    if (isTrack) {
      vec3 middle = texture(trackFrostTexture, vec2(pG.x, vG)).rgb;
      return boundedFringe(vec3(texture(trackFrostTexture, vec2(pR.x, vR)).r, middle.g, texture(trackFrostTexture, vec2(pB.x, vB)).b), middle, fringe);
    }
    vec3 middle = texture(frostTexture, vec2(pG.x, vG)).rgb;
    return boundedFringe(vec3(texture(frostTexture, vec2(pR.x, vR)).r, middle.g, texture(frostTexture, vec2(pB.x, vB)).b), middle, fringe);
  }
  vec2 pG = ((base + shiftGreen) / scale - origin) / span;
  float vG = ring > 0.0 ? fract(1.0 - (pG.y + ring)) : 1.0 - pG.y;
  return isTrack ? texture(trackFrostTexture, vec2(pG.x, vG)).rgb : texture(frostTexture, vec2(pG.x, vG)).rgb;
}

vec3 softenedBehind(vec2 base, vec2 shiftRed, vec2 shiftGreen, vec2 shiftBlue, float spread, float fringe, float softness) {
  bool sharp = softness == 0.0;
  int taps = sharp ? 1 : 4;
  int channels = spread > 0.0 ? 3 : 1;
  vec3 seen = vec3(0.0);
  for (int tap = 0; tap < taps; tap += 1) {
    vec2 nudge = vec2(tap < 2 ? -softness : softness, tap == 0 || tap == 2 ? -softness : softness);
    vec3 tapped = vec3(0.0);
    vec3 middle = vec3(0.0);
    for (int channel = 0; channel < channels; channel += 1) {
      vec2 shift = channels == 1 || channel == 1 ? shiftGreen : channel == 0 ? shiftRed : shiftBlue;
      vec2 at = base + shift;
      if (!sharp) at += nudge;
      vec3 sampled = scene(at / scale);
      if (channels == 1 || channel == 1) middle = sampled;
      if (channels == 1) tapped = sampled;
      else tapped[channel] = sampled[channel];
    }
    tapped = boundedFringe(tapped, middle, fringe);
    if (sharp) return tapped;
    seen += tapped;
  }
  return seen * 0.25;
}

vec3 bodyTone(vec3 seen, float lifted, int material) {
  bool clear = material == trackMaterial;
  vec3 lift = clear ? trackLift : barLift;
  float gain = clear ? trackGain : barGain;
  float curve = clear ? trackCurve : barCurve;
  float saturation = clear ? trackSaturation : barSaturation;
  vec3 weights = vec3(0.2126, 0.7152, 0.0722);
  float luma = dot(seen, weights);
  vec3 toned = seen + lift * lifted + luma * (gain - curve * luma) - luma;
  float tonedLuma = dot(toned, weights);
  return clamp(vec3(tonedLuma) + (toned - vec3(tonedLuma)) * saturation, 0.0, 1.0);
}

vec2 lensOf(int material) {
  if (material == trackMaterial) return trackLens();
  return barLens();
}

float fringeOf(int material) {
  if (material == trackMaterial) return trackFringe;
  return barFringe;
}

float frostShareOf(int material) {
  if (material == trackMaterial && trackSharesFrost == 0) return trackFrostShare;
  return frostShare;
}

bool isFrostLive(int material) {
  if (material == trackMaterial && trackSharesFrost == 0) return trackFrostLive == 1;
  return frostLive == 1;
}

vec3 glassBody(vec2 at, vec2 shapeCenter, vec2 normal, float d, float radius, vec2 touch, float glow, float lit, float spot, float barLiftShare, float finish, float bend, int material) {
  vec2 p = at - shapeCenter;
  float within = max(-d, 0.0);
  vec2 inner = barCenterScale == 1.0 || bend == 0.0 ? p : p + normal * (radius - within) * (1.0 / barCenterScale - 1.0) * bend;
  vec2 shiftGreen;
  float spread;
  float edge;
  glassRefraction(p, normal, within, radius, bend, lensOf(material), shiftGreen, spread, edge);
  vec2 shiftRed = spread > 0.0 ? shiftGreen * (1.0 - spread) : vec2(0.0);
  vec2 shiftBlue = spread > 0.0 ? shiftGreen * (1.0 + spread) : vec2(0.0);
  vec2 base = shapeCenter + inner;
  float softness = material == trackMaterial ? trackSoftness + trackSoftening() * trackDissolve.z : barSoftness + appearDissolve.x * appearDissolve.z;
  float fringe = fringeOf(material);
  vec3 seen = isFrostLive(material) ? frostedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, fringe, material) : softenedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, fringe, softness);
  float frostedShare = frostShareOf(material);
  if (frostedShare < 1.0 && isFrostLive(material)) {
    seen = mix(softenedBehind(base, shiftRed, shiftGreen, shiftBlue, spread, fringe, softness), seen, frostedShare);
  }
  seen = bodyTone(seen, 1.0 - pressLight.y * lit, material);
  if (glow > 0.0) {
    float away = clamp(length(at - touch) / max(glowReach, 1.0), 0.0, 1.0);
    seen = min(seen * (1.0 + glow * (1.0 - glowFalloff * away)), vec3(1.0));
  }
  if (dockBarLift * barLiftShare > 0.0) {
    seen = min(seen + dockBarLift * barLiftShare, vec3(1.0));
  }
  seen = glassFinish(seen, normal, within, finish);
  if (lit > 0.0 || spot > 0.0) {
    seen += (1.0 - seen) * min(lit * max(pressLight.w, pressLight.z * (1.0 - smoothstep(0.0, max(pressRimWidth, 1.0), within))) + spot * pressSpot, 1.0);
  }
  return seen;
}

vec4 trackInkAt(vec2 at, float sigma) {
  vec2 grooveHalf = trackGroove.zw;
  if (grooveHalf.x <= 0.0 || grooveHalf.y <= 0.0) return vec4(0.0);
  vec2 grooveCenter = trackGroove.xy;
  float grooveRadius = min(grooveHalf.x, grooveHalf.y);
  float groove = capsule(at - grooveCenter, grooveHalf, grooveRadius);
  float leading = grooveCenter.x - grooveHalf.x - grooveRadius * 2.0;
  vec2 fillHalf = vec2(max(trackFillEnd - leading, 0.0) * 0.5, grooveHalf.y);
  float fill = fillHalf.x > 0.0 ? max(groove, capsule(at - vec2(leading + fillHalf.x, grooveCenter.y), fillHalf, min(fillHalf.x, fillHalf.y))) : 1.0;
  vec4 filled = trackFill * blurredCover(fill, grooveHalf.y, sigma);
  vec4 grooved = trackGrooveColor * blurredCover(groove, grooveHalf.y, sigma);
  return (filled + grooved * (1.0 - filled.a)) * inkShown();
}

vec4 trackLayerWithShape(vec2 at, float trackDistance, vec2 trackNormal, bool hasUnder, vec3 under) {
  vec2 trackHalf = trackSize * 0.5;
  float trackRadius = min(min(trackHalf.x, trackHalf.y), trackCorner);
  float softening = trackSoftening();
  float rim = glassEdgeWidth / (glassEdgeWidth + softening);
  float cover = insetCover(trackDistance, softening) * trackAlpha;
  if (cover >= 1.0) {
    vec3 body = glassBody(at, trackCenter, trackNormal, trackDistance, trackRadius, trackCenter, 0.0, 0.0, 0.0, 0.0, rim, trackBend(), trackMaterial);
    vec4 ink = trackInkAt(at, softening);
    return vec4(ink.rgb + body * (1.0 - ink.a), 1.0);
  }
  float resting = clamp(0.5 - trackDistance, 0.0, 1.0);
  float castDistance = capsule(at - trackCenter - vec2(0.0, trackShadow.z), trackHalf, trackRadius);
  float shade = trackShadow.x * trackAlpha * (1.0 - gaussianEdge(castDistance / max(trackShadow.y, 0.001))) * (1.0 - resting);
  float trackRim = glassHairline(trackNormal, trackDistance) * trackAlpha * rim;
  float darken = shade;
  if (trackRim > 0.0) {
    vec3 behind = hasUnder ? under : scene(at / scale);
    vec3 hairline = min(vec3(trackRim), behind) / max(behind, vec3(0.004));
    darken = 1.0 - (1.0 - shade) * (1.0 - clamp(max(hairline.r, max(hairline.g, hairline.b)), 0.0, 1.0));
  }
  vec4 layer = vec4(0.0, 0.0, 0.0, darken);
  if (cover <= 0.0) return layer;
  vec3 body = glassBody(at, trackCenter, trackNormal, trackDistance, trackRadius, trackCenter, 0.0, 0.0, 0.0, 0.0, rim, trackBend(), trackMaterial);
  vec4 ink = trackInkAt(at, softening);
  body = ink.rgb + body * (1.0 - ink.a);
  return vec4(body * cover, cover) + layer * (1.0 - cover);
}

vec4 trackLayer(vec2 at, vec3 under) {
  if (trackSize.x <= 0.0) return vec4(0.0);
  vec2 trackNormal;
  float trackDistance = shapeDistance(at - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
  return trackLayerWithShape(at, trackDistance, trackNormal, true, under);
}

vec4 barGround(vec2 at, NavShape shape) {
  float d = shape.d;
  vec2 normal = shape.normal;
  vec2 touch = shape.touch;
  float navShare = shape.navShare;
  float fade = mix(alertFade.x, 1.0, navShare);
  float softening = appearDissolve.x + alertFade.y * (1.0 - navShare);
  float cover = insetCover(d, softening) * fade;
  float rim = glassEdgeWidth / (glassEdgeWidth + softening);
  vec4 behind = vec4(0.0, 0.0, 0.0, 1.0);
  if (cover < 1.0) {
    behind = surfaceAt(at);
    vec4 track = trackLayer(at, behind.rgb);
    behind.rgb = behind.rgb * (1.0 - track.a) + track.rgb;
    behind.rgb *= 1.0 - barCast(at) * (1.0 - cover);
    behind.rgb = max(behind.rgb - glassHairline(normal, d) * rim * fade, vec3(0.0));
  }
  if (cover <= 0.0) {
    return behind;
  }
  vec2 fromTouch = (at - touch) / max(pressLight.x, 1.0);
  float spot = shape.spot > 0.0 ? shape.spot * exp(-0.5 * dot(fromTouch, fromTouch)) : 0.0;
  vec3 seen = glassBody(at, shape.center, normal, d, shape.radius, touch, shape.glow, shape.lit, spot, shape.share, rim, 1.0 - appearDissolve.y, barMaterial);
  if (alertGlyph.x > 0.0) seen = mix(seen, alertInk, alertGlyphCover(at));
  return vec4(cover < 1.0 ? mix(behind.rgb, seen, cover) : seen, 1.0);
}

vec4 barGround(vec2 at) {
  return barGround(at, navShapeAt(at));
}

#if !defined(GROUND_FILL) && !defined(NO_LENS)
vec4 lensGlow(vec4 ground, vec2 at) {
  if (dockProgress <= 0.0) return ground;
  float cover = dockCover(at);
  if (cover <= 0.0) return ground;
  float away = clamp(length(at - center) / max(dockReach, 1.0), 0.0, 1.0);
  vec3 lift = clamp(dockPress * dockProgress * (1.0 - dockFalloff * away) + (dockGain - 1.0) * dockProgress, 0.0, 1.0);
  vec3 shown = ground.rgb + (1.0 - ground.rgb) * lift;
  return vec4(mix(ground.rgb, shown, cover), ground.a);
}

vec4 softSurface(vec2 at, vec2 along, vec2 across, float spread) {
  int taps = spread < 0.5 ? 1 : 5;
  vec4 sum = vec4(0.0);
  for (int tap = 0; tap < taps; tap += 1) {
    vec2 axis = tap < 3 ? along : across;
    vec2 tapAt = tap == 0 ? at : tap == 1 || tap == 3 ? at + axis * spread : at - axis * spread;
    vec4 sampled = barGround(tapAt);
    if (taps == 1) return sampled;
    sum += tap == 0 ? sampled * 2.0 : sampled;
  }
  return sum / 6.0;
}

vec4 filledAt(vec2 at) {
  if (contentLayers.x > 0.5) return dockLayerAt(at, 1.0);
  bool beside = dot(at, iconSplit.xy) > iconSplit.z;
  vec2 anchor = beside ? buttonCenter : dockCenter;
  vec2 grown = beside ? buttonGrow : barGrow;
  vec2 rest = beside ? buttonRest : dockRest;
  vec2 spot = rest + (at - anchor) / grown;
  if (beside) {
    return revealedAt((spot - iconOrigin) * iconTexel);
  }
  float nearest = floor((spot.x - slots.x) / slots.y);
  vec4 result = vec4(0.0);
  for (int step = 0; step < 2; step += 1) {
    float index = nearest + float(step);
    if (index < 0.0 || index > slots.z - 1.0) {
      continue;
    }
    vec2 item = vec2(slots.x + index * slots.y, rest.y);
    vec2 local = (spot - item) / plainGrow;
    if (abs(local.x) > slots.y * 0.5) {
      continue;
    }
    vec4 glyph = revealedAt((item + local - iconOrigin) * iconTexel);
    result = glyph + result * (1.0 - glyph.a);
  }
  return result;
}

vec4 lensSource(vec2 at, vec2 glyphAt, vec2 along, vec2 across, float spread) {
  vec4 ground = overPill(lensGlow(softSurface(at, along, across, spread), at), at);
  vec4 filled = filledAt(glyphAt);
  return vec4(filled.rgb + ground.rgb * (1.0 - filled.a), 1.0);
}

float lensShadowAt(vec2 here) {
  if (shadow <= 0.0) return 0.0;
  vec2 halfSize = size * 0.5;
  float radius = min(halfSize.x, halfSize.y);
  if (radius <= 0.0) return 0.0;
  vec2 p = here - center;
  vec2 dropped = abs(p - vec2(0.0, shadowOffset)) - (halfSize - radius);
  float dropDistance = length(max(dropped, 0.0)) + min(max(dropped.x, dropped.y), 0.0) - radius;
  float sigma = max(shadowRadius, 0.001);
  float ring = gaussianEdge((dropDistance + shadowBand) / sigma) - gaussianEdge(dropDistance / sigma);
  return shadow * ring;
}
#endif

vec3 navColor(vec2 here, NavShape shape) {
#ifdef GROUND_FILL
  return barGround(here, shape).rgb;
#elif defined(NO_LENS)
  vec4 plainGround = overPill(barGround(here, shape), here);
  vec4 plainIcons = shape.d < 1.0 ? iconsAt(here, pillCoverage(here), shape.dockDistance, shape.buttonDistance) : vec4(0.0);
  return plainIcons.rgb + plainGround.rgb * (1.0 - plainIcons.a);
#else
  vec2 halfSize = size * 0.5;
  vec2 p = here - center;
  float radius = min(halfSize.x, halfSize.y);
  vec2 q = abs(p) - (halfSize - radius);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
  float coverage = radius > 0.0 ? clamp(0.5 - d, 0.0, 1.0) : 0.0;
  bool lensFull = presence > 0.0 && coverage >= 1.0;
  vec3 shaded = vec3(0.0);
  if (!lensFull) {
    vec4 plainGround = overPill(barGround(here, shape), here);
    vec4 plainIcons = shape.d < 1.0 ? iconsAt(here, pillCoverage(here), shape.dockDistance, shape.buttonDistance) * (1.0 - (presence > 0.0 ? coverage : 0.0)) : vec4(0.0);
    vec3 plain = plainIcons.rgb + plainGround.rgb * (1.0 - plainIcons.a);
    shaded = plain;
    if (radius > 0.0 && shadow > 0.0) {
      vec2 dropped = abs(p - vec2(0.0, shadowOffset)) - (halfSize - radius);
      float dropDistance = length(max(dropped, 0.0)) + min(max(dropped.x, dropped.y), 0.0) - radius;
      float sigma = max(shadowRadius, 0.001);
      float ring = gaussianEdge((dropDistance + shadowBand) / sigma) - gaussianEdge(dropDistance / sigma);
      shaded = plain * (1.0 - shadow * ring * (1.0 - coverage));
    }
    if (presence <= 0.0 || coverage <= 0.0) {
      return shaded;
    }
  }
  float bend = strength;
  float within = max(-d, 0.0);
  vec2 spine = max(q, 0.0);
  vec2 normal = vec2(0.0, 1.0);
  if (length(spine) > 0.0001) {
    normal = normalize(spine) * sign(p + vec2(0.00001));
  } else if (q.x > q.y) {
    normal = vec2(sign(p.x + 0.00001), 0.0);
  } else {
    normal = vec2(0.0, sign(p.y + 0.00001));
  }
  float band = clamp(bezel, 1.0, radius);
  float edge = 1.0 - clamp(within / band, 0.0, 1.0);
  float curve = edge > 0.0 ? pow(edge, edgeFalloff) : 0.0;
  float fade = centerFade > 0.0 ? smoothstep(0.0, max(centerFade, 0.001), within) : 1.0;
  vec2 inner = p * mix(vec2(1.0), mix(vec2(1.0), 1.0 / centerScale, bend), fade);
  vec2 glyphInner = p;
  float pull = band * (edgeScale - 1.0) * curve * bend;
  float split = aberration * fringeReach * curve * bend;
  vec2 tangent = vec2(-normal.y, normal.x);
  float swirl = swirlAmount != 0.0 ? swirlAmount * sin(dot(p, tangent) / max(radius, 1.0) * 3.14159) * curve * bend : 0.0;
  vec2 shiftGreen = normal * pull + tangent * swirl * pull * swirlShare;
  vec2 shiftRed = shiftGreen - normal * split;
  vec2 shiftBlue = shiftGreen + normal * split;
  float soften = blur * curve * bend;
  vec3 ground = vec3(0.0);
  int channels = split > 0.0 ? 3 : 1;
  for (int channel = 0; channel < channels; channel += 1) {
    vec2 shift = channels == 1 || channel == 1 ? shiftGreen : channel == 0 ? shiftRed : shiftBlue;
    vec3 sampled = lensSource(center + inner + shift, center + glyphInner + shift, normal, tangent, soften).rgb;
    if (channels == 1) ground = sampled;
    else ground[channel] = sampled[channel];
  }
  ground *= underlay;
  vec3 seen = ground;
  float lineAlpha = (1.0 - smoothstep(0.0, pixel * 0.9, within)) * 0.45 * rim * smoothstep(0.0, 0.35, bend);
  vec3 edgeColor = mix(vec3(0.7, 0.7, 0.72), vec3(0.75, 0.75, 0.78), dark);
  float glassy = presence;
  vec3 tintColor = mix(vec3(0.97, 0.97, 0.98), vec3(0.62, 0.62, 0.64), dark);
  float tintAlpha = clamp(tint * glassy, 0.0, 1.0);
  seen = seen * (1.0 - tintAlpha) + tintColor * tintAlpha;
  float bent = pow(1.0 - clamp(within / max(radius * 0.45, 1.0), 0.0, 1.0), 2.0);
  float darken = clamp(shade * glassy * bent, 0.0, 1.0);
  seen = seen * (1.0 - darken);
  float top = smoothstep(0.1, 1.0, -p.y / max(halfSize.y, 1.0));
  float sheen = clamp(highlight * glassy * top * (1.0 - smoothstep(0.0, radius * 0.7, within)), 0.0, 1.0);
  seen = seen * (1.0 - sheen) + sheen;
  vec3 lens = glassFinish(seen, normal, within, smoothstep(0.0, 0.35, bend));
  lens = lens * (1.0 - lineAlpha) + edgeColor * lineAlpha;
  return lensFull ? lens : mix(shaded, lens, coverage);
#endif
}

float navCover(vec2 here, NavShape shape) {
  float joined = shape.d;
#if defined(GROUND_FILL) || defined(NO_LENS)
  return clamp(0.5 - joined, 0.0, 1.0);
#else
  vec2 lensHalf = size * 0.5;
  float lensDistance = presence > 0.0 ? capsule(here - center, lensHalf, min(lensHalf.x, lensHalf.y)) : 1.0;
  return max(clamp(0.5 - joined, 0.0, 1.0), clamp(0.5 - lensDistance, 0.0, 1.0));
#endif
}

#ifdef GROUND_READ
uniform sampler2D groundTexture;

vec4 overTrackInk(vec4 ground, vec2 here) {
  if (trackSize.x <= 0.0) return ground;
  vec2 trackNormal;
  float trackDistance = shapeDistance(here - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
  float softening = trackSoftening();
  float cover = insetCover(trackDistance, softening) * trackAlpha;
  if (cover <= 0.0) return ground;
  vec4 ink = trackInkAt(here, softening) * cover;
  return vec4(ink.rgb + ground.rgb * (1.0 - ink.a), ground.a);
}

vec4 overAlertGlyph(vec4 ground, vec2 here) {
  if (!hasAlert() || alertGlyph.x <= 0.0) return ground;
  float glyph = alertGlyphCover(here);
  if (glyph <= 0.0) return ground;
  NavShape shape = navShapeAt(here);
  float fade = mix(alertFade.x, 1.0, shape.navShare);
  float softening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
  float cover = insetCover(shape.d, softening) * fade;
  return vec4(mix(ground.rgb, alertInk, glyph * cover), ground.a);
}

float navRimAt(vec2 here, float nearest) {
  float reach = glassEdgeWidth + mergeRadius + 1.0;
  if (nearest <= -reach || nearest >= reach) return 0.0;
  NavShape shape = navShapeAt(here);
  float fade = mix(alertFade.x, 1.0, shape.navShare);
  float softening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
  return glassHairline(shape.normal, shape.d) * (glassEdgeWidth / (glassEdgeWidth + softening)) * fade;
}

float trackRimAt(vec2 here) {
  if (trackSize.x <= 0.0) return 0.0;
  vec2 trackNormal;
  float trackDistance = shapeDistance(here - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
  return glassHairline(trackNormal, trackDistance) * trackAlpha * (glassEdgeWidth / (glassEdgeWidth + trackSoftening()));
}

vec4 overRims(vec4 ground, vec2 here, float dockDistance, float buttonDistance) {
  float nearest = min(dockDistance, buttonDistance);
  if (hasAlert()) {
    vec2 alertNormal;
    nearest = min(nearest, alertDistance(here, alertNormal));
  }
  float rim = navRimAt(here, nearest) + trackRimAt(here);
  if (rim <= 0.0) return ground;
  if (ground.a >= 0.999) return vec4(max(ground.rgb - rim, vec3(0.0)), 1.0);
  vec3 under = scene(here / scale);
  vec3 seen = max(under * (1.0 - ground.a) + ground.rgb - rim * appearAlpha, vec3(0.0));
  vec3 gone = (under - seen) / max(under, vec3(0.004));
  return vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0));
}

void main() {
  vec2 here = vec2(gl_FragCoord.x, view.y * scale - gl_FragCoord.y);
  vec2 dockHalf = dockSize * 0.5;
  vec2 buttonHalf = buttonSize * 0.5;
  float dockDistance = capsule(here - dockCenter, dockHalf, min(min(dockHalf.x, dockHalf.y), dockCorner));
  float buttonDistance = capsule(here - buttonCenter, buttonHalf, min(buttonHalf.x, buttonHalf.y));
  vec4 material = texture(groundTexture, gl_FragCoord.xy * materialScale / vec2(textureSize(groundTexture, 0)));
  vec4 inked = materialScale.x < 1.0 ? overRims(overAlertGlyph(overTrackInk(material, here), here), here, dockDistance, buttonDistance) : material;
  vec4 ground = overPill(inked, here);
  if (min(dockDistance, buttonDistance) >= 1.0) {
    outColor = ground;
    return;
  }
  vec4 icons = iconsAt(here, pillCoverage(here), dockDistance, buttonDistance);
  outColor = icons + ground * (1.0 - icons.a);
}
#else
void main() {
#ifdef GROUND_FILL
  vec2 fragment = gl_FragCoord.xy / materialScale;
#else
  vec2 fragment = gl_FragCoord.xy;
#endif
  vec2 p = vec2(fragment.x / scale, view.y - fragment.y / scale);
  vec2 here = p * scale;
  NavShape shape = navShapeAt(here);
  float navShown = navCover(here, shape);
  vec2 trackNormal = vec2(0.0, 1.0);
  float trackDistance = 1.0;
  float trackShown = 0.0;
  if (trackSize.x > 0.0) {
    trackDistance = shapeDistance(here - trackCenter, trackSize * 0.5, trackCorner, trackNormal);
    trackShown = insetCover(trackDistance, trackSoftening()) * trackAlpha;
  }
  if (opaqueGround < 0.5 && navShown <= 0.0 && trackShown > 0.0) {
    vec4 track = trackLayerWithShape(here, trackDistance, trackNormal, false, vec3(0.0));
    float castShade = barCast(here);
    outColor = vec4(track.rgb * (1.0 - castShade), 1.0 - (1.0 - track.a) * (1.0 - castShade)) * appearAlpha;
    return;
  }
  if (opaqueGround < 0.5 && navShown <= 0.0 && trackShown <= 0.0 && (contentLayers.x > 0.5 || pillAlpha <= 0.0)) {
    float trackShade = 0.0;
    float trackRim = 0.0;
    if (trackSize.x > 0.0) {
      vec2 trackHalf = trackSize * 0.5;
      float trackRadius = min(min(trackHalf.x, trackHalf.y), trackCorner);
      float softening = trackSoftening();
      float tRim = glassEdgeWidth / (glassEdgeWidth + softening);
      float castD = capsule(here - trackCenter - vec2(0.0, trackShadow.z), trackHalf, trackRadius);
      trackShade = trackShadow.x * trackAlpha * (1.0 - gaussianEdge(castD / max(trackShadow.y, 0.001)));
      trackRim = glassHairline(trackNormal, trackDistance) * trackAlpha * tRim;
    }
    float barShade = barCast(here);
    float fade = mix(alertFade.x, 1.0, shape.navShare);
    float navSoftening = appearDissolve.x + alertFade.y * (1.0 - shape.navShare);
    float navRim = glassHairline(shape.normal, shape.d) * (glassEdgeWidth / (glassEdgeWidth + navSoftening)) * fade;
    float lensShade = 0.0;
#if !defined(GROUND_FILL) && !defined(NO_LENS)
    lensShade = lensShadowAt(here);
#endif
    if (trackRim <= 0.0 && navRim <= 0.0) {
      float alpha = 1.0 - (1.0 - trackShade) * (1.0 - barShade) * (1.0 - lensShade);
      outColor = vec4(0.0, 0.0, 0.0, clamp(alpha, 0.0, 1.0)) * appearAlpha;
      return;
    }
    vec3 under = scene(p);
    vec3 tHair = trackRim > 0.0 ? min(vec3(trackRim), under) / max(under, vec3(0.004)) : vec3(0.0);
    float trackDark = 1.0 - (1.0 - trackShade) * (1.0 - clamp(max(tHair.r, max(tHair.g, tHair.b)), 0.0, 1.0));
    vec3 shaded = max(under * (1.0 - trackDark) * (1.0 - barShade) - navRim, vec3(0.0)) * (1.0 - lensShade);
    vec3 gone = (under - shaded) / max(under, vec3(0.004));
    outColor = vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0)) * appearAlpha;
    return;
  }
  vec3 color = navColor(here, shape);
  if (max(navShown, trackShown) <= 0.0) {
    if (opaqueGround > 0.5) {
      outColor = vec4(color, 1.0) * appearAlpha;
      return;
    }
    vec3 under = scene(p);
    vec3 gone = (under - color) / max(under, vec3(0.004));
    outColor = vec4(0.0, 0.0, 0.0, clamp(max(gone.r, max(gone.g, gone.b)), 0.0, 1.0)) * appearAlpha;
    return;
  }
  outColor = vec4(color, 1.0) * appearAlpha;
}
#endif`;S(``),S(`#define NO_LENS`),S(`#define GROUND_FILL`),S(`#define NO_LENS
#define GROUND_READ`);var C=({scale:e,width:t,height:n,pixels:r,strip:i,extent:a,bar:o,platterHeight:s,rowY:c,searchRect:l,firstSlot:u,count:d,restBand:f})=>({restBand:f??null,scale:e,width:t,height:n,pixels:r,strip:i,extent:a,bar:o,platterHeight:s,rowY:c,searchRect:l,firstSlot:u,count:d}),w=(e,t,n)=>{let{pixels:r,scale:i,width:a,height:o}=n,s=t.underlay;e.width=r.width,e.height=r.height;let c=e.getContext(`2d`,{alpha:!1});if(!c)throw Error(`The underlay needs a 2D canvas context`);c.fillStyle=s.ground,c.fillRect(0,0,r.width,r.height),c.fillStyle=s.line;let l=Math.max(1,Math.round(s.lineWidth*i)),u=e=>e/2%s.spacing;for(let e=u(a);e<a;e+=s.spacing)c.fillRect(Math.round(e*i),0,l,r.height);for(let e=u(o);e<o;e+=s.spacing)c.fillRect(0,Math.round(e*i),r.width,l)},T=()=>{let e={heldAt:null,heldMs:0};return{time:t=>(e.heldAt??t)-e.heldMs,hold:t=>{e.heldAt===null&&(e.heldAt=t)},resume:t=>{e.heldAt!==null&&(e.heldMs+=t-e.heldAt,e.heldAt=null)}}},E=`(prefers-reduced-motion: reduce)`,D=({spec:e,period:t,scale:n,msPerSecond:r,target:i,signal:a,draw:o})=>{let s=matchMedia(E),c=v(i),l={frame:0,parkTimer:0},u=T(),d=e=>Math.round((e%t+t)%t*n)/n,f=n=>{if(s.matches)return{x:0,y:0};let i=n/r*e.cellsPerSecond*t;return{x:d(i*e.direction.x),y:d(i*e.direction.y)}},p=()=>f(u.time(c.now())),m=()=>c.isPresent()&&!s.matches&&!a.aborted,h=()=>{l.parkTimer!==0&&(window.clearTimeout(l.parkTimer),l.parkTimer=0)},y=()=>{h(),l.parkTimer=window.setTimeout(()=>{if(l.parkTimer=0,m()){if(_.pointsPerSecond(performance.now())>e.pausePointsPerSecond)return y();l.frame===0&&(l.frame=c.requestFrame(b))}},g.sampleWindowMs)},b=()=>{if(l.frame=0,!m())return;let t=c.now();_.pointsPerSecond(performance.now())>e.pausePointsPerSecond?(u.hold(t),y()):(u.resume(t),o(p()),l.frame=c.requestFrame(b))},x=()=>{u.resume(c.now()),C()},S=()=>{u.hold(c.now()),C()},C=()=>{m()?(h(),l.frame===0&&(l.frame=c.requestFrame(b))):(h(),c.cancelFrame(l.frame),l.frame=0,s.matches&&!a.aborted&&o(p()))},w=c.subscribe(e=>e?x():S());return s.addEventListener(`change`,C,{signal:a}),a.addEventListener(`abort`,()=>{w(),h(),c.cancelFrame(l.frame)}),x(),{currentOffset:p}},O=`shaders`,k={x:0,y:0},A=({stage:t,selected:o,presented:s})=>{let{stageWidth:p,config:g,geometry:_}=m(t),v=c(g,_,o),y=l(g,_,v),b=f(t);w(b,g,_);let x={underlay:b,coverage:h(g,_),tint:u(g.colors)},S=f(t),T=d({link:n(S,`plain`,null),config:g,geometry:C(_),textures:x,coverage:`stage`,track:null,label:O,underlaid:null,primed:null,presented:r(s)}),E=a(i,S);return T.serveRefraction(E.port),{stageWidth:p,config:g,geometry:_,input:v,dock:y,underlay:b,canvas:S,glass:T,refraction:E,scheme:e(),scale:_.scale}},j=new WeakMap,M=n=>{let r=j.get(n);return!r||r.adopted||r.stageWidth!==p(n)||r.scale!==t().device||r.scheme!==e()?null:(r.adopted=!0,j.delete(n),n.append(r.underlay,r.canvas),r)},N=e=>{let t=new AbortController,{signal:n}=t,{stage:r,rateMarkHost:i}=e,a=M(r),{stageWidth:c,config:l,geometry:u,input:d,dock:f,glass:p,refraction:m}=a??A(e);a&&e.presented();let{msPerSecond:h,displayHz:g}=l.loop,_=h/g/2,v=h/l.underlay.pan.idleFramesPerSecond-_,y={frame:f.advance(0,performance.now()),renderedAt:0},b=(e,t)=>{y.frame=e,y.renderedAt=t,p.panUnderlay(x.currentOffset()),o.time(`shaders frame`,()=>p.render(e))},x=D({spec:l.underlay.pan,period:l.underlay.spacing,scale:u.scale,msPerSecond:h,target:r,signal:n,draw:e=>{let t=performance.now();t-y.renderedAt<v||(y.renderedAt=t,p.panUnderlay(e),o.time(`shaders frame`,()=>p.render(y.frame)))}});return b(y.frame,performance.now()),s({stage:r,rateMarkHost:i,config:l,geometry:u,input:d,signal:n,motion:{isAnimating:f.isMoving,advance:(e,t)=>b(f.advance(e,t),t)},watch:null,trace:null}),{teardown:()=>(t.abort(),m.dispose(),p.dispose(),r.replaceChildren(),d.gesture.selected),stageWidth:c}},P=e=>{let t={...A(e),adopted:!1},n=e.stage.parentElement;n&&j.set(n,t);let{stageWidth:r,dock:i,glass:a,refraction:o}=t;return a.panUnderlay(k),a.render(i.advance(0,performance.now())),{teardown:()=>(n&&j.get(n)===t&&j.delete(n),t.adopted?(e.stage.replaceChildren(),e.selected):(o.dispose(),a.dispose(),e.stage.replaceChildren(),e.selected)),stageWidth:r}};export{N as boot,P as paint};