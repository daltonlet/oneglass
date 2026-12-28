"""Videos, canvases and fixed backgrounds that nobody registered or marked:

    python tests/media_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium] [--channel chrome] [--only live rest hand fixed]

playground/media.html has flat glass (it shows the page as the engine rebuilt it) in a fixed bar and in flowing cards, over a
playing video, a canvas drawn on every frame, one drawn once, a WebGL one that keeps nothing between frames, and a video
from another origin. With ?fixed, over a background that stays while the page scrolls. Each is compared with the
browser's own drawing. 0.6.1 shows none of them.
"""
import argparse
import io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--channel')
parser.add_argument('--only', nargs='+', default=['live', 'rest', 'hand', 'fixed'])
args = parser.parse_args()
failures = []


def check(name, ok, detail=''):
    print(f'  {"ok  " if ok else "FAIL"} {name}{": " + detail if detail else ""}', flush=True)
    if not ok:
        failures.append(name)


def off(page, selector):
    """How far apart the glass and the page under it are, in levels of 255. (Its edge is left out: smoothed twice.)"""
    box = page.locator(selector).bounding_box()
    clip = {'x': box['x'] + 30, 'y': box['y'] + 6, 'width': box['width'] - 60, 'height': box['height'] - 12}
    top = max(0, clip['y'])
    clip['height'] -= top - clip['y']
    clip['y'] = top
    shots = []
    for hidden in (False, True):
        page.evaluate(f"document.querySelector('{selector}').classList.toggle('hide-glass', {str(hidden).lower()})")
        page.wait_for_timeout(120)
        shots.append(Image.open(io.BytesIO(page.screenshot(clip=clip))).convert('RGB'))
    page.evaluate(f"document.querySelector('{selector}').classList.remove('hide-glass')")
    diff = ImageChops.difference(*shots).convert('L').tobytes()
    return sum(diff) / len(diff)


def go(page, target, wait=900):
    top = f"document.getElementById('{target}').offsetTop" if isinstance(target, str) else target
    page.evaluate(f"scrollTo({{ top: {top}, behavior: 'instant' }})")
    page.wait_for_timeout(wait)


def alike(page, name, selector, most=3.0):
    apart = off(page, selector)
    check(f'{name}, {"bar" if selector == ".bar" else "card"}', apart <= most, f'{apart:.2f} levels apart')


STATS = "(() => { const s = __media.engine.stats(); return { tiles: s.rasterizations, drawn: s.flowingPresented, chunks: s.layerChunks, full: { ...s.invalidations } }; })()"
MIDDLE = """((q) => { const c = document.querySelector(q), t = new OffscreenCanvas(c.width, c.height).getContext('2d');
  t.drawImage(c, 0, 0); return [...t.getImageData(c.width / 2, c.height / 2, 1, 1).data]; })"""


def live(page):
    go(page, 'video', 2500)
    before = page.evaluate("(() => { const s = __media.engine.stats(); return [s.sceneReads, s.textMeasurements, s.rasterizations]; })()")
    page.wait_for_timeout(1500)
    after = page.evaluate("(() => { const s = __media.engine.stats(); return [s.sceneReads, s.textMeasurements, s.rasterizations]; })()")
    check('a playing video has only its own frames painted', after[2] - before[2] > 10 and after[:2] == before[:2], f'{before} {after}')
    for name in ('video', 'gl'):
        go(page, name, 1500)
        seen = []
        for _ in range(3):
            seen.append([page.evaluate(f"{MIDDLE}('{q} canvas')") for q in ('.bar', f'#{name} .card')])
            page.wait_for_timeout(700)
        check(f'{name}: glass follows it', all(seen[i][k] != seen[i + 1][k] for i in (0, 1) for k in (0, 1)) or name == 'video' and seen[0] != seen[2], str(seen))
    page.evaluate("(document.querySelector('#video video').pause(), __media.state.running = false)")
    for name in ('video', 'paint', 'still', 'gl'):
        go(page, name, 2500)
        if name == 'gl':
            # (It was drawn before the glass came: it has to be drawn again to be seen.)
            page.evaluate('__media.state.running = true')
            page.wait_for_timeout(2500)
            page.evaluate('__media.state.running = false')
            page.wait_for_timeout(1500)
        # What moved last may be a frame old where the canvas keeps nothing. (And Chrome shows a video in colors
        # up to 9 levels from those it gives a canvas.)
        most = 9 if name in ('gl', 'video') else 3
        alike(page, name, '.bar', most)
        alike(page, name, f'#{name} .card', most)
    go(page, 'away')
    check("a video that can't be read is left out", page.evaluate(f"{MIDDLE}('.bar canvas')")[:3] == [244, 241, 234])
    go(page, 'still')
    alike(page, 'and the glass goes on', '.bar')


def rest(page):
    go(page, 'still', 2500)
    before = page.evaluate(STATS)
    page.wait_for_timeout(3000)
    after = page.evaluate(STATS)
    check('a canvas that stays the same costs no drawing', before['tiles'] == after['tiles'] and before['drawn'] == after['drawn'], f'{before} {after}')
    page.evaluate("{ const c = document.querySelector('#still canvas').getContext('2d'); c.fillStyle = '#c2255c'; c.fillRect(0, 0, 1200, 640); }")
    page.wait_for_timeout(3000)
    alike(page, 'drawn once more after a while', '.bar')
    alike(page, 'drawn once more after a while', '#still .card')


def hand(page):
    go(page, 'still', 1200)
    said = page.evaluate("""(() => { const { scene } = __media, canvas = document.querySelector('#still canvas');
      const source = scene.registerSource(canvas); let twice = false;
      try { scene.registerSource(canvas); } catch { twice = true; }
      const c = canvas.getContext('2d'); c.fillStyle = '#2b8a3e'; c.fillRect(0, 0, 1200, 640); source.invalidate();
      window.__source = source; return twice; })()""")
    check('one found can still be registered, once', said is True)
    page.wait_for_timeout(700)
    alike(page, 'registered by hand', '#still .card')
    page.evaluate("(__source.dispose(), 0)")
    page.wait_for_timeout(1500)
    alike(page, 'no longer registered, found again', '#still .card')


def fixed(page):
    for y in (0, 260, 720, 1300, 1560):
        go(page, y)
        alike(page, f'a page over a fixed background, at {y}', '.bar')
    go(page, 0)
    alike(page, 'a fixed background', '#clear0 .card')
    before = page.evaluate(STATS)
    page.wait_for_timeout(1500)
    after = page.evaluate(STATS)
    check('at rest it costs nothing', before == after, f'{before} {after}')
    page.evaluate("""(() => { window.__drift = document.querySelector('.behind i').animate(
      [{ transform: 'none' }, { transform: 'translate(-220px, 60px)' }], { duration: 2600, direction: 'alternate', iterations: Infinity }); })()""")
    page.wait_for_timeout(1500)
    before = page.evaluate(STATS)
    page.wait_for_timeout(1000)
    after = page.evaluate(STATS)
    check('something that moves in it is followed', after['chunks'] - before['chunks'] > 15, f"{after['chunks'] - before['chunks']} pictures a second")
    check('and repaints none of the page', after['tiles'] - before['tiles'] <= 2, f"{after['tiles'] - before['tiles']} tiles")
    page.evaluate('__drift.pause()')
    page.wait_for_timeout(700)
    alike(page, 'held where it is', '.bar')
    page.evaluate("document.querySelector('.behind').style.background = '#5f3dc4'")
    page.wait_for_timeout(700)
    alike(page, 'another background', '.bar')
    page.evaluate("document.querySelector('.behind').remove()")
    page.wait_for_timeout(900)
    alike(page, 'gone', '.bar')
    alike(page, 'gone', '#clear0 .card')
    check('one full repaint to begin with, and one after', page.evaluate(STATS)['full'].get('behind', 0) <= 2, str(page.evaluate(STATS)['full']))


with sync_playwright() as p:
    for name in args.browsers:
        print(name, flush=True)
        options = {'channel': args.channel} if args.channel and name == 'chromium' else {}
        browser = getattr(p, name).launch(**options)
        for part in args.only:
            page = browser.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2)
            page.on('pageerror', lambda e: check(f'no errors ({part})', False, str(e)))
            page.goto(f'{args.url}/playground/media.html{"?fixed" if part == "fixed" else ""}')
            page.add_style_tag(content='.hide-glass canvas { visibility: hidden !important; }')
            page.wait_for_function("window.__media && document.querySelector('.bar').dataset.glass === 'live'", timeout=15000)
            page.wait_for_timeout(700)
            {'live': live, 'rest': rest, 'hand': hand, 'fixed': fixed}[part](page)
            page.close()
        browser.close()
if failures:
    raise SystemExit(f'{len(failures)} failed')
print('media checks passed')
