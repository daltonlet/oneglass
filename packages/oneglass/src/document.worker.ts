import type { BackdropReading } from './types';
import { documentSurface, type DirectMessage, type DirectReply } from './document-surface';
let target: ReturnType<typeof documentSurface> | undefined;
const reply = (data: DirectReply) => self.postMessage(data);
self.onmessage = ({ data }: MessageEvent<DirectMessage>) => {
  try {
    if (data.kind === 'open') {
      target = documentSurface(
        data.canvas,
        (report) => reply({ kind: 'frames', report }),
        (result) => reply({ kind: 'drawn', result, ack: false }),
      );
      data.canvas.addEventListener('webglcontextlost', () => reply({ kind: 'failed' }));
      reply({ kind: 'ready', maxTextureSize: target.maxTextureSize });
    } else if (!target) reply({ kind: 'failed' });
    else if (data.kind === 'strip') target.configure(data.strip);
    else if (data.kind === 'measure') target.measure(data.on);
    else if (data.kind === 'glyphs') {
      try {
        const redraw = target.glyphs(data.image);
        if (redraw?.drawn) reply({ kind: 'drawn', result: redraw, ack: false });
      } finally {
        data.image.close();
      }
    } else if (data.kind === 'tile') {
      try {
        const { stored, redraw } = target.tile(data.generation, data.index, data.image, data.at);
        reply({ kind: 'tile', generation: data.generation, index: data.index, stored });
        if (redraw?.drawn) reply({ kind: 'drawn', result: redraw, ack: false });
      } finally {
        data.image.close();
      }
    } else if (data.kind === 'chunk') {
      try {
        const redraw = target.chunk(data.layer, data.key, data.image);
        if (redraw?.drawn) reply({ kind: 'drawn', result: redraw, ack: false });
      } finally {
        data.image.close();
      }
    } else if (data.kind === 'drop') target.drop(data.layer, data.keys);
    else if (data.kind === 'tone') {
      const send = (reading: BackdropReading | undefined) => reply({ kind: 'tone', reading });
      try {
        target.tone(send);
      } catch {
        send(undefined);
      }
    }
    else reply({ kind: 'drawn', result: target.draw(data.view), ack: true });
  } catch {
    reply({ kind: 'failed' });
  }
};
