// Renders the 1200x630 link-preview images: og.html to public/og.png (the app) and
// certificate-og.html to public/certificate-og.png (the certificate page).
// Run: node docs/brand/og/render.mjs
// It stops before saving a picture if one of the fonts below didn't load (e.g. offline), so a
// fallback font never ends up in it.
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

// Each page, the picture it makes and the fonts it uses.
const PAGES = [
  ['./og.html', '../../../public/og.png', ['Geist 500', 'Geist 700']],
  [
    './certificate-og.html',
    '../../../public/certificate-og.png',
    ['Geist 400', 'Geist 600', 'IBM Plex Mono 500'],
  ],
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  for (const [source, target, fonts] of PAGES) {
    await page.goto(new URL(source, import.meta.url).href, { waitUntil: 'networkidle' });
    // `document.fonts.ready` resolves even when a font failed, so look at what loaded.
    const loaded = await page.evaluate(async () => {
      await document.fonts.ready;
      return [...document.fonts]
        .filter((face) => face.status === 'loaded')
        .map((face) => `${face.family.replaceAll('"', '')} ${face.weight}`);
    });
    const missing = fonts.filter((font) => !loaded.includes(font));
    if (missing.length > 0) {
      throw new Error(`${source}: ${missing.join(', ')} didn't load, so its picture wasn't saved`);
    }
    await page.screenshot({
      path: fileURLToPath(new URL(target, import.meta.url)),
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }
} finally {
  await browser.close();
}
