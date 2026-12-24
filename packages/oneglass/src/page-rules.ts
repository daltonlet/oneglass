/**
 * Add rules of the engine's own to the page once. First in the head unless `last`, so the page's own
 * rules of the same weight win. Marked as excluded: they style only glass, and glass took each of them
 * for a change to the page and repainted everything on screen, once, as the first menu opened.
 */
export function addPageRules(id: string, css: string, last = false) {
  if (typeof document === 'undefined' || document.getElementById(id)) return;
  const style = document.createElement('style');
  style.id = id;
  style.setAttribute('data-glass-exclude', '');
  style.textContent = css;
  if (last) document.head.append(style);
  else document.head.prepend(style);
}
