/**
 * Glass over a given picture, laid out as `tests/native/Rig.swift` lays out Apple's, to compare the
 * two (`tests/native/compare.py`). Driven from the test: `__native.show({ image, dark, pieces })`.
 */
import { createGlassEngine, type GlassMaterial, type Lens } from '../packages/oneglass/src/index';

interface Piece {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Corner radius; negative for a capsule. */
  r: number;
  kind: 'regular' | 'clear' | 'field';
  /** sRGB, 0–1. */
  tint?: [number, number, number] | null;
}

const engine = createGlassEngine({ fallback: false, reducedTransparency: false });
const scene = engine.createScene({ root: document.body });
const page = document.getElementById('page')!;
let lenses: Lens[] = [];

async function show(next: { image: string; dark: boolean; pieces: Piece[]; override?: GlassMaterial }) {
  for (const lens of lenses) lens.dispose();
  page.replaceChildren();
  document.documentElement.style.colorScheme = next.dark ? 'dark' : 'light';
  const picture = new Image();
  picture.src = next.image;
  await picture.decode();
  page.append(picture);
  lenses = next.pieces.map(({ x, y, w, h, r, kind, tint }) => {
    const el = document.createElement('div');
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r < 0 ? 999 : r}px`;
    page.append(el);
    const color = tint ? { tint: `rgb(${tint.map((c) => Math.round(c * 255)).join(' ')})` } : {};
    return scene.attachLens(el, { preset: kind, ...color, ...next.override });
  });
}

Object.assign(window, {
  __native: { show, engine, live: () => document.querySelectorAll('[data-glass-settled]').length },
});
