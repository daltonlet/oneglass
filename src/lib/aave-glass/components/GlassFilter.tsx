"use client";

import type { Ref } from "react";
import type { LensParams } from "../types";

export interface GlassFilterProps {
  filterRef?: Ref<SVGFilterElement | null>;
  feImageRef?: Ref<SVGFEImageElement>;
  mapMatrixRef?: Ref<SVGFEColorMatrixElement>;
  poolMode?: boolean;
  isIOS: boolean;
  isSafari: boolean;
  filterReady: boolean;
  displacementMapHref: string | undefined;
  colorMatrixValues: string;
  maxScale: number;
  lensParams: LensParams & {
    scaleX: number;
    scaleY: number;
    blurAmount: number;
    chromaAmount: number;
    glowStrength: number;
    edgeStrength: number;
    specularDark: boolean;
    specularStrength: number;
  };
  containerW: number;
  containerH: number;
  hasBlur: boolean;
  isUniformScale: boolean;
}

export function GlassFilter({
  filterRef: e,
  feImageRef: r,
  mapMatrixRef: n,
  poolMode: l,
  isIOS: en,
  isSafari: es,
  filterReady: tz,
  displacementMapHref: tY,
  colorMatrixValues: tO,
  maxScale: tL,
  lensParams: ed,
  containerW: tA,
  containerH: tv,
  hasBlur: t_,
  isUniformScale: tN,
}: GlassFilterProps) {
  let i = l || en || es ? "userSpaceOnUse" : "objectBoundingBox",
    s = !l && t_ ? "blurred" : "SourceGraphic",
    a = (!l && en) || !tN,
    o = a ? "scaledMap" : "map";
  return (
    <filter
      ref={e}
      filterUnits={i}
      primitiveUnits={i}
      colorInterpolationFilters="sRGB"
      x={0}
      y={0}
      width={1}
      height={1}
    >
      {tz && (
        <>
          <feFlood
            floodColor="rgb(128,128,128)"
            floodOpacity="1"
            result="mapBg"
          />
          <feImage
            ref={r}
            data-lens=""
            href={tY}
            preserveAspectRatio="none"
            result="rawMap"
          />
          <feComposite
            in="rawMap"
            in2="mapBg"
            operator="over"
            result="map"
          />
          {a && (
            <feColorMatrix
              ref={n}
              in="map"
              type="matrix"
              values={tO}
              result="scaledMap"
            />
          )}
          {!l &&
            t_ &&
            tA > 0 &&
            tv > 0 && (
              <feGaussianBlur
                in="SourceGraphic"
                stdDeviation={`${ed.blurAmount / tA} ${ed.blurAmount / tv}`}
                result="blurred"
              />
            )}
          {!l && ed.chromaAmount > 0 ? (
            <>
              <feDisplacementMap
                data-lens=""
                in={s}
                in2={o}
                scale={tL * (1 + 0.2 * ed.chromaAmount)}
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feColorMatrix
                type="matrix"
                values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="dispR"
              />
              <feDisplacementMap
                data-lens=""
                in={s}
                in2={o}
                scale={tL * (1 + 0.1 * ed.chromaAmount)}
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"
                result="dispG"
              />
              <feDisplacementMap
                data-lens=""
                in={s}
                in2={o}
                scale={tL}
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"
                result="dispB"
              />
              <feComposite
                in="dispR"
                in2="dispG"
                operator="arithmetic"
                k1="0"
                k2="1"
                k3="1"
                k4="0"
              />
              <feComposite
                in2="dispB"
                operator="arithmetic"
                k1="0"
                k2="1"
                k3="1"
                k4="0"
                result="lensResult"
              />
            </>
          ) : (
            <feDisplacementMap
              data-lens=""
              in={s}
              in2={o}
              scale={tL}
              xChannelSelector="R"
              yChannelSelector="G"
              result="lensResult"
            />
          )}
          {!l &&
            (ed.glowStrength > 0 || ed.edgeStrength > 0) &&
            (ed.specularDark ? (
              <>
                <feColorMatrix
                  in="map"
                  type="matrix"
                  values={`0 0 ${-ed.specularStrength} 0 ${1 + (128 * ed.specularStrength) / 255}  0 0 ${-ed.specularStrength} 0 ${1 + (128 * ed.specularStrength) / 255}  0 0 ${-ed.specularStrength} 0 ${1 + (128 * ed.specularStrength) / 255}  0 0 0 0 1`}
                  result="specMask"
                />
                <feComposite
                  in="specMask"
                  in2="lensResult"
                  operator="arithmetic"
                  k1="1"
                  k2="0"
                  k3="0"
                  k4="0"
                  result="lensResult"
                />
              </>
            ) : (
              <>
                <feColorMatrix
                  in={es ? "rawMap" : "map"}
                  type="matrix"
                  values={
                    "0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 1 0 " + -128 / 255
                  }
                  result="specMask"
                />
                <feComposite
                  in="specMask"
                  in2="lensResult"
                  operator="arithmetic"
                  k1="0"
                  k2={ed.specularStrength}
                  k3="1"
                  k4="0"
                  result="lensResult"
                />
              </>
            ))}
          <feComposite
            in="lensResult"
            in2="rawMap"
            operator="in"
            result="clippedLens"
          />
          <feComposite
            in="SourceGraphic"
            in2="rawMap"
            operator="out"
            result="holedSG"
          />
          <feComposite in="clippedLens" in2="holedSG" operator="over" />
        </>
      )}
    </filter>
  );
}
