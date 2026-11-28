/*
 * The page's fonts, self-hosted: Geist for names and prose, IBM Plex Mono for input symbols
 * (theme.css). The same weights Google Fonts used to serve, each split by script with
 * `unicode-range`, so only the subsets a page draws are fetched. `vite.config.ts` preloads the
 * Latin files from the HTML, so a first visit downloads them alongside the script.
 */
import '@fontsource/geist/400.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';

/** The faces the first screen is drawn in (their Latin subsets: the ones preloaded). */
const FIRST_SCREEN = [
  '400 1em Geist',
  '500 1em Geist',
  '600 1em Geist',
  '700 1em Geist',
  '400 1em "IBM Plex Mono"',
  '500 1em "IBM Plex Mono"',
];

/** How long the first render waits at most: the longest a browser hides text for a font. */
export const FONT_WAIT_MS = 3000;

/**
 * Resolves once the first screen's fonts are loaded (at once when they are cached), or after
 * `capMs` if they are slow or fail, so the page is never held blank for long. Rendering only
 * then keeps a first visit from painting in the fallback fonts and swapping a moment later.
 */
export function firstScreenFonts(capMs = FONT_WAIT_MS): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return Promise.resolve();
  const loaded = Promise.all(FIRST_SCREEN.map((font) => document.fonts.load(font))).then(
    () => undefined,
    () => undefined,
  );
  const cap = new Promise<void>((resolve) => setTimeout(resolve, capMs));
  return Promise.race([loaded, cap]);
}
