import { expect, test, type Page } from '@playwright/test';
import { addStateAt, FIXTURES, item, openApp } from './helpers.ts';

/** The names saved in this browser, in their saved order. */
const savedNames = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const raw = localStorage.getItem('automotion:v1');
    if (raw === null) return [];
    return (JSON.parse(raw) as { automata: { name: string }[] }).automata.map((a) => a.name);
  });

/** Create an automaton with one state, named `name` in the top bar. */
async function create(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await addStateAt(page, 200, 250);
  await expect(page.getByTestId('state-q_0')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.av-switcher-name').click();
  const title = page.getByRole('textbox', { name: 'Automaton name' });
  await title.fill(name);
  await title.press('Enter');
  await expect(item(page, name)).toBeVisible();
}

test('two tabs working at the same time keep each other’s automata', async ({ context }) => {
  const one = await context.newPage();
  const two = await context.newPage();
  await openApp(one);
  await openApp(two);
  await Promise.all([create(one, 'From one'), create(two, 'From two')]);
  for (const page of [one, two]) {
    await expect(item(page, 'From one')).toBeVisible();
    await expect(item(page, 'From two')).toBeVisible();
  }
  await expect
    .poll(async () => (await savedNames(one)).filter((n) => n.startsWith('From')).sort())
    .toEqual(['From one', 'From two']);

  // A later edit in the first tab doesn't drop what the second one saved.
  await one.bringToFront();
  await addStateAt(one, 400, 250);
  await expect(one.getByTestId('state-q_1')).toBeVisible();
  await expect.poll(async () => (await savedNames(one))[0]).toBe('From one');
  expect(await savedNames(one)).toContain('From two');
});

test('an automaton deleted in one tab goes from the other, and stays gone', async ({ context }) => {
  const one = await context.newPage();
  const two = await context.newPage();
  await openApp(one);
  await one.getByLabel('Import file').setInputFiles(FIXTURES);
  await expect.poll(() => savedNames(one)).toContain('Ends in ab (NFA)');
  await openApp(two);
  await item(two, 'Ends in ab (NFA)').click();
  await two.keyboard.press('Delete');
  await two.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(item(one, 'Ends in ab (NFA)')).toHaveCount(0);

  await one.bringToFront();
  await create(one, 'After');
  await expect.poll(() => savedNames(one)).toContain('After');
  expect(await savedNames(one)).not.toContain('Ends in ab (NFA)');
});
