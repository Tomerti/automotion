import { deflateRawSync } from 'node:zlib';
import { devices, expect, test, type Locator, type Page } from '@playwright/test';

// Chromium emulating an iPhone 13 (viewport, touch, UA). defaultBrowserType can't be set per file.
const { defaultBrowserType: _browser, ...iPhone } = devices['iPhone 13'];
test.use(iPhone);

/** A share link's payload, made like `persistence/shareLink.ts` does: deflate-raw, base64url. */
function sharePayload(): string {
  const dfa = {
    name: 'Ends in a (DFA)',
    kind: 'DFA',
    alphabet: ['a', 'b'],
    states: [
      { id: 'q0', label: 'q_0', x: 100, y: 150 },
      { id: 'q1', label: 'q_1', x: 280, y: 150 },
    ],
    starts: ['q0'],
    accepting: ['q1'],
    transitions: [
      { id: 'q0->q1', from: 'q0', to: 'q1', symbols: ['a'] },
      { id: 'q0->q0', from: 'q0', to: 'q0', symbols: ['b'] },
      { id: 'q1->q1', from: 'q1', to: 'q1', symbols: ['a'] },
      { id: 'q1->q0', from: 'q1', to: 'q0', symbols: ['b'] },
    ],
  };
  const json = JSON.stringify({ format: 'automotion', version: 2, automata: [dfa] });
  return deflateRawSync(Buffer.from(json)).toString('base64url');
}

test('the phone welcome says what a phone can do, then a shared link opens and runs', async ({
  page,
}) => {
  await page.goto('./');
  const welcome = page.getByRole('dialog', { name: 'Welcome' });
  await expect(welcome).toBeVisible();
  await expect(welcome).toContainText('Drawing automata takes a mouse and keyboard');
  await expect(welcome.getByRole('listitem')).toHaveText([
    'Build one from a regex',
    'Open shared automata',
    'Run words on them',
    'Draw or edit by hand',
  ]);
  await expect(welcome.getByRole('button', { name: 'Start tutorial' })).toHaveCount(0);
  await expect(welcome.getByTestId('welcome-demo')).toBeVisible();
  // The notice is a callout above the demo, on screen without scrolling.
  const note = welcome.getByRole('note');
  await expect(note).toContainText('Best on a computer');
  const noteBox = (await note.boundingBox())!;
  const demoBox = (await welcome.getByTestId('welcome-demo').boundingBox())!;
  expect(noteBox.y + noteBox.height).toBeLessThanOrEqual(demoBox.y);
  const box = await welcome.boundingBox();
  const size = page.viewportSize()!;
  expect(noteBox.y + noteBox.height).toBeLessThanOrEqual(size.height);
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(size.width);
  await page.screenshot({ path: 'test-results/phone-welcome.png' });
  await welcome.getByRole('button', { name: 'Got it' }).tap();
  await expect(welcome).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('automotion:seen-help'))).not.toBeNull();

  await page.goto(`./#a=${sharePayload()}`);
  await expect(page.getByText('Opened “Ends in a (DFA)”')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Welcome' })).toHaveCount(0);
  for (const id of ['state-q_0', 'state-q_1']) {
    const b = await page.getByTestId(id).locator('.av-state-body').boundingBox();
    expect(b, id).not.toBeNull();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.y).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(size.width);
    expect(b!.y + b!.height).toBeLessThanOrEqual(size.height);
  }
  // The toast sits under the DFA/NFA switch, not over it.
  const toastBox = (await page.getByRole('status').filter({ hasText: 'Opened' }).boundingBox())!;
  const pillBox = (await page.getByTestId('kind-pill').boundingBox())!;
  expect(toastBox.y).toBeGreaterThanOrEqual(pillBox.y + pillBox.height);
  await page.screenshot({ path: 'test-results/phone-opened.png' });

  await page.getByLabel('Word').fill('ba');
  await page.getByLabel('Word').press('Enter');
  await page.getByRole('button', { name: 'Last' }).tap();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-accepted', 'true');
  await page.screenshot({ path: 'test-results/phone-run.png' });
});

test('a double tap on the phone canvas adds no state', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('dialog', { name: 'Welcome' }).getByRole('button', { name: 'Got it' }).tap();
  const box = (await page.getByTestId('canvas').boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.7];
  // A double tap fires dblclick, which on a computer adds a state; a phone couldn't delete it.
  const dblclick = page.evaluate(
    () =>
      new Promise<void>((done) => document.addEventListener('dblclick', () => done(), { once: true })),
  );
  await page.touchscreen.tap(x, y);
  await page.touchscreen.tap(x, y);
  await dblclick;
  await expect(page.locator('[data-state-id]')).toHaveCount(0);
  await expect(page.getByTestId('canvas-hint')).toContainText('Building by hand needs a computer');
});

test('a phone builds a DFA from a regex on the empty canvas', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('dialog', { name: 'Welcome' }).getByRole('button', { name: 'Got it' }).tap();
  const hint = page.getByTestId('canvas-hint');
  await expect(hint).toContainText('Building by hand needs a computer');
  await expect(hint).not.toContainText('Double-click');
  const link = hint.getByRole('button', { name: 'Create a DFA from a regex' });
  // Tall enough for a finger, while its line stays one 20 px dot gap like the line under it.
  expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  expect((await hint.locator('p').first().boundingBox())!.height).toBe(20);
  // No tap highlight: the browser would flash it over the whole 44 px box, a big grey rectangle.
  expect(
    await link.evaluate((e) =>
      getComputedStyle(e).getPropertyValue('-webkit-tap-highlight-color'),
    ),
  ).toBe('rgba(0, 0, 0, 0)');
  await page.screenshot({ path: 'test-results/phone-empty.png' });
  await link.tap();
  const dialog = page.getByRole('dialog', { name: 'Create a DFA from a regex' });
  await expect(dialog).toBeVisible();
  // The box waits for a tap: focused at once, the keyboard would cover the dialog.
  await expect(dialog).toBeFocused();
  await expect(page.getByTestId('regex-input')).not.toBeFocused();
  // The syntax line wraps on a phone: chips on one line stay clear of those on the next.
  const chips = await dialog.locator('.av-regex-syntax code').evaluateAll((els) =>
    els.map((e) => e.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })),
  );
  const lines = [...new Set(chips.map((c) => Math.round(c.top)))].sort((a, b) => a - b);
  expect(lines.length).toBeGreaterThan(1);
  for (const a of chips)
    for (const b of chips)
      if (b.top > a.top + 1) expect(b.top - a.bottom, 'gap between chip lines').toBeGreaterThanOrEqual(3);
  // "ε as \eps" and "∅ as \emptyset" each stay on one line (a wrapped span has two boxes).
  const pairs = dialog.locator('.av-regex-pair');
  await expect(pairs).toHaveCount(2);
  expect(await pairs.evaluateAll((els) => els.map((e) => e.getClientRects().length))).toEqual([
    1, 1,
  ]);
  // Under 16 px, iOS zooms the page in on focus and leaves it zoomed after the dialog closes. The
  // error's caret row keeps the box's size, so its ^ still lines up.
  const fontPx = (id: string) =>
    page.getByTestId(id).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  expect(await fontPx('regex-input')).toBeGreaterThanOrEqual(16);
  await page.getByTestId('regex-input').fill('a|');
  expect(await fontPx('regex-caret')).toBe(await fontPx('regex-input'));
  await page.getByTestId('regex-input').fill('(a|b)*ab');
  // A tap beside or above the dialog leaves it open, with the regex typed so far.
  const dbox = (await dialog.boundingBox())!;
  await page.touchscreen.tap(dbox.x / 2, dbox.y + dbox.height / 2);
  await page.touchscreen.tap(dbox.x + dbox.width / 2, Math.max(1, dbox.y / 2));
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('regex-input')).toHaveValue('(a|b)*ab');
  await page.getByTestId('regex-build').tap();
  await expect(dialog).toHaveCount(0);
  const size = page.viewportSize()!;
  for (const id of ['state-q_0', 'state-q_1', 'state-q_2']) {
    const b = await page.getByTestId(id).locator('.av-state-body').boundingBox();
    expect(b, id).not.toBeNull();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.y).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(size.width);
    expect(b!.y + b!.height).toBeLessThanOrEqual(size.height);
  }
  await page.getByLabel('Word').fill('bab');
  await page.getByLabel('Word').press('Enter');
  await page.getByRole('button', { name: 'Last' }).tap();
  await expect(page.getByTestId('verdict')).toHaveAttribute('data-accepted', 'true');
  await page.screenshot({ path: 'test-results/phone-regex.png' });
});

/**
 * Drags one finger straight up by `dy` px (down if negative) from (x, y), as a phone's touch
 * screen sends it, and waits for the scroll it starts to settle. Says whether the page cancelled
 * the swipe's moves (`preventDefault`), which is what keeps an iPhone from dragging the page: there
 * a swipe on a dialog with nothing to scroll goes on to the page (WebKit ignores
 * `overscroll-behavior` on it), and the page bounces however its CSS is set.
 */
async function swipeUp(page: Page, x: number, y: number, dy = 250): Promise<'cancelled' | 'free'> {
  await page.evaluate(() => {
    const w = window as unknown as { moves?: boolean[]; movesListening?: boolean };
    w.moves = [];
    if (w.movesListening) return;
    w.movesListening = true;
    // Last in line, after the app's own listeners have had their say.
    window.addEventListener('touchmove', (e) => {
      if (e.cancelable) w.moves!.push(e.defaultPrevented);
    });
  });
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ty?: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: ty === undefined ? [] : [{ x, y: ty }],
    });
  await touch('touchStart', y);
  for (let i = 1; i <= 10; i++) await touch('touchMove', y - (i * dy) / 10);
  await touch('touchEnd');
  await page.waitForTimeout(400);
  await cdp.detach();
  const moves = await page.evaluate(() => (window as unknown as { moves: boolean[] }).moves);
  if (moves.length > 0 && moves.every(Boolean)) return 'cancelled';
  if (!moves.some(Boolean)) return 'free';
  throw new Error(`a swipe cancelled only some of its moves: ${moves.join(', ')}`);
}

/**
 * Opens the welcome on a page given room to scroll. The real page has nothing to scroll, but a
 * phone still moves it when a swipe reaches it (iOS drags the whole page, popup and all, and
 * springs it back), which Chromium doesn't draw: here a swipe that reached the page scrolls it.
 */
async function welcomeOnScrollablePage(page: Page): Promise<Locator> {
  await page.goto('./');
  const welcome = page.getByRole('dialog', { name: 'Welcome' });
  await expect(welcome).toBeVisible();
  // Done popping in, so its box only changes if a swipe moves it.
  await welcome.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await page.evaluate(() => {
    const room = document.createElement('div');
    room.style.height = '2000px';
    document.body.append(room);
  });
  return welcome;
}

const pageScroll = (page: Page) => page.evaluate(() => document.scrollingElement!.scrollTop);

test('a swipe on the phone welcome or around it leaves the page still', async ({ page }) => {
  const welcome = await welcomeOnScrollablePage(page);
  const box = (await welcome.boundingBox())!;
  // On the dialog, which fits this screen: neither it nor the page moves, up or down.
  expect(await swipeUp(page, box.x + box.width / 2, box.y + box.height * 0.7)).toBe('cancelled');
  expect(await swipeUp(page, box.x + box.width / 2, box.y + box.height * 0.3, -250)).toBe(
    'cancelled',
  );
  expect(await pageScroll(page)).toBe(0);
  expect(await welcome.boundingBox()).toEqual(box);
  // On the backdrop beside it: the page stays still and the welcome stays open.
  await swipeUp(page, box.x / 2, box.y + box.height / 2);
  expect(await pageScroll(page)).toBe(0);
  await expect(welcome).toBeVisible();
});

test('a tap beside the phone welcome leaves it open', async ({ page }) => {
  await page.goto('./');
  const welcome = page.getByRole('dialog', { name: 'Welcome' });
  await expect(welcome).toBeVisible();
  const box = (await welcome.boundingBox())!;
  await page.touchscreen.tap(box.x / 2, box.y + box.height / 2);
  await page.touchscreen.tap(box.x + box.width / 2, Math.max(1, box.y / 2));
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'Got it' }).tap();
  await expect(welcome).toBeHidden();
});

test.describe('on a small phone', () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test('the welcome scrolls itself down to Got it, never the page', async ({ page }) => {
    const welcome = await welcomeOnScrollablePage(page);
    const box = (await welcome.boundingBox())!;
    const x = box.x + box.width / 2;
    // Taller than this screen: it scrolls, so it takes the swipe, down to its end...
    expect(await swipeUp(page, x, box.y + box.height * 0.8)).toBe('free');
    for (let i = 0; i < 2; i++) await swipeUp(page, x, box.y + box.height * 0.8);
    expect(await welcome.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await pageScroll(page)).toBe(0);
    await expect(welcome.getByRole('button', { name: 'Got it' })).toBeInViewport();
    // ...where a swipe on up has nothing left to scroll, and one back down does.
    expect(await swipeUp(page, x, box.y + box.height * 0.8)).toBe('cancelled');
    expect(await swipeUp(page, x, box.y + box.height * 0.2, -150)).toBe('free');
    expect(await pageScroll(page)).toBe(0);
  });
});
