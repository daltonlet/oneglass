"""Apple's glass beside OneGlass's, over the same pictures: python tests/native/compare.py --udid UDID --url http://127.0.0.1:4183 [--out DIR] [--channel chrome].

Needs Xcode, a booted iPhone Pro Max simulator (440 x 956 pt) and the playground. It builds and
installs a small app (Rig.swift) that draws SwiftUI's `glassEffect` over a picture, draws the same
pieces with OneGlass (`playground/native.html`), and prints the mean color distance (CIE76) between
the two: over each whole piece, over its middle, and over its outer 4 px. It fails when a preset
drifts from Apple's. Run it after a change to the Apple presets or the shader, and on a new iOS.
OneGlass draws its hairline inside the element's box and Apple outside, so the outer figure never
reaches zero. Left in --out: native and ours side by side, one image per case.
"""

import argparse, base64, json, os, plistlib, subprocess, time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--udid', required=True)
parser.add_argument('--url', default='http://127.0.0.1:4183')
parser.add_argument('--out', default='/tmp/oneglass-native')
parser.add_argument('--channel', help="'chrome' for the installed browser")
args = parser.parse_args()

HERE, OUT, APP = Path(__file__).parent, Path(args.out).resolve(), 'com.oneglass.rig'
WIDTH, HEIGHT = 440, 956
SIZES = [(36, 36, 40, 60), (64, 64, 136, 60), (120, 120, 260, 60), (200, 200, 40, 240), (44, 44, 310, 240),
         (80, 80, 300, 344), (144, 144, 40, 500), (144, 60, 244, 500), (44, 160, 300, 620), (56, 56, 40, 700),
         (96, 96, 140, 700)]
LOOKS = {'light': ('regular', False), 'dark': ('regular', True), 'clear': ('clear', False)}
# The most each look may differ from Apple's over its middle.
LIMITS = {'light': 2.5, 'dark': 4, 'clear': 1}


def pictures():
    y, x = np.mgrid[0:HEIGHT * 3, 0:WIDTH * 3] / 3
    random = np.random.default_rng(7)
    blobs = Image.new('RGB', (WIDTH * 3, HEIGHT * 3), (46, 120, 62))
    draw = ImageDraw.Draw(blobs)
    colors = [(255, 69, 58), (255, 214, 10), (255, 255, 255), (255, 130, 170), (191, 90, 242), (10, 132, 255)]
    for i in range(420):
        cx, cy, r = random.uniform(0, WIDTH * 3), random.uniform(0, HEIGHT * 3), random.uniform(36, 90)
        draw.ellipse([cx - r * 1.3, cy - r, cx + r * 1.3, cy + r], fill=colors[i % 6])
    t = (y / HEIGHT)[..., None]
    dusk = np.array([38, 62, 134]) * (1 - t) + np.array([150, 96, 140]) * t
    dusk[y > 560 + 60 * np.sin(x / 90)] = (34, 26, 32)
    paper = Image.new('RGB', (WIDTH * 3, HEIGHT * 3), 'white')
    draw = ImageDraw.Draw(paper)
    font = ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', 100)
    for i in range(18):
        draw.text((-60, i * 170), 'Ordinary text, line after line', fill='black', font=font)
    draw.rectangle([0, 1050, WIDTH * 3, 1380], fill=(10, 132, 255))
    return {'blobs': blobs, 'dusk': Image.fromarray(dusk.astype(np.uint8)), 'paper': paper}


def build():
    app = OUT / 'Rig.app'
    app.mkdir(parents=True, exist_ok=True)
    (OUT / 'in').mkdir(exist_ok=True)
    subprocess.run(['xcrun', '-sdk', 'iphonesimulator', 'swiftc', '-parse-as-library', '-target',
                    'arm64-apple-ios26.0-simulator', str(HERE / 'Rig.swift'), '-o', str(app / 'Rig')], check=True)
    (app / 'Info.plist').write_bytes(plistlib.dumps({
        'CFBundleExecutable': 'Rig', 'CFBundleIdentifier': APP, 'CFBundleName': 'Rig', 'CFBundleVersion': '1',
        'CFBundleShortVersionString': '1', 'CFBundlePackageType': 'APPL', 'MinimumOSVersion': '26.0',
        'UILaunchScreen': {}, 'UIDeviceFamily': [1]}))
    simctl('install', args.udid, str(app))
    simctl('launch', '--terminate-running-process', args.udid, APP, str(OUT))
    time.sleep(1.5)


def simctl(*command):
    subprocess.run(['xcrun', 'simctl', *command], check=True, capture_output=True)


def native(name, picture, pieces, dark):
    shown, page = OUT / 'in/shown', OUT / 'in/page.json'
    shown.unlink(missing_ok=True)
    known = f'{name}-{time.time()}'
    page.with_suffix('.tmp').write_text(json.dumps({'id': known, 'dark': dark, 'image': str(picture), 'pieces': pieces}))
    os.replace(page.with_suffix('.tmp'), page)
    started = time.time()
    while not shown.exists() or shown.read_text() != known:
        assert time.time() - started < 10, f'the rig never drew {name}'
        time.sleep(0.03)
    time.sleep(0.6)
    simctl('io', args.udid, 'screenshot', '--type=png', str(OUT / 'shot.png'))
    return Image.open(OUT / 'shot.png').convert('RGB').resize((WIDTH * 2, HEIGHT * 2), Image.BOX)


def lab(image):
    c = np.asarray(image).astype(float) / 255
    c = np.where(c > 0.04045, ((c + 0.055) / 1.055) ** 2.4, c / 12.92)
    xyz = c @ np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]).T
    f = xyz / np.array([0.9505, 1, 1.089])
    f = np.where(f > 0.008856, np.cbrt(f), 7.787 * f + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def distances(a, b, pieces):
    off, found = np.sqrt(((lab(a) - lab(b)) ** 2).sum(-1)), []
    for p in pieces:
        x, y, w, h = (int(p[k] * 2) for k in 'xywh')
        part = off[y:y + h, x:x + w]
        yy, xx = np.mgrid[0:h, 0:w]
        dx, dy, short = np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy), min(w, h)
        depth = np.minimum(dx, dy)
        corner = (dx < short * 0.3) & (dy < short * 0.3)
        found.append((part.mean(), part[depth >= short // 4].mean(), part[(depth < 8) & ~corner].mean()))
    return np.mean(found, axis=0)


build()
middles = {look: [] for look in LOOKS}
with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=args.channel)
    page = browser.new_page(viewport={'width': WIDTH, 'height': HEIGHT}, device_scale_factor=2)
    page.goto(f'{args.url}/playground/native.html')
    page.wait_for_function('window.__native')
    for name, picture in pictures().items():
        path = OUT / 'in' / f'{name}.png'
        picture.save(path)
        encoded = 'data:image/png;base64,' + base64.b64encode(path.read_bytes()).decode()
        for look, (kind, dark) in LOOKS.items():
            pieces = [{'x': x, 'y': y, 'w': w, 'h': h, 'r': min(w, h) / 4 if w == h else -1, 'kind': kind, 'tint': None}
                      for w, h, x, y in SIZES]
            theirs = native(f'{name}-{look}', path, pieces, dark)
            page.evaluate('(next) => __native.show(next)', {'image': encoded, 'dark': dark, 'pieces': pieces})
            page.wait_for_function(f'document.querySelectorAll("[data-glass=live]").length === {len(pieces)}')
            page.wait_for_timeout(400)
            page.screenshot(path=str(OUT / 'ours.png'))
            ours = Image.open(OUT / 'ours.png').convert('RGB')
            whole, middle, edge = distances(theirs, ours, pieces)
            middles[look].append(middle)
            print(f'{name:6s} {look:6s} whole {whole:5.1f}  middle {middle:5.1f}  outer 4 px {edge:5.1f}', flush=True)
            both = Image.new('RGB', (WIDTH * 4 + 20, HEIGHT * 2))
            both.paste(theirs, (0, 0))
            both.paste(ours, (WIDTH * 2 + 20, 0))
            both.save(OUT / f'{name}-{look}.png')
    browser.close()
simctl('terminate', args.udid, APP)
for look, found in middles.items():
    assert np.mean(found) <= LIMITS[look], f'{look}: {np.mean(found):.1f} from Apple\'s, at most {LIMITS[look]}'
print('native passed')
