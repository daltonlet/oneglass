import { createGlassEngine, createTabBar, presets } from '../src/lib/liquid-glass/index';
import { attachTuner } from './tuner';

const query = new URLSearchParams(location.search);
export const engine = createGlassEngine({
  worker: query.get('worker') !== 'off',
  // ?keepalive=off, to compare toolbar transitions with and without it.
  scrollKeepalive: query.get('keepalive') !== 'off',
  // ?transitionscale=2 draws the fixed lenses at 2× while iOS toolbars animate. Off by default:
  // on an iPhone 17 Pro Max the difference was within run-to-run noise.
  transitionScale: Number(query.get('transitionscale')) || false,
});
const scene = engine.createScene({ root: document.body });
const feed = document.getElementById('feed')!;
const title = document.getElementById('section-title')!;

const palette = ['#ff5f45', '#ffb340', '#5fd38d', '#38b6ff', '#5b5bff', '#c85bff'];
const art = [
  'linear-gradient(135deg, #ff5f45, #ffb340)',
  'radial-gradient(circle at 30% 25%, #b8f3ff, #38b6ff 45%, #1d3fb8)',
  'linear-gradient(160deg, #2a1b5e, #c85bff 60%, #ffb3e6)',
  'linear-gradient(180deg, #24205a, #6a3a8f 42%, #ef7a54 78%, #ffd38a)',
];
const people = [
  'Maya Lin',
  'Theo Park',
  'Ines Duarte',
  'Kofi Mensah',
  'Ava Rossi',
  'Jun Sato',
  'Lena Novak',
  'Omar Haddad',
];
const lines = [
  'Shot this through a glass of water on the windowsill. The light did all the work.',
  'New palette for the spring issue. Every swatch passes contrast on both backgrounds.',
  'Field recording from the harbour: gulls, rigging, and one very patient ferry.',
  'Prototype of the reading view. Type size follows the distance from the screen.',
];
const esc = (s: string) => s.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
const avatar = (i: number) =>
  `<span class="avatar" style="background:linear-gradient(135deg,${palette[i % 6]},${palette[(i + 2) % 6]})"></span>`;

function home() {
  // Long enough to scroll, fling, and reverse several times.
  return Array.from({ length: 30 }, (_, i) => {
    const media =
      i % 3 === 1
        ? `<div class="media stripes">Rules</div>`
        : i % 5 === 4
          ? ''
          : `<div class="media" style="background:${art[i % art.length]}">${['Prism', 'Lagoon', 'Orchid', 'Dusk'][i % 4]}</div>`;
    return `<article class="post"><div class="post-head">${avatar(i)}<div><b>${people[i % 8]}</b><small>@${people[i % 8].split(' ')[0].toLowerCase()} · ${i + 2}h</small></div></div>
      <p>${esc(lines[i % lines.length])}</p>${media}<div class="actions"><span>♡ ${12 + i * 7}</span><span>↻ ${3 + i}</span><span>↗ Share</span></div></article>`;
  }).join('');
}
function list(kind: 'messages' | 'activity') {
  return Array.from({ length: 40 }, (_, i) => {
    const text =
      kind === 'messages'
        ? esc(lines[i % lines.length])
        : ['liked your post', 'started following you', 'replied to you', 'shared your photo'][i % 4];
    const badge = kind === 'messages' && i % 3 === 0 ? `<span class="badge">${(i % 5) + 1}</span>` : '';
    return `<div class="row">${avatar(i)}<div><b>${people[i % 8]}</b><small>${text}</small></div>${badge}</div>`;
  }).join('');
}
function profile() {
  return (
    `<article class="post"><div class="post-head">${avatar(3)}<div><b>Glass studies</b><small>@glass</small></div></div>
    <p>Notes on optics for interfaces. Refraction, frost, and the light along a rim.</p>
    <div class="media" style="background:${art[3]}">Horizon</div></article>` + home()
  );
}
const sections = [
  { label: 'Home', icon: 'home', render: home },
  { label: 'Messages', icon: 'messages', render: () => list('messages') },
  { label: 'Activity', icon: 'bell', render: () => list('activity') },
  { label: 'Profile', icon: 'person', render: profile },
] as const;
function show(index: number) {
  title.textContent = sections[index].label;
  feed.innerHTML = sections[index].render();
}
show(0);

const material = {
  ...(presets[query.get('preset') ?? 'clear']?.material ?? presets.clear.material),
  radius: 999,
};
// A second fixed lens: each viewport-fixed lens gets its own surface and resident tiles.
export const top = scene.attachLens(document.getElementById('topbar')!, material);
export const bar = createTabBar(scene, document.getElementById('tabbar')!, {
  label: 'Sections',
  items: sections.map(({ label, icon }) => ({ label, icon })),
  material,
  selectedInk: '#0a6cff',
  onChange: show,
});
// One panel drives both fixed lenses.
if (query.get('tuner') !== 'off')
  attachTuner(engine, [bar.lens, top], material, 0, query.get('preset') ?? 'clear');
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) engine.dispose();
});

// ?debug shows where each fixed surface ends relative to the viewport, for device checks.
if (query.has('debug')) {
  const out = Object.assign(document.createElement('pre'), { className: 'tab-debug' });
  out.setAttribute('data-glass-exclude', '');
  out.style.cssText =
    'position:fixed;z-index:99;left:12px;top:80px;margin:0;padding:8px 10px;border-radius:10px;background:#000c;color:#fff;font:11px/1.4 ui-monospace,monospace;pointer-events:none';
  document.body.append(out);
  const edge = (el: Element | null) => (el ? Math.round(el.getBoundingClientRect().bottom * 10) / 10 : NaN);
  // Poll scrollY like the renderer does and record gaps between fresh values while scrolling,
  // split by whether the viewport was resizing (iOS toolbar transitions) at the time. Page frames
  // are counted the same way: a frame longer than 1.5 refresh intervals is a drop.
  let lastY = scrollY,
    lastAt = performance.now(),
    lastBar = '',
    resizedAt = -1e9,
    scrolledAt = -1e9,
    worstSteady = 0,
    worstResize = 0;
  const toolbar = (now: number) => now - resizedAt < 600;
  const poll = new MessageChannel();
  poll.port1.onmessage = () => {
    const now = performance.now();
    if (scrollY !== lastY) {
      const gap = now - lastAt;
      if (gap < 400) {
        if (toolbar(now)) worstResize = Math.max(worstResize, gap);
        else worstSteady = Math.max(worstSteady, gap);
      }
      lastY = scrollY;
      lastAt = scrolledAt = now;
    }
    setTimeout(() => poll.port2.postMessage(0), 4);
  };
  poll.port2.postMessage(0);
  const frames = { steady: [0, 0], toolbar: [0, 0] },
    // Frames where scrollY held still between two frames that moved it: throttled offsets.
    stale = { steady: [0, 0], toolbar: [0, 0] };
  let previous = 0,
    interval = 1000 / 60,
    frameY = scrollY,
    held: number[] = [];
  const tabbar = document.getElementById('tabbar')!;
  const frame = (now: number) => {
    // iOS toolbar transitions slide the bottom bar without always changing innerHeight.
    const bar = `${tabbar.getBoundingClientRect().bottom},${innerHeight}`;
    if (bar !== lastBar) {
      lastBar = bar;
      resizedAt = now;
    }
    if (previous) {
      const dt = now - previous;
      interval = Math.min(interval, Math.max(dt, 1000 / 125));
      const key = toolbar(now) ? 'toolbar' : 'steady';
      if (now - scrolledAt < 150) {
        const bucket = frames[key];
        bucket[0]++;
        if (dt > interval * 1.5) bucket[1] += Math.round(dt / interval) - 1;
      }
      const y = scrollY;
      if (y !== frameY) {
        // A short run of still frames inside a scroll counts as stale; a long one is a pause.
        if (held.length && held.length <= 12)
          for (const at of held) stale[toolbar(at) ? 'toolbar' : 'steady'][1]++;
        stale[key][0]++;
        held = [];
        frameY = y;
      } else if (now - scrolledAt < 150) held.push(now);
      else held = [];
    }
    previous = now;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  let resizes = 0;
  const surface = document.querySelector('#tabbar [data-glass-surface]');
  const sizes: string[] = [];
  if (surface)
    new ResizeObserver(() => {
      resizes++;
      const r = surface.getBoundingClientRect(),
        b = document.getElementById('tabbar')!.getBoundingClientRect();
      sizes.push(`${Math.round(b.top - r.top)}/${Math.round(r.bottom - b.bottom)}@${innerHeight}`);
      if (sizes.length > 4) sizes.shift();
    }).observe(surface);
  const rate = ([n, dropped]: number[]) => `${dropped}/${n + dropped}`;
  const share = ([fresh, held]: number[]) => `${held}/${fresh + held}`;
  setInterval(() => {
    const vv = visualViewport!;
    const s = engine.stats();
    out.textContent =
      `inner ${innerWidth}×${innerHeight} vv ${vv.width.toFixed(0)}×${vv.height.toFixed(1)}\n` +
      `bar bottom ${edge(document.getElementById('tabbar'))} surface ${edge(surface)} · resizes ${resizes}\n` +
      `insets t/b: ${sizes.join(' ')}\n` +
      `keepalive ${document.querySelector('.lg-keepalive') ? 'on' : 'off'} · ${Math.round(1000 / interval)} Hz\n` +
      (query.get('transitionscale')
        ? `reduced to ${query.get('transitionscale')}×: ${s.reducedScales} times\n`
        : '') +
      `stale scrollY: steady ${share(stale.steady)} · toolbar ${share(stale.toolbar)}\n` +
      `worst gap: steady ${worstSteady.toFixed(0)} ms · toolbar ${worstResize.toFixed(0)} ms\n` +
      `dropped: steady ${rate(frames.steady)} · toolbar ${rate(frames.toolbar)}\n` +
      `tiles ${s.rasterizations} · ${s.rasterMs.toFixed(0)} ms · starved ${s.starved}`;
  }, 300);
}
