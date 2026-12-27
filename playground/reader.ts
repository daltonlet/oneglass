import { createGlassEngine } from 'oneglass';

// A same-origin image for the url() tiles: a small pattern, drawn here and used as a data URL.
const pattern = document.createElement('canvas');
pattern.width = 64;
pattern.height = 48;
const ctx = pattern.getContext('2d')!;
ctx.fillStyle = '#ffd38a';
ctx.fillRect(0, 0, 64, 48);
ctx.fillStyle = '#1b1640';
ctx.fillRect(0, 0, 32, 24);
ctx.fillRect(32, 24, 32, 24);
ctx.fillStyle = '#ff6a3d';
ctx.beginPath();
ctx.arc(48, 12, 9, 0, Math.PI * 2);
ctx.fill();
const url = `url("${pattern.toDataURL('image/png')}")`;
for (const id of ['image', 'cover']) (document.querySelector(`#${id} .subject`) as HTMLElement).style.backgroundImage = url;
const filtered = document.querySelector<HTMLImageElement>('#image-filter img')!;
filtered.src = pattern.toDataURL('image/png');
await filtered.decode();
document.querySelector('#svg-use image')!.setAttribute('href', pattern.toDataURL('image/png'));

const engine = createGlassEngine({ worker: new URLSearchParams(location.search).get('worker') !== 'off' });
const scene = engine.createScene();
// Lenses that show the rebuilt page 1:1: no rim, no refraction, no frost, no tone.
// prettier-ignore
const flat = {
  inspection: true, radius: 12, bevel: 0, refraction: 0, magnify: 1, dispersion: 0, blur: 0, lift: 0, gain: 1,
  curve: 0, saturation: 1, tint: 0, specular: 0, glint: 0, sheen: 0, rimLine: 0, innerShadow: 0,
};
const lenses = [...document.querySelectorAll<HTMLElement>('.lens')].map((el) => scene.attachLens(el, flat));
Object.assign(window, { __reader: { engine, scene, lenses } });
