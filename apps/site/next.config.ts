import type { NextConfig } from 'next';

const config: NextConfig = {
  // The demos share their markup, styles and tuner with the vanilla playground at the repo root.
  experimental: { externalDir: true },
};

export default config;
