import { expect, test, type Page } from '@playwright/test';
import { item, openApp } from './helpers.ts';

async function openRegexDialog(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'or build one from a regex' }).click();
}

test('from regex fills the empty canvas with the minimal DFA, no new history entry', async ({
  page,
}) => {
  await openApp(page, { clear: true });
  const items = page.getByRole('navigation', { name: 'History' }).getByTestId('history-item');
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  const count = await items.count();
  await openRegexDialog(page);
  await page.getByTestId('regex-input').fill('(a|b)*abb');
  await page.keyboard.press('Enter');
  const first = items.first();
  await expect(first).toContainText('(a|b)*abb');
  await expect(items).toHaveCount(count);
  await expect(first).toContainText('4 states');
  await expect(page.getByTestId('trace-player')).toHaveCount(0);
  await expect(item(page, '(a|b)*abb')).toBeVisible();
});

test('the empty canvas hint opens the same dialog', async ({ page }) => {
  await openApp(page, { clear: true });
  await page.getByRole('button', { name: 'or build one from a regex' }).click();
  await expect(page.getByRole('dialog', { name: 'Create a DFA from a regex' })).toBeVisible();
});

test('a click outside the dialog leaves it open, with the regex typed so far', async ({ page }) => {
  await openApp(page, { clear: true });
  await openRegexDialog(page);
  const dialog = page.getByRole('dialog', { name: 'Create a DFA from a regex' });
  await page.getByTestId('regex-input').fill('(a|b)*');
  const box = (await dialog.boundingBox())!;
  await page.mouse.click(box.x / 2, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width / 2, box.y / 2);
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('regex-input')).toHaveValue('(a|b)*');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
});

test('a parse error is shown in the dialog', async ({ page }) => {
  await openApp(page, { clear: true });
  await openRegexDialog(page);
  await page.getByTestId('regex-input').fill('a|');
  await expect(page.getByTestId('regex-error')).toBeVisible();
  await expect(page.getByTestId('regex-error')).toContainText('Nothing after |');
  await expect(page.getByTestId('regex-build')).toBeDisabled();
});

test('no Unknown \\ command while \\eps is typed key by key', async ({ page }) => {
  await openApp(page, { clear: true });
  await openRegexDialog(page);
  const input = page.getByTestId('regex-input');
  for (const key of ['a', '|', '\\', 'e', 'p']) {
    await input.press(key);
    await expect(page.getByText('Unknown \\ command')).toHaveCount(0);
  }
  await input.press('s');
  await expect(input).toHaveValue('a|ε');
  await expect(page.getByTestId('regex-build')).toBeEnabled();
  // A \ that starts no command is still an error.
  await input.pressSequentially('\\x');
  await expect(page.getByTestId('regex-error')).toContainText('Unknown \\ command');
});

/** Whether the button has focus with its focus ring drawn. */
async function ringShown(page: Page, name: string): Promise<boolean> {
  return page
    .getByRole('button', { name })
    .evaluate(
      (el) => el === document.activeElement && getComputedStyle(el).outlineStyle !== 'none',
    );
}

test('Escape after a click on the link puts focus back on it without a ring', async ({ page }) => {
  await openApp(page, { clear: true });
  await openRegexDialog(page);
  await page.getByTestId('regex-input').fill('ab');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const link = page.getByRole('button', { name: 'or build one from a regex' });
  await expect(link).toBeFocused();
  expect(await ringShown(page, 'or build one from a regex')).toBe(false);
  // The ring comes back once the keyboard is used.
  await page.keyboard.press('Shift');
  expect(await ringShown(page, 'or build one from a regex')).toBe(true);
});

test('Escape after opening the dialog from the keyboard rings the link again', async ({ page }) => {
  await openApp(page, { clear: true });
  const link = page.getByRole('button', { name: 'or build one from a regex' });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(link).toBeFocused();
  expect(await ringShown(page, 'or build one from a regex')).toBe(true);
});
