// Read the actual page offsets while scrolling. An event can arrive between page animation callbacks.
const SAMPLES_PER_FRAME = 2,
  LEAD_MS = 1;
export function scrollSampler(sample: () => boolean) {
  const channel = new MessageChannel();
  let active = false,
    deadline = 0,
    raf = 0,
    timer = 0,
    phase = 0,
    interval = 1000 / 60,
    // The time the pending read was scheduled for.
    target = 0,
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
    // Rida's schedule: two reads per display frame, each a millisecond before its half-frame slot,
    // phase-locked to animation-frame times. Safari can deliver a new position at any point in
    // a frame; one read per frame at 120 Hz misses those that land just after it. The next read
    // is at least half a slot after the last one, since iOS rounds performance.now() to the
    // millisecond.
    const now = performance.now(),
      slot = interval / SAMPLES_PER_FRAME,
      from = Math.max(now, target + slot / 2);
    target = phase + Math.ceil((from - phase + LEAD_MS) / slot) * slot - LEAD_MS;
    timer = window.setTimeout(
      () => {
        read();
        if (active) channel.port2.postMessage(generation);
      },
      Math.max(0, target - now),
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
