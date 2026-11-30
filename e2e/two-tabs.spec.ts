import { expect, test, type Page } from '@playwright/test';
import { addStateAt, clickState, FIXTURES, item, openApp } from './helpers.ts';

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

/** Start renaming the automaton open in `page`, and commit it (by blurring) at time `at`. */
async function renameAt(page: Page, name: string, at: number): Promise<void> {
  await page.evaluate(
    ([value, time]) =>
      new Promise<void>((done) => {
        const input = document.activeElement as HTMLInputElement;
        input.value = value;
        setTimeout(
          () => {
            while (Date.now() < time);
            input.blur();
            done();
          },
          Math.max(0, time - Date.now() - 20),
        );
      }),
    [name, at] as const,
  );
}

test('edits saved by two tabs at the same moment are both kept, in both tabs', async ({
  context,
}) => {
  const one = await context.newPage();
  const two = await context.newPage();
  await openApp(one);
  await create(one, 'A0');
  await create(one, 'B0');
  await expect.poll(() => savedNames(one)).toEqual(expect.arrayContaining(['A0', 'B0']));
  await openApp(two);
  for (let round = 1; round <= 5; round++) {
    await item(one, `A${round - 1}`).click();
    await item(two, `B${round - 1}`).click();
    await one.locator('.av-switcher-name').click();
    await two.locator('.av-switcher-name').click();
    const at = Date.now() + 300;
    await Promise.all([renameAt(one, `A${round}`, at), renameAt(two, `B${round}`, at)]);
    for (const page of [one, two]) {
      await expect
        .poll(() => savedNames(page))
        .toEqual(expect.arrayContaining([`A${round}`, `B${round}`]));
      await expect(item(page, `A${round}`)).toBeVisible();
      await expect(item(page, `B${round}`)).toBeVisible();
    }
  }
});

test('a menu left open on an arrow whose state another tab deletes changes nothing', async ({
  context,
}) => {
  const one = await context.newPage();
  const two = await context.newPage();
  await openApp(one);
  await one.getByLabel('Import file').setInputFiles(FIXTURES);
  await item(one, 'Ends in ab (NFA)').click();
  await expect.poll(() => savedNames(one)).toContain('Ends in ab (NFA)');
  const before = (await savedNames(one)).sort();
  await openApp(two);
  await item(two, 'Ends in ab (NFA)').click();

  await one.bringToFront();
  const label = one.getByTestId('edge-q_2-q_3').getByTestId('edge-label');
  await label.click({ button: 'right' });
  await two.bringToFront();
  await clickState(two, 'q_3');
  await two.keyboard.press('Delete');
  await expect(one.getByTestId('state-q_3')).toHaveCount(0);

  await one.bringToFront();
  await one.getByRole('menuitem', { name: 'Edit symbols' }).click();
  await one.getByTestId('symbol-input').press('Enter');
  await expect(one.getByTestId('symbol-input')).toHaveCount(0);
  await create(one, 'After');
  await expect.poll(() => savedNames(one)).toContain('After');
  await one.reload();
  await expect(item(one, 'After')).toBeVisible();
  await expect(one.getByText('Saved data could not be read')).toHaveCount(0);
  expect((await savedNames(one)).sort()).toEqual([...before, 'After'].sort());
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
