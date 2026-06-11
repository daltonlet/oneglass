"use client";

import type { CSSProperties, ReactNode } from "react";

export function ShowcaseSection({
  title,
  description,
  children,
  previewStyle,
}: {
  title: string;
  description: string;
  children: ReactNode;
  previewStyle?: CSSProperties;
}) {
  return (
    <section
      style={{
        display: "grid",
        gridTemplateColumns: "200px 1fr",
        gap: 24,
        alignItems: "center",
        padding: "26px 26px",
        borderRadius: 18,
        background: "rgba(8,8,14,0.42)",
        border: "1px solid rgba(255,255,255,0.08)",
        backdropFilter: "blur(2px)",
        WebkitBackdropFilter: "blur(2px)",
      }}
    >
      <div>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{title}</h2>
        <p
          style={{
            margin: "6px 0 0",
            fontSize: 12.5,
            color: "var(--fg-3)",
            lineHeight: 1.5,
          }}
        >
          {description}
        </p>
      </div>
      <div
        style={{
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          minHeight: 96,
          ...previewStyle,
        }}
      >
        {children}
      </div>
    </section>
  );
}
