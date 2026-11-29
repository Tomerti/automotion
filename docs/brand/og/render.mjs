// Renders the 1200x630 link-preview images: og.html to public/og.png (the app) and
// certificate-og.html to public/certificate-og.png (the certificate page).
// Run: node docs/brand/og/render.mjs
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PAGES = [
  ['./og.html', '../../../public/og.png'],
  ['./certificate-og.html', '../../../public/certificate-og.png'],
];

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    deviceScaleFactor: 1,
  });
  for (const [source, target] of PAGES) {
    await page.goto(new URL(source, import.meta.url).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: fileURLToPath(new URL(target, import.meta.url)),
      clip: { x: 0, y: 0, width: 1200, height: 630 },
    });
  }
} finally {
  await browser.close();
}
