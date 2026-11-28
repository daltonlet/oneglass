export { names } from './publication.mjs';
export function dragLens(host: HTMLElement, changed: () => void) {
  const events = new AbortController(),
    options = { signal: events.signal };
  let x = 0,
    y = 0,
    startX = 0,
    startY = 0,
    pointer: number | null = null;
  function place(dx: number, dy: number) {
    const zone = host.parentElement!;
    x = Math.max(-host.offsetLeft, Math.min(zone.clientWidth - host.offsetLeft - host.offsetWidth, dx));
    y = Math.max(-host.offsetTop, Math.min(zone.clientHeight - host.offsetTop - host.offsetHeight, dy));
    host.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    changed();
  }
  host.addEventListener(
    'pointerdown',
    (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      pointer = e.pointerId;
      startX = e.clientX - x;
      startY = e.clientY - y;
      host.setPointerCapture(pointer);
    },
    options,
  );
  host.addEventListener(
    'pointermove',
    (e) => {
      if (pointer === e.pointerId) place(e.clientX - startX, e.clientY - startY);
    },
    options,
  );
  host.addEventListener(
    'lostpointercapture',
    () => {
      pointer = null;
    },
    options,
  );
  host.addEventListener(
    'keydown',
    (e) => {
      const step = e.shiftKey ? 12 : 2;
      const moves: Record<string, [number, number]> = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      };
      const delta = moves[e.key];
      if (delta) {
        e.preventDefault();
        place(x + delta[0], y + delta[1]);
      }
    },
    options,
  );
  return { reset: () => place(0, 0), dispose: () => events.abort() };
}
