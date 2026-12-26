"""How round iPhones' screens are at the bottom: the table in `screen-corners.ts` beside the device profiles in Xcode.

    python tests/native/corners.py

Prints every iPhone with its screen's size in CSS px, the radii of its bottom corners from its profile and what we have
for them, and fails if one is missing or more than 2.5 px off (a size that two phones share gets what lies between).
Run it with every new Xcode: a phone that's missing keeps the sheet's own radius. Phones with square screens count as
28, which gives iOS's own 20 at 8 px from the edge.
"""
import plistlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TYPES = Path('/Library/Developer/CoreSimulator/Profiles/DeviceTypes')
SQUARE = 28
# The minis' panels have fewer pixels than iOS draws for them: 1080 across, scaled down from 1125.
DRAWN = {'360x780': '375x812'}

source = (ROOT / 'packages/oneglass/src/screen-corners.ts').read_text()
ours = {}
for size, value in re.findall(r"'(\d+x\d+)': (\[[^\]]+\]|[\d.]+),", source):
    pair = [float(v) for v in value.strip('[]').split(',')]
    ours[size] = pair * 2 if len(pair) == 1 else pair


def screens(value):
    """The screens of a profile that has their corners."""
    if isinstance(value, dict):
        if 'cornerRadiusLL' in value:
            yield value
        for inner in value.values():
            yield from screens(inner)
    elif isinstance(value, list):
        for inner in value:
            yield from screens(inner)


wrong, seen = [], set()
for bundle in sorted(TYPES.glob('iPhone*.simdevicetype')):
    profile = plistlib.loads((bundle / 'Contents/Resources/capabilities.plist').read_bytes())
    # (The Duo's inner screen is `primary-1`. A sheet is in the middle of it, away from the corners.)
    screen = next((s for s in screens(profile) if s['deviceName'] == 'primary'), None)
    if not screen:
        wrong.append(f'{bundle.stem}: no screen in its profile')
        continue
    size = f"{screen['width'] / screen['scale']:.0f}x{screen['height'] / screen['scale']:.0f}"
    size = DRAWN.get(size, size)
    real = [screen['cornerRadiusLL'], screen['cornerRadiusLR']]
    have = ours.get(size)
    print(f'{bundle.stem:28} {size:>8}  {real[0]:5.2f} {real[1]:5.2f}   ours {have}')
    seen.add(size)
    if not have:
        wrong.append(f'{bundle.stem} ({size}) is missing: {real}')
    elif any(abs(h - (r or SQUARE)) > 2.5 for h, r in zip(have, real)):
        wrong.append(f'{bundle.stem} ({size}) has {real}, not {have}')

assert seen, f'no iPhones in {TYPES}'
assert not wrong, '\n'.join(wrong)
print(f'corners: {len(seen)} sizes agree' + (f'; not in this Xcode: {sorted(set(ours) - seen)}' if set(ours) - seen else ''))
