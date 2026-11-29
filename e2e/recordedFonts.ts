import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';

/**
 * Exports embed fonts fetched from Google Fonts (`src/ui/canvas/embedFont.ts`), giving up after
 * 4 s and keeping the system font. A live fetch made the picture specs flaky: on a cold network a
 * first request took past 4 s, so one export had the font and the next didn't. These specs test
 * the app, not Google, so its answers are served from `fixtures/fonts/`, recorded from Google.
 *
 * Re-record (after the fixture automaton's characters or the font requests change) with
 * `RECORD_FONTS=1 npx playwright test e2e/copy-image.spec.ts --workers=1`.
 */

const DIR = fileURLToPath(new URL('./fixtures/fonts/', import.meta.url));
const MANIFEST = `${DIR}manifest.json`;
const RECORD = !!process.env.RECORD_FONTS;

interface Recording {
  file: string;
  contentType: string;
}

function manifest(): Record<string, Recording> {
  return existsSync(MANIFEST)
    ? (JSON.parse(readFileSync(MANIFEST, 'utf8')) as Record<string, Recording>)
    : {};
}

/**
 * Answer the page's Google Fonts requests from the recordings. Returns the URLs it had none for
 * (answered 404, so the export falls back to the system font): a spec expects it to stay empty.
 */
export async function serveRecordedFonts(page: Page): Promise<string[]> {
  const unrecorded: string[] = [];
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, async (route) => {
    const url = route.request().url();
    if (RECORD) {
      const response = await route.fetch({ timeout: 30_000 });
      const body = await response.body();
      const contentType = response.headers()['content-type'] ?? 'application/octet-stream';
      const ext = contentType.includes('css') ? '.css' : contentType.includes('woff2') ? '.woff2' : '';
      const file = `${createHash('sha256').update(url).digest('hex').slice(0, 16)}${ext}`;
      mkdirSync(DIR, { recursive: true });
      writeFileSync(`${DIR}${file}`, body);
      writeFileSync(
        MANIFEST,
        `${JSON.stringify({ ...manifest(), [url]: { file, contentType } }, null, 2)}\n`,
      );
      await route.fulfill({ response, body });
      return;
    }
    const recording = manifest()[url];
    if (!recording) {
      unrecorded.push(url);
      await route.fulfill({ status: 404 });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: recording.contentType,
      headers: { 'access-control-allow-origin': '*' },
      body: readFileSync(`${DIR}${recording.file}`),
    });
  });
  return unrecorded;
}
