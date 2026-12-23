import type { GlassEngine } from 'oneglass';

/**
 * A frame meter that answers one question first: does the glass keep up with the page while it
 * scrolls? Every figure is a share of display refreshes that were on time, so higher is better
 * throughout, colored green (95% and up), amber (85% and up), or red. "Last scroll" covers the
 * most recent gesture including its momentum; "Since reset" accumulates until Reset is pressed.
 *
 * Rows:
 * - Glass, per fixed lens: refreshes during scrolling in which the glass moved (from the engine's
 *   frame meter), with the equivalent frame rate.
 * - Scroll reads: refreshes in which the page's `scrollY` had a new value. The glass can't move
 *   without one; iOS Safari tends to stall here.
 * - Page frames: refreshes the page itself didn't drop.
 * When the page's frames run slower than about 120 Hz (iOS Safari holds them at 60 by default), two
 * more rows per lens give rates a second on a 120 Hz clock: the positions its glass was drawn at,
 * and the scroll positions it had to work with. The meter can't see the screen, and a 60 Hz screen
 * shows only every other one.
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
  /** The element the content scrolls in, when it isn't the page. */
  scroller?: HTMLElement | null;
}

type Pair = [good: number, bad: number];
const pair = (): Pair => [0, 0];
const tally = () => ({ steady: pair(), toolbar: pair() });
type Tally = ReturnType<typeof tally>;
type LensCounts = {
  frames: number;
  gaps: number;
  draws: number;
  interval: number;
  positions: number;
  positionGaps: number;
  positionInterval: number;
  reads: number;
  readGaps: number;
};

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
.lgm-copybox{width:100%;box-sizing:border-box;height:9em;font:10px/1.4 ui-monospace,monospace;pointer-events:auto;border-radius:8px}
.lgm-copy,.lgm-reset{font:inherit;font-size:11px;color:inherit;background:#ffffff1f;border:0;border-radius:999px;padding:3px 10px;pointer-events:auto;cursor:pointer}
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

/** Copy without the async clipboard API, which plain-http pages (a phone on the LAN) lack. */
export function copyLegacy(text: string) {
  const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  area.style.cssText = 'position:fixed;left:0;top:0;opacity:0;font-size:16px;';
  document.body.append(area);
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

export function createMeter(engine: GlassEngine, options: MeterOptions = {}) {
  if (!document.getElementById('lgm-style')) {
    const style = Object.assign(document.createElement('style'), { id: 'lgm-style', textContent: STYLE });
    document.head.append(style);
  }
  const root = document.createElement('div');
  root.className = 'lgm';
  root.innerHTML = `
    <div class="lgm-head"><span class="lgm-dot"></span><span class="lgm-verdict"></span><button type="button" class="lgm-copy">Copy</button><button type="button" class="lgm-reset">Reset</button></div>
    <div class="lgm-cause"></div>
    <table><thead><tr><th>On time</th><th>Last scroll</th><th>Since reset</th></tr></thead><tbody></tbody></table>
    <div class="lgm-env"></div>
    <details><summary>Details</summary><pre></pre></details>`;
  const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
  const scroller = options.scroller;
  const readY = () => (scroller ? scroller.scrollTop : scrollY);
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
    lastY = readY(),
    movedAt = -1e9,
    edgeKey = '',
    edgeAt = -1e9,
    sawToolbar = false,
    held: number[] = [],
    frame = 0,
    fractional = false,
    staleKinds = { subPixel: 0, throttled: 0 },
    boosted: Pair = [0, 0],
    // Touch input during scrolling: while a finger is down iOS moves the page with it, so a new
    // touchmove position could stand in for a stale scroll read.
    fingers = 0,
    fingerY = NaN,
    fingerFresh = false,
    heldDown = 0,
    touch = { frames: 0, ms: 0, fresh: 0, moves: 0 },
    phases = { drag: pair(), momentum: pair() };
  const touchEvents = new AbortController(),
    passive = { passive: true, signal: touchEvents.signal };
  const fingerCount = (event: TouchEvent) => (fingers = event.touches.length);
  for (const type of ['touchstart', 'touchend', 'touchcancel'] as const)
    window.addEventListener(type, fingerCount, passive);
  window.addEventListener(
    'touchmove',
    (event) => {
      touch.moves++;
      const y = event.touches[0]?.clientY;
      if (y !== undefined && y !== fingerY) ((fingerY = y), (fingerFresh = true));
    },
    passive,
  );
  const recent: number[] = [];
  const toolbar = (at: number) => at - edgeAt < 600;
  const tick = (now: number) => {
    if (options.edge) {
      const key = `${options.edge.getBoundingClientRect().bottom},${innerHeight}`;
      if (edgeKey && key !== edgeKey) ((edgeAt = now), (sawToolbar = true));
      edgeKey = key;
    }
    const y = readY(),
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
        // Whether the touch display boost was running, to check it engages on a device.
        boosted[1]++;
        if (document.querySelector('.lg-boost')) boosted[0]++;
        if (fingers) {
          touch.frames++;
          touch.ms += dt;
          if (fingerFresh) touch.fresh++;
        }
      }
      if (moved) {
        // A short run of frames without a new scrollY inside a scroll was a stale read.
        // A short run of frames without a new scrollY counts as stale only as far as the page had
        // a device pixel to move in each: in the slow tail of a fling the page itself holds still
        // between device pixels (Chrome reports those, in 0.5 px steps at 2×).
        const pixels = Math.floor(Math.abs(y - lastY) * devicePixelRatio + 1e-6);
        const missed = held.length <= 12 ? Math.max(0, Math.min(held.length + 1, pixels) - 1) : 0;
        if (missed) {
          for (const at of held.slice(-missed)) {
            const w = toolbar(at) ? 'toolbar' : 'steady';
            (scroll[w][1]++, total.scroll[w][1]++);
          }
          // Under 1.5 px per frame, scrollY rounded to whole CSS pixels repeats even though the
          // page moved: a sub-pixel repeat. Faster than that, the read itself was held back.
          const perFrame = Math.abs(y - lastY) / (held.length + 1);
          if (perFrame < 1.5) staleKinds.subPixel += missed;
          else staleKinds.throttled += missed;
          const down = Math.round((heldDown * missed) / held.length);
          phases.drag[1] += down;
          phases.momentum[1] += missed - down;
        }
        (scroll[where][0]++, total.scroll[where][0]++);
        phases[fingers ? 'drag' : 'momentum'][0]++;
        held = [];
        heldDown = 0;
      } else if (now - movedAt < 150) {
        held.push(now);
        if (fingers) heldDown++;
      } else ((held = []), (heldDown = 0));
    }
    fingerFresh = false;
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

  // Copy: the panel as plain text, with the device, for pasting into a report.
  const copyButton = $<HTMLButtonElement>('.lgm-copy');
  copyButton.addEventListener('click', () => {
    render();
    const text = report();
    const done = (ok: boolean) => {
      copyButton.textContent = ok ? 'Copied' : 'Select below';
      setTimeout(() => (copyButton.textContent = 'Copy'), 1500);
      if (ok) return root.querySelector('.lgm-copybox')?.remove();
      // No clipboard access: leave the text selectable in the panel.
      let box = root.querySelector<HTMLTextAreaElement>('.lgm-copybox');
      if (!box) {
        box = Object.assign(document.createElement('textarea'), { className: 'lgm-copybox', readOnly: true });
        root.querySelector('.lgm-head')!.after(box);
      }
      box.value = text;
      box.focus();
      box.select();
    };
    if (window.isSecureContext && navigator.clipboard)
      navigator.clipboard.writeText(text).then(
        () => done(true),
        () => done(copyLegacy(text)),
      );
    else done(copyLegacy(text));
  });
  function report() {
    const cells = (row: Element) =>
      [...row.children].map((cell) =>
        [...cell.childNodes]
          .map((node) => node.textContent?.trim())
          .filter(Boolean)
          .join(' '),
      );
    const table = [...root.querySelectorAll('tr')].map((row) => {
      const text = cells(row);
      if (row.classList.contains('lgm-sub')) text[0] = `  ${text[0]}`;
      return text;
    });
    const width = Math.max(...table.map((row) => row[0]?.length ?? 0)) + 2;
    const vv = window.visualViewport;
    return [
      `Glass meter · ${new Date().toISOString()}`,
      `page ${location.pathname}${location.search}`,
      `agent ${navigator.userAgent}`,
      `screen ${screen.width}×${screen.height} @${devicePixelRatio}x · viewport ${innerWidth}×${innerHeight}` +
        (vv ? ` · visual ${Math.round(vv.width)}×${vv.height.toFixed(1)}` : '') +
        ` · touch points ${navigator.maxTouchPoints}` +
        ` · reduced motion ${matchMedia('(prefers-reduced-motion: reduce)').matches ? 'on' : 'off'}`,
      '',
      verdict.textContent,
      cause.textContent,
      '',
      ...table.map(
        (row) =>
          row[0].padEnd(width) +
          row
            .slice(1)
            .map((cell) => cell.padEnd(16))
            .join(''),
      ),
      '',
      env.textContent,
      details.textContent,
    ]
      .filter((line) => line !== null && line !== undefined)
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');
  }

  // Tapping the verdict folds the panel to one line.
  verdict.addEventListener('click', () => root.classList.toggle('lgm-collapsed'));
  verdict.title = 'Tap to fold';
  $<HTMLButtonElement>('.lgm-reset').addEventListener('click', () => {
    scroll = tally();
    frames = tally();
    total = { scroll: tally(), frames: tally() };
    staleKinds = { subPixel: 0, throttled: 0 };
    boosted = [0, 0];
    touch = { frames: 0, ms: 0, fresh: 0, moves: 0 };
    phases = { drag: pair(), momentum: pair() };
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
  /** The page's frames leave room for more on a 120 Hz screen. */
  const heldBack = (lens: LensCounts) => lens.positionInterval > 0 && lens.positionInterval < lens.interval * 0.75;
  /** Rates a second on the 120 Hz clock: positions drawn and scroll positions read. */
  const rates = (now: LensCounts, base?: LensCounts) => {
    const rate = (good: number, bad: number) =>
      good + bad > 0 ? Math.round(((good / (good + bad)) * 1000) / now.positionInterval) : NaN;
    return {
      drawn: rate(now.positions - (base?.positions ?? 0), now.positionGaps - (base?.positionGaps ?? 0)),
      read: rate(now.reads - (base?.reads ?? 0), now.readGaps - (base?.readGaps ?? 0)),
    };
  };
  const rateCell = (value: number) => `<td>${value >= 0 ? `${value}/s` : '–'}</td>`;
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
      if (heldBack(lens)) {
        const a = rates(lens, scrollBase.get(lens.lens)),
          b = rates(lens, resetBase.get(lens.lens));
        rows.push(
          `<tr class="lgm-sub"><td>positions drawn</td>${rateCell(a.drawn)}${rateCell(b.drawn)}</tr>`,
          `<tr class="lgm-sub"><td>scroll positions read</td>${rateCell(a.read)}${rateCell(b.read)}</tr>`,
        );
      }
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
    env.textContent = `${stats.backend} · ${Math.round(hz)} Hz page · ${stats.outputScale}× of ${devicePixelRatio}× · boost ${boost} · keepalive ${keepalive}`;

    const draws = stats.lenses.reduce((n, l) => n + l.draws, 0),
      moved = stats.lenses.reduce((n, l) => n + l.frames, 0);
    const lines = [
      `draw ${stats.drawMs.toFixed(2)} ms · ${moved ? (draws / moved).toFixed(1) : '–'} draws per moved frame`,
      `tiles ${stats.rasterizations} (${stats.rasterMs.toFixed(0)} ms) · scene reads ${stats.sceneReads} · starved ${stats.starved}`,
    ];
    if (stats.lenses.some(heldBack))
      lines.push(
        `page frames at ${Math.round(hz)} Hz: on iOS, Safari's 60 fps feature flag, Low Power Mode or Limit Frame Rate`,
        'positions drawn reach the screen only if it runs faster than the page; the meter can’t see that',
      );
    if (options.layout) {
      const vv = window.visualViewport;
      lines.push(
        `viewport ${innerWidth}×${innerHeight}${vv ? ` · visual ${Math.round(vv.width)}×${vv.height.toFixed(1)}` : ''}`,
        `surface resizes ${Math.max(0, resizes)} · insets top/bottom ${insets.join(' ') || '–'}`,
      );
    }
    lines.push(
      `stale reads since reset: ${staleKinds.subPixel} sub-pixel (rounding) · ${staleKinds.throttled} throttled · ${scroller ? 'scrollTop' : 'scrollY'} ${fractional ? 'fractional' : 'whole pixels only'}`,
    );
    lines.push(
      `finger down: reads fresh ${percent(share(phases.drag))} · new touchmove position on ${touch.frames ? percent(touch.fresh / touch.frames) : '–'} of frames · ${touch.ms ? Math.round(touch.moves / (touch.ms / 1000)) : 0} touchmoves/s`,
      `momentum: reads fresh ${percent(share(phases.momentum))}`,
      `estimates: touch ${stats.touchFrames} samples, ${stats.touchError.toFixed(1)} px from reads · momentum ${stats.momentumFrames} samples, ${stats.momentumError.toFixed(1)} px from reads`,
    );
    lines.push(
      `display boost active on ${boosted[1] ? percent(boosted[0] / boosted[1]) : '–'} of scrolling frames since reset`,
    );
    lines.push(...(options.extra?.() ?? []));
    details.textContent = lines.join('\n');

    const best = Math.min(
      ...stats.lenses.map((l) => {
        const s = share(glassShare(l, scrollBase.get(l.lens)));
        return s >= 0 ? s * hz : Infinity;
      }),
    );
    const drawn = Math.min(
      ...stats.lenses
        .filter(heldBack)
        .map((l) => rates(l, scrollBase.get(l.lens)).drawn)
        .filter((rate) => rate >= 0),
    );
    options.summary?.(
      Number.isFinite(best) && scrolled
        ? `Glass · ${Math.round(best)} fps${Number.isFinite(drawn) ? ` · ${drawn}/s drawn` : ''}`
        : 'Glass',
    );
  }
  render();
  const timer = setInterval(render, 250);
  return {
    element: root,
    dispose() {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      touchEvents.abort();
      observer?.disconnect();
      engine.measureFrames(false);
      root.remove();
    },
  };
}
