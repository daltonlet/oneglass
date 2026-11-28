// Read the actual page offsets while scrolling. An event can arrive between page animation callbacks.
export function scrollSampler(sample: () => boolean) {
  const channel = new MessageChannel();
  let active = false,
    deadline = 0,
    raf = 0,
    timer = 0,
    phase = 0,
    interval = 1000 / 60,
    generation = 0;
  function stop() {
    active = false;
    generation++;
    cancelAnimationFrame(raf);
    clearTimeout(timer);
  }
  function read() {
    if (!active || document.hidden) {
      stop();
      return;
    }
    const now = performance.now();
    if (sample()) deadline = now + 140;
    if (now >= deadline) stop();
  }
  function anchor(time: number) {
    if (!active) return;
    const dt = time - phase;
    if (dt >= 6 && dt <= 34) interval = interval * 0.8 + dt * 0.2;
    phase = time;
    read();
    if (active) raf = requestAnimationFrame(anchor);
  }
  channel.port1.onmessage = ({ data }: MessageEvent<number>) => {
    if (!active || data !== generation) return;
    const now = performance.now(),
      step = Math.max(1000 / 120, interval / 2);
    const next = phase + (Math.floor((now - phase) / step) + 1) * step;
    // Clamp the delay so coarse or rounded clocks can't produce a tight polling loop.
    timer = window.setTimeout(
      () => {
        read();
        if (active) channel.port2.postMessage(generation);
      },
      Math.max(2, next - now),
    );
  };
  return {
    wake() {
      if (document.hidden) return;
      deadline = performance.now() + 140;
      if (active) {
        read();
        return;
      }
      active = true;
      phase = performance.now();
      read();
      raf = requestAnimationFrame(anchor);
      channel.port2.postMessage(generation);
    },
    stop,
    /** The display clock this sampler is locked to, on the shared `timeOrigin` timeline. */
    clock: () => ({ phase: performance.timeOrigin + phase, interval }),
    dispose() {
      stop();
      channel.port1.close();
      channel.port2.close();
    },
  };
}
