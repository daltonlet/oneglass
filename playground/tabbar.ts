import { createGlassEngine, createTabBar, isPresetName, presets, type GlassMaterial } from 'oneglass';
import { ridaClear } from './rida-clear';
import { attachTuner } from './tuner';
import { createMeter } from './meter';
import { sections } from './tabbar-content';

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
// ?scroller runs the page inside a full-screen scroll container, an app shell's layout: on iOS,
// Safari hands an element scroller's offset to the page on more frames than the document's.
const appScroller = query.has('scroller') ? document.getElementById('app-scroller')! : null;
if (appScroller) appScroller.classList.add('app-scroller');
else document.getElementById('app-scroller')!.replaceWith(...document.getElementById('app-scroller')!.childNodes);
const scene = engine.createScene({ root: appScroller ?? document.body });
const feed = document.getElementById('feed')!;
const title = document.getElementById('section-title')!;

function show(index: number) {
  title.textContent = sections[index].label;
  feed.innerHTML = sections[index].render();
}
show(0);

const requested = query.get('preset');
// ?scheme=backdrop: Apple's regular glass, turning light or dark over alternating runs of posts.
const backdrop = query.get('scheme') === 'backdrop';
const material: GlassMaterial = backdrop
  ? { preset: isPresetName(requested) ? requested : 'regular', scheme: 'backdrop', radius: 999 }
  : { ...(isPresetName(requested) ? presets[requested].material : ridaClear), radius: 999 };
if (backdrop) {
  const style = document.createElement('style');
  const run = [1, 2, 3, 4].map((i) => `.feed > :nth-child(8n + ${i + 4})`).join();
  style.textContent = `${run} { background: #0c0d11; color: #eee; margin: 0 -16px; padding: 14px 30px; border-radius: 0; box-shadow: none }`;
  document.head.append(style);
}
// A second fixed lens: each viewport-fixed lens gets its own surface and resident tiles.
export const top = scene.attachLens(document.getElementById('topbar')!, material);
export const bar = createTabBar(scene, document.getElementById('tabbar')!, {
  label: 'Sections',
  items: sections.map(({ label, icon }) => ({ label, icon })),
  material,
  selectedInk: backdrop ? undefined : '#0a6cff',
  onChange: show,
});
// One panel drives both fixed lenses.
if (query.get('tuner') !== 'off' && !backdrop)
  attachTuner(
    engine,
    [bar.lens, top],
    material,
    0,
    query.get('preset') ?? 'ridaClear',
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
    scroller: appScroller,
    extra: () => [
      `scrolls in ${appScroller ? 'an element (?scroller)' : 'the page'} · sub-pixel recovery ${query.get('subpixel') === 'off' ? 'off' : 'on'} · touch assist ${query.get('touch') === 'off' ? 'off' : 'on'} · momentum assist ${query.get('momentum') === 'off' ? 'off' : 'on'}`,
      ...(query.get('transitionscale')
        ? [`reduced to ${query.get('transitionscale')}× ${engine.stats().reducedScales} times`]
        : []),
    ],
  });
  overlay.append(meter.element);
}
