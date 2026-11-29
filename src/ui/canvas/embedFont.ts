/**
 * An exported picture is drawn from a standalone SVG, which can't use the page's web fonts:
 * without help its labels fall back to the system font (Segoe UI on Windows). This embeds the
 * diagram's fonts, in the one weight it uses, as data URLs in the SVG's stylesheet: Geist for
 * every label, and IBM Plex Mono for the edge labels' symbols (its dotted 0 neither reads as O
 * nor as ∅). Geist gets the edge labels' characters too, the next font in their stack.
 *
 * The files are the page's own self-hosted ones (`ui/fonts.ts`), split by script: only the
 * scripts the labels draw are embedded (Latin alone is Geist 13 KB, Plex Mono 15 KB), each with
 * its `unicode-range`. They come from the site, usually from the browser's cache (the page
 * preloads the Latin files), so nothing is sent elsewhere and the glyphs are the canvas's.
 * Neither font has Greek: ε is drawn in the system font, on the canvas too. When a file can't
 * be had in time, the picture keeps the system font for its characters.
 */
import geistCyrillicExt from '@fontsource/geist/files/geist-cyrillic-ext-500-normal.woff2?url';
import geistCyrillic from '@fontsource/geist/files/geist-cyrillic-500-normal.woff2?url';
import geistLatinExt from '@fontsource/geist/files/geist-latin-ext-500-normal.woff2?url';
import geistLatin from '@fontsource/geist/files/geist-latin-500-normal.woff2?url';
import geistVietnamese from '@fontsource/geist/files/geist-vietnamese-500-normal.woff2?url';
import geistRanges from '@fontsource/geist/unicode.json';
import plexCyrillicExt from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-cyrillic-ext-500-normal.woff2?url';
import plexCyrillic from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-cyrillic-500-normal.woff2?url';
import plexLatinExt from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-ext-500-normal.woff2?url';
import plexLatin from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2?url';
import plexVietnamese from '@fontsource/ibm-plex-mono/files/ibm-plex-mono-vietnamese-500-normal.woff2?url';
import plexRanges from '@fontsource/ibm-plex-mono/unicode.json';

export const LABEL_FONT = 'Geist';
export const SYMBOL_FONT = 'IBM Plex Mono';
export const FONT_WEIGHT = 500;
const FETCH_TIMEOUT_MS = 4000;
/** The diagram's edge labels, drawn in SYMBOL_FONT (diagramStyles.ts). */
const SYMBOL_TEXT = '.av-edge-label';

/** One script's file of a font: where it is served and the characters it covers. */
export interface FontFile {
  subset: string;
  url: string;
  /** As in CSS: `U+0000-00FF,U+0131,…`. */
  unicodeRange: string;
}

const SUBSETS = ['latin', 'latin-ext', 'cyrillic', 'cyrillic-ext', 'vietnamese'] as const;
type Subset = (typeof SUBSETS)[number];

function files(urls: Record<Subset, string>, ranges: Record<string, string>): FontFile[] {
  return SUBSETS.map((subset) => ({
    subset,
    url: urls[subset],
    unicodeRange: ranges[subset] ?? '',
  }));
}

/** Each embedded font's files, by family, in the order their rules are written. */
export const FONT_FILES: Record<string, FontFile[]> = {
  [LABEL_FONT]: files(
    {
      latin: geistLatin,
      'latin-ext': geistLatinExt,
      cyrillic: geistCyrillic,
      'cyrillic-ext': geistCyrillicExt,
      vietnamese: geistVietnamese,
    },
    geistRanges,
  ),
  [SYMBOL_FONT]: files(
    {
      latin: plexLatin,
      'latin-ext': plexLatinExt,
      cyrillic: plexCyrillic,
      'cyrillic-ext': plexCyrillicExt,
      vietnamese: plexVietnamese,
    },
    plexRanges,
  ),
};

/** Whether a `unicode-range` covers a code point. */
function covers(unicodeRange: string, codePoint: number): boolean {
  return unicodeRange.split(',').some((part) => {
    const [lo, hi = lo] = part.trim().replace(/^U\+/i, '').split('-');
    return codePoint >= parseInt(lo ?? '', 16) && codePoint <= parseInt(hi ?? '', 16);
  });
}

/** A family's files that draw at least one of `chars`. */
function filesFor(family: string, chars: string): FontFile[] {
  const points = [...chars].map((c) => c.codePointAt(0) ?? 0);
  return (FONT_FILES[family] ?? []).filter((f) => points.some((p) => covers(f.unicodeRange, p)));
}

/** File contents as base64, by URL; failures are dropped, so they are retried. */
const fetched = new Map<string, Promise<string | null>>();

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

async function fetchBase64(url: string): Promise<string | null> {
  try {
    const font = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!font.ok) return null;
    return toBase64(new Uint8Array(await font.arrayBuffer()));
  } catch {
    return null;
  }
}

function fileBase64(url: string): Promise<string | null> {
  let data = fetched.get(url);
  if (!data) {
    data = fetchBase64(url);
    fetched.set(url, data);
    void data.then((d) => {
      if (d === null) fetched.delete(url);
    });
  }
  return data;
}

/** The `@font-face` rules of a family's files for `chars`; files that fail are left out. */
async function fontFaces(family: string, chars: string): Promise<string[]> {
  const wanted = filesFor(family, chars);
  const data = await Promise.all(wanted.map((f) => fileBase64(f.url)));
  return wanted.flatMap((f, i) =>
    data[i]
      ? [
          `@font-face { font-family: '${family}'; font-style: normal; font-weight: ${FONT_WEIGHT}; ` +
            `unicode-range: ${f.unicodeRange}; ` +
            `src: url(data:font/woff2;base64,${data[i]}) format('woff2'); }`,
        ]
      : [],
  );
}

/** Forget fetched fonts (for tests). */
export function clearFontCache(): void {
  fetched.clear();
}

/** The distinct visible characters of some elements' text, sorted. */
function charsOf(elements: Iterable<Element>): string {
  const drawn = Array.from(elements, (t) => t.textContent).join('');
  return [...new Set(drawn)]
    .filter((c) => c.trim() !== '')
    .sort()
    .join('');
}

/**
 * Standalone SVG text (from `diagramToSvgString`) with its fonts embedded for the characters its
 * labels use; the text unchanged when there are none or no font file can be had.
 */
export async function withEmbeddedFont(svgText: string): Promise<string> {
  const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
  const style = doc.querySelector('style');
  const chars = charsOf(doc.querySelectorAll('text'));
  if (!style || chars === '') return svgText;
  const symbols = charsOf(doc.querySelectorAll(SYMBOL_TEXT));
  const found = await Promise.all([
    fontFaces(LABEL_FONT, chars),
    symbols === '' ? [] : fontFaces(SYMBOL_FONT, symbols),
  ]);
  const embedded = found.flat();
  if (embedded.length === 0) return svgText;
  style.textContent = `${embedded.join('\n')}\n${style.textContent}`;
  return new XMLSerializer().serializeToString(doc.documentElement);
}
