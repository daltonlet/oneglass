export function svgFilterUrl(id: string): string {
  if (typeof window === "undefined") return `url(#${id})`;
  const base = window.location.href.split("#")[0];
  return `url("${base}#${id}")`;
}

export function setSvgFilter(el: HTMLElement, value: string): void {
  el.style.filter = value;
  el.style.setProperty("-webkit-filter", value);
}

export function clearSvgFilter(el: HTMLElement): void {
  el.style.filter = "";
  el.style.removeProperty("-webkit-filter");
}
