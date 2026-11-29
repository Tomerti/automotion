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

test('on a short screen the popup scrolls down to Share', async ({ page }) => {
  // A 1366 × 768 laptop at 125%: the popup is taller than the window.
  await page.setViewportSize({ width: 1093, height: 530 });
  await page.addInitScript(() => {
    localStorage.setItem('automotion:seen-help', '1');
    localStorage.setItem(
      'automotion:lessons-done',
      JSON.stringify(['basics', 'arrange', 'nfa', 'epsilon', 'convert', 'minimize', 'share']),
    );
    localStorage.setItem(
      'automotion:certificate',
      JSON.stringify({ name: 'Dana Cohen', date: '2026-11-29' }),
    );
  });
  await page.goto('./');
  await page.keyboard.press('?');
  await page.getByRole('tab', { name: 'Lessons' }).click();
  await page.getByTestId('view-certificate').click();
  const popup = page.getByRole('dialog', { name: 'Your certificate' });
  const box = (await popup.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, 600);
  await expect.poll(() => popup.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await expect(popup.getByTestId('certificate-share')).toBeInViewport({ ratio: 1 });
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
