import { makeOptics } from './optics';
import type { RenderJob } from './types';

type Message =
  | { kind: 'probe' }
  | { kind: 'drop'; id: number }
  | { kind: 'draw'; job: RenderJob; image?: ImageBitmap };
let surface: OffscreenCanvas;
let optics: ReturnType<typeof makeOptics>;
self.onmessage = ({ data }: MessageEvent<Message>) => {
  try {
    if (data.kind === 'probe') {
      surface = new OffscreenCanvas(1, 1);
      optics = makeOptics(surface);
      surface.addEventListener('webglcontextlost', () => self.postMessage({ kind: 'failed' }));
      self.postMessage({ kind: 'ready' });
    } else if (data.kind === 'drop') optics.drop(data.id);
    else {
      try {
        optics.draw(data.job, data.image);
      } finally {
        data.image?.close();
      }
      const frame = surface.transferToImageBitmap();
      self.postMessage({ kind: 'frame', frame }, { transfer: [frame] });
    }
  } catch {
    self.postMessage({ kind: 'failed' });
  }
};
