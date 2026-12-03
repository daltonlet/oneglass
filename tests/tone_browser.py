"""Glass that follows its backdrop's tone: python tests/tone_browser.py --url http://127.0.0.1:4183
[--browsers webkit chromium] [--configs '' 'worker=off']

playground/tone.html: a fixed bar and a sticky lens over alternating light and dark bands, a
flowing chip in each band, and a swatch that flips between white and black under its lens. For
each band, scrolled to the top of the viewport, the bar, the sticky lens and the band's chip must
all settle on the band's tone (`data-glass-tone`, and `onTone`) within 1.5 s. The swatch's lens
must follow two flips. Each lens reports a tone only when it changes (no flicker), and following
the tone costs no full invalidations.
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
for f in failed:
    print('FAIL', f)
assert not failed, failed
print('tone passed')
