import { expect, test, type Page } from '@playwright/test';
import { FIXTURES, item, openApp } from './helpers.ts';

const NEW_ISSUE = 'https://github.com/Tomerti/automotion/issues/new?';

/**
 * Click, and return the GitHub URL the new tab asked for. Nothing is loaded from GitHub: the
 * request is caught and aborted (an aborted tab's own URL is an error page's).
 */
async function popupFrom(page: Page, click: () => Promise<void>): Promise<URL> {
  let resolve: (url: string) => void = () => {};
  const requested = new Promise<string>((r) => (resolve = r));
  await page.context().route('https://github.com/**', (route) => {
    resolve(route.request().url());
    return route.abort();
  });
  const popup = page.waitForEvent('popup');
  await click();
  await popup;
  return new URL(await requested);
}

async function feedback(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Send feedback' }).click();
  await page.getByRole('menuitem', { name }).click();
}

test('Report a bug opens a prefilled issue whose link opens the same automaton', async ({
  page,
  browser,
}) => {
  await openApp(page, { clear: true });
  await page.getByLabel('Import file').setInputFiles(FIXTURES);
  await item(page, 'Ends in ab (NFA)').click();
  await expect(page.getByTestId('state-q_3')).toBeVisible();

  await feedback(page, 'Report a bug');
  const dialog = page.getByRole('dialog', { name: 'Report a bug' });
  await expect(
    dialog.getByRole('checkbox', { name: 'Include a link to “Ends in ab (NFA)” so the bug can be seen' }),
  ).toBeChecked();
  const url = await popupFrom(page, () =>
    dialog.getByRole('button', { name: 'Continue to GitHub' }).click(),
  );
  await expect(dialog).toBeHidden();
  expect(url.href.startsWith(NEW_ISSUE)).toBe(true);
  expect(url.searchParams.get('template')).toBe('bug.yml');
  expect(url.searchParams.get('version')).toMatch(/^\d+\.\d+\.\d+$/);
  const link = url.searchParams.get('automaton') ?? '';
  expect(link).toContain('#a=');

  // The link in the report opens the automaton, as Share link's does.
  const context = await browser.newContext();
  const fresh = await context.newPage();
  await fresh.goto(link);
  await expect(fresh.getByTestId('state-q_3')).toBeVisible();
  await context.close();
});

test('Suggest an idea opens the idea template', async ({ page }) => {
  await openApp(page, { clear: true });
  const url = await popupFrom(page, () => feedback(page, 'Suggest an idea'));
  expect(url.href.startsWith(NEW_ISSUE)).toBe(true);
  expect(url.searchParams.get('template')).toBe('idea.yml');
});

for (const width of [761, 900, 1024, 1100]) {
  test(`at ${width} px a long name leaves Send feedback on screen`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openApp(page, { clear: true });
    await page.getByTitle('Rename').click();
    const input = page.getByLabel('Automaton name');
    await input.fill('A very long automaton name, forty chars');
    await input.press('Enter');

    for (const name of ['Send feedback', 'AutoMotion on GitHub']) {
      const box = (await page.getByRole(name === 'Send feedback' ? 'button' : 'link', { name }).boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth).toBeLessThanOrEqual(width);
  });
}

test.describe('on a 320 px phone', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('the feedback button shares the first row with a long name', async ({ page }) => {
    await openApp(page, { clear: true });
    await page.getByRole('button', { name: 'Untitled' }).click();
    const input = page.getByLabel('Automaton name');
    await input.fill('A very long automaton name, forty chars');
    await input.press('Enter');

    const box = async (name: string) =>
      (await page.getByRole('button', { name, exact: true }).boundingBox())!;
    const send = await box('Send feedback');
    const controls = await box('Controls');
    const name = await box('A very long automaton name, forty chars');
    const toolbar = (await page.locator('.av-toolbar').boundingBox())!;
    const middle = (b: { y: number; height: number }): number => b.y + b.height / 2;
    expect(Math.abs(middle(send) - middle(controls))).toBeLessThan(2);
    expect(Math.abs(middle(send) - middle(name))).toBeLessThan(4);
    expect(send.y + send.height).toBeLessThanOrEqual(toolbar.y);
    expect(send.x + send.width).toBeLessThanOrEqual(320);
  });
});
