"""Touch flings through a page on a real iPhone, with the engine's work beside the frame rate.

  python3 tests/iphone_scroll.py --udid 00008150-… --url http://10.0.0.2:4174/showcase [--sections lab components] [--no-glass]

Needs the phone plugged in, unlocked, with Safari's Remote Automation on (Settings > Apps > Safari >
Advanced), and `safaridriver --enable` run once on the Mac. `xcrun devicectl list devices` shows
the phone; `xcrun xctrace list devices` prints the UDID this takes. Serve on the LAN.

Each section gets a fresh load, so nothing drawn for the last one counts as moved. Read
docs/performance.md before comparing numbers: the phone slows down as it warms.
"""
import argparse
import json
import subprocess
import time
import urllib.error
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument('--udid', required=True)
parser.add_argument('--url', required=True)
parser.add_argument('--sections', nargs='+', default=['overview', 'lab', 'components'], help='ids of the sections to fling through')
parser.add_argument('--no-glass', action='store_true', help="dispose the engine first: the page's own ceiling")
parser.add_argument('--port', type=int, default=4977, help='for safaridriver')
args = parser.parse_args()

# Counts only while scrolling: a frame within 120 ms of the last new scroll position.
WATCH = """const e = [...(window.__oneglass?.engines ?? [])][0], gaps = [];
  let last = performance.now(), y = scrollY, moved = 0, on = false, from;
  const read = () => { const s = e?.stats(); return s && { changes: s.damages, full: Object.values(s.invalidations).reduce((a, b) => a + b, 0),
    reads: s.sceneReads, readMs: s.readMs, flowingMs: s.flowingMs, tileMs: s.rasterMs, MB: s.uploadBytes / 1e6 }; };
  requestAnimationFrame(function f(now) { if (scrollY !== y) { y = scrollY; moved = now; } if (on && now - moved < 120) gaps.push(now - last); last = now; requestAnimationFrame(f); });
  window.__start = () => { gaps.length = 0; from = read(); on = true; };
  window.__stop = () => { on = false; const to = read(), sum = gaps.reduce((a, b) => a + b, 0), sorted = [...gaps].sort((a, b) => a - b), out = { y: Math.round(scrollY), frames: gaps.length,
      fps: Math.round(gaps.length / (sum / 1000 || 1)), p95: Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0), longest: Math.round(sorted.at(-1) ?? 0) };
    if (to) for (const k in to) out[k] = Math.round((to[k] - from[k]) / (/ms$|MB/i.test(k) ? sum / 1000 || 1 : 1)); return out; };"""

COLUMNS = ['y', 'frames', 'fps', 'p95', 'longest', 'changes', 'full', 'reads', 'readMs', 'flowingMs', 'tileMs', 'MB']  # ms and MB are per second


class Phone:
    def __init__(self):
        self.driver = subprocess.Popen(['safaridriver', '-p', str(args.port)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
        try:
            caps = {'browserName': 'safari', 'platformName': 'iOS', 'safari:deviceUDID': args.udid, 'safari:useSimulator': False}
            self.session = '/session/' + self.send('POST', '/session', {'capabilities': {'alwaysMatch': caps}})['sessionId']
        except BaseException:
            self.driver.terminate()
            raise

    def send(self, method, path, body=None):
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(f'http://127.0.0.1:{args.port}{path}', data, {'Content-Type': 'application/json'}, method=method)
        try:
            return json.load(urllib.request.urlopen(request, timeout=90))['value']
        except urllib.error.HTTPError as error:
            raise SystemExit(error.read().decode()[:600])

    def js(self, code, *values):
        return self.send('POST', self.session + '/execute/sync', {'script': code, 'args': list(values)})

    def swipe(self, start, end, ms):
        finger = {'type': 'pointer', 'id': f'finger{time.time()}', 'parameters': {'pointerType': 'touch'}, 'actions': [
            {'type': 'pointerMove', 'duration': 0, 'x': 30, 'y': start}, {'type': 'pointerDown', 'button': 0},
            {'type': 'pointerMove', 'duration': ms, 'x': 30, 'y': end}, {'type': 'pointerUp', 'button': 0}]}
        self.send('POST', self.session + '/actions', {'actions': [finger]})

    def close(self):
        try:
            self.send('DELETE', self.session)
        finally:
            self.driver.terminate()


phone = Phone()
try:
    for section in args.sections:
        phone.send('POST', phone.session + '/url', {'url': args.url})
        for _ in range(100):
            if phone.js("return !!document.querySelector('[data-glass=live]')"):
                break
            time.sleep(0.1)
        time.sleep(1.5)
        if args.no_glass:
            phone.js('for (const e of [...window.__oneglass.engines]) e.dispose()')
        # Safari often drops the first swipe after a load: spend one here, and try again below.
        phone.swipe(500, 470, 120)
        if not phone.js("const s = document.getElementById(arguments[0]); if (!s) return false; scrollTo(0, scrollY + s.getBoundingClientRect().top - 300); return true", section):
            print(f'{section}: no element with that id')
            continue
        phone.js(WATCH)
        time.sleep(1.2)
        for _ in range(3):
            phone.js('__start()')
            phone.swipe(560, 240, 220)
            time.sleep(1.9)
            result = phone.js('return __stop()')
            if result['frames'] > 20:
                print(f'{section:12}', '  '.join(f'{k} {result[k]}' for k in COLUMNS if k in result), flush=True)
                break
        else:
            print(f'{section}: the page never scrolled')
finally:
    phone.close()
