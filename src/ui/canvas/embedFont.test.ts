import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearFontCache,
  FONT_FILES,
  LABEL_FONT,
  SYMBOL_FONT,
  withEmbeddedFont,
  type FontFile,
} from './embedFont';

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg"><style>.a { fill: red; }</style>' +
  '<g><text>q<tspan>1</tspan></text><text>a, b</text></g></svg>';
/** A state label and an edge label, as the diagram draws them. */
const WITH_EDGE =
  '<svg xmlns="http://www.w3.org/2000/svg"><style>.a { fill: red; }</style>' +
  '<g><text class="av-state-label">q</text><text class="av-edge-label">ε,0</text></g></svg>';
/** A Cyrillic state name, and an edge label of ε only. */
const CYRILLIC =
  '<svg xmlns="http://www.w3.org/2000/svg"><style>.a { fill: red; }</style>' +
  '<g><text class="av-state-label">ж</text><text class="av-edge-label">ε</text></g></svg>';

function file(family: string, subset: string): FontFile {
  const found = FONT_FILES[family]?.find((f) => f.subset === subset);
  if (!found) throw new Error(`no ${family} ${subset}`);
  return found;
}

/** Distinct bytes per file, so a face shows which file it holds. */
const bytesOf = (url: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(url.slice(-12));
const base64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));

let fetchMock: ReturnType<typeof vi.fn>;

/** fetch answering the font files; `fail` breaks one, for `only` that family's files when given. */
function stubFetch(fail?: 'status' | 'network', only?: string): void {
  fetchMock = vi.fn(async (url: string) => {
    const family = Object.keys(FONT_FILES).find((f) => FONT_FILES[f]!.some((s) => s.url === url));
    if (!family) throw new Error(`unexpected ${url}`);
    const broken = fail !== undefined && (only === undefined || only === family);
    if (broken && fail === 'network') throw new TypeError('Failed to fetch');
    return new Response(bytesOf(url), { status: broken ? 404 : 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
}

const requested = (): string[] => fetchMock.mock.calls.map((c) => String(c[0]));

const face = (family: string, subset: string): string => {
  const f = file(family, subset);
  return (
    `@font-face { font-family: '${family}'; font-style: normal; font-weight: 500; ` +
    `unicode-range: ${f.unicodeRange}; ` +
    `src: url(data:font/woff2;base64,${base64(bytesOf(f.url))}) format('woff2'); }`
  );
};

beforeEach(clearFontCache);
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('FONT_FILES', () => {
  it('lists the self-hosted weight 500 files of both fonts, by script', () => {
    for (const family of [LABEL_FONT, SYMBOL_FONT]) {
      expect(FONT_FILES[family]!.map((f) => f.subset)).toEqual([
        'latin',
        'latin-ext',
        'cyrillic',
        'cyrillic-ext',
        'vietnamese',
      ]);
    }
    expect(file(LABEL_FONT, 'latin').url).toMatch(/geist-latin-500-normal.*\.woff2$/);
    expect(file(SYMBOL_FONT, 'cyrillic').url).toMatch(
      /ibm-plex-mono-cyrillic-500-normal.*\.woff2$/,
    );
    expect(file(LABEL_FONT, 'latin').unicodeRange).toMatch(/^U\+0000-00FF,/);
  });
});

describe('withEmbeddedFont', () => {
  it('fetches only the scripts the labels draw, from the site itself, and no Plex Mono without edge labels', async () => {
    stubFetch();
    await withEmbeddedFont(SVG);
    expect(requested()).toEqual([file(LABEL_FONT, 'latin').url]);
    expect(requested().every((url) => !/^https?:/.test(url))).toBe(true);
  });

  it('fetches IBM Plex Mono for the edge labels’ scripts, and Geist for them too', async () => {
    stubFetch();
    await withEmbeddedFont(CYRILLIC);
    expect(requested()).toEqual([file(LABEL_FONT, 'cyrillic').url]); // ε is in neither font
    clearFontCache();
    stubFetch();
    await withEmbeddedFont(
      CYRILLIC.replace('<text class="av-edge-label">ε', '<text class="av-edge-label">ж'),
    );
    expect(requested()).toEqual([
      file(LABEL_FONT, 'cyrillic').url,
      file(SYMBOL_FONT, 'cyrillic').url,
    ]);
  });

  it('puts the font into the stylesheet as a data URL with its range, keeping the rest', async () => {
    stubFetch();
    const text = await withEmbeddedFont(SVG);
    expect(text).toContain(`<style>${face(LABEL_FONT, 'latin')}\n.a { fill: red; }</style>`);
    expect(text).toContain('<text>q<tspan>1</tspan></text>');
    expect(text.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  });

  it('embeds both fonts when there are edge labels, Geist first', async () => {
    stubFetch();
    const text = await withEmbeddedFont(WITH_EDGE);
    expect(text).toContain(
      `<style>${face(LABEL_FONT, 'latin')}\n${face(SYMBOL_FONT, 'latin')}\n.a { fill: red; }</style>`,
    );
  });

  it('keeps the font it could fetch when the other one fails', async () => {
    stubFetch('status', SYMBOL_FONT);
    const text = await withEmbeddedFont(WITH_EDGE);
    expect(text).toContain(`<style>${face(LABEL_FONT, 'latin')}\n.a { fill: red; }</style>`);
  });

  it('fetches each file once', async () => {
    stubFetch();
    await withEmbeddedFont(WITH_EDGE);
    await withEmbeddedFont(SVG);
    expect(fetchMock).toHaveBeenCalledTimes(2); // Geist's and Plex Mono's Latin files
  });

  it.each(['status', 'network'] as const)(
    'leaves the SVG as it was when the fetch fails (%s), and tries again next time',
    async (fail) => {
      stubFetch(fail);
      expect(await withEmbeddedFont(SVG)).toBe(SVG);
      const calls = fetchMock.mock.calls.length;
      await withEmbeddedFont(SVG);
      expect(fetchMock.mock.calls.length).toBeGreaterThan(calls);
    },
  );

  it('fetches nothing for a diagram without labels', async () => {
    stubFetch();
    const empty = '<svg xmlns="http://www.w3.org/2000/svg"><style>.a {}</style><g/></svg>';
    expect(await withEmbeddedFont(empty)).toBe(empty);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
