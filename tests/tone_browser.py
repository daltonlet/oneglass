"""Glass that follows its backdrop's tone: python tests/tone_browser.py --url http://127.0.0.1:4183
[--browsers webkit chromium] [--configs '' 'worker=off']

playground/tone.html: a fixed bar and a sticky lens over alternating light and dark bands, a
flowing chip in each band, and a swatch that flips between white and black under its lens. For
each band, scrolled to the top of the viewport, the bar, the sticky lens and the band's chip must
all settle on the band's tone (`data-glass-tone`, and `onTone`) within 1.5 s. The swatch's lens
must follow two flips. Each lens reports a tone only when it changes (no flicker), and following
the tone costs no full invalidations.

Then the same bands with `?scheme=backdrop`, where the glass itself turns light or dark: on a light
and on a dark page, the bar's side, ink and `color-scheme` follow each band, a quarter second over a
dark band changes nothing, and going back to `scheme: 'auto'` hands back to the page. Again with no material (`?scheme=default`):
`regular` glass does it by itself. Last, which glass does so unasked over a dark band: `regular`
that holds its content, but not when empty, inside other glass (it takes that one's side), given a
`scheme`, or another preset.
"""
import argparse, json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--configs', nargs='+', default=['', 'worker=off'])
args = parser.parse_args()

SETTLED = """([selectors, tone]) => selectors.every((s) => document.querySelector(s)?.getAttribute('data-glass-tone') === tone)"""

failed = []
with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            for config in args.configs:
                label = f"{name} {config or 'default'}"
                page = browser.new_page(viewport={'width': 1280, 'height': 860}, device_scale_factor=2)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(f"{args.url}/playground/tone.html{'?' + config if config else ''}")
                page.wait_for_function('window.__tone?.ready', timeout=30000)
                page.wait_for_function("document.getElementById('bar').dataset.glass === 'live'", timeout=15000)
                page.wait_for_timeout(500)
                before = page.evaluate('window.__tone.engine.stats().invalidations')
                bands = page.evaluate("[...document.querySelectorAll('.band')].length")
                timings = []
                for i in range(bands):
                    expect = page.evaluate(f"document.querySelectorAll('.band')[{i}].dataset.expect")
                    page.evaluate(f"scrollTo(0, document.querySelectorAll('.band')[{i}].offsetTop)")
                    start = page.evaluate('performance.now()')
                    has_chip = page.evaluate(f"!!document.querySelectorAll('.band')[{i}].querySelector('.chip')")
                    selectors = ['#bar', '#sticky']
                    if has_chip:
                        page.evaluate(f"document.querySelectorAll('.band')[{i}].querySelector('.chip').id = 'chip{i}'")
                        selectors.append(f'#chip{i}')
                    try:
                        page.wait_for_function(SETTLED, arg=[selectors, expect], timeout=1500)
                        timings.append(round(page.evaluate('performance.now()') - start))
                    except Exception:
                        got = page.evaluate(
                            "(s) => s.map((x) => [x, document.querySelector(x)?.getAttribute('data-glass-tone'), window.__tone[x === '#bar' ? 'bar' : x === '#sticky' ? 'sticky' : 'swatch']?.tone?.()?.luminance])",
                            selectors,
                        )
                        failed.append(f'{label}: band {i} expected {expect}, got {got}')
                # The swatch flips under a flowing lens: damage, a repaint, a new tone.
                page.evaluate("document.getElementById('swatch').scrollIntoView({ block: 'center' })")
                swatch = []
                for expect in ['light', 'dark', 'light']:
                    if swatch:
                        page.click('#flip')
                    try:
                        start = page.evaluate('performance.now()')
                        page.wait_for_function(SETTLED, arg=[['#swatch-chip'], expect], timeout=1500)
                        swatch.append(round(page.evaluate('performance.now()') - start))
                    except Exception:
                        tone = page.evaluate('window.__tone.swatch.tone()')
                        failed.append(f'{label}: swatch expected {expect}, got {tone}')
                        break
                after = page.evaluate('window.__tone.engine.stats().invalidations')
                log = page.evaluate('window.__tone.log')
                # Each lens reports only changes: consecutive entries for one lens alternate.
                for lens in {entry['name'] for entry in log}:
                    tones = [entry['tone'] for entry in log if entry['name'] == lens]
                    if any(a == b for a, b in zip(tones, tones[1:])):
                        failed.append(f'{label}: {lens} reported a tone twice in a row: {tones}')
                bar_calls = sum(1 for entry in log if entry['name'] == 'bar')
                if bar_calls > bands + 1:
                    failed.append(f'{label}: the bar changed tone {bar_calls} times over {bands} bands (flicker)')
                if after != before:
                    failed.append(f'{label}: following the tone invalidated the scene: {before} -> {after}')
                if errors:
                    failed.append(f'{label}: {errors[:1]}')
                lum = {entry['name']: round(entry['luminance'], 3) for entry in log}
                print(f"{label:18s} bands settled in {timings} ms, swatch {swatch} ms, bar changes {bar_calls}, last luminance {json.dumps(lum)}", flush=True)
                page.close()
        finally:
            browser.close()
# `scheme: 'backdrop'`: the glass and its ink take the band's side, wait out a brief change, and
# hand back to the page's scheme when the material stops following.
STATE = """(s) => { const e = document.querySelector(s); return [e.dataset.glassScheme, getComputedStyle(e).color, getComputedStyle(e).colorScheme]; }"""
SIDES = """([selectors, tone]) => selectors.every((s) => document.querySelector(s)?.dataset.glassScheme === tone)"""
with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            for config in args.configs:
                for scheme, dark_page in [('backdrop', False), ('backdrop', True), ('default', False)]:
                    label = f"{name} {config or 'default'} scheme={scheme}{' on a dark page' if dark_page else ''}"
                    page = browser.new_page(viewport={'width': 1280, 'height': 860}, device_scale_factor=2)
                    errors = []
                    page.on('pageerror', lambda e: errors.append(str(e)))
                    page.goto(f"{args.url}/playground/tone.html?scheme={scheme}{'&page=dark' if dark_page else ''}{'&' + config if config else ''}")
                    page.wait_for_function("window.__tone?.ready && document.getElementById('bar').dataset.glassSettled === ''", timeout=30000)
                    before = page.evaluate('window.__tone.engine.stats().invalidations')
                    for i in range(page.evaluate("document.querySelectorAll('.band').length")):
                        expect = page.evaluate(f"document.querySelectorAll('.band')[{i}].dataset.expect")
                        page.evaluate(f"scrollTo(0, document.querySelectorAll('.band')[{i}].offsetTop)")
                        try:
                            page.wait_for_function(SIDES, arg=[['#bar', '#sticky'], expect], timeout=2000)
                        except Exception:
                            failed.append(f"{label}: band {i} expected {expect}, got {page.evaluate(STATE, '#bar')} {page.evaluate(STATE, '#sticky')}")
                            continue
                        page.wait_for_timeout(400)  # the ink's transition
                        side, color, scheme = page.evaluate(STATE, '#bar')
                        flipped = (expect == 'dark') != dark_page
                        ink = {'dark': 'rgb(255, 255, 255)', 'light': 'rgb(0, 0, 0)'}[expect] if flipped else 'rgb(21, 23, 28)'
                        if color != ink or scheme != expect or page.evaluate('window.__tone.bar.scheme()') != expect:
                            failed.append(f'{label}: band {i} ({expect}) ink {color}, wanted {ink}; color-scheme {scheme}')
                    # A dark band passing under the bar for a quarter second changes nothing.
                    page.evaluate("scrollTo(0, 0)")
                    page.wait_for_function(SIDES, arg=[['#bar'], 'light'], timeout=2000)
                    page.wait_for_timeout(600)
                    calls = len(page.evaluate("window.__tone.log.filter((e) => e.name === 'bar')"))
                    page.evaluate("async () => { scrollTo(0, document.querySelectorAll('.band')[1].offsetTop); await new Promise(r => setTimeout(r, 250)); scrollTo(0, 0); }")
                    page.wait_for_timeout(900)
                    if len(page.evaluate("window.__tone.log.filter((e) => e.name === 'bar')")) != calls:
                        failed.append(f'{label}: a brief dark band flipped the bar')
                    page.evaluate("window.__tone.bar.update({ scheme: 'auto' })")
                    side, color, scheme = page.evaluate(STATE, '#bar')
                    if side is not None or page.evaluate('window.__tone.bar.scheme()') != ('dark' if dark_page else 'light'):
                        failed.append(f'{label}: the bar kept a side after it stopped following: {side} {scheme}')
                    if page.evaluate('window.__tone.engine.stats().invalidations') != before:
                        failed.append(f'{label}: following the backdrop invalidated the scene')
                    if errors:
                        failed.append(f'{label}: {errors[:1]}')
                    print(f'{label}: done', flush=True)
                    page.close()
        finally:
            browser.close()
# Which glass follows its backdrop unasked: [text, material, expected side].
UNASKED = '''async () => {
  const band = document.querySelectorAll('.band')[1], { scene } = window.__tone;
  scrollTo(0, band.offsetTop);
  const make = (parent, text, material) => {
    const el = document.createElement('div');
    el.style.cssText = 'flex: none; width: 70px; height: 44px; border-radius: 22px; position: relative';
    el.textContent = text;
    parent.append(el);
    // Children first, as React's refs attach.
    return { el, attach: () => scene.attachLens(el, material) };
  };
  const cases = {
    bare: make(band, 'text', {}), regular: make(band, 'text', { variant: 'regular' }),
    veiled: make(band, 'text', { preset: 'regular', tint: 0.5 }), blue: make(band, 'text', { variant: 'regular', tint: '#0088ff' }),
    yellow: make(band, 'text', { variant: 'regular', tint: '#ffd60a' }),
    empty: make(band, '', {}), auto: make(band, 'text', { scheme: 'auto' }), light: make(band, 'text', { scheme: 'light' }),
    clear: make(band, 'text', { variant: 'clear' }), liquid: make(band, 'text', { preset: 'liquid' }),
    asked: make(band, '', { preset: 'regular', scheme: 'backdrop' }),
  };
  cases.nested = make(cases.bare.el, 'in', {});
  cases.nested.attach();
  for (const [name, c] of Object.entries(cases)) if (name !== 'nested') c.lens = c.attach();
  await new Promise((r) => setTimeout(r, 1800));
  return Object.fromEntries(Object.entries(cases).map(([name, { el }]) => [name, [el.dataset.glass, el.dataset.glassScheme ?? null, getComputedStyle(el).color, getComputedStyle(el).colorScheme]]));
}'''
SIDE = dict(bare='dark', regular='dark', veiled='dark', blue='dark', yellow='light', empty=None, auto=None, light=None, clear=None, liquid=None, asked='dark', nested=None)
with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            page = browser.new_page(viewport={'width': 1280, 'height': 1400}, device_scale_factor=2)
            page.goto(f'{args.url}/playground/tone.html?scheme=default')
            page.wait_for_function('window.__tone?.ready', timeout=30000)
            got = page.evaluate(UNASKED)
            for case, side in SIDE.items():
                if got[case][0] != 'live' or got[case][1] != side:
                    failed.append(f'{name}: unasked {case} expected {side}, got {got[case]}')
            if got['nested'][2:] != got['bare'][2:]:
                failed.append(f"{name}: glass inside glass kept its own ink: {got['nested']} in {got['bare']}")
            print(f'{name}: unasked done', flush=True)
        finally:
            browser.close()
for f in failed:
    print('FAIL', f)
assert not failed, failed
print('tone passed')
