export function buildColorMatrix(scaleX: number, scaleY: number): string {
  return `${scaleX} 0 0 0 ${0.5 * (1 - scaleX)}  0 ${scaleY} 0 0 ${0.5 * (1 - scaleY)}  0 0 1 0 0  0 0 0 1 0`;
}
