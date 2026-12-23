/**
 * Benchmark: N flowing glass panels (200 × 120) over bands of gradients, stripes and type, with a
 * fixed glass bar on top, scrolled by script at a steady speed. Reports the page's frame pacing,
 * the main-thread time glass took, and what the engine did (scene reads, rasters, uploads).
 *
 * Flags: ?n=48 (panels) · ?preset=regular (default: Rida's clear, as earlier runs) (&scheme=auto: without
 * following its backdrop) · ?mode=scroll|mutate|churn|idle · ?seconds=5 · ?speed=0.8
 * (CSS px per ms) · ?stale=0.34 (hold back that share of scroll updates, as iOS does) · ?fixed=off
 * (no fixed bar) · ?worker=off · ?auto (run on load).
 * `mutate` also ticks one small counter in the page every 100 ms, like a live clock; `churn`
 * rewrites every band's headline instead, so every panel's backdrop changes.
 * `window.__bench.run()` resolves with the report, for Playwright.
 */
import { createGlassEngine, isPresetName, type GlassEngine } from 'oneglass';
import { ridaClear } from './rida-clear';
import { copyLegacy } from './meter';

const params = new URLSearchParams(location.search);
const count = Math.max(1, Number(params.get('n') ?? 48) || 48);
const requested = params.get('preset');
const preset = isPresetName(requested) ? requested : undefined;
const mode = (['scroll', 'mutate', 'churn', 'drag', 'idle'] as const).find((m) => m === params.get('mode')) ?? 'scroll';
const seconds = Math.max(1, Number(params.get('seconds') ?? 5) || 5);
const speed = Number(params.get('speed') ?? 0.8) || 0.8;
// Share of frames whose scroll update is held back, in streaks of four (64 ms at 60 Hz), as iOS
// Safari delivers its offsets: the page sees runs of stale reads, then a jump that catches up.
const stale = Math.min(0.9, Math.max(0, Number(params.get('stale') ?? 0) || 0));

const field = document.getElementById('field')!,
  bar = document.getElementById('bench-bar')!,
  summary = document.getElementById('summary')!,
  output = document.getElementById('report')!,
  runButton = document.getElementById('run') as HTMLButtonElement,
  copyButton = document.getElementById('copy') as HTMLButtonElement;

// ---- The page: one band of artwork behind each row of panels.
const ROW = 140,
  TOP = 88;
const columns = Math.max(1, Math.floor((field.clientWidth - 32 + 20) / 220));
const rows = Math.ceil(count / columns);
const words = ['Refraction', 'Liquid glass', 'Frost & light', 'Bend the page', 'Real DOM'];
const lines: HTMLParagraphElement[] = [];
for (let r = 0; r < rows; r++) {
  const band = document.createElement('div');
  band.className = 'bench-band';
  band.style.top = `${TOP + r * ROW - 10}px`;
  band.style.height = `${ROW}px`;
  const line = document.createElement('p');
  line.textContent = `${words[r % words.length]} · ${r + 1}`;
  band.append(line);
  lines.push(line);
  field.append(band);
}
// The live counter `mutate` ticks: a fixed-size badge in the second band.
const clock = document.createElement('p');
clock.className = 'bench-clock';
clock.textContent = '00:00.0';
// Placed in the band behind its panel (below), so the band's overflow can't clip it.
const clockPanel = Math.min(count - 1, columns + 1);
field.children[Math.floor(clockPanel / columns)]?.append(clock);
const grid = document.createElement('div');
grid.className = 'bench-grid';
const cards = Array.from({ length: count }, (_, i) => {
  const card = document.createElement('div');
  card.className = 'bench-card';
  card.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span>`;
  grid.append(card);
  return card;
});
field.append(grid);
// Under the second panel of the second row, so glass refracts the live counter.
{
  const under = cards[clockPanel].getBoundingClientRect(),
    band = clock.parentElement!.getBoundingClientRect();
  clock.style.left = `${under.left - band.left + 30}px`;
  clock.style.top = `${under.top - band.top + 40}px`;
}
grid.style.rowGap = `${ROW - 120}px`;

// ---- Glass.
const engine: GlassEngine = createGlassEngine({ worker: params.get('worker') !== 'off' });
const scene = engine.createScene();
const barLens = params.get('fixed') !== 'off' ? scene.attachLens(bar, { preset: 'liquid' }) : (bar.remove(), undefined);
for (const card of cards) scene.attachLens(card, preset ? { preset, ...(params.get('scheme') === 'auto' && { scheme: 'auto' }) } : ridaClear);
// `drag`: a 200 px magnifier moved every frame by a CSS transform, as a drag handler moves one.
const dragged = document.createElement('div');
dragged.className = 'bench-drag';
if (mode === 'drag') {
  field.append(dragged);
  scene.attachLens(dragged, { preset: 'magnifier', bevel: 40, refraction: -22 });
}

type Stats = ReturnType<GlassEngine['stats']>;
const pick = (s: Stats) => ({
  presented: s.presented,
  flowingPresented: s.flowingPresented,
  movingFrames: s.movingFrames,
  movingOnTime: s.movingOnTime,
  sceneReads: s.sceneReads,
  rasterizations: s.rasterizations,
  uploads: s.uploads,
  uploadBytes: s.uploadBytes,
  flowingMs: s.flowingMs,
  flowingRasterMs: s.flowingRasterMs,
  readMs: s.readMs,
  damages: s.damages,
  stripPlans: s.stripPlans,
  tilesFirst: s.tilesFirst,
  tilesAgain: s.tilesAgain,
  prefetchFlips: s.prefetchFlips,
  rasterMs: s.rasterMs,
  discarded: s.discarded,
});

const percentile = (sorted: number[], p: number) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;

async function run(): Promise<string> {
  runButton.disabled = copyButton.disabled = true;
  summary.textContent = `Running for ${seconds} s…`;
  scrollTo(0, 0);
  await new Promise((resolve) => setTimeout(resolve, 400));

  const longTasks: number[] = [];
  let observer: PerformanceObserver | undefined;
  try {
    observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) longTasks.push(entry.duration);
    });
    observer.observe({ type: 'longtask', buffered: false });
  } catch {
    observer = undefined; // WebKit has no long-task timing.
  }
  let mutations = 0;
  const mutator =
    mode === 'mutate' || mode === 'churn'
      ? setInterval(() => {
          mutations++;
          if (mode === 'churn')
            for (const [i, line] of lines.entries()) line.textContent = `${words[i % words.length]} · ${mutations}`;
          else clock.textContent = `00:${String(Math.floor(mutations / 10) % 60).padStart(2, '0')}.${mutations % 10}`;
        }, 100)
      : 0;

  const before = pick(engine.stats());
  const invalidatedBefore = engine.stats().invalidations;
  const stamps: number[] = [];
  let travel = 0,
    held = 0;
  const max = document.documentElement.scrollHeight - innerHeight;
  const started = performance.now();
  await new Promise<void>((resolve) => {
    let last = started,
      y = 0,
      direction = 1;
    const frame = (now: number) => {
      stamps.push(now);
      if (mode === 'drag') {
        // A looping path across the first screen, about 600 px/s.
        const t = (now - started) / 1000;
        const x = (Math.sin(t * 2.1) * 0.5 + 0.5) * (innerWidth - 220),
          y = (Math.sin(t * 2.9 + 1) * 0.5 + 0.5) * (innerHeight - 320) + 80;
        dragged.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
      } else if (mode !== 'idle') {
        travel += speed * (now - last);
        y += direction * speed * (now - last);
        if (y >= max) ((y = max), (direction = -1));
        if (y <= 0) ((y = 0), (direction = 1));
        if (held > 0) held--;
        else if (stale && Math.random() < stale / 4) held = 3;
        else scrollTo(0, y);
      }
      last = now;
      if (now - started < seconds * 1000) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  const elapsed = (performance.now() - started) / 1000;
  const traveled = travel;
  clearInterval(mutator);
  observer?.disconnect();
  const after = engine.stats();
  const invalidated = Object.entries(after.invalidations)
    .map(([reason, n]) => [reason, n - (invalidatedBefore[reason] ?? 0)] as const)
    .filter(([, n]) => n > 0)
    .map(([reason, n]) => `${reason} ${n}`)
    .join(', ');
  const delta = Object.fromEntries(
    Object.entries(pick(after)).map(([key, value]) => [key, value - before[key as keyof typeof before]]),
  ) as ReturnType<typeof pick>;

  const intervals = stamps.slice(1).map((t, i) => t - stamps[i]);
  const sorted = [...intervals].sort((a, b) => a - b);
  const median = percentile(sorted, 0.5);
  const slow = intervals.filter((d) => d > median * 1.5).length;
  const kinds = after.attached.reduce<Record<string, number>>((acc, { kind, state }) => {
    acc[`${kind} ${state}`] = (acc[`${kind} ${state}`] ?? 0) + 1;
    return acc;
  }, {});
  const perSecond = (value: number) => (value / elapsed).toFixed(1);
  const report = [
    `OneGlass benchmark · ${new Date().toISOString()}`,
    `${navigator.userAgent}`,
    `${stale ? `stale reads ${stale} · ` : ''}viewport ${innerWidth}×${innerHeight} @${devicePixelRatio} · ${count} panels (${columns}×${rows}) · preset ${preset ?? 'ridaClear'} · mode ${mode} · ${seconds} s`,
    `renderer ${after.backend} · lenses ${Object.entries(kinds)
      .map(([k, v]) => `${v} ${k}`)
      .join(', ')}`,
    '',
    `page frames ${intervals.length} · ${(intervals.length / elapsed).toFixed(1)} fps · interval p50 ${median.toFixed(1)} ms, p95 ${percentile(sorted, 0.95).toFixed(1)} ms, max ${(sorted.at(-1) ?? 0).toFixed(1)} ms · slow (>1.5×p50) ${((100 * slow) / Math.max(1, intervals.length)).toFixed(1)}%`,
    `main thread: flowing glass ${perSecond(delta.flowingMs)} ms/s (painting sheets ${perSecond(delta.flowingRasterMs)}) · scene reads ${perSecond(delta.readMs)} ms/s (all lenses) · fixed tiles ${perSecond(delta.rasterMs)} ms/s · long tasks ${observer ? `${longTasks.length}, ${longTasks.reduce((a, b) => a + b, 0).toFixed(0)} ms` : 'n/a'}`,
    `engine: flowing draws ${delta.flowingPresented} (${perSecond(delta.flowingPresented)}/s), all ${delta.presented} · ${delta.sceneReads} scene reads · ${delta.rasterizations} rasters · ${delta.uploads} uploads, ${(delta.uploadBytes / 1048576).toFixed(1)} MB · ${delta.discarded} discarded${mutations ? ` · ${mutations} mutations` : ''}`,
    ...(mode === 'drag'
      ? [
          `dragged lens: moved on all ${intervals.length + 1} page frames · glass drawn for the new place on ${delta.movingFrames}, on time on ${delta.movingOnTime} (${((100 * delta.movingOnTime) / Math.max(1, intervals.length + 1)).toFixed(0)}% of page frames)`,
        ]
      : []),
    `changes: full invalidations ${invalidated || 'none'} · damage regions ${delta.damages} · fixed strip plans ${delta.stripPlans}`,
    `fixed ring: ${after.ringSlots} slots at ${after.ringScale}× (max texture ${after.maxTextureSize}) · tiles painted ${delta.tilesFirst} first, ${delta.tilesAgain} again · scrolled ${(traveled / 128).toFixed(0)} tile heights`,
    `prefetch flips ${delta.prefetchFlips} · last repeat paints:`,
    ...after.tileTrace.slice(-8).map((entry) => `  ${entry}`),
  ].join('\n');
  output.textContent = report;
  summary.textContent = `${(intervals.length / elapsed).toFixed(0)} fps · glass ${perSecond(delta.flowingMs)} ms/s`;
  runButton.disabled = copyButton.disabled = false;
  return report;
}

runButton.addEventListener('click', () => void run());
// A phone on the LAN loads this page over plain http, where the async clipboard API is missing.
copyButton.addEventListener('click', () => {
  const text = output.textContent ?? '';
  const done = (ok: boolean) => {
    copyButton.textContent = ok ? 'Copied' : 'Select the report';
    setTimeout(() => (copyButton.textContent = 'Copy'), 1500);
    if (ok) return;
    const range = document.createRange();
    range.selectNodeContents(output);
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(range);
  };
  if (window.isSecureContext && navigator.clipboard)
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(copyLegacy(text)),
    );
  else done(copyLegacy(text));
});

/** Resolves once every panel on screen has drawn, or after 4 s. */
function ready(): Promise<void> {
  const until = performance.now() + 4000;
  return new Promise((resolve) => {
    const check = () => {
      const onScreen = cards.filter((card) => card.getBoundingClientRect().top < innerHeight);
      if (onScreen.every((card) => card.dataset.glass === 'live') || performance.now() > until) resolve();
      else requestAnimationFrame(check);
    };
    check();
  });
}
void ready().then(() => {
  summary.textContent = `${count} panels ready · ${engine.stats().backend} renderer`;
  if (params.has('auto')) void run();
});
(window as unknown as { __bench: unknown }).__bench = { run, ready, engine, scene, bar: barLens };
