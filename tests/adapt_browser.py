"""Glass that adapts: python tests/adapt_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

On playground/adapt.html: clear glass keeps its label readable (contrast against the glass around it
at least 3:1) over plain, bright, dark and busy backdrops on a light and a dark page, and leaves
backdrops that need nothing alone; `scheme: 'auto'` turns that off; small glass 12 px apart takes
one side while glass 60 px apart doesn't, and the group flips together; color beside a bar lights
its rim and neutral white doesn't; and a still page settles (no more drawing).
"""
import argparse
import io

from PIL import Image
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()
KINDS = ['white', 'black', 'gray', 'photo', 'night', 'white text', 'black text', 'photo text']


def luminance(rgb):
    linear = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in (c / 255 for c in rgb)]
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]


def contrast(a, b):
    hi, lo = max(a, b), min(a, b)
    return (hi + 0.05) / (lo + 0.05)


def shots(page):
    """Every lens by name, without its label, at one pixel per CSS px."""
    page.add_style_tag(content='.lens, .pill { color: transparent !important; transition: none !important }')
    image = Image.open(io.BytesIO(page.screenshot(full_page=True))).convert('RGB')
    boxes = page.evaluate(
        "Object.fromEntries([...document.querySelectorAll('[data-name]')].map((e) => { const r = e.getBoundingClientRect();"
        ' return [e.dataset.name, [r.left + scrollX, r.top + scrollY, r.right + scrollX, r.bottom + scrollY]] }))'
    )
    return {name: image.crop([round(v) for v in box]) for name, box in boxes.items()}


def worst(glass, ink):
    """Contrast of the label's ink against the least favorable 5% of the glass where the label is."""
    w, h = glass.size
    middle = glass.crop((w // 2 - 45, h // 2 - 10, w // 2 + 45, h // 2 + 10))
    ratios = sorted(contrast(luminance(p), ink) for p in middle.getdata())
    return ratios[len(ratios) // 20]


def edge(glass):
    """Mean color of the glass's left edge."""
    h = glass.size[1]
    part = list(glass.crop((1, h // 2 - 8, 5, h // 2 + 8)).getdata())
    return [sum(p[i] for p in part) / len(part) for i in range(3)]


with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:

            def load(query=''):
                page = browser.new_page(viewport={'width': 1240, 'height': 1800})
                page.errors = []
                page.on('pageerror', lambda e: page.errors.append(str(e)))
                page.goto(f'{args.url}/playground/adapt.html{query}')
                page.wait_for_function(
                    "window.__adapt && [...document.querySelectorAll('[data-name]')].every((e) => e.dataset.glass === 'live')",
                    timeout=20000,
                )
                page.wait_for_timeout(1800)
                return page

            page, plain = load(), load('?aid=off&ambient=0')
            sides = lambda: page.evaluate(
                "Object.fromEntries([...document.querySelectorAll('.pill')].map((e) => [e.dataset.name, e.dataset.glassScheme]))"
            )
            got = sides()
            assert len({got[f'near {i}'] for i in range(3)}) == 1, got
            assert [got[f'apart {i}'] for i in range(3)] == ['dark', 'light', 'light'], got
            # Black under all but the last pill's far half: the near ones turn dark, in one frame.
            page.evaluate("""() => {
              window.__flips = [];
              for (const pill of document.querySelectorAll('.pill')) if (pill.dataset.name.startsWith('near'))
                new MutationObserver(() => __flips.push(performance.now())).observe(pill, { attributeFilter: ['data-glass-scheme'] });
              for (const row of document.querySelectorAll('.split')) row.style.background = 'linear-gradient(90deg, #000 70%, #fff 70%)';
            }""")
            page.wait_for_timeout(1500)
            got, flips = sides(), page.evaluate('__flips')
            assert all(got[f'near {i}'] == 'dark' for i in range(3)), got
            assert len(flips) == 3 and max(flips) - min(flips) < 20, flips
            print(f'{name}: near glass turned together, within {max(flips) - min(flips):.1f} ms')

            before = page.evaluate('__adapt.engine.stats().flowingPresented')
            page.wait_for_timeout(800)
            still = page.evaluate('__adapt.engine.stats().flowingPresented') - before
            assert still == 0, f'{still} draws on a still page'

            glass, bare = shots(page), shots(plain)
            for scheme, ink in (('light', 0), ('dark', 1)):
                for kind in KINDS:
                    key = f'{scheme} {kind}'
                    now, was = worst(glass[key], ink), worst(bare[key], ink)
                    print(f'{name}: clear on {key:17s} contrast {was:5.2f} -> {now:5.2f}')
                    assert now >= 3, (key, now)
                    assert now >= was - 0.1, (key, was, now)
            assert glass['dark black'].getdata()[100 * 28] == bare['dark black'].getdata()[100 * 28]

            for color, channel in (('#ff3b30', 0), ('#22ff66', 1)):
                lit, unlit = edge(glass[f'rim {color}']), edge(bare[f'rim {color}'])
                gain = [a - b for a, b in zip(lit, unlit)]
                print(f'{name}: rim beside {color} gains {[round(g) for g in gain]}')
                assert gain[channel] > 10 and gain[channel] == max(gain), (color, gain)
            for color in ('#ffffff', '#22242a'):
                gain = [abs(a - b) for a, b in zip(edge(glass[f'rim {color}']), edge(bare[f'rim {color}']))]
                assert max(gain) < 3, (color, gain)
            assert not page.errors and not plain.errors, (page.errors, plain.errors)
        finally:
            browser.close()
print('adapt passed')
