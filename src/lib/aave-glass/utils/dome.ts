function integrateArc(e: number, t: number): number {
  let r = 0;
  for (let n = 0; n <= 200; n++) {
    let a = (n / 200) * t,
      s = a / Math.sqrt(e * e - a * a);
    r += 0 === n || 200 === n ? 0.5 * s : s;
  }
  return r / 200;
}

export function computeDomeConstants(
  e: number,
  t: number,
  n: number,
): { Rx: number; Ry: number; scaleX: number; scaleY: number } {
  let a = Math.max(0.01, Math.min(e, Math.min(t, n) - 1)),
    s = (t * t + a * a) / (2 * a),
    o = (n * n + a * a) / (2 * a),
    l = integrateArc(s, t),
    i = integrateArc(o, n);
  return {
    Rx: s,
    Ry: o,
    scaleX: l > 0 ? 0.5 / l : 1,
    scaleY: i > 0 ? 0.5 / i : 1,
  };
}

export function domeGradient(e: number, t: number, r: number): number {
  let n = Math.min(e, 0.999 * t);
  return (n / Math.sqrt(t * t - n * n)) * r;
}
