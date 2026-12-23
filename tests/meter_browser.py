"""The frame meter against known rates.

First the counter alone, fed made-up streams of draws on a stubbed clock, where the right answer is
exact. Then the fixed lenses of the tab bar demo, given scroll positions at known rates while the page's own
frames run at about 60 Hz (faster ones are thinned), as iOS Safari holds them by default.
"""

import argparse

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:4173")
parser.add_argument("--browsers", nargs="+", default=["webkit", "chromium"])
args = parser.parse_args()

SYNTHETIC = """async () => {
  const { frameMeter } = await import('/packages/oneglass/src/frame-meter.ts');
  const real = performance.now;
  // draws: [ms, offset]; the page's animation frames come every `interval` ms.
  const run = async (interval, draws) => {
    let report;
    const meter = frameMeter((r) => (report = r));
    meter.measure(true);
    for (const [at, offset] of draws) {
      performance.now = () => at;
      const phase = performance.timeOrigin + Math.floor(at / interval) * interval;
      meter.drew({ phase, interval }, offset, 2);
    }
    performance.now = real;
    await new Promise((r) => setTimeout(r, 300));
    const { frames, gaps, positions, positionGaps, positionInterval } = report;
    const rate = (positions / (positions + positionGaps)) * 1000 / positionInterval;
    return { frames, gaps, positions, positionGaps, rate };
  };
  const half = 1000 / 120, page = 1000 / 60;
  const every = (step, n, offset = (i) => i * 10) =>
    Array.from({ length: n }, (_, i) => [1000 * page + i * step + 1, offset(i)]);
  return {
    // A new position every 120 Hz refresh under 60 Hz page frames.
    full: await run(page, every(half, 240)),
    // One new position a page frame, drawn twice: the second draw shows nothing new.
    doubled: await run(page, every(half, 240, (i) => (i >> 1) * 10)),
    // Two of three refreshes.
    twoThirds: await run(page, every(half, 240).filter((_, i) => i % 3)),
    // Several draws inside one refresh can't all be seen.
    burst: await run(page, every(half / 4, 960)),
    // WebKit's whole-millisecond times, a little early or late: still every refresh.
    jittered: await run(page, Array.from({ length: 240 }, (_, i) => [
      Math.floor(1000 * page + (i >> 1) * page + (i % 2 ? 15.7 : 7.3) + [0, -1, 1, 0, 1.5, -1][i % 6]), i * 10])),
    // Page frames at 120 Hz: both counts agree.
    fast: await run(half, every(half, 240)),
  };
}"""

CAP = """(() => {
  // Page frames at no more than about 60 Hz, whatever the display.
  const raf = window.requestAnimationFrame.bind(window);
  let last = 0, queue = [], pending = false;
  const pump = (now) => {
    if (now - last < 12) return void raf(pump);
    last = now;
    pending = false;
    const run = queue;
    queue = [];
    for (const [, fn] of run) fn(now);
  };
  let id = 0;
  window.requestAnimationFrame = (fn) => {
    queue.push([++id, fn]);
    if (!pending) ((pending = true), raf(pump));
    return id;
  };
  window.cancelAnimationFrame = (which) => (queue = queue.filter(([i]) => i !== which));
})()"""

# For `ms`, `scrollY` is a function of the clock with `rate` new positions a second, so no timer of
# the test's own blurs the rate. Returns what the meter made of it.
SCROLL = """async ([rate, ms]) => {
  const { engine } = await import('/playground/tabbar.ts');
  const pick = () => engine.stats().lenses.map((l) => ({ ...l }));
  const before = pick();
  const own = Object.getOwnPropertyDescriptor(window, 'scrollY');
  const start = performance.now();
  Object.defineProperty(window, 'scrollY', {
    configurable: true,
    get: () => 200 + Math.floor(((performance.now() - start) * rate) / 1000) * 6,
  });
  const awake = setInterval(() => window.dispatchEvent(new Event('wheel')), 50);
  await new Promise((r) => setTimeout(r, ms));
  clearInterval(awake);
  const text = document.querySelector('.lgm').innerText;
  const after = pick();
  Object.defineProperty(window, 'scrollY', own);
  const share = (good, bad, interval) => ((good / (good + bad)) * 1000) / interval;
  return {
    text,
    lenses: after.map((l, i) => {
      const b = before[i] ?? { frames: 0, gaps: 0, positions: 0, positionGaps: 0, reads: 0, readGaps: 0 };
      return {
        lens: l.lens,
        page: 1000 / l.interval,
        frames: share(l.frames - b.frames, l.gaps - b.gaps, l.interval),
        drawn: share(l.positions - b.positions, l.positionGaps - b.positionGaps, l.positionInterval),
        read: share(l.reads - b.reads, l.readGaps - b.readGaps, l.positionInterval),
      };
    }),
  };
}"""


def near(value, want, slack):
    return abs(value - want) <= slack


with sync_playwright() as p:
    for name in args.browsers:
        browser = getattr(p, name).launch()
        page = browser.new_page(viewport={"width": 440, "height": 796})
        page.add_init_script(CAP)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"{args.url}/playground/tabbar.html?debug")
        page.wait_for_selector('[data-glass="live"]', timeout=15000)

        r = page.evaluate(SYNTHETIC)
        for key, value in r.items():
            print(name, key, {k: round(v, 1) for k, v in value.items()})
        assert near(r["full"]["rate"], 120, 1) and near(r["full"]["frames"], 120, 1)
        assert near(r["doubled"]["rate"], 60, 1) and r["doubled"]["gaps"] == 0
        assert near(r["twoThirds"]["rate"], 80, 1)
        assert near(r["burst"]["rate"], 120, 1) and near(r["burst"]["positions"], 240, 2)
        assert near(r["jittered"]["rate"], 120, 1)
        assert r["fast"]["frames"] == r["fast"]["positions"] == 240

        page.wait_for_timeout(500)
        # Desktop Safari ignored the replaced `scrollY` in the first run after a load (real scrolls are
        # followed at once), so the first run doesn't count.
        page.evaluate(SCROLL, [60, 400])
        for want in (60, 90, 120):
            got = page.evaluate(SCROLL, [want, 2500])
            print(name, f"{want} positions a second:", [
                {k: v if k == "lens" else round(v) for k, v in lens.items()} for lens in got["lenses"]
            ])
            assert got["lenses"], "no lens was measured"
            for lens in got["lenses"]:
                assert near(lens["page"], 60, 6), lens
                assert near(lens["drawn"], want, want * 0.08), (want, lens)
                assert near(lens["read"], want, want * 0.08), (want, lens)
                assert lens["frames"] <= 66, lens
            assert "positions drawn" in got["text"], got["text"]
        assert not errors, errors
        browser.close()
print("ok")
