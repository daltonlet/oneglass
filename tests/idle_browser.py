"""Glass that has nothing to do costs nothing: python tests/idle_browser.py --url http://127.0.0.1:4183 [--react http://127.0.0.1:4174] [--browsers webkit chromium].

From the showcase on an iPhone, where eight-spoke spinners made every lens on the page work:

- a spinner inside something transparent changes nothing: no damage, no reads, no repaints;
- a visible spinner is one change a frame, not one a spoke, and glass beside it neither reads the
  page nor repaints; glass over it follows it, and matches a full repaint once it's paused;
- fixed glass over a scroll panel runs only near the screen: away from it the lens is pending, with
  no canvas; it returns with the material it was given meanwhile, and disposes cleanly either way.

With --react, the same on the showcase, at rest at every stop down the page (the iPhone's layout):
where nothing on screen moves, no lens reads, repaints or draws; where something does, it's about
one change a frame; and only the two page bars run as fixed glass at the top.

Run it after any change to `followAnimations`, damage, `flowingList`, `nearScreen` or the controls'
CSS. The rules it holds are in docs/performance.md.
"""
import argparse
from playwright.sync_api import sync_playwright

SETUP = """async () => {
  const { createGlassEngine } = await import('/packages/oneglass/src/index.ts');
  const spokes = Array.from({ length: 8 }, (_, i) => `<i style="rotate:${i * 45}deg;animation-delay:${i * 100 - 800}ms"></i>`).join('');
  document.body.innerHTML = `<style>
    body { margin: 0; background: #fff } .row { height: 30px; font: 600 15px/30px sans-serif }
    .page { position: relative; height: 5000px } .lens { position: absolute; border-radius: 20px }
    .spin { position: absolute; width: 24px; height: 24px } .spin.off i { animation-play-state: paused }
    .spin i { position: absolute; left: 11px; top: 0; width: 3px; height: 7px; border-radius: 2px; background: #000; transform-origin: 1.5px 12px; animation: fade .8s linear infinite }
    @keyframes fade { from { opacity: 1 } to { opacity: .15 } }
    .frame { position: absolute; top: 3000px; left: 20px; width: 400px; height: 300px } .panel { height: 300px; overflow: auto }
  </style><div class="page"><div id="rows"></div>
    <div style="opacity:0"><div class="spin off" id="hidden" style="left:300px;top:60px">${spokes}</div></div>
    <div class="spin off" id="seen" style="left:300px;top:260px">${spokes}</div>
    <div class="lens" id="beside" style="left:390px;top:250px;width:120px;height:44px"></div>
    <div class="lens" id="far" style="left:40px;top:480px;width:200px;height:60px"></div>
    <div class="frame"><div class="panel" id="panel"></div><div class="lens" id="bar" style="left:16px;top:16px;width:300px;height:48px"></div></div></div>`;
  const rows = (n) => Array.from({ length: n }, (_, i) => `<div class="row" style="background:hsl(${i * 47} 80% 75%)">Row ${i}, with some words in it</div>`).join('');
  document.getElementById('rows').innerHTML = rows(40);
  document.getElementById('panel').innerHTML = rows(60);
  const engine = (window.engine = createGlassEngine());
  const material = (window.material = { preset: 'regular', scheme: 'auto', blur: 2, tint: 0.1 });
  window.scene = engine.createScene({ root: document.body });
  for (const id of ['beside', 'far']) scene.attachLens(document.getElementById(id), material);
  window.panelScene = engine.createScene({ root: document.getElementById('panel') });
  window.bar = panelScene.attachLens(document.getElementById('bar'), material, { fixed: true });
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.pixels = (id) => {
    const from = document.querySelector('#' + id + ' [data-glass-canvas]'), c = document.createElement('canvas');
    c.width = from.width; c.height = from.height; const x = c.getContext('2d'); x.drawImage(from, 0, 0);
    return x.getImageData(0, 0, c.width, c.height).data;
  };
  window.apart = (p, q) => { if (p.length !== q.length) return 999; let worst = 0; for (let i = 0; i < p.length; i++) worst = Math.max(worst, Math.abs(p[i] - q[i])); return worst; };
  // What a second of a spinner turning costs.
  window.cost = async (id) => {
    document.getElementById(id).classList.remove('off');
    await wait(700);
    const a = engine.stats(); let frames = 0, on = true;
    const tick = () => { frames++; if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    await wait(1000); on = false; const z = engine.stats();
    const cost = { frames }; for (const k of ['damages', 'sceneReads', 'rasterizations', 'flowingPresented']) cost[k] = z[k] - a[k];
    document.getElementById(id).classList.add('off'); await wait(400);
    return cost;
  };
  window.state = () => { const e = document.getElementById('bar'); return { glass: e.dataset.glass ?? null, canvas: !!e.querySelector('canvas'), lens: e.hasAttribute('data-glass-lens') }; };
}"""

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--react', help='also check the showcase on this site')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()
# One stop on the showcase: let it settle, then count for 700 ms.
STOP = """async (y) => {
  scrollTo(0, y); await new Promise((r) => setTimeout(r, 900));
  const engine = [...__oneglass.engines][0], a = engine.stats(); let frames = 0, on = true;
  const seen = (e) => { const r = e.getBoundingClientRect(); return r.bottom > -40 && r.top < innerHeight + 40; };
  // What may keep glass busy: live sources, and running animations that aren't tied to the scroll.
  const moving = [...document.querySelectorAll('canvas:not([data-glass-canvas]), video')].filter((e) => !e.closest('[data-glass-canvas]') && seen(e)).length
    + document.getAnimations().filter((n) => n.playState === 'running' && n.timeline === document.timeline && n.effect?.target && seen(n.effect.target)).length;
  requestAnimationFrame(function f() { frames++; if (on) requestAnimationFrame(f); });
  await new Promise((r) => setTimeout(r, 700)); on = false;
  const z = engine.stats(), cost = { y: Math.round(scrollY), moving, frames, fixed: z.attached.filter((l) => l.kind === 'fixed' && l.startup.ready).length };
  for (const k of ['damages', 'sceneReads', 'rasterizations', 'flowingPresented']) cost[k] = z[k] - a[k];
  return cost;
}"""


def showcase(browser, name):
    page = browser.new_page(viewport={'width': 440, 'height': 796}, device_scale_factor=3)
    page.goto(args.react.rstrip('/') + '/showcase')
    page.wait_for_function("document.querySelector('.sc-nav[data-glass=live]')")
    page.wait_for_timeout(1500)
    bottom = page.evaluate('document.documentElement.scrollHeight - innerHeight')
    stops = [page.evaluate(STOP, y) for y in range(0, bottom, 700)]
    failures = []
    if stops[0]['fixed'] != 2:
        failures.append(f"{stops[0]['fixed']} fixed lenses run at the top of the page, not just its two bars")
    for stop in stops:
        if stop['damages'] > stop['frames'] * 1.5:
            failures.append(f'more than one change a frame: {stop}')
        if not stop['moving'] and (stop['sceneReads'] or stop['rasterizations'] or stop['flowingPresented']):
            failures.append(f'glass worked where nothing moves: {stop}')
    assert not failures, f'{name} showcase:\n  ' + '\n  '.join(failures)
    still = [s for s in stops if not s['moving']]
    assert len(still) > len(stops) / 3, f'only {len(still)} of {len(stops)} stops are still: this checks little'
    print(f'{name} showcase passed: {len(still)} still stops cost nothing, {len(stops) - len(still)} with something moving stay within a change a frame')
    page.close()


with sync_playwright() as p:
    for name in args.browsers:
        browser = getattr(p, name).launch()
        try:
            page = browser.new_page(viewport={'width': 700, 'height': 720}, device_scale_factor=2)
            page.goto(args.url.rstrip('/') + '/playground/frost.html')
            page.evaluate(SETUP)
            page.wait_for_function("['beside', 'far'].every(id => document.getElementById(id).dataset.glass === 'live')")
            page.wait_for_timeout(1200)
            failures = []

            hidden = page.evaluate("cost('hidden')")
            if any(hidden[k] for k in ('damages', 'sceneReads', 'rasterizations', 'flowingPresented')):
                failures.append(f'a hidden spinner cost {hidden}')
            seen = page.evaluate("cost('seen')")
            if not 0 < seen['damages'] <= seen['frames'] * 1.5:
                failures.append(f'a spinner should be about one change a frame: {seen}')
            if seen['sceneReads'] or seen['rasterizations'] or seen['flowingPresented']:
                failures.append(f'glass away from a spinner worked for it: {seen}')

            # Glass over it still follows it, and is right once it stops.
            over = page.evaluate("""async () => {
              const el = document.createElement('div'); el.className = 'lens'; el.id = 'over';
              el.style.cssText = 'left:270px;top:240px;width:84px;height:64px'; document.querySelector('.page').append(el);
              scene.attachLens(el, material);
              while (el.dataset.glass !== 'live') await wait(50);
              const spin = document.getElementById('seen'); spin.classList.remove('off'); await wait(300);
              const one = pixels('over'); await wait(350); const two = pixels('over');
              spin.classList.add('off'); await wait(700); const rest = pixels('over');
              scene.invalidate(); await wait(900);
              return { moved: apart(one, two), rest: apart(rest, pixels('over')) };
            }""")
            if over['moved'] < 8:
                failures.append(f'glass over a spinner did not follow it: {over}')
            if over['rest'] > 1:
                failures.append(f'glass over a spinner differs from a full repaint once it stops: {over}')

            # Fixed glass over a panel, below the screen, then on it, then away again.
            start = page.evaluate('state()')
            if start != {'glass': 'pending', 'canvas': False, 'lens': True}:
                failures.append(f'fixed glass far from the screen is running: {start}')
            page.evaluate("bar.update({ tint: 0.9, tintColor: '#ff0000' })")
            page.evaluate("scrollTo(0, 2800)")
            page.wait_for_function("state().glass === 'live'", timeout=5000)
            page.wait_for_timeout(500)
            shot = page.locator('#bar').screenshot()
            red = page.evaluate("""async (b64) => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
              const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
              return [...x.getImageData(i.width / 2, i.height / 2, 1, 1).data]; }""", __import__('base64').b64encode(shot).decode())
            if not (red[0] > 200 and red[1] < 80):
                failures.append(f'the material given while it was away was lost: {red}')
            page.evaluate("scrollTo(0, 0)")
            page.wait_for_timeout(1500)
            if not page.evaluate('state()')['canvas']:
                failures.append('fixed glass stopped at once instead of waiting for the scroll to settle')
            page.wait_for_timeout(2500)
            away = page.evaluate('state()')
            if away != start:
                failures.append(f'fixed glass kept running far from the screen: {away}')
            gone = page.evaluate("(bar.dispose(), state())")
            if gone != {'glass': None, 'canvas': False, 'lens': False}:
                failures.append(f'disposing it left {gone}')
            assert not failures, name + ':\n  ' + '\n  '.join(failures)
            print(f'{name} idle passed: hidden spinner {hidden}, visible {seen}, glass over it {over}; fixed glass stops and returns')
            if args.react:
                showcase(browser, name)
        finally:
            browser.close()
