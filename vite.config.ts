import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** The Latin font files of `src/ui/fonts.ts` (Geist 400–700, IBM Plex Mono 400 and 500). */
const FIRST_SCREEN_FONT = /^assets\/(geist|ibm-plex-mono)-latin-\d00-normal-[\w-]+\.woff2$/;
const FIRST_SCREEN_FONT_COUNT = 6;

/**
 * Preloads the first screen's font files from the built HTML, so a first visit downloads them
 * alongside the script (the first render waits for them) instead of only once text asks for them.
 */
function preloadFonts(): Plugin {
  let base = '/';
  return {
    name: 'automotion:preload-fonts',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter((f) => FIRST_SCREEN_FONT.test(f));
        if (files.length !== FIRST_SCREEN_FONT_COUNT) {
          throw new Error(
            `preloadFonts: expected ${FIRST_SCREEN_FONT_COUNT} Latin font files, found ` +
              `${files.length} (${files.join(', ')}); update FIRST_SCREEN_FONT`,
          );
        }
        return files.sort().map((file) => ({
          tag: 'link',
          attrs: {
            rel: 'preload',
            href: base + file,
            as: 'font',
            type: 'font/woff2',
            crossorigin: true,
          },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: '/automotion/',
  plugins: [react(), preloadFonts()],
  // elkjs (~1.5 MB) can't be split further; it is loaded lazily on the first Tidy.
  build: { chunkSizeWarningLimit: 1600 },
  test: {
    environment: 'jsdom',
    setupFiles: ['src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', 'dist/**', 'e2e/**', '.claude/**', '.superpowers/**', 'docs/**'],
  },
});
