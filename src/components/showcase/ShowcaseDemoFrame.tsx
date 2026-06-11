"use client";

import type { ReactNode } from "react";
import { cls } from "./classes";

/** Colorful backdrop matching the reference demo-bg aesthetic */
const DEMO_BG =
  "https://images.unsplash.com/photo-1557683316-973673baf926?w=1600&q=80";

export function ShowcaseDemoFrame({
  children,
  borderRadius = 25,
  dark = false,
  caption,
  contentClassName,
  fullBleed = false,
}: {
  children: ReactNode;
  borderRadius?: number;
  dark?: boolean;
  caption?: string;
  contentClassName?: string;
  fullBleed?: boolean;
}) {
  return (
    <figure
      className={cls.demo.container}
      data-dark={dark ? "true" : "false"}
      style={
        {
          "--demo-bg": `url(${DEMO_BG})`,
          "--demo-bg-dark": `url(${DEMO_BG})`,
        } as React.CSSProperties
      }
    >
      <div
        className={
          contentClassName
            ? `${cls.demo.content} ${contentClassName}`
            : cls.demo.content
        }
      >
        {fullBleed ? (
          children
        ) : (
          <div
            className={cls.stage}
            style={{ borderRadius: `${borderRadius}px` }}
          >
            {children}
          </div>
        )}
      </div>
      {caption ? (
        <figcaption className="styles-module-scss-module__wHpXFq__caption">
          <p>{caption}</p>
        </figcaption>
      ) : null}
    </figure>
  );
}
