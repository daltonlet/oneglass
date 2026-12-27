/**
 * Large pictures, decoded away from the page.
 *
 * Browsers decode a picture for the page on threads of their own, but `drawImage` decodes it right
 * there, at its full size: in WebKit a 5000 × 5000 logo shown 93 px tall held the page for 90 ms the
 * first time it came under glass. (`img.decode()` and `createImageBitmap(img)` don't help: the first
 * decodes a copy that the canvas doesn't use, the second waits for it.) So a picture with many more
 * pixels than a frame has time for is decoded in a worker, from the browser's cache, at about the size
 * it's shown at, and the glass draws that. Until it's there the glass does without the picture, and
 * then hears of it as of an image that has just loaded.
 */
export interface PictureJob {
  id: number;
  url: string;
  /** Pixels across to scale it to, or 0 for its own size. */
  width: number;
  mode: RequestMode;
  credentials: RequestCredentials;
}
export interface PictureReply {
  id: number;
  image?: ImageBitmap;
}
interface Picture {
  image?: ImageBitmap;
  /** The width it was last asked for at (0: its own), and whether a reply is still due. */
  asked?: number;
  due: boolean;
  /** It can't be had this way (another origin's, a policy, a format): the element is drawn itself. */
  failed: boolean;
  /** Elements that wait for it. */
  waiting: Set<HTMLImageElement>;
  usedAt: number;
}

// Pictures of this many pixels and up: about 7 ms of decoding on an M3, more on a phone.
const LARGE = 2_000_000;
// Decoded pixels kept (4 bytes each); past that the ones not drawn for a while go.
const KEPT = 16_000_000;
const STALE_MS = 5000;
// The worker goes too once it has had nothing to do for this long.
const IDLE_MS = 10_000;

/** How long glass that hasn't shown yet waits for large pictures under it, from when it was attached. */
export const PICTURE_WAIT_MS = 600;

const pictures = new Map<string, Picture>();
const listeners = new Set<(waiting: ReadonlySet<HTMLImageElement>) => void>();
const jobs = new Map<number, string>();
let worker: Worker | undefined,
  workerless = false,
  nextJob = 0,
  idle: ReturnType<typeof setTimeout> | undefined,
  missed = 0,
  arrived = 0;

/** Calls `listener` with the elements a picture was missing from, once it's there. */
export function onPicture(listener: (waiting: ReadonlySet<HTMLImageElement>) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
/** How often a picture was left out, or drawn too small, while the right one is on its way. */
export const picturesMissed = () => missed;
/** How many have come. */
export const picturesArrived = () => arrived;

function settle(url: string, image?: ImageBitmap) {
  const picture = pictures.get(url);
  if (!picture) return image?.close();
  picture.due = false;
  arrived++;
  const [element] = picture.waiting;
  // A copy of another shape was turned: its orientation is in the file, and this browser left it at that.
  const turned = image && element && Math.abs(image.width / image.height / (element.naturalWidth / element.naturalHeight) - 1) > 0.05;
  if (turned) {
    image.close();
    picture.failed = true;
  } else if (image) {
    picture.image?.close();
    picture.image = image;
  } else if (!picture.image) picture.failed = true;
  const { waiting } = picture;
  picture.waiting = new Set();
  if (waiting.size) for (const listener of listeners) listener(waiting);
}
function retire() {
  worker?.terminate();
  worker = undefined;
}
function giveUp() {
  workerless = true;
  retire();
  for (const url of [...jobs.values()]) settle(url);
  jobs.clear();
}
function ask(url: string, picture: Picture, width: number, element: HTMLImageElement) {
  if (workerless) return void (picture.failed = true);
  try {
    if (!worker) {
      worker = new Worker(new URL('./picture.worker.ts', import.meta.url), { type: 'module' });
      worker.onerror = giveUp;
      worker.onmessage = ({ data }: MessageEvent<PictureReply>) => {
        const from = jobs.get(data.id);
        jobs.delete(data.id);
        clearTimeout(idle);
        if (!jobs.size) idle = setTimeout(retire, IDLE_MS);
        if (from === undefined) data.image?.close();
        else settle(from, data.image);
      };
    }
    clearTimeout(idle);
    const own = new URL(url, location.href).origin === location.origin || /^(blob|data):/.test(url);
    const job: PictureJob = {
      id: ++nextJob,
      url: new URL(url, location.href).href,
      width,
      mode: own ? 'same-origin' : 'cors',
      credentials: own || element.crossOrigin === 'use-credentials' ? 'include' : 'omit',
    };
    worker.postMessage(job);
    jobs.set(job.id, url);
    picture.asked = width;
    picture.due = true;
  } catch {
    giveUp();
    picture.failed = true;
  }
}
function trim() {
  const now = performance.now();
  let held = 0;
  for (const { image } of pictures.values()) held += image ? image.width * image.height : 0;
  // (In the order they were last drawn.)
  for (const [url, picture] of pictures) {
    if (held <= KEPT) return;
    if (!picture.image || picture.due || now - picture.usedAt < STALE_MS) continue;
    held -= picture.image.width * picture.image.height;
    picture.image.close();
    pictures.delete(url);
  }
}
/**
 * What to draw for `element` where it covers `width` canvas pixels across: the element itself, a
 * smaller copy, or undefined while that's being decoded.
 */
export function pictureFor(element: HTMLImageElement, width: number): HTMLImageElement | ImageBitmap | undefined {
  const { naturalWidth, naturalHeight, currentSrc: url } = element;
  if (naturalWidth * naturalHeight < LARGE || !url || typeof Worker !== 'function' || typeof createImageBitmap !== 'function')
    return element;
  let picture = pictures.get(url);
  if (picture) pictures.delete(url);
  else picture = { due: false, failed: false, waiting: new Set(), usedAt: 0 };
  pictures.set(url, picture);
  picture.usedAt = performance.now();
  if (picture.failed) return element;
  // In steps of two, so one that grows a little (a zoom, a resize) isn't decoded again and again.
  const step = 2 ** Math.ceil(Math.log2(Math.max(64, width)));
  const want = step < naturalWidth ? step : 0;
  const { image } = picture;
  const enough = image && image.width >= Math.min(width, naturalWidth) * 0.99;
  if (!enough && picture.asked !== want) {
    ask(url, picture, want, element);
    trim();
    if (picture.failed) return element;
  }
  // (Asked for and answered, but no larger: that's all there is of it.)
  if (enough || !picture.due) return image;
  picture.waiting.add(element);
  missed++;
  return image;
}
