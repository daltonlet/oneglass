"""Chrome's macOS rubber band, as the engine reruns it: python tests/elastic_browser.py --url http://127.0.0.1:4183.

Drives `chromeElastic` (served from source by the playground) with timed, trackpad-like wheel
streams over a scroller pinned at its top, records the stretch every frame, and counts how many
times it starts growing again. A fling into the edge must bounce once, whatever its momentum tail
does: one stray reversal, a short pause, a merged event, zero-delta runs or 1 px dribbles once gave
a second, "ghost" bounce. A real new gesture (a second fling, fingers back on the trackpad during
the bounce) must still bounce again, and `overscroll-behavior: none` must stop all of it.
"""
import argparse
import json
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--url', default='http://127.0.0.1:4183')
args = parser.parse_args()

RUN = """async ({ events, none }) => {
  const { chromeElastic } = await import('/packages/oneglass/src/scroll-elastic.ts');
  const el = document.createElement('div');
  el.style.cssText = 'position:fixed;inset:0;overflow:auto' + (none ? ';overscroll-behavior:none' : '');
  document.body.append(el);
  const ac = new AbortController();
  const model = chromeElastic({ element: el, y: () => 0, max: () => 2000 }, ac.signal);
  const trace = [];
  let on = true;
  const tick = () => { trace.push(model.offset()); if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  for (const [wait, delta] of events) {
    await new Promise((r) => setTimeout(r, wait));
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: delta, deltaMode: 0, bubbles: true }));
  }
  await new Promise((r) => setTimeout(r, 1300));
  on = false; ac.abort(); el.remove();
  // A rise: the stretch grows after it had been shrinking, or from rest.
  let rises = 0, shrinking = true, previous = 0, peak = 0;
  for (const v of trace) {
    const a = Math.abs(v), p = Math.abs(previous);
    if (a > p && shrinking) { rises++; shrinking = false; } else if (a < p) shrinking = true;
    previous = v; peak = Math.max(peak, a);
  }
  return { rises, peak, settled: trace[trace.length - 1] === 0 };
}"""


def fling(start=-38.0, decay=0.93):
    """Fingers, then a momentum tail decaying each frame, as macOS sends it into the top edge."""
    events = [(16, d) for d in [-14, -26, -38, -42, -44, -40]]
    d = start
    while abs(d) >= 0.6:
        events.append((16, round(d)))
        d *= decay
    return events


def at(events, index, inserted):
    return events[:index] + inserted + events[index:]


refling = [(16, d) for d in [-2, -6, -14, -26, -38, -44, -42]]
CASES = {
    # One fling, one bounce, whatever its tail does.
    'fling': (fling(), 1),
    'zero-delta run at the end': (fling() + [(16, 0)] * 12, 1),
    'dribbles between zero runs': (fling() + ([(16, 0)] * 8 + [(16, -1)]) * 8, 1),
    'stray 2 px reversal': (at(fling(), 16, [(16, 2)]), 1),
    'stray 3 px reversal': (at(fling(), 20, [(16, 3)]), 1),
    'merged event': (at(fling(), 22, [(16, -14)]), 1),
    '130 ms pause mid-tail': (at(fling(), 22, [(130, -4)]), 1),
    '140 ms pause late in the tail': (at(fling(), 40, [(140, -2)]), 1),
    # Real new gestures still bounce.
    'second fling after a pause': (fling() + [(400, -1)] + fling(), 2),
    'fingers back during the bounce': (fling()[:24] + refling + fling()[6:], 2),
}

with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    try:
        page = browser.new_page()
        page.goto(f'{args.url}/playground/bench.html?n=1&fixed=off')
        failed = []
        for name, (events, expected) in CASES.items():
            result = page.evaluate(RUN, {'events': events, 'none': False})
            ok = result['rises'] == expected and result['settled'] and result['peak'] > 10
            print(f"{'ok  ' if ok else 'FAIL'} {name}: {json.dumps(result)} (expected {expected} bounce{'s' if expected > 1 else ''})")
            if not ok:
                failed.append(name)
        none = page.evaluate(RUN, {'events': fling(), 'none': True})
        print(f"{'ok  ' if none['peak'] == 0 else 'FAIL'} overscroll-behavior none: {json.dumps(none)}")
        if none['peak']:
            failed.append('overscroll-behavior none')
        assert not failed, f'elastic model failed: {failed}'
        print('elastic passed')
    finally:
        browser.close()
