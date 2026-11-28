import { createGlassEngine, createTabBar, presets } from '../src/lib/liquid-glass/index';
import { attachTuner } from './tuner';
import { createMeter } from './meter';

const query = new URLSearchParams(location.search);
export const engine = createGlassEngine({
  worker: query.get('worker') !== 'off',
  // ?keepalive=off, to compare toolbar transitions with and without it.
  scrollKeepalive: query.get('keepalive') !== 'off',
  // ?boost=off, to compare the glass against the page without the touch display boost.
  displayBoost: query.get('boost') !== 'off',
  // ?subpixel=off, to compare slow scrolling without sub-pixel recovery.
  subpixelScroll: query.get('subpixel') !== 'off',
  // ?touch=off drops the finger-tracked position during drags; ?momentum=off the momentum fill.
  touchAssist: query.get('touch') !== 'off',
  momentumAssist: query.get('momentum') !== 'off',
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
  attachTuner(
    engine,
    [bar.lens, top],
    material,
    0,
    query.get('preset') ?? 'clear',
    // ?debug shows the meter in its own overlay instead.
    query.has('debug') ? false : { edge: document.getElementById('tabbar') },
  );
window.addEventListener('pagehide', (event) => {
  if (!event.persisted) engine.dispose();
});

// ?debug shows the frame meter over the page, with layout diagnostics, for device checks.
if (query.has('debug')) {
  const tabbar = document.getElementById('tabbar')!;
  const overlay = document.createElement('div');
  overlay.setAttribute('data-glass-exclude', '');
  overlay.style.cssText =
    'position:fixed;z-index:99;left:12px;right:12px;top:80px;max-width:380px;box-sizing:border-box;' +
    'padding:10px 12px;border-radius:14px;background:#0b0f19e8;pointer-events:none;';
  document.body.append(overlay);
  const meter = createMeter(engine, {
    edge: tabbar,
    layout: { host: tabbar, surface: tabbar.querySelector('[data-glass-surface]') },
    extra: () => [
      `sub-pixel recovery ${query.get('subpixel') === 'off' ? 'off' : 'on'} · touch assist ${query.get('touch') === 'off' ? 'off' : 'on'} · momentum assist ${query.get('momentum') === 'off' ? 'off' : 'on'}`,
      ...(query.get('transitionscale')
        ? [`reduced to ${query.get('transitionscale')}× ${engine.stats().reducedScales} times`]
        : []),
    ],
  });
  overlay.append(meter.element);
}
