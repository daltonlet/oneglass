import type { GlassEngine } from '../src/lib/liquid-glass/index';

/**
 * A frame meter that answers one question first: does the glass keep up with the page while it
 * scrolls? Every figure is a share of display refreshes that were on time, so higher is better
 * throughout, coloured green (95% and up), amber (85% and up), or red. "Last scroll" covers the
 * most recent gesture including its momentum; "Since reset" accumulates until Reset is pressed.
 *
 * Rows:
 * - Glass, per fixed lens: refreshes during scrolling in which the glass moved (from the engine's
 *   frame meter), with the equivalent frame rate.
 * - Scroll reads: refreshes in which the page's `scrollY` had a new value. The glass can't move
 *   without one; iOS Safari tends to stall here.
 * - Page frames: refreshes the page itself didn't drop.
 * Each splits out iOS toolbar transitions, detected from `edge` (an element anchored to the
 * bottom of the viewport) moving on screen, once any have been seen.
 */
export interface MeterOptions {
  /** An element anchored to the viewport's bottom; its movement marks toolbar transitions. */
  edge?: HTMLElement | null;
  /** Layout diagnostics for a fixed lens with overflow: its host and its glass surface. */
  layout?: { host: HTMLElement; surface: Element | null };
  /** Receives a short summary, for a collapsed panel's title. */
  summary?: (text: string) => void;
  /** Extra diagnostic lines. */
  extra?: () => string[];
}

type Pair = [good: number, bad: number];
const pair = (): Pair => [0, 0];
const tally = () => ({ steady: pair(), toolbar: pair() });
type Tally = ReturnType<typeof tally>;
type LensCounts = { frames: number; gaps: number; draws: number; interval: number };

const share = ([good, bad]: Pair) => (good + bad ? good / (good + bad) : NaN);
const both = (t: Tally): Pair => [t.steady[0] + t.toolbar[0], t.steady[1] + t.toolbar[1]];
const grade = (value: number) =>
  !(value >= 0) ? 'none' : value >= 0.95 ? 'good' : value >= 0.85 ? 'fair' : 'poor';
const percent = (value: number) => (value >= 0 ? `${Math.round(value * 100)}%` : '–');

const STYLE = `
.lgm{font:12px/1.35 ui-sans-serif,system-ui,sans-serif;color:#f4f6fb;white-space:normal;display:grid;gap:8px;min-width:0}
.lgm-head{display:flex;align-items:center;gap:8px}
.lgm-dot{width:10px;height:10px;border-radius:50%;flex:none;background:#8a93a6}
.lgm [data-grade=good]{--grade:#34c759}.lgm [data-grade=fair]{--grade:#ffb020}.lgm [data-grade=poor]{--grade:#ff453a}
.lgm-dot[data-grade]{background:var(--grade,#8a93a6)}
.lgm-verdict{font-weight:650;font-size:13px;flex:1;min-width:0;pointer-events:auto;cursor:pointer}
.lgm.lgm-collapsed>:not(.lgm-head){display:none}
.lgm-reset{font:inherit;font-size:11px;color:inherit;background:#ffffff1f;border:0;border-radius:999px;padding:3px 10px;pointer-events:auto;cursor:pointer}
.lgm-cause{color:#c9cfdb;margin-top:-4px}
.lgm-cause:empty{display:none}
.lgm table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
.lgm th{font-weight:500;color:#9aa3b5;text-align:right;padding:0 0 2px 10px;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em}
.lgm th:first-child{text-align:left;padding-left:0}
.lgm td{padding:2px 0 2px 10px;text-align:right;white-space:nowrap}
.lgm td:first-child{text-align:left;padding-left:0;color:#c9cfdb}
.lgm tr.lgm-sub td:first-child{padding-left:10px;color:#9aa3b5}
.lgm td[data-grade]{color:var(--grade,#f4f6fb);font-weight:600}
.lgm td small{color:#9aa3b5;font-weight:400;margin-left:4px}
.lgm-env{color:#9aa3b5;font-size:11px}
.lgm details{color:#9aa3b5;font-size:11px}
.lgm summary{cursor:pointer;pointer-events:auto;width:max-content}
.lgm pre{margin:4px 0 0;font:10.5px/1.45 ui-monospace,monospace;white-space:pre-wrap}
`;

export function createMeter(engine: GlassEngine, options: MeterOptions = {}) {
  if (!document.getElementById('lgm-style')) {
    const style = Object.assign(document.createElement('style'), { id: 'lgm-style', textContent: STYLE });
    document.head.append(style);
  }
  const root = document.createElement('div');
  root.className = 'lgm';
  root.innerHTML = `
    <div class="lgm-head"><span class="lgm-dot"></span><span class="lgm-verdict"></span><button type="button" class="lgm-reset">Reset</button></div>
    <div class="lgm-cause"></div>
    <table><thead><tr><th>On time</th><th>Last scroll</th><th>Since reset</th></tr></thead><tbody></tbody></table>
    <div class="lgm-env"></div>
    <details><summary>Details</summary><pre></pre></details>`;
  const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
  const dot = $<HTMLElement>('.lgm-dot'),
    verdict = $<HTMLElement>('.lgm-verdict'),
    cause = $<HTMLElement>('.lgm-cause'),
    body = $<HTMLElement>('tbody'),
    env = $<HTMLElement>('.lgm-env'),
    details = $<HTMLElement>('pre');

  engine.measureFrames(true);
  const lensCounts = () => new Map<string, LensCounts>(engine.stats().lenses.map((l) => [l.lens, { ...l }]));

  // Page-side measurements, once per animation frame.
  let scroll = tally(),
    frames = tally(),
    total = { scroll: tally(), frames: tally() },
    scrollBase = lensCounts(),
    resetBase = lensCounts(),
    scrolled = false;
  let previous = 0,
    interval = 1000 / 60,
    lastY = scrollY,
    movedAt = -1e9,
    edgeKey = '',
    edgeAt = -1e9,
    sawToolbar = false,
    held: number[] = [],
    frame = 0,
    fractional = false,
    staleKinds = { subPixel: 0, throttled: 0 };
  const recent: number[] = [];
  const toolbar = (at: number) => at - edgeAt < 600;
  const tick = (now: number) => {
    if (options.edge) {
      const key = `${options.edge.getBoundingClientRect().bottom},${innerHeight}`;
      if (edgeKey && key !== edgeKey) ((edgeAt = now), (sawToolbar = true));
      edgeKey = key;
    }
    const y = scrollY,
      moved = y !== lastY;
    if (moved && now - movedAt > 400) {
      // A new scroll gesture: its figures start from zero.
      scroll = tally();
      frames = tally();
      scrollBase = lensCounts();
      held = [];
    }
    if (previous) {
      const dt = now - previous;
      // The display interval is the median recent frame gap: one early callback must not make
      // every normal frame after it look like a drop.
      recent.push(dt);
      if (recent.length > 64) recent.shift();
      if (recent.length % 8 === 0 || recent.length < 8) {
        const sorted = [...recent].sort((a, b) => a - b);
        interval = Math.max(1000 / 125, sorted[sorted.length >> 1]);
      }
      const where = toolbar(now) ? 'toolbar' : 'steady';
      if (moved || now - movedAt < 150) {
        const missed = dt > interval * 1.5 ? Math.round(dt / interval) - 1 : 0;
        (frames[where][0]++, total.frames[where][0]++);
        frames[where][1] += missed;
        total.frames[where][1] += missed;
      }
      if (moved) {
        // A short run of frames without a new scrollY inside a scroll was a stale read.
        if (held.length && held.length <= 12) {
          for (const at of held) {
            const w = toolbar(at) ? 'toolbar' : 'steady';
            (scroll[w][1]++, total.scroll[w][1]++);
          }
          // Under 1.5 px per frame, scrollY rounded to whole CSS pixels repeats even though the
          // page moved: a sub-pixel repeat. Faster than that, the read itself was held back.
          const perFrame = Math.abs(y - lastY) / (held.length + 1);
          if (perFrame < 1.5) staleKinds.subPixel += held.length;
          else staleKinds.throttled += held.length;
        }
        (scroll[where][0]++, total.scroll[where][0]++);
        held = [];
      } else if (now - movedAt < 150) held.push(now);
      else held = [];
    }
    if (moved) {
      if (y % 1) fractional = true;
      movedAt = now;
      lastY = y;
      scrolled = true;
    }
    previous = now;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);

  // Tapping the verdict folds the panel to one line.
  verdict.addEventListener('click', () => root.classList.toggle('lgm-collapsed'));
  verdict.title = 'Tap to fold';
  $<HTMLButtonElement>('.lgm-reset').addEventListener('click', () => {
    scroll = tally();
    frames = tally();
    total = { scroll: tally(), frames: tally() };
    staleKinds = { subPixel: 0, throttled: 0 };
    scrollBase = resetBase = lensCounts();
    scrolled = false;
    render();
  });

  let resizes = -1;
  const insets: string[] = [];
  const observer = options.layout?.surface
    ? new ResizeObserver(() => {
        resizes++;
        const { host, surface } = options.layout!;
        const r = surface!.getBoundingClientRect(),
          h = host.getBoundingClientRect();
        insets.push(`${Math.round(h.top - r.top)}/${Math.round(r.bottom - h.bottom)}`);
        if (insets.length > 4) insets.shift();
      })
    : undefined;
  if (observer) observer.observe(options.layout!.surface!);

  const glassShare = (now: LensCounts, base?: LensCounts): Pair => [
    now.frames - (base?.frames ?? 0),
    now.gaps - (base?.gaps ?? 0),
  ];
  const cell = (value: number, note = '') =>
    `<td data-grade="${grade(value)}">${percent(value)}${note ? `<small>${note}</small>` : ''}</td>`;
  const fps = (pair: Pair, hz: number) =>
    share(pair) >= 0 && hz ? `${Math.round(share(pair) * hz)} fps` : '';

  function render() {
    const stats = engine.stats();
    const hz = stats.lenses.find((l) => l.interval)?.interval
      ? 1000 / stats.lenses.find((l) => l.interval)!.interval
      : 1000 / interval;
    const rows: string[] = [];
    let worstGlass = NaN;
    for (const lens of stats.lenses) {
      const last = glassShare(lens, scrollBase.get(lens.lens)),
        since = glassShare(lens, resetBase.get(lens.lens));
      if (share(last) >= 0) worstGlass = Math.min(worstGlass >= 0 ? worstGlass : 1, share(last));
      rows.push(
        `<tr><td>Glass · ${lens.lens}</td>${cell(share(last), fps(last, hz))}${cell(share(since), fps(since, hz))}</tr>`,
      );
    }
    if (!stats.lenses.length) rows.push('<tr><td>Glass</td><td colspan="2">no fixed lens</td></tr>');
    const line = (label: string, last: Tally, since: Tally) => {
      rows.push(`<tr><td>${label}</td>${cell(share(both(last)))}${cell(share(both(since)))}</tr>`);
      if (sawToolbar)
        rows.push(
          `<tr class="lgm-sub"><td>during toolbar moves</td>${cell(share(last.toolbar))}${cell(share(since.toolbar))}</tr>`,
        );
    };
    line('Scroll reads', scroll, total.scroll);
    line('Page frames', frames, total.frames);
    body.innerHTML = rows.join('');

    // The verdict rates the glass over the last scroll; the cause names the weakest link.
    const reads = share(both(scroll)),
      page = share(both(frames));
    const g = grade(worstGlass);
    dot.dataset.grade = g;
    verdict.textContent = !scrolled
      ? 'Scroll to measure'
      : g === 'good'
        ? 'Glass keeps up with the page'
        : g === 'fair'
          ? 'Glass skips some frames'
          : g === 'poor'
            ? 'Glass falls behind the page'
            : 'Measuring…';
    let why = '';
    if (scrolled && (g === 'fair' || g === 'poor')) {
      const toolbarWorse =
        sawToolbar && share(scroll.toolbar) + 0.1 < share(scroll.steady)
          ? ', mostly while the toolbar moves'
          : '';
      if (reads < 0.95 && reads <= page)
        why = `Cause: stale scroll reads. A new scroll position arrived on only ${percent(reads)} of frames${toolbarWorse}.`;
      else if (page < 0.95) why = `Cause: the page itself dropped ${percent(1 - page)} of its frames.`;
      else
        why = 'Cause: glass frames arrived late (worker or GPU); scroll reads and page frames were on time.';
      // Glass well below its inputs also lost frames of its own.
      if ((reads < 0.95 || page < 0.95) && worstGlass < Math.min(reads, page) - 0.1)
        why += ` The glass also missed ${percent(Math.min(reads, page) - worstGlass)} more frames than that explains (worker or GPU).`;
    }
    cause.textContent = why;

    const boost = document.querySelector('.lg-boost') ? 'active' : 'idle';
    const keepalive = document.querySelector('.lg-keepalive') ? 'on' : 'off';
    env.textContent = `${stats.backend} · ${Math.round(hz)} Hz · ${stats.outputScale}× of ${devicePixelRatio}× · boost ${boost} · keepalive ${keepalive}`;

    const draws = stats.lenses.reduce((n, l) => n + l.draws, 0),
      moved = stats.lenses.reduce((n, l) => n + l.frames, 0);
    const lines = [
      `draw ${stats.drawMs.toFixed(2)} ms · ${moved ? (draws / moved).toFixed(1) : '–'} draws per moved frame`,
      `tiles ${stats.rasterizations} (${stats.rasterMs.toFixed(0)} ms) · scene reads ${stats.sceneReads} · starved ${stats.starved}`,
    ];
    if (options.layout) {
      const vv = window.visualViewport;
      lines.push(
        `viewport ${innerWidth}×${innerHeight}${vv ? ` · visual ${Math.round(vv.width)}×${vv.height.toFixed(1)}` : ''}`,
        `surface resizes ${Math.max(0, resizes)} · insets top/bottom ${insets.join(' ') || '–'}`,
      );
    }
    lines.push(
      `stale reads since reset: ${staleKinds.subPixel} sub-pixel (rounding) · ${staleKinds.throttled} throttled · scrollY ${fractional ? 'fractional' : 'whole pixels only'}`,
    );
    lines.push(...(options.extra?.() ?? []));
    details.textContent = lines.join('\n');

    const best = Math.min(
      ...stats.lenses.map((l) => {
        const s = share(glassShare(l, scrollBase.get(l.lens)));
        return s >= 0 ? s * hz : Infinity;
      }),
    );
    options.summary?.(Number.isFinite(best) && scrolled ? `Glass · ${Math.round(best)} fps` : 'Glass');
  }
  render();
  const timer = setInterval(render, 250);
  return {
    element: root,
    dispose() {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      observer?.disconnect();
      engine.measureFrames(false);
      root.remove();
    },
  };
}
