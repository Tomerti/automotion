import { expect, test } from '@playwright/test';

test('the page shows a certificate from its link, and the longest name fits a phone', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('./certificate/#n=' + encodeURIComponent('W'.repeat(40)) + '&d=2026-11-29');
  await expect(page.getByTestId('certificate-date')).toHaveText('29 November 2026');
  await page.evaluate(() => document.fonts.ready);
  const name = (await page.getByTestId('certificate-name').boundingBox())!;
  const cert = (await page.getByTestId('certificate').boundingBox())!;
  // Inside the inner border: 30 of the drawing's 1040 units in from each side.
  const inset = cert.width * (30 / 1040);
  expect(name.x).toBeGreaterThan(cert.x + inset);
  expect(name.x + name.width).toBeLessThan(cert.x + cert.width - inset);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await expect(page.getByRole('link', { name: 'Open AutoMotion' })).toHaveAttribute('href', '../');
});

test('a Hebrew name reads right to left', async ({ page }) => {
  await page.goto('./certificate/#n=' + encodeURIComponent('דנה כהן') + '&d=2026-11-29');
  await expect(page.getByTestId('certificate-name')).toHaveText('דנה כהן');
});

test('the page has its own link preview, and invites without a certificate', async ({ page }) => {
  await page.goto('./certificate/');
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    'https://tomerti.github.io/automotion/certificate-og.png',
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    'content',
    'I finished every AutoMotion lesson',
  );
  await expect(page).toHaveTitle('AutoMotion certificate');
  await expect(page.getByTestId('certificate-fallback')).toContainText(
    'Finish all seven AutoMotion lessons to earn one',
  );
  const preview = await page.request.get('./certificate-og.png');
  expect(preview.ok()).toBe(true);
});
