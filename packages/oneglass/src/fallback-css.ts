/**
 * OneGlass fallback: frosted CSS glass wherever the engine isn't drawing yet, fading out as the
 * WebGL glass fades in.
 *
 * The engine marks every lens host with `data-glass`: `pending` until its first frame, `live`
 * while WebGL glass draws, `unavailable` without WebGL 2. These rules frost every state but
 * `live`, so glass reads as glass before the script loads (`oneglass/react` renders
 * `data-glass="pending"` and these rules in its server markup) and on browsers that can't run the
 * engine. When a host first goes live, the frost fades out while the glass canvas fades in over
 * it; after that (`data-glass-settled`), a brief return to `pending` (fixed glass waiting for
 * tiles after a jump) switches at once, as it always did.
 *
 * The engine adds these rules to the page itself (engine option `fallback: false` turns that
 * off), and `oneglass/fallback.css` holds the same text for a stylesheet of your own.
 *
 * Zero specificity (`:where`), so any rule of yours wins. Tune with:
 *   --glass-fallback-blur        backdrop blur (default: the lens material's `blur`, which the
 *                                engine and `Glass` write to `--glass-blur` on the host; else 16px)
 *   --glass-fallback-background  fill (default translucent white, or near-black when dark)
 *   --glass-fallback-fade        how long the hand-over takes (default 0.3s)
 *
 * The default fills are set inside an @supports for the reason given in `controls.css`.
 */
export const fallbackCss = `@supports (color: light-dark(red, red)) {
  :where(:root) {
    --glass-fallback-veil: light-dark(rgb(255 255 255 / 0.62), rgb(30 30 32 / 0.62));
    --glass-fallback-solid: light-dark(rgb(242 242 247), rgb(28 28 30));
  }
}
:where([data-glass]:not([data-glass-settled])) {
  transition:
    -webkit-backdrop-filter var(--glass-fallback-fade, 0.3s) ease,
    backdrop-filter var(--glass-fallback-fade, 0.3s) ease,
    background-color var(--glass-fallback-fade, 0.3s) ease;
}
:where([data-glass]:not([data-glass='live'])) {
  -webkit-backdrop-filter: blur(var(--glass-fallback-blur, var(--glass-blur, 16px))) saturate(1.6);
  backdrop-filter: blur(var(--glass-fallback-blur, var(--glass-blur, 16px))) saturate(1.6);
  background-color: var(--glass-fallback-background, var(--glass-fallback-veil));
}
:where([data-glass]:not([data-glass-settled])) > :where([data-glass-canvas]) {
  transition: opacity var(--glass-fallback-fade, 0.3s) ease;
}
:where([data-glass]:not([data-glass='live'])) > :where([data-glass-canvas]) {
  opacity: 0;
}
@media (prefers-reduced-transparency: reduce) {
  :where([data-glass]:not([data-glass='live'])) {
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    background-color: var(--glass-fallback-background, var(--glass-fallback-solid));
  }
}
@media (prefers-reduced-motion: reduce) {
  :where([data-glass]),
  :where([data-glass]) > :where([data-glass-canvas]) {
    transition: none;
  }
}
`;

/** Add the fallback rules to the page once (idempotent; a no-op outside a browser). */
export function installFallback() {
  if (typeof document === 'undefined' || document.getElementById('oneglass-fallback')) return;
  const style = document.createElement('style');
  style.id = 'oneglass-fallback';
  style.textContent = fallbackCss;
  // First in the head, so the page's own stylesheets (and their equal-specificity rules) win.
  document.head.prepend(style);
}

const settling = new WeakSet<Element>();
/**
 * Call when a host goes live. A second later (past the fade) it's marked `data-glass-settled`, so
 * later state changes no longer fade.
 */
export function settleWhenLive(host: HTMLElement) {
  if (host.hasAttribute('data-glass-settled') || settling.has(host)) return;
  settling.add(host);
  setTimeout(() => {
    settling.delete(host);
    if (host.isConnected && host.getAttribute('data-glass') === 'live') host.setAttribute('data-glass-settled', '');
  }, 1000);
}
