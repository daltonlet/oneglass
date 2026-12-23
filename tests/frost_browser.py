"""The frost against a true Gaussian: python tests/frost_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

playground/frost.html draws a lens with only its frost over page-like content (small text, 1 px
rules, saturated blocks), light and dark. For each blur and gamma, the glass must match a Gaussian
worked out in doubles within 1 level RMS (of 255), and a still point under the lens must not change
at all while the lens scrolls over it (shimmer). While scrolling, most frames must keep the frost.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
args = parser.parse_args()

CASES = [('light', 16, 2.2), ('dark', 16, 2.2), ('light', 10, 1.4), ('dark', 10, 0.8), ('light', 3, 2.2), ('light', 1.5, 1.4), ('light', 0.5, 2.2),
         # The clear layer's own frost, as `regular` glass has it on a card (up to 6 px).
         ('light', 6, 2.2, True), ('dark', 4, 2.2, True), ('light', 2, 2.2, True)]
failed = []
with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            page = browser.new_page(device_scale_factor=2)
            page.goto(f'{args.url}/playground/frost.html')
            page.wait_for_function('window.__frost', timeout=15000)
            for case in CASES:
                got = page.evaluate('(c) => __frost.quality(...c)', list(case))
                ok = got['rms'] < 1 and got['shimmerMax'] <= 1
                print(f"{name:8s} {case[0]:5s} blur {case[1]:<4} gamma {case[2]:<3} {'clear' if len(case) > 3 else '     '} rms {got['rms']:5.2f} max {got['max']:5.1f} shimmer {got['shimmerMax']} {'ok' if ok else 'FAIL'}", flush=True)
                if not ok:
                    failed.append((name, case, got))
            kept = {step: round(page.evaluate('(s) => __frost.kept(s)', step), 2) for step in (0, 3, 12)}
            print(f'{name:8s} frames that kept the frost, by px per frame: {kept}')
            if kept[0] < 0.98 or kept[3] < 0.85 or kept[12] < 0.6:
                failed.append((name, 'kept', kept))
        finally:
            browser.close()
assert not failed, failed
print('frost passed')
