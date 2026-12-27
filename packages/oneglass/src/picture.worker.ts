import type { PictureJob, PictureReply } from './pictures';

/**
 * Decodes large pictures at the size they're shown (see `pictures.ts`), one at a time: a full decode
 * of a 5000 × 5000 picture holds 100 MB.
 */
const reply = (data: PictureReply, transfer: Transferable[] = []) => self.postMessage(data, { transfer });
let queue = Promise.resolve();
self.onmessage = ({ data }: MessageEvent<PictureJob>) => {
  queue = queue.then(async () => {
    try {
      // The page has just loaded it, so it comes from the browser's cache, however short-lived there.
      const response = await fetch(data.url, { cache: 'force-cache', mode: data.mode, credentials: data.credentials });
      if (!response.ok) throw Error(String(response.status));
      const blob = await response.blob();
      const image = await createImageBitmap(blob, data.width ? { resizeWidth: data.width, resizeQuality: 'high' } : {});
      reply({ id: data.id, image }, [image]);
    } catch {
      reply({ id: data.id });
    }
  });
};
