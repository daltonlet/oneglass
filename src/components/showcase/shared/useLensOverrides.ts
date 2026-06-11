import type { LensParams } from "@/lib/aave-glass";
import { useMemo } from "react";

type ThemePatch = Partial<LensParams>;

export function useLensOverrides(
  map: Record<string, ThemePatch>,
  theme: "light" | "dark" = "light",
  isSafari = false,
): Partial<LensParams> {
  return useMemo(() => {
    const base = map[theme] ?? {};
    const safari = isSafari ? (map.safari ?? {}) : {};
    return { ...base, ...safari };
  }, [map, theme, isSafari]);
}
