"""Ambient decoration under a fixed bar: python tests/landing_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium] [--channel chrome].

playground/landing.html is what a landing page puts behind its header: a dot grid, breathing bars
with a sheen on a pseudo-element, a headline and logos left with `filter: blur(0px)` by their
entrance, and quotes drifting inside a mask. None of it may keep a bar repainting:
- slow transform animations become layers: beside a big headline, with a moving pseudo-element, and
  inside a mask; the bar then repaints no tiles while they run;
- a layer under the bar is drawn about 120 times a second, not at every read;
- a filter that does nothing costs nothing: a tile over the logos paints in the time it takes
  without it (WebKit has no canvas filter, so there each was read back and blurred by nothing);
- a dot grid is drawn as a pattern: a tile of it makes a few gradients, not thousands;
- a cell that keeps changing repaints only itself (and one added beside it shows at once): a small part of the bar's tiles is uploaded, what's
  in the glass matches a full repaint while it runs, and the tiles are whole again after.
And the glass keeps up with scroll-driven animations (`animation-timeline`): sections revealed on the
way to the bar are in it, one that fades under it matches, and a reading bar repaints nothing.
35 seconds in one browser.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--channel')
args = parser.parse_args()

SPY = """
window.__calls = { gradients: 0, reads: 0 };
for (const C of [CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].filter(Boolean)) {
  for (const [name, key] of [['createRadialGradient', 'gradients'], ['getImageData', 'reads']]) {
    const plain = C.prototype[name];
    C.prototype[name] = function (...a) { window.__calls[key]++; return plain.apply(this, a); };
  }
}
"""
WORK = """async ([id, dy, ms, touch]) => {
  const { engine } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t));
  scrollTo({ top: document.getElementById(id).offsetTop + dy, behavior: 'instant' });
  await sleep(900);
  const a = engine.stats(), calls = { ...window.__calls }, tick = document.querySelector('.tick'), start = performance.now();
  // Something small changes under the bar, so its tiles are painted again.
  for (let i = 0; touch && performance.now() - start < ms; i++) { tick.textContent = i; await sleep(50); }
  await sleep(Math.max(0, ms - (performance.now() - start)));
  const b = engine.stats(), s = (performance.now() - start) / 1000, tiles = b.rasterizations - a.rasterizations;
  return {
    tiles: tiles / s, presented: (b.presented - a.presented) / s, layers: b.layers, refusals: b.refusals, demotions: b.demotions,
    perTile: (b.rasterMs - a.rasterMs) / Math.max(1, tiles),
    gradients: (window.__calls.gradients - calls.gradients), reads: (window.__calls.reads - calls.reads), painted: tiles,
  };
}"""

# The bar's glass, as pixels, and how far two pictures of it are apart.
GLASS = """window.__glass = () => { const v = document.querySelector('.pill canvas'), t = document.createElement('canvas');
  t.width = v.width; t.height = v.height; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0);
  return x.getImageData(0, 0, t.width, t.height).data; };
window.__apart = (a, b) => { let max = 0, sum = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); sum += d; if (d > max) max = d; }
  return { max, mean: sum / a.length }; };
window.__full = async () => { __landing.scene.invalidate(); await new Promise((r) => setTimeout(r, 1200)); };"""
# A cell under the bar swaps with a blur, held at several moments; then it's let go.
SWAP = """async () => {
  const { engine } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t)), frame = () => new Promise(requestAnimationFrame);
  const cell = document.querySelectorAll('.logos div')[2];
  cell.className = 'swap'; cell.innerHTML = '<span>Cedar</span>';
  scrollTo({ top: document.getElementById('logos').offsetTop + 20, behavior: 'instant' });
  await sleep(1500);
  const plain = __glass();
  const span = cell.firstChild, run = span.animate({ filter: ['blur(0px)', 'blur(8px)'], opacity: [1, 0.2] }, { duration: 700, iterations: Infinity, direction: 'alternate' });
  // As Motion moves it: by its style, from a script.
  let on = true, at = 0; const step = () => { if (!on) return; at++; span.style.transform = `translateY(${(Math.sin(at / 9) * 12).toFixed(2)}px)`; requestAnimationFrame(step); }; step();
  await sleep(500);
  const a = engine.stats(), t = performance.now();
  await sleep(1500);
  const b = engine.stats(), s = (performance.now() - t) / 1000;
  const out = { tiles: (b.rasterizations - a.rasterizations) / s, parts: (b.tileParts - a.tileParts) / s, ms: (b.rasterMs - a.rasterMs) / s,
    MB: (b.uploadBytes - a.uploadBytes) / s / 1e6, whole: b.ringScale ** 2 * 128 * document.querySelector('.pill').offsetWidth * 4 / 1e6, apart: [] };
  // Held still, before the tiles are painted whole: what parts left against a full repaint.
  for (const time of [350, 200, 690]) {
    on = true; run.play(); step(); await sleep(400);
    on = false; run.pause(); run.currentTime = time;
    for (let i = 0; i < 8; i++) await frame();
    const parts = __glass(); await __full(); out.apart.push(__apart(parts, __glass()));
  }
  run.cancel(); span.style.transform = ''; await sleep(900);
  out.after = __apart(plain, __glass());
  const c = engine.stats(); await sleep(700); out.rest = engine.stats().rasterizations - c.rasterizations;
  return out;
}"""
# While that cell keeps swapping, others are replaced, and fade in from a script a frame later (as Motion does).
# Held a moment after, the glass has to show them: `animate()` fires no event.
NEWCOMER = """async () => {
  const sleep = (t) => new Promise((r) => setTimeout(r, t)), frame = () => new Promise(requestAnimationFrame), cells = document.querySelectorAll('.logos div');
  scrollTo({ top: document.getElementById('logos').offsetTop + 20, behavior: 'instant' });
  const busy = cells[2].firstChild.animate({ filter: ['blur(1px)', 'blur(8px)'], opacity: [1, 0.2] }, { duration: 1500, iterations: Infinity, direction: 'alternate' });
  await sleep(900); const out = [];
  for (let n = 0; n < 6; n++) {
    const cell = cells[n % 2]; cell.innerHTML = '<span style="display:inline-block;opacity:0">Newer' + n + '</span>';
    await frame();
    const run = cell.firstChild.animate({ opacity: [0, 1] }, { duration: 700, fill: 'forwards' });
    await sleep(120 + n * 9); run.pause(); busy.pause();
    for (let i = 0; i < 6; i++) await frame();
    const seen = __glass(); await __full(); out.push(__apart(seen, __glass()).max); busy.play(); run.cancel(); cell.firstChild.style.opacity = 1; await sleep(500);
  }
  busy.cancel(); return out;
}"""
# Scrolls to a place as a reader would, and compares the glass there with a full repaint.
REACH = """async ([id, dy]) => {
  const { engine } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t));
  const to = document.getElementById(id).getBoundingClientRect().top + scrollY + dy;
  let y = Math.max(0, to - 1500); scrollTo({ top: y, behavior: 'instant' }); await sleep(900);
  const a = engine.stats();
  while (y < to) { y = Math.min(to, y + 20); scrollTo({ top: y, behavior: 'instant' }); await new Promise(requestAnimationFrame); }
  const b = engine.stats(); await sleep(700);
  const seen = __glass(); await __full(); const full = __glass();
  return { ...__apart(seen, full), tiles: b.rasterizations - a.rasterizations };
}"""


def visit(browser, query=''):
    page = browser.new_page(viewport={'width': 1280, 'height': 820}, device_scale_factor=2)
    page.add_init_script(SPY)
    page.add_init_script(GLASS)
    page.goto(f"{args.url.rstrip('/')}/playground/landing.html{query}")
    page.wait_for_function("document.querySelector('.pill').dataset.glass === 'live'", timeout=15000)
    page.wait_for_timeout(700)
    return page


with sync_playwright() as playwright:
    for name in args.browsers:
        options = {'channel': args.channel} if args.channel and name == 'chromium' else {}
        browser = getattr(playwright, name).launch(**options)
        failures = []

        def check(ok, what):
            print(f"{name:8s} {'ok  ' if ok else 'FAIL'} {what}", flush=True)
            if not ok:
                failures.append(what)

        try:
            page = visit(browser)
            first = page.evaluate('window.__calls.gradients')
            check(first < 2000, f'the dot grid took {first} gradients to paint')
            hero = page.evaluate(WORK, ['hero', 0, 1500, False])
            check(hero['layers'] >= 3 and hero['tiles'] < 2, f"breathing bars: {hero['layers']} layers, {hero['tiles']:.1f} tiles a second {hero['refusals']} {hero['demotions']}")
            check(40 < hero['presented'] < 150, f"a bar under the glass is drawn {hero['presented']:.0f} times a second")
            quotes = page.evaluate(WORK, ['quotes', 0, 1500, False])
            check(quotes['tiles'] < 2 and quotes['presented'] > 40, f"quotes in a mask: {quotes['tiles']:.1f} tiles and {quotes['presented']:.0f} draws a second {quotes['refusals']}")
            logos = page.evaluate(WORK, ['logos', 0, 1500, True])
            check(logos['painted'] > 5 and logos['reads'] == 0, f"logos with blur(0px): {logos['reads']} pixel reads for {logos['painted']} tiles, {logos['perTile']:.2f} ms each")
            swap = page.evaluate(SWAP)
            check(swap['parts'] > 20 and swap['MB'] < swap['tiles'] * swap['whole'] / 4, f"a cell swapping: {swap['parts']:.0f} of {swap['tiles']:.0f} tiles a second painted in part, {swap['MB']:.1f} MB/s, {swap['ms']:.0f} ms/s")
            # (Chrome's blur rounds a little differently in a canvas of another size.)
            check(all(d['max'] <= 6 for d in swap['apart']), f"  held part-way it matches a full repaint: at most {[d['max'] for d in swap['apart']]} levels apart")
            check(swap['after']['max'] <= 3 and swap['rest'] == 0, f"  after it the glass is as before ({swap['after']['max']}) and {swap['rest']} tiles are painted at rest")
            late = page.evaluate(NEWCOMER)
            check(max(late) <= 6, f'what a script adds and fades in beside it is in the glass within a few frames: {late} levels apart')
            if page.evaluate("CSS.supports('animation-timeline', 'view()')"):
                for place, dy in (('reveal', 200), ('reveal', 640), ('leave', 150), ('leave', 300)):
                    got = page.evaluate(REACH, [place, dy])
                    check(got['max'] <= 3, f"scrolled to {place} + {dy}: {got['max']} levels from a full repaint, {got['tiles']} tiles on the way")
                got = page.evaluate(REACH, ['quotes', 500])
                check(got['tiles'] < 40, f"a reading bar repaints nothing: {got['tiles']} tiles over 1500 px")
            page.close()
        finally:
            browser.close()
        assert not failures, f'{name}:\n  ' + '\n  '.join(failures)
print('landing passed')
