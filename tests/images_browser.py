"""Glass over a page dense with photos: python tests/images_browser.py --url http://127.0.0.1:4183
[--browsers webkit chromium] [--configs '' 'blur=off' 'anim=off' 'sticky=off' 'promote=off']
[--seconds 6] [--speed 0] [--viewport 440x796]

playground/images.html: a sticky header with a glass pill over two endless rows of photos, each
with a blurred copy behind it, a static grid and long copy, modeled on a real site that ran at a
few frames a second in desktop WebKit. Scrolls by script (1440 x 900 @2 unless --viewport) and
prints frame pacing and the engine's main-thread cost for each configuration; --speed 0 parks the
animated rows under the glass instead (promoted layers; compare with the 'promote=off'
configuration). With --check, it asserts the budget:
the default configuration keeps its median frame within 20 ms and its flowing glass within
250 ms/s of main thread in each browser.
"""
import argparse, json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['webkit', 'chromium'])
parser.add_argument('--configs', nargs='+', default=['', 'blur=off', 'anim=off', 'sticky=off'])
parser.add_argument('--seconds', type=float, default=6)
parser.add_argument('--check', action='store_true')
parser.add_argument('--speed', type=float, default=6, help='px a frame; 0 parks the photo rows under the glass')
parser.add_argument('--viewport', default='1440x900')
args = parser.parse_args()

failed = []
with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            for config in args.configs:
                w, h = map(int, args.viewport.split('x'))
                page = browser.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.goto(f"{args.url}/playground/images.html{'?' + config if config else ''}")
                page.wait_for_function('window.__images?.ready', timeout=30000)
                page.wait_for_timeout(2500)
                report = page.evaluate('([s, v]) => window.__images.run(s, v)', [args.seconds, args.speed])
                print(f"{name:8s} {config or 'default':10s} {json.dumps(report)}", flush=True)
                if errors:
                    failed.append(f'{name} {config}: {errors[:1]}')
                if args.check and not config and (report['p50'] > 20 or report['flowingMsPerS'] > 250):
                    failed.append(f'{name} default over budget: {report}')
                page.close()
        finally:
            browser.close()
assert not failed, failed
print('images passed')
