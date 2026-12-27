import { copyFile, writeFile } from 'node:fs/promises';
import { defineConfig, type Options } from 'tsup';
import type { Plugin } from 'esbuild';
import { fallbackCss } from './src/fallback-css';
import pkg from './package.json' with { type: 'json' };

/**
 * The source spawns its workers as `new Worker(new URL('./render.worker.ts', import.meta.url))`,
 * which the playground serves directly. In the package the workers are built next to the main
 * bundle as `.js`, and an app's bundler (webpack, Turbopack, Vite) finds the same pattern there and
 * bundles each worker for itself.
 */
const workerUrls: Plugin = {
  name: 'worker-urls',
  setup(build) {
    build.onLoad({ filter: /\.ts$/ }, async (args) => {
      const { readFile } = await import('node:fs/promises');
      const source = await readFile(args.path, 'utf8');
      if (!source.includes('.worker.ts')) return;
      return { contents: source.replace(/\.worker\.ts(['"])/g, '.worker.js$1'), loader: 'ts' };
    });
  },
};

/**
 * The React entry imports the core by the package's own name, so its types refer to the core's
 * rather than copying them; its code imports the core's file, so both share one engine module.
 */
const sharedCore: Plugin = {
  name: 'shared-core',
  setup(build) {
    build.onResolve({ filter: /^oneglass$/ }, () => ({ path: './index.js', external: true }));
  },
};

const common: Options = {
  format: ['esm'],
  target: 'es2022',
  platform: 'browser',
  sourcemap: true,
  treeshake: true,
  splitting: false,
  // The debug panel and its report name the version.
  define: { __ONEGLASS_VERSION__: JSON.stringify(pkg.version) },
};

export default defineConfig([
  {
    // The core and its workers in one build, so a rebuild always writes them together. Each
    // entry is bundled on its own (no splitting): the workers are self-contained module scripts.
    ...common,
    entry: {
      index: 'src/index.ts',
      'render.worker': 'src/render.worker.ts',
      'document.worker': 'src/document.worker.ts',
      'picture.worker': 'src/picture.worker.ts',
    },
    dts: { entry: { index: 'src/index.ts' } },
    esbuildPlugins: [workerUrls],
    async onSuccess() {
      await copyFile('src/controls.css', 'dist/controls.css');
      // The fallback's one source is the engine's own copy, which it adds to the page by default.
      await writeFile(
        'dist/fallback.css',
        `/* OneGlass fallback (see fallback-css.ts in the source). */\n${fallbackCss}`,
      );
    },
  },
  {
    ...common,
    entry: { react: 'src/react/index.tsx' },
    dts: true,
    external: ['react', 'react/jsx-runtime', 'oneglass'],
    esbuildPlugins: [sharedCore],
    // Rollup's tree-shaking pass would strip the banner below.
    treeshake: false,
    // esbuild drops module directives when bundling; Next.js needs this one to treat the entry as
    // client code it can render on the server and hydrate.
    banner: { js: "'use client';" },
  },
]);
