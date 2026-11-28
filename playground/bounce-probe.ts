import { copyLegacy } from './meter';

/**
 * Bounce probe: what the page can see while the browser rubber-bands past the top or bottom.
 * Each frame records scrollY, the visual viewport, where a content marker and a fixed element
 * actually sit, and Rida's overscroll (the visual viewport extending past the layout viewport).
 * Pull past the top and push past the bottom, with and without letting go, then Copy.
 */
const marker = document.getElementById('marker')!;
const fixed = document.getElementById('fixed')!;
for (let i = 0; i < 24; i++) {
  const block = document.createElement('section');
  block.className = 'block';
  block.textContent = `Block ${i + 1}: pull past the top, then past the bottom.`;
  document.body.insertBefore(block, fixed);
}

type Sample = {
  scrollY: number;
  offsetTop: number;
  pageTop: number;
  /** The marker's top as the page reports it, minus where it should be at this scrollY. */
  contentShift: number;
  fixedTop: number;
  overscroll: number;
  presented: number;
};
const layoutHeight = () => document.documentElement.clientHeight;
// Rida's overscroll: how far the visual viewport extends past the layout viewport.
const over = (offset: number, size: number, layout: number) =>
  Math.min(0, offset) + Math.max(0, offset + size - Math.max(layout, size));
const sample = (): Sample => {
  const vv = window.visualViewport;
  const y = window.scrollY;
  const offsetTop = vv?.offsetTop ?? 0,
    pageTop = vv?.pageTop ?? y;
  const overscroll = vv ? over(offsetTop, vv.height, layoutHeight()) : 0;
  return {
    scrollY: y,
    offsetTop,
    pageTop,
    contentShift: marker.getBoundingClientRect().top + y,
    fixedTop: fixed.getBoundingClientRect().top,
    overscroll,
    presented: pageTop - offsetTop + overscroll,
  };
};

const keys = [
  'scrollY',
  'offsetTop',
  'pageTop',
  'contentShift',
  'fixedTop',
  'overscroll',
  'presented',
] as const;
let extremes = Object.fromEntries(keys.map((k) => [k, [Infinity, -Infinity]])) as Record<
  (typeof keys)[number],
  [number, number]
>;
let trace: string[] = [];
let resting = sample(),
  lastLine = '',
  touchMoves = 0;
addEventListener('touchmove', () => touchMoves++, { passive: true });
const max = () => Math.max(0, document.documentElement.scrollHeight - layoutHeight());
const tick = () => {
  const s = sample();
  for (const k of keys) {
    extremes[k][0] = Math.min(extremes[k][0], s[k]);
    extremes[k][1] = Math.max(extremes[k][1], s[k]);
  }
  // Trace frames where anything changed, with how many touchmoves had arrived by then.
  const line = keys.map((k) => `${k} ${+s[k].toFixed(1)}`).join(' · ');
  if (line !== lastLine && trace.length < 400) trace.push(`${line} · touchmoves ${touchMoves}`);
  lastLine = line;
  resting = s;
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);

const panel = document.getElementById('panel')!;
const buttons = document.createElement('div');
const text = document.createElement('div');
panel.append(buttons, text);
const button = (label: string, action: () => void) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
  b.addEventListener('click', action);
  buttons.append(b);
  return b;
};
function report(full: boolean) {
  const lines = [
    `Bounce probe · ${new Date().toISOString()}`,
    `agent ${navigator.userAgent}`,
    `screen ${screen.width}×${screen.height} @${devicePixelRatio}x · viewport ${innerWidth}×${innerHeight} · layout height ${layoutHeight()} · max scroll ${max()}`,
    '',
    'min / max since reset:',
    ...keys.map((k) => `  ${k.padEnd(13)} ${extremes[k][0].toFixed(1)} / ${extremes[k][1].toFixed(1)}`),
    `touchmoves ${touchMoves}`,
    `now: ${keys.map((k) => `${k} ${+resting[k].toFixed(1)}`).join(' · ')}`,
  ];
  if (full) lines.push('', `trace (${trace.length} frames near an edge):`, ...trace.slice(-160));
  return lines.join('\n');
}
button('Reset', () => {
  extremes = Object.fromEntries(keys.map((k) => [k, [Infinity, -Infinity]])) as typeof extremes;
  trace = [];
});
const copy = button('Copy', () => {
  const ok = copyLegacy(report(true));
  copy.textContent = ok ? 'Copied' : 'Copy failed';
  setTimeout(() => (copy.textContent = 'Copy'), 1500);
});
setInterval(() => (text.textContent = report(false).split('\n').slice(3).join('\n')), 200);
