// Evaluated by the browser tests against the running vanilla entry point.
async ({ samples = 144, spacing = 12, slowUpload = 0 } = {}) => {
  const { engine } = await import('/playground/navbar.ts');
  const header = document.querySelector('#navbar');
  const canvas = () => header.querySelector('canvas');
  const tick = () => new Promise((resolve) => requestAnimationFrame(resolve));
  scrollTo(0, 0);
  await document.fonts.ready;
  for (
    let i = 0;
    i < 180 && (!canvas() || !engine.stats().presented || getComputedStyle(canvas()).visibility === 'hidden');
    i++
  )
    await tick();
  for (let i = 0; i < 8; i++) await tick();
  const original = window.createImageBitmap;
  if (slowUpload && original)
    window.createImageBitmap = async (...args) => {
      const image = await original.apply(window, args);
      await new Promise((resolve) => setTimeout(resolve, slowUpload));
      return image;
    };
  const start = engine.stats();
  const intervals = [],
    hiddenAt = [];
  let prev = 0,
    prevY = scrollY,
    changes = 0;
  try {
    for (let i = 0; i < samples; i++) {
      const time = await tick();
      if (prev) intervals.push(time - prev);
      prev = time;
      if (getComputedStyle(canvas()).visibility === 'hidden') hiddenAt.push(i);
      if (prevY !== scrollY) changes++;
      prevY = scrollY;
      scrollTo(0, (i <= samples * 0.65 ? i : 2 * Math.floor(samples * 0.65) - i) * spacing);
    }
    await new Promise((resolve) => setTimeout(resolve, 220));
    const end = engine.stats();
    intervals.sort((a, b) => a - b);
    return {
      backend: end.backend,
      path: canvas()?.dataset.presentation || 'bitmap-copy',
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      samples,
      observedScrollChanges: changes,
      hiddenSamples: hiddenAt.length,
      reads: end.sceneReads - start.sceneReads,
      rasters: end.rasterizations - start.rasterizations,
      presented: end.presented - start.presented,
      discarded: end.discarded - start.discarded,
      pageIntervalP50: +intervals[Math.floor(intervals.length * 0.5)].toFixed(1),
      pageIntervalP95: +intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
    };
  } finally {
    window.createImageBitmap = original;
  }
};
