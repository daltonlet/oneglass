import type { RoundedRectMask } from "../types";

const x = new Map<string, string>();

export function roundedRectMask(
  width: number,
  height: number,
  borderRadius: number,
): RoundedRectMask {
  let n = Math.max(1, Math.round(width)),
    l = Math.max(1, Math.round(height)),
    i = Math.max(0, Math.min(Math.round(borderRadius), Math.min(n, l) / 2)),
    s = `${n}|${l}|${i}`,
    a = x.get(s);
  if (a)
    return {
      uri: a,
      key: s,
    };
  let o = Math.max(0, n - 1),
    u = Math.max(0, l - 1),
    c = Math.max(0, i - 0.5),
    f = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${n} ${l}' preserveAspectRatio='none'><rect x='0.5' y='0.5' width='${o}' height='${u}' rx='${c}' ry='${c}' fill='black'/></svg>`,
    d = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(f)}`;
  return (
    x.set(s, d),
    {
      uri: d,
      key: s,
    }
  );
}
