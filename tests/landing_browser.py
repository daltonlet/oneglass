"""Ambient decoration under a fixed bar: python tests/landing_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium] [--channel chrome] [--only still swap scroll glow layers].

playground/landing.html is what a landing page puts behind its header: a dot grid, breathing bars
with a sheen on a pseudo-element, a headline and logos left with `filter: blur(0px)` by their
entrance, and quotes drifting inside a mask. None of it may keep a bar repainting:
- slow transform animations become layers: beside a big headline, with a moving pseudo-element, and
  inside a mask; the bar then repaints no tiles while they run;
- a layer under the bar is drawn about 120 times a second, not at every read;
- a filter that does nothing costs nothing: a tile over the logos paints in the time it takes
  without it (WebKit has no canvas filter, so there each was read back and blurred by nothing);
- a dot grid is drawn as a pattern: a tile of it makes a few gradients, not thousands;
- a cell whose content comes and goes with a blur, as Motion swaps logos, is a layer while it does: the tiles
  are painted in part as it joins and leaves them, nothing is read back, and held at any moment the glass is
  the same as on a page that has no layers;
- where it can't be one (in a rounded clip), only its own part of the tiles is painted and uploaded, what's in
  the glass matches a full repaint while it runs, and the tiles are whole again after; and content added beside
  it shows at once;
- a wide glow with something moving beside it, and a phone floating with its shadows, are blurred once and not on
  every frame (WebKit: that took 690 ms a second), and are blurred again as something in them changes;
- a picture of 20 megapixels is never decoded on the page (that took 90 ms), and shows in the glass as a small
  copy of it does.
And the glass keeps up with scroll-driven animations (`animation-timeline`): sections revealed on the
way to the bar are in it, one that fades under it matches, and a reading bar repaints nothing.
A minute and a half in one browser, or half a minute with its parts side by side.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--channel')
parser.add_argument('--only', nargs='+', choices=['still', 'swap', 'scroll', 'glow', 'layers'], default=['still', 'swap', 'scroll', 'glow', 'layers'])
args = parser.parse_args()

SPY = """
window.__calls = { gradients: 0, reads: 0, large: 0 };
for (const C of [CanvasRenderingContext2D, window.OffscreenCanvasRenderingContext2D].filter(Boolean)) {
  for (const [name, key] of [['createRadialGradient', 'gradients'], ['getImageData', 'reads']]) {
    const plain = C.prototype[name];
    C.prototype[name] = function (...a) { window.__calls[key]++; return plain.apply(this, a); };
  }
  const draw = C.prototype.drawImage;
  C.prototype.drawImage = function (image, ...a) {
    if (image instanceof HTMLImageElement && image.naturalWidth * image.naturalHeight > 4e6) window.__calls.large++;
    return draw.call(this, image, ...a);
  };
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
# What's in a cell goes and comes with a blur and a slide, its opacity and filter as animations and the slide by its
# style from a script, as Motion does it.
MOTION = """window.__motion = (el, from, to, ms) => new Promise((done) => {
  const run = el.animate({ opacity: [from.o, to.o], filter: [`blur(${from.b}px)`, `blur(${to.b}px)`] }, { duration: ms, fill: 'both' });
  const start = performance.now(), step = () => { const t = Math.min(1, (performance.now() - start) / ms);
    el.style.transform = `translateY(${(from.y + (to.y - from.y) * t).toFixed(3)}px)`;
    if (t < 1) return requestAnimationFrame(step);
    run.cancel(); el.style.opacity = to.o; el.style.filter = `blur(${to.b}px)`; done(); };
  step(); });"""
LAYERS = """async () => {
  const { engine } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t)), cells = document.querySelectorAll('.logos div');
  scrollTo({ top: document.getElementById('logos').offsetTop + 20, behavior: 'instant' });
  for (const cell of cells) cell.innerHTML = `<span style="display:inline-block">${cell.textContent}</span>`;
  await sleep(1300);
  const plain = __glass(), a = engine.stats(), reads = __calls.reads;
  for (let n = 0; n < 4; n++) {
    const cell = cells[n + 1], old = cell.firstChild, name = old.textContent;
    await __motion(old, { o: 1, b: 0, y: 0 }, { o: 0, b: 6, y: -12 }, 240);
    old.remove();
    const next = document.createElement('span'); next.textContent = name;
    next.style.cssText = 'display:inline-block;opacity:0;filter:blur(8px);transform:translateY(14px)'; cell.append(next);
    await new Promise(requestAnimationFrame);
    await __motion(next, { o: 0, b: 8, y: 14 }, { o: 1, b: 0, y: 0 }, 400);
    next.style.transform = 'none';
  }
  const b = engine.stats(); await sleep(700);
  const out = { layers: b.promotions - a.promotions, tiles: b.rasterizations - a.rasterizations, whole: b.rasterizations - a.rasterizations - (b.tileParts - a.tileParts),
    MB: (b.uploadBytes - a.uploadBytes) / 1e6, reads: __calls.reads - reads, refusals: b.refusals, demotions: b.demotions };
  const full = __apart(plain, __glass()); out.after = full.max;
  return out;
}"""
# The same animation held at a few moments. Returns the glass's pixels as text, to compare between pages.
HELD = """async (seen) => {
  const { engine, scene } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t)), frame = () => new Promise(requestAnimationFrame);
  const cell = document.querySelectorAll('.logos div')[2];
  scrollTo({ top: document.getElementById('logos').offsetTop + 20, behavior: 'instant' });
  const out = [];
  for (const [content, keys] of [
    ['Cedar', { filter: ['blur(0px)', 'blur(8px)'], opacity: [1, 0.2] }],
    ['', { filter: ['blur(16px)', 'blur(0px)'], opacity: [0.4, 1], transform: ['translateY(14px) scale(0.8)', 'rotate(4deg)'] }]]) {
    cell.innerHTML = '<span style="display:inline-block">' + content + '</span>';
    if (!content) cell.firstChild.style.cssText += ';width:120px;height:60px;background:linear-gradient(90deg,#c2410c,#1d2f6f)';
    await sleep(700);
    const run = cell.firstChild.animate(keys, { duration: 700, iterations: Infinity, direction: 'alternate' });
    for (const time of [120, 350, 620]) {
      run.play(); await sleep(350); const { layers } = engine.stats(); run.pause(); run.currentTime = time;
      for (let i = 0; i < 6; i++) await frame();
      if (seen) { scene.invalidate(); await sleep(400); }
      const now = __glass();
      if (!seen) { let text = ''; for (let i = 0; i < now.length; i += 32768) text += String.fromCharCode(...now.subarray(i, i + 32768)); out.push({ layers, text: btoa(text) }); }
      else out.push(__apart(now, Uint8Array.from(atob(seen[out.length].text), (c) => c.charCodeAt(0))).max);
    }
    run.cancel();
  }
  return out;
}"""
# The quotes held still with the ends of their masks under the bar, one inside the other. The same returns.
MASKED = """async (seen) => {
  const { engine, scene } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t));
  const row = document.querySelector('.marquee'), section = row.parentElement, run = row.firstElementChild.getAnimations()[0];
  row.style.cssText = 'width:460px;margin:0 auto';
  row.style.setProperty('mask-image', 'linear-gradient(90deg, transparent, #000 45%, transparent)');
  section.style.setProperty('mask-image', 'linear-gradient(#000 20px, rgb(0 0 0 / 0.3) 90px)');
  row.querySelectorAll('p').forEach((p) => { p.style.background = '#1d2f6f'; });
  scrollTo({ top: section.offsetTop + 10, behavior: 'instant' });
  await sleep(900);
  const { layers } = engine.stats(); run.pause(); run.currentTime = 9000; await sleep(500);
  if (seen) { scene.invalidate(); await sleep(500); }
  const now = __glass();
  if (seen) return __apart(now, Uint8Array.from(atob(seen.text), (c) => c.charCodeAt(0)));
  let text = ''; for (let i = 0; i < now.length; i += 32768) text += String.fromCharCode(...now.subarray(i, i + 32768));
  row.style.setProperty('mask-image', 'none'); await sleep(700);
  return { layers, text: btoa(text), without: __apart(now, __glass()).max };
}"""
# Filtered elements in a rounded clip, where nothing is a layer: one passing beside a glow, one floating itself.
GLOW = """async () => {
  const { engine } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t)), frame = () => new Promise(requestAnimationFrame);
  const stage = document.querySelector('.stage'), phone = document.querySelector('.phone');
  scrollTo({ top: stage.getBoundingClientRect().top + scrollY + 60, behavior: 'instant' });
  await sleep(1200);
  const a = engine.stats(), reads = __calls.reads, t = performance.now(); await sleep(1500);
  const b = engine.stats(), s = (performance.now() - t) / 1000;
  const out = { tiles: (b.rasterizations - a.rasterizations) / s, reads: __calls.reads - reads, ms: (b.rasterMs - a.rasterMs) / s, layers: b.layers, apart: [], changed: [] };
  const steps = [
    ['at rest', () => {}],
    ['its text', () => { phone.firstChild.data = '9:42'; }],
    ['a class around it', () => { stage.classList.add('night'); }],
    ['an animation in it', () => { phone.innerHTML = '<i style="display:inline-block">10:00</i>'; const run = phone.firstChild.animate({ color: ['red', 'lime'] }, 3000); run.currentTime = 1200; return run; }],
    ['its filter', () => { phone.style.filter = 'blur(6px)'; }],
  ];
  let before;
  for (const [name, change] of steps) {
    const run = change(); await sleep(400); run?.pause();
    const held = document.getAnimations().filter((x) => x.effect.target.closest('.stage') && x !== run);
    for (const x of held) { x.pause(); x.currentTime = 1000; }
    await sleep(700);
    const seen = __glass(); if (before) out.changed.push(__apart(before, seen).max); before = seen;
    await __full(); out.apart.push([name, __apart(seen, __glass()).max]);
    for (const x of held) x.play(); run?.finish();
  }
  return out;
}"""
# A picture much larger than it's shown, against a copy of the size it's shown at.
PICTURE = """async () => {
  const sleep = (t) => new Promise((r) => setTimeout(r, t)), cell = document.querySelectorAll('.logos div')[3];
  const paint = async (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.scale(w / 100, h / 80);
    x.fillStyle = '#0f3d2e'; x.fillRect(0, 0, 100, 80); x.fillStyle = '#f59e0b'; x.beginPath(); x.arc(35, 40, 24, 0, 7); x.fill(); x.fillStyle = '#fff'; x.fillRect(60, 20, 30, 40);
    return URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/png'))); };
  scrollTo({ top: document.getElementById('logos').offsetTop + 20, behavior: 'instant' });
  const show = async (url) => { cell.innerHTML = '<img style="width:112px;height:90px" src="' + url + '">'; await cell.firstChild.decode(); await sleep(1500); return __glass(); };
  const small = await show(await paint(224, 180)), before = __calls.large, large = await show(await paint(5000, 4000));
  cell.innerHTML = ''; await sleep(500);
  return { decoded: __calls.large - before, ...__apart(small, large), empty: __apart(large, __glass()).max };
}"""
# A cell under the bar swaps with a blur where it can't be a layer, held at several moments; then it's let go.
SWAP = """async () => {
  const { engine } = window.__landing, sleep = (t) => new Promise((r) => setTimeout(r, t)), frame = () => new Promise(requestAnimationFrame);
  const cell = document.querySelectorAll('.logos div')[2];
  cell.className = 'swap'; cell.innerHTML = '<span>Cedar</span>'; cell.style.cssText = 'overflow: hidden; border-radius: 8px';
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
    page.add_init_script(MOTION)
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
            if 'still' in args.only:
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
                page.close()
            if 'swap' in args.only:
                page = visit(browser)
                swap = page.evaluate(SWAP)
                check(swap['parts'] > 20 and swap['MB'] < swap['tiles'] * swap['whole'] / 4, f"a cell swapping: {swap['parts']:.0f} of {swap['tiles']:.0f} tiles a second painted in part, {swap['MB']:.1f} MB/s, {swap['ms']:.0f} ms/s")
                # (Chrome's blur rounds a little differently in a canvas of another size.)
                check(all(d['max'] <= 6 for d in swap['apart']), f"  held part-way it matches a full repaint: at most {[d['max'] for d in swap['apart']]} levels apart")
                check(swap['after']['max'] <= 3 and swap['rest'] == 0, f"  after it the glass is as before ({swap['after']['max']}) and {swap['rest']} tiles are painted at rest")
                late = page.evaluate(NEWCOMER)
                check(max(late) <= 6, f'what a script adds and fades in beside it is in the glass within a few frames: {late} levels apart')
                page.close()
            if 'scroll' in args.only:
                page = visit(browser)
                if page.evaluate("CSS.supports('animation-timeline', 'view()')"):
                    for place, dy in (('reveal', 200), ('reveal', 640), ('leave', 150), ('leave', 300)):
                        got = page.evaluate(REACH, [place, dy])
                        check(got['max'] <= 3, f"scrolled to {place} + {dy}: {got['max']} levels from a full repaint, {got['tiles']} tiles on the way")
                    got = page.evaluate(REACH, ['quotes', 500])
                    check(got['tiles'] < 40, f"a reading bar repaints nothing: {got['tiles']} tiles over 1500 px")
                page.close()
            if 'glow' in args.only:
                page = visit(browser)
                glow = page.evaluate(GLOW)
                check(glow['tiles'] > 20 and glow['reads'] <= 2, f"a glow and a phone with shadows: {glow['reads']} pixel reads for {glow['tiles']:.0f} tiles a second, {glow['ms']:.0f} ms/s")
                check(all(max_ <= 6 for _, max_ in glow['apart']) and min(glow['changed']) > 20, f"  what changes in it is in the glass: {glow['apart']} levels from a full repaint, {glow['changed']} from before")
                page.close()
            if 'layers' in args.only:
                page = visit(browser)
                swaps = page.evaluate(LAYERS)
                check(swaps['layers'] >= 7 and swaps['tiles'] <= 50 and swaps['whole'] <= 14 and swaps['MB'] < 42, f"4 swaps with a blur: {swaps['layers']} layers, {swaps['tiles']} tiles painted, {swaps['whole']} of them whole, {swaps['MB']:.1f} MB {swaps['refusals']} {swaps['demotions']}")
                check(swaps['reads'] == 0 and swaps['after'] <= 3, f"  {swaps['reads']} pixel reads for them, and the glass is as before ({swaps['after']})")
                seen = page.evaluate(HELD, None)
                plain = visit(browser, '?promote=off')
                apart = plain.evaluate(HELD, seen)
                masked = page.evaluate(MASKED, None)
                same = plain.evaluate(MASKED, masked)
                check(masked['layers'] and same['max'] <= 6 and masked['without'] > 60, f"  so it has for a row inside two masks: {same['max']} levels apart ({masked['without']} without its own)")
                plain.close()
                check(all(s['layers'] for s in seen) and max(apart) <= 10, f'  held part-way, a page without layers has the same in its glass: {apart} levels apart')
                got = page.evaluate(PICTURE)
                check(got['decoded'] == 0 and got['max'] <= 12 and got['empty'] > 40, f"a picture of 20 megapixels: drawn {got['decoded']} times on the page, {got['max']} levels from a small copy ({got['empty']} without)")
                page.close()
        finally:
            browser.close()
        assert not failures, f'{name}:\n  ' + '\n  '.join(failures)
print('landing passed')
