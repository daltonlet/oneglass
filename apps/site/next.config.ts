import type { NextConfig } from 'next';

const config: NextConfig = {
  // The demos share their markup, styles and tuner with the vanilla playground at the repo root.
  experimental: { externalDir: true },
  // Strict Mode's doubled renders and effects (development only) made device checks of the
  // showcase in `next dev` heavier than the page is.
  reactStrictMode: false,
};

export default config;
