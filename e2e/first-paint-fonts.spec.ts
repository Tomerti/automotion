/// <reference lib="dom" />
// (The init script and evaluate callbacks run in the page.)
import { expect, test } from '@playwright/test';

/**
 * A first visit has no fonts cached. The page used to paint in the fallback fonts and swap to
 * Geist and IBM Plex Mono a moment later: the welcome dialog visibly changed font (and its tape's
 * 0s lost their dot) right after it appeared. The first screen must already be in its own fonts.
 */
test('a first visit paints the welcome in its own fonts, with no swap', async ({ page }) => {
  // A first visit on an ordinary connection: every font file takes a while to arrive.
  await page.route(/\.woff2(\?|$)/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  // The moment the welcome enters the page, note which of its fonts were ready to draw it.
  await page.addInitScript(() => {
    const ready = (font: string, family: string, text: string): string => {
      const declared = [...document.fonts].some((f) => f.family.replace(/"/g, '') === family);
      if (!declared) return `${font}: not declared`;
      return document.fonts.check(font, text) ? 'ready' : `${font}: not loaded`;
    };
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[role="dialog"][aria-label="Welcome"]')) return;
      observer.disconnect();
      (window as unknown as { fontsAtWelcome: string[] }).fontsAtWelcome = [
        ready('600 18px Geist', 'Geist', 'Welcome to AutoMotion'), // the title
        ready('400 14px Geist', 'Geist', 'Watch automata come to life.'), // the prose
        ready('500 13px Geist', 'Geist', 'q₀q₁q₂'), // the demo's state names
        ready('500 15px "IBM Plex Mono"', 'IBM Plex Mono', '0,1'), // its tape and edge labels
      ];
    });
    observer.observe(document, { childList: true, subtree: true });
  });

  await page.goto('./'); // a first visit: the welcome opens
  await expect(page.getByRole('dialog', { name: 'Welcome' })).toBeVisible();
  const atWelcome = await page.evaluate(
    () => (window as unknown as { fontsAtWelcome?: string[] }).fontsAtWelcome,
  );
  expect(atWelcome).toEqual(['ready', 'ready', 'ready', 'ready']);
});

test('fonts that fail to load never keep the page blank', async ({ page }) => {
  await page.route(/\.woff2(\?|$)/, (route) => route.abort());
  await page.goto('./');
  // The first render waits for the fonts, but not past their failure (or its cap).
  await expect(page.getByRole('dialog', { name: 'Welcome' })).toBeVisible({ timeout: 2000 });
});
