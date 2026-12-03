/**
 * The debug panel: what the glass is doing on this page, measured as it happens, and a plain-text
 * report to paste into an issue. It shows how long the glass took to appear, the page's and the
 * glass's frame rates, what the glass spends on the main thread, and which changes to the page
 * made it repaint.
 *
 * Turn it on with the engine option `debug`, `<GlassProvider debug>` or `<Glass debug>`,
 * `engine.debug()`, `?glass-debug` in the page's URL, or `__oneglass.debug()` in the console.
 */
import type { LensStartup } from './types';

/** A change to the page that made the glass repaint, kept while the panel is open. */
export interface GlassChange {
  /** When, on the page's clock. */
  at: number;
  /** `full`: every lens repainted. `region`: only lenses over the changed region did. */
  kind: 'full' | 'region';
  /** What caused it: `mutation`, `resize`, `fonts`, `animation`, `layer`… */
  reason: string;
  /** The element, as a short selector, and for a full repaint why it couldn't be confined. */
  detail?: string;
}

interface FrameCounts {
  draws: number;
  frames: number;
  gaps: number;
  interval: number;
}
/** The parts of `engine.stats()` the panel reads. */
interface Snapshot {
  backend: string;
  sceneReads: number;
  readMs: number;
  rasterMs: number;
  starved: number;
  uploads: number;
  uploadBytes: number;
  flowingMs: number;
  flowingPresented: number;
  flowingRasterMs: number;
  invalidations: Record<string, number>;
  damages: number;
  nestedScrolls: number;
  animatedFrames: number;
  movingFrames: number;
  movingOnTime: number;
  tilesFirst: number;
  tilesAgain: number;
  tileTrace: string[];
  slowTiles: { ms: number; y: number; height: number; at: number }[];
  coalesced: number;
  layers: number;
  promotions: number;
  demotions: Record<string, number>;
  refusals: Record<string, number>;
  layerMs: number;
  outputScale: number;
  lenses: FrameCounts[];
  attached: { lens: string; kind: string; state: string; startup: LensStartup }[];
}
export interface DebugSource {
  stats(): Snapshot;
  measureFrames(on: boolean): void;
  /** Recent changes, oldest first. */
  changes(): GlassChange[];
}

/** One second of the page, as the panel measured it. */
interface Second {
  at: number;
  fps: number;
  worst: number;
  longTasks: number;
  longMs: number;
  glassFps: number;
  onTime: number;
  tiles: number;
  tilesAgain: number;
  uploadMB: number;
  tileMs: number;
  flowingDraws: number;
  flowingMs: number;
  reads: number;
  readMs: number;
  full: number;
  regions: number;
  animated: number;
  layerMs: number;
}

const VERSION = typeof __ONEGLASS_VERSION__ === 'string' ? __ONEGLASS_VERSION__ : 'source';
declare const __ONEGLASS_VERSION__: string | undefined;

/** Whether the page asked for the panel: `?glass-debug` in its URL, or `oneglass-debug` set to 1 in localStorage. */
export function debugRequested() {
  if (typeof location === 'undefined') return false;
  try {
    if (new URLSearchParams(location.search).has('glass-debug')) return true;
    return localStorage.getItem('oneglass-debug') === '1';
  } catch {
    return false;
  }
}

/** A short selector for an element, for the change log: `section › div.hero.relative`. */
export function describe(node: Node | null | undefined): string {
  const el = node instanceof Element ? node : node?.parentElement;
  if (!el) return '?';
  const one = (e: Element) => {
    if (e.id) return `${e.localName}#${e.id}`;
    const classes = (typeof e.className === 'string' ? e.className : e.getAttribute('class') ?? '')
      .split(/\s+/)
      .filter((c) => c && !c.includes(':') && !c.includes('['))
      .slice(0, 2);
    return [e.localName, ...classes].join('.');
  };
  const parent = el.parentElement;
  const text = parent && parent !== document.body ? `${one(parent)} › ${one(el)}` : one(el);
  return text.length > 72 ? `${text.slice(0, 71)}…` : text;
}

export interface DebugPanel {
  /** The plain-text report the Copy button copies. */
  report(): string;
  dispose(): void;
}

/** Show the panel for an engine. */
export function debugPanel(source: DebugSource, onClose?: () => void): DebugPanel {
  source.measureFrames(true);
  const history: Second[] = [];
  let base = take();
  let baseAt = performance.now();
  let previous = base,
    previousAt = baseAt;
  // The page's own frames, from an animation frame loop of the panel's.
  let frames = 0,
    worst = 0,
    lastFrame = 0,
    raf = 0;
  const loop = (now: number) => {
    if (lastFrame) worst = Math.max(worst, now - lastFrame);
    lastFrame = now;
    frames++;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  // Long tasks (Chromium): main-thread work over 50 ms.
  let longTasks = 0,
    longMs = 0;
  let longObserver: PerformanceObserver | undefined;
  try {
    longObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        longTasks++;
        longMs += entry.duration;
      }
    });
    longObserver.observe({ type: 'longtask', buffered: false });
  } catch {
    longObserver = undefined;
  }

  function take(): Snapshot {
    return source.stats();
  }

  const box = document.createElement('aside');
  // Excluded before it's added, so the scene never reads it or counts its updates as changes.
  box.setAttribute('data-glass-exclude', '');
  box.setAttribute('data-glass-debug', '');
  box.setAttribute('aria-label', 'OneGlass debug');
  box.style.cssText = [
    'position:fixed',
    'left:12px',
    'bottom:max(24px, env(safe-area-inset-bottom))',
    'z-index:2147483647',
    'width:min(380px, calc(100vw - 24px))',
    'max-height:calc(100vh - 48px)',
    'overflow:auto',
    'box-sizing:border-box',
    'padding:10px 12px 12px',
    'border-radius:16px',
    'background:rgb(18 20 26 / 0.9)',
    'color:#f2f2f5',
    'font:12px/1.45 ui-monospace, SFMono-Regular, Menlo, monospace',
    'box-shadow:0 8px 32px rgb(0 0 0 / 0.3)',
    'color-scheme:dark',
    '-webkit-user-select:none',
    'user-select:none',
    'text-align:left',
    'letter-spacing:0',
  ].join(';');
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;align-items:center;gap:8px';
  const title = document.createElement('button');
  title.type = 'button';
  title.title = 'Collapse';
  title.style.cssText =
    'all:unset;cursor:pointer;flex:1;font:600 13px system-ui, sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
  const body = document.createElement('div');
  body.style.cssText = 'margin-top:6px';
  const button = (text: string, label: string, onClick: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.title = label;
    b.setAttribute('aria-label', label);
    b.style.cssText =
      'all:unset;cursor:pointer;padding:3px 9px;border-radius:8px;background:rgb(255 255 255 / 0.13);font:600 12px system-ui, sans-serif';
    b.addEventListener('click', onClick);
    return b;
  };
  let collapsed = false;
  title.addEventListener('click', () => {
    collapsed = !collapsed;
    body.hidden = collapsed;
    title.title = collapsed ? 'Expand' : 'Collapse';
  });
  const copy = button('Copy', 'Copy a report', () => {
    const text = report();
    const done = (ok: boolean) => {
      copy.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => (copy.textContent = 'Copy'), 1500);
    };
    if (navigator.clipboard && window.isSecureContext)
      navigator.clipboard.writeText(text).then(
        () => done(true),
        () => done(copyLegacy(text, box)),
      );
    else done(copyLegacy(text, box));
    Object.assign(window, { __oneglassReport: text });
  });
  const reset = button('Reset', 'Start counting again', () => {
    base = take();
    baseAt = performance.now();
    history.length = 0;
    render();
  });
  const close = button('×', 'Close', () => dispose());
  head.append(title, copy, reset, close);
  box.append(head, body);
  const mount = () => (document.body ? document.body.append(box) : requestAnimationFrame(mount));
  mount();

  const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  const frameSum = (s: Snapshot, key: keyof FrameCounts) => s.lenses.reduce((a, l) => a + l[key], 0);

  /** One second's rates from two snapshots. */
  function second(a: Snapshot, b: Snapshot, seconds: number): Second {
    const per = (x: number) => x / seconds;
    const glass = frameSum(b, 'frames') - frameSum(a, 'frames');
    const gaps = frameSum(b, 'gaps') - frameSum(a, 'gaps');
    return {
      at: performance.now(),
      fps: per(frames),
      worst,
      longTasks,
      longMs,
      glassFps: per(glass),
      onTime: glass + gaps ? glass / (glass + gaps) : NaN,
      tiles: per(b.tilesFirst + b.tilesAgain - a.tilesFirst - a.tilesAgain),
      tilesAgain: per(b.tilesAgain - a.tilesAgain),
      uploadMB: per((b.uploadBytes - a.uploadBytes) / 1048576),
      tileMs: per(b.rasterMs - a.rasterMs),
      flowingDraws: per(b.flowingPresented - a.flowingPresented),
      flowingMs: per(b.flowingMs - a.flowingMs),
      reads: per(b.sceneReads - a.sceneReads),
      readMs: per(b.readMs - a.readMs),
      full: per(sum(b.invalidations) - sum(a.invalidations)),
      regions: per(b.damages - a.damages),
      animated: per(b.animatedFrames - a.animatedFrames),
      layerMs: per(b.layerMs - a.layerMs),
    };
  }

  const timer = setInterval(() => {
    const now = performance.now();
    const next = take();
    const seconds = (now - previousAt) / 1000;
    if (seconds > 0) {
      history.push(second(previous, next, seconds));
      if (history.length > 20) history.shift();
    }
    previous = next;
    previousAt = now;
    frames = 0;
    worst = 0;
    longTasks = 0;
    longMs = 0;
    render(next);
  }, 1000);

  const fmt = (n: number, digits = 0) => (Number.isFinite(n) ? n.toFixed(digits) : '–');
  const row = (label: string, value: string, warn = false) =>
    `<div style="display:grid;grid-template-columns:76px 1fr;gap:8px"><span style="opacity:.6">${label}</span><span${
      warn ? ' style="color:#ffb35c"' : ''
    }>${value}</span></div>`;
  const section = (label: string) =>
    `<div style="margin:8px 0 2px;opacity:.5;font:600 10px system-ui, sans-serif;letter-spacing:.06em;text-transform:uppercase">${label}</div>`;
  const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

  function startup(s: Snapshot) {
    const lenses = s.attached;
    if (!lenses.length || lenses.some((l) => l.state === 'pending')) return undefined;
    const first = Math.min(...lenses.map((l) => l.startup.attached));
    const live = Math.max(...lenses.map((l) => l.startup.live ?? -Infinity));
    if (!Number.isFinite(live)) return undefined;
    return { first, live };
  }

  function render(s = take()) {
    const last = history[history.length - 1];
    const fixed = s.attached.filter((l) => l.kind === 'fixed').length;
    title.textContent = `OneGlass ${VERSION} · ${s.backend} · ${s.attached.length} lens${s.attached.length === 1 ? '' : 'es'}`;
    const up = startup(s);
    let html = '';
    if (up)
      html += row(
        'Startup',
        `glass in ${fmt(up.live)} ms after navigation (${fmt(up.live - up.first)} ms after attach)`,
      );
    else html += row('Startup', 'waiting for the glass…');
    html += section('Last second');
    if (last) {
      html += row(
        'Page',
        `${fmt(last.fps)} fps · worst frame ${fmt(last.worst)} ms${
          last.longTasks ? ` · ${last.longTasks} long task${last.longTasks > 1 ? 's' : ''} (${fmt(last.longMs)} ms)` : ''
        }`,
        last.worst > 50 || last.longTasks > 0,
      );
      if (fixed)
        html += row(
          'Fixed',
          `${fmt(last.glassFps)} glass fps${Number.isFinite(last.onTime) ? ` · ${fmt(last.onTime * 100)}% on time` : ''} · ${fmt(
            last.tiles,
          )} tiles/s (${fmt(last.tilesAgain)} again) · ${fmt(last.uploadMB, 1)} MB/s · ${fmt(last.tileMs, 1)} ms/s`,
          last.onTime < 0.9 || last.tileMs > 30,
        );
      if (s.attached.length > fixed)
        html += row(
          'Flowing',
          `${fmt(last.flowingDraws)} draws/s · ${fmt(last.flowingMs, 1)} ms/s on the page`,
          last.flowingMs > 60,
        );
      html += row(
        'Scene',
        `${fmt(last.reads)} reads/s (${fmt(last.readMs, 1)} ms/s) · ${fmt(last.full)} full repaints/s · ${fmt(
          last.regions,
        )} changed regions/s${last.animated ? ` · ${fmt(last.animated)} animated frames/s` : ''}`,
        last.full > 2 || last.readMs > 30,
      );
      if (s.layers || last.layerMs) html += row('Layers', `${s.layers} promoted · ${fmt(last.layerMs, 1)} ms/s painting them`);
      const slow = s.slowTiles.filter((t) => performance.now() - t.at < 10000);
      if (slow.length) {
        const worst = slow.reduce((a, b) => (b.ms > a.ms ? b : a));
        html += row(
          'Slow tiles',
          `${slow.length} in 10 s over 12 ms, worst ${worst.ms} ms at y ${Math.round(worst.y)}–${Math.round(worst.y + worst.height)}`,
          worst.ms > 30,
        );
      }
    } else html += row('', 'measuring…');
    // The latest full repaints first (they cost the most), then the latest region repaints.
    const all = source.changes();
    const changes = [
      ...all.filter((c) => c.kind === 'full').slice(-4),
      ...all.filter((c) => c.kind === 'region').slice(-3),
    ].sort((a, b) => b.at - a.at);
    if (changes.length) {
      html += section('Latest repaints');
      const now = performance.now();
      for (const c of changes)
        html += `<div style="display:grid;grid-template-columns:44px 1fr;gap:8px"><span style="opacity:.6">${fmt(
          (now - c.at) / 1000,
          1,
        )}s</span><span style="overflow-wrap:anywhere${c.kind === 'full' ? ';color:#ffb35c' : ''}">${
          c.kind === 'full' ? 'all' : 'region'
        } · ${escape(c.reason)}${c.detail ? ` · ${escape(c.detail)}` : ''}</span></div>`;
    }
    html += section('Lenses');
    for (const l of s.attached)
      html += `<div style="overflow-wrap:anywhere">${escape(l.lens)} <span style="opacity:.6">${l.kind} · ${l.state}</span></div>`;
    body.innerHTML = html;
  }
  render();

  function report() {
    const s = take();
    const up = startup(s);
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    const paint = performance.getEntriesByName('first-contentful-paint')[0];
    const vv = window.visualViewport;
    const line = (n: number, d = 0) => fmt(n, d).padStart(6);
    const totals = Object.fromEntries(
      Object.entries(s).filter(([k]) => !['tileTrace', 'slowTiles', 'attached', 'lenses', 'backend'].includes(k)),
    );
    const since = (performance.now() - baseAt) / 1000;
    const all = second(base, s, since);
    const lines = [
      `OneGlass ${VERSION} debug report, ${new Date().toISOString()}`,
      location.href,
      navigator.userAgent,
      `window ${innerWidth}×${innerHeight} @${devicePixelRatio}, scrolled ${Math.round(scrollX)},${Math.round(scrollY)}` +
        (vv ? `, visual viewport ${Math.round(vv.width)}×${Math.round(vv.height)} at ${Math.round(vv.offsetLeft)},${Math.round(vv.offsetTop)} ×${vv.scale}` : ''),
      `backend ${s.backend}, output scale ${s.outputScale}, ${s.layers} promoted layers, ${document.getElementsByTagName('*').length} elements`,
      '',
      up
        ? `Glass in ${Math.round(up.live)} ms after navigation (engine ${Math.round(up.live - up.first)} ms from attach to live)`
        : 'Glass not live yet',
      `page received ${fmt(nav?.responseEnd ?? NaN)}, first paint ${fmt(paint?.startTime ?? NaN)}`,
      ...s.attached.map(
        (l) =>
          `lens ${l.lens} (${l.kind}, ${l.state}): ${Object.entries(l.startup)
            .map(([k, v]) => `${k} ${Math.round(v as number)}`)
            .join(', ')}`,
      ),
      '',
      `Per second over the last ${history.length} s (oldest first):`,
      '  page fps  worst  long | glass fps on-time tiles again  MB/s tile-ms | flow draws  ms | reads read-ms full regions animated',
      ...history.map(
        (h) =>
          `  ${line(h.fps)} ${line(h.worst)} ${line(h.longMs)} | ${line(h.glassFps)} ${line(h.onTime * 100)}% ${line(h.tiles)} ${line(
            h.tilesAgain,
          )} ${line(h.uploadMB, 1)} ${line(h.tileMs, 1)} | ${line(h.flowingDraws)} ${line(h.flowingMs, 1)} | ${line(h.reads)} ${line(
            h.readMs,
            1,
          )} ${line(h.full)} ${line(h.regions)} ${line(h.animated)}`,
      ),
      '',
      `Averages over ${fmt(since, 1)} s: ${fmt(all.tiles, 1)} tiles/s, ${fmt(all.uploadMB, 2)} MB/s uploaded, ${fmt(
        all.tileMs,
        1,
      )} ms/s painting tiles, ${fmt(all.flowingMs, 1)} ms/s flowing, ${fmt(all.readMs, 1)} ms/s reading, ${fmt(
        all.full,
        2,
      )} full repaints/s`,
      `Full repaints by cause since start: ${JSON.stringify(s.invalidations)} (${s.coalesced} more coalesced)`,
      s.slowTiles.length
        ? `Slow tiles: ${s.slowTiles
            .map((t) => `${t.ms} ms at y ${Math.round(t.y)}, ${fmt((performance.now() - t.at) / 1000, 1)} s ago`)
            .join('; ')}`
        : '',
      s.promotions || s.layers || Object.keys(s.refusals).length
        ? `Layers: ${s.layers} now, ${s.promotions} promoted, demoted ${JSON.stringify(s.demotions)}, refused ${JSON.stringify(s.refusals)}`
        : '',
      '',
      'Latest repaints (seconds ago):',
      ...source
        .changes()
        .slice(-64)
        .reverse()
        .map(
          (c) =>
            `  ${fmt((performance.now() - c.at) / 1000, 2).padStart(6)} ${c.kind === 'full' ? 'all   ' : 'region'} ${c.reason}${
              c.detail ? ` · ${c.detail}` : ''
            }`,
        ),
      '',
      'Lenses now:',
      ...lensBoxes(),
      s.tileTrace.length ? `Tile repaints: ${s.tileTrace.join(' | ')}` : '',
      `Totals: ${JSON.stringify(totals)}`,
    ];
    return lines.filter((l, i) => l !== '' || lines[i - 1] !== '').join('\n');
  }

  function dispose() {
    clearInterval(timer);
    cancelAnimationFrame(raf);
    longObserver?.disconnect();
    source.measureFrames(false);
    box.remove();
    onClose?.();
  }
  return { report, dispose };
}

/** Every lens's host and canvas boxes, as text. */
function lensBoxes() {
  const box = (r: DOMRect) => `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}×${Math.round(r.height)}`;
  const lines: string[] = [];
  for (const host of document.querySelectorAll<HTMLElement>('[data-glass-lens]')) {
    const surface = host.querySelector<HTMLElement>(':scope > [data-glass-canvas]'),
      canvas = surface?.querySelector('canvas') ?? (surface instanceof HTMLCanvasElement ? surface : null);
    lines.push(
      `  ${describe(host)}: ${host.dataset.glass}, ${getComputedStyle(host).position}, host ${box(host.getBoundingClientRect())}` +
        (canvas ? `, canvas ${box(canvas.getBoundingClientRect())} (${canvas.width}×${canvas.height}, ${canvas.style.visibility || 'visible'})` : ''),
    );
  }
  return lines;
}

/** Copy over plain http too, where the Clipboard API is missing (a phone reaching a dev server). */
function copyLegacy(text: string, inside: HTMLElement) {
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
