import type { GlassScene } from '../src/lib/liquid-glass/index';

export function attachPrint(scene: GlassScene, canvas: HTMLCanvasElement, playing: boolean) {
  const ctx = canvas.getContext('2d')!,
    source = scene.registerSource(canvas);
  let frame = 0,
    last = -100,
    visible = false;
  function tick(t: number) {
    if (t - last >= 40 || !playing) {
      ctx.fillStyle = '#153c92';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#e9ff88';
      const phase = playing ? t * 0.024 : 0;
      for (let x = -32; x < canvas.width + 32; x += 26) ctx.fillRect(x + (phase % 26), 0, 5, canvas.height);
      source.invalidate();
      last = t;
    }
    if (playing && visible && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    if (visible && !document.hidden) tick(performance.now());
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  tick(0);
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    document.removeEventListener('visibilitychange', sync);
    source.dispose();
  };
}
