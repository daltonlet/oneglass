"use client";

import {
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { RefractionGroupContext } from "../../context/RefractionGroupContext";

export function RefractionGroup({
  children,
  flexDirection = "column",
  gap = 0,
  className,
  style,
  ...rest
}: {
  children: ReactNode;
  flexDirection?: CSSProperties["flexDirection"];
  gap?: number;
  className?: string;
  style?: CSSProperties;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className" | "style">) {
  return (
    <RefractionGroupContext.Provider
      value={{
        inGroup: true,
        gap,
      }}
    >
      <div
        {...rest}
        className={className}
        style={{
          display: "flex",
          flexDirection,
          ...(gap !== 0 ? { gap } : {}),
          ...style,
        }}
      >
        {children}
      </div>
    </RefractionGroupContext.Provider>
  );
}
