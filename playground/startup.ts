// Startup readout: how long after navigation the glass first showed, on screen once every lens is
// live. Times are on the page's clock (milliseconds since navigation began), so they include
// fetching the page and its scripts; the engine's own marks come from `stats().attached[].startup`.
// Import this module first: its `scripts` mark is when the page's module graph had loaded.
import type { GlassEngine, LensStartup } from 'oneglass';

const scripts = performance.now();

/** Show the readout once every lens attached so far is live (or unavailable). */
export function startupReadout(engine: GlassEngine) {
  let shown = false;
  const check = () => {
    if (shown) return;
    const lenses = engine.stats().attached;
    if (!lenses.length || lenses.some((l) => l.state === 'pending')) return;
    shown = true;
    watch.disconnect();
    // The frame that shows the glass, not the attribute write before it.
    requestAnimationFrame(() => requestAnimationFrame(() => show(engine, lenses)));
  };
  const watch = new MutationObserver(check);
  watch.observe(document.documentElement, { subtree: true, attributeFilter: ['data-glass'] });
  check();
}

type Attached = ReturnType<GlassEngine['stats']>['attached'];

function show(engine: GlassEngine, lenses: Attached) {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const paint = performance.getEntriesByName('first-contentful-paint')[0];
  const first = lenses.reduce<LensStartup>(
    (a, { startup: s }) => ({
      attached: Math.min(a.attached, s.attached),
      ready: min(a.ready, s.ready),
      firstTile: min(a.firstTile, s.firstTile),
      live: max(a.live, s.live),
    }),
    { attached: Infinity },
  );
  const host = document.querySelector<HTMLElement>('[data-glass-lens]');
  const fade = host && !matchMedia('(prefers-reduced-motion: reduce)').matches ? seconds(host) * 1000 : 0;
  const rows: [string, number | undefined, string?][] = [
    ['Page received', nav?.responseEnd],
    ['First paint', paint?.startTime],
    ['Scripts loaded', scripts],
    ['Lens attached', first.attached],
    ['Renderer ready', first.ready, 'worker and shaders'],
    ['First tile', first.firstTile, 'page read and painted'],
    ['Glass live', first.live, 'first frame'],
    ['Faded in', first.live !== undefined ? first.live + fade : undefined],
  ];
  rows.sort((a, b) => (a[1] ?? Infinity) - (b[1] ?? Infinity));
  const live = first.live ?? 0;
  const engineMs = live - first.attached;

  const box = document.createElement('aside');
  // Excluded before it's added, so the scene never reads it or counts it as a change.
  box.setAttribute('data-glass-exclude', '');
  box.style.cssText = [
    'position:fixed',
    'left:12px',
    'bottom:max(24px, env(safe-area-inset-bottom))',
    'z-index:2147483647',
    'min-width:260px',
    'padding:12px 14px',
    'border-radius:16px',
    'background:rgb(20 22 28 / 0.88)',
    'color:#f4f4f6',
    'font:13px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace',
    'box-shadow:0 8px 32px rgb(0 0 0 / 0.25)',
    '-webkit-user-select:none',
    'user-select:none',
  ].join(';');
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:baseline;gap:12px;margin-bottom:6px';
  head.innerHTML = `<strong style="font:600 17px system-ui, sans-serif">Glass in ${Math.round(live)} ms</strong>
    <span style="opacity:.7">engine ${Math.round(engineMs)} ms</span>`;
  const table = document.createElement('div');
  table.style.cssText = 'display:grid;grid-template-columns:auto auto auto;column-gap:12px';
  for (const [label, at, note] of rows) {
    if (at === undefined) continue;
    const since = at >= first.attached && label !== 'Lens attached' && label !== 'Faded in';
    table.insertAdjacentHTML(
      'beforeend',
      `<span style="opacity:.75">${label}</span><span style="text-align:right">${Math.round(at)}</span>` +
        `<span style="opacity:.55">${since ? `+${Math.round(at - first.attached)}` : ''}${note ? ` ${note}` : ''}</span>`,
    );
  }
  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;margin-top:10px';
  const button = (text: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText =
      'flex:1;padding:6px 10px;border:0;border-radius:10px;background:rgb(255 255 255 / 0.14);color:inherit;font:600 13px system-ui, sans-serif';
    b.addEventListener('click', onClick);
    actions.append(b);
    return b;
  };
  const report = [
    `Glass in ${Math.round(live)} ms after navigation (engine ${Math.round(engineMs)} ms from attach to live)`,
    ...rows.filter(([, at]) => at !== undefined).map(([l, at]) => `${l.padEnd(15)} ${String(Math.round(at!)).padStart(6)}`),
    ...lenses.map((l) => `lens ${l.lens} (${l.kind}): ${JSON.stringify(round(l.startup))}`),
    `${innerWidth}×${innerHeight} @${devicePixelRatio}, scrolled ${Math.round(scrollY)}`,
    navigator.userAgent,
    location.href,
  ].join('\n');
  // Copy also takes the page as it is now, so a glitch seen later can be reported from here.
  const copy = button('Copy', () => {
    copy.textContent = copyText(`${report}\n\nNow (${Math.round(performance.now())} ms):\n${state(engine)}`, box)
      ? 'Copied'
      : 'Copy failed';
  });
  button('Reload', () => location.reload());
  button('Close', () => box.remove());
  box.append(head, table, actions);
  document.body.append(box);
  Object.assign(window, { __startup: report });
}

/** The viewport, every lens's host and canvas boxes, and the engine's counters, as text. */
function state(engine: GlassEngine) {
  const box = (r: DOMRect) => `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}`;
  const vv = window.visualViewport;
  const lines = [
    `window ${innerWidth}×${innerHeight} @${devicePixelRatio}, html ${document.documentElement.clientWidth}×${document.documentElement.clientHeight}, scroll ${Math.round(scrollX)},${Math.round(scrollY)}`,
    vv ? `visual viewport ${Math.round(vv.width)}×${Math.round(vv.height)} at ${Math.round(vv.offsetLeft)},${Math.round(vv.offsetTop)} ×${vv.scale}` : 'no visual viewport',
  ];
  for (const host of document.querySelectorAll<HTMLElement>('[data-glass-lens]')) {
    const surface = host.querySelector<HTMLElement>(':scope > [data-glass-canvas]'),
      canvas = surface?.querySelector('canvas');
    lines.push(
      `lens ${host.id || host.className}: ${host.dataset.glass}, host ${box(host.getBoundingClientRect())}` +
        (surface ? `, surface ${box(surface.getBoundingClientRect())}` : '') +
        (canvas ? `, canvas ${box(canvas.getBoundingClientRect())} (${canvas.width}×${canvas.height}, ${canvas.style.visibility})` : ''),
    );
  }
  const { attached, tileTrace, lenses, ...counters } = engine.stats();
  lines.push(JSON.stringify(counters));
  return lines.join('\n');
}

function seconds(host: HTMLElement) {
  const value = getComputedStyle(host).getPropertyValue('--glass-fallback-fade').trim() || '0.3s';
  return value.endsWith('ms') ? parseFloat(value) / 1000 : parseFloat(value);
}
const min = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));
const max = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));
const round = (s: LensStartup) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Math.round(v)]));

/** Copy over plain http too (the phone reaches the playground without TLS, so no Clipboard API). */
function copyText(text: string, inside: HTMLElement) {
  const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  area.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px';
  inside.append(area);
  area.focus();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}
