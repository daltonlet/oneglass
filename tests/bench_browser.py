"""Run the glass benchmark fixture: python tests/bench_browser.py --url http://127.0.0.1:4183 [--browsers webkit chromium].

Loads playground/bench.html with each configuration, waits for the panels on screen to draw, runs
the scripted scroll and prints the fixture's report. Headless frame rates say little about a real
display; compare main-thread milliseconds per second and the engine's counters between builds.
Extra query flags (for example --query 'worker=off') are added to every configuration.
"""
import argparse
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--browsers', nargs='+', default=['chromium', 'webkit'])
parser.add_argument('--configs', nargs='+', default=['n=48&mode=scroll', 'n=48&mode=mutate', 'n=48&mode=churn'])
parser.add_argument('--seconds', type=float, default=5)
parser.add_argument('--query', default='')
parser.add_argument('--viewport', default='1280x860', help="WIDTHxHEIGHT; 440x796 with --scale 3 matches an iPhone 17 Pro Max")
parser.add_argument('--scale', type=float, default=2)
args = parser.parse_args()

with sync_playwright() as playwright:
    for name in args.browsers:
        browser = getattr(playwright, name).launch()
        try:
            for config in args.configs:
                width, height = (int(v) for v in args.viewport.split('x'))
                page = browser.new_page(viewport={'width': width, 'height': height}, device_scale_factor=args.scale)
                errors = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                query = '&'.join(q for q in (config, f'seconds={args.seconds}', args.query) if q)
                page.goto(f'{args.url}/playground/bench.html?{query}')
                page.wait_for_function('window.__bench', timeout=15000)
                page.evaluate('__bench.ready()')
                report = page.evaluate('__bench.run()', )
                print(f'== {name} · {config}')
                print('\n'.join(report.split('\n')[2:]))
                if errors:
                    print('errors:', errors)
                print()
                page.close()
        finally:
            browser.close()
