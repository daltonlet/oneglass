import { liveRange, raster, type DisplayList } from './scene-reader';
import type { Rect } from './types';

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;

/**
 * What lies under and over a video or a canvas that keeps changing, as two pictures. A background video
 * has a page of cards on it: painting all of their shadows, rings and text again for each of its frames
 * took Safari longer than the frame lasts. Its frame is painted between the two instead.
 */
export interface Around {
  list: DisplayList;
  area: Rect;
  width: number;
  height: number;
  /** The items between them; undefined where nothing that changes shows. */
  range?: { from: number; to: number };
  /** Undefined the first time: they pay only for something that goes on changing. */
  under?: AnyCanvas;
  over?: AnyCanvas;
  idle?: number;
}

const same = (a: Rect, b: Rect) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
const canvasOf = (width: number, height: number): AnyCanvas => {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
};

/**
 * `raster` for a picture that's due only because something live in it has changed. Pass what it returned
 * for the same picture last time, unless anything else there has changed since.
 */
export function rasterLive(
  sheet: AnyCanvas,
  area: Rect,
  scale: number,
  list: DisplayList,
  size: { width: number; height: number },
  held?: Around,
): Around {
  const { width, height } = size;
  if (!held || held.list !== list || held.width !== width || held.height !== height || !same(held.area, area)) {
    raster(sheet, area, scale, list, size);
    return { list, area: { ...area }, width, height, range: liveRange(list, area) };
  }
  const { range } = held;
  if (!range) {
    raster(sheet, area, scale, list, size);
    return held;
  }
  clearTimeout(held.idle);
  held.idle = window.setTimeout(() => (held.under = held.over = undefined), 1000);
  if (!held.under || !held.over) {
    held.under = canvasOf(width, height);
    held.over = canvasOf(width, height);
    raster(held.under, area, scale, list, size, 0, area, { from: 0, to: range.from });
    raster(held.over, area, scale, list, size, 0, area, { from: range.to, to: list.ops.length });
  }
  const ctx = sheet.getContext('2d') as CanvasRenderingContext2D;
  const lay = (picture: AnyCanvas) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(picture, 0, 0);
  };
  if (sheet.width !== width) sheet.width = width;
  if (sheet.height !== height) sheet.height = height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  lay(held.under);
  raster(sheet, area, scale, list, size, 0, area, { ...range, onto: true });
  lay(held.over);
  return held;
}
