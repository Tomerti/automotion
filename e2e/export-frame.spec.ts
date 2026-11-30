import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { item, openApp } from './helpers.ts';

test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

async function exportMenu(page: Page, entry: string): Promise<void> {
  await page.getByRole('button', { name: 'Share, copy or export' }).click();
  await page.getByRole('menuitem', { name: entry }).click();
}

async function downloaded(page: Page, entry: string, type: string): Promise<string> {
  const download = page.waitForEvent('download');
  await exportMenu(page, entry);
  const file = readFileSync(await (await download).path());
  return `data:${type};base64,${file.toString('base64')}`;
}

async function copied(page: Page): Promise<string> {
  await page.evaluate(() => navigator.clipboard.writeText(''));
  await exportMenu(page, 'Copy image');
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await navigator.clipboard.read()).some((i) => i.types.includes('image/png')),
      ),
    )
    .toBe(true);
  return page.evaluate(async () => {
    const blob = await (await navigator.clipboard.read())[0]!.getType('image/png');
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsDataURL(blob);
    });
  });
}

/**
 * The narrowest blank margin around a picture's ink, in diagram units (`scale` is the picture's
 * pixels per unit). 0 means the ink runs into an edge, so some of it is cut off.
 */
async function margin(page: Page, src: string, scale: number): Promise<number> {
  return page.evaluate(
    async ([url, unit]) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const { naturalWidth: w, naturalHeight: h } = img;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, w, h);
      let least = Infinity;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          // Dark enough to be ink: not the background, nor a label's pale halo.
          if (data[i]! + data[i + 1]! + data[i + 2]! > 450) continue;
          least = Math.min(least, x, y, w - 1 - x, h - 1 - y);
        }
      }
      if (least === Infinity) throw new Error('the picture is blank');
      return least / unit;
    },
    [src, scale] as const,
  );
}

/** Every exported picture keeps its ink at least this far inside its edges. */
const MIN_MARGIN = 10;

async function expectNothingCutOff(page: Page): Promise<void> {
  const png = await downloaded(page, 'Export PNG', 'image/png');
  expect(await margin(page, png, 2)).toBeGreaterThan(MIN_MARGIN);
  expect(await margin(page, await copied(page), 2)).toBeGreaterThan(MIN_MARGIN);
  const svg = await downloaded(page, 'Export SVG', 'image/svg+xml');
  expect(await margin(page, svg, 1)).toBeGreaterThan(MIN_MARGIN);
}

test('exported pictures show the whole of a long label', async ({ page }) => {
  await openApp(page, { clear: true });
  await page.getByRole('button', { name: 'or build one from a regex' }).click();
  await page.getByTestId('regex-input').fill('(0|1|2|3|4|5|6|7|8|9)+');
  await page.keyboard.press('Enter');
  await expect(
    page.getByTestId('edge-label').filter({ hasText: '0,1,2,3,4,5,6,7,8,9' }).first(),
  ).toBeVisible();
  await expectNothingCutOff(page);
});

interface Drawn {
  states: { id: string; label: string; x: number; y: number; startAngle?: number }[];
  transitions?: {
    from: string;
    to: string;
    symbols: string[];
    bend?: number;
    loopAngle?: number;
  }[];
}

const CASES: Record<string, Drawn> = {
  'a long state name': {
    states: [{ id: 'p', label: 'W'.repeat(30), x: 0, y: 0 }],
  },
  'a far-bent arrow': {
    states: [
      { id: 'p', label: 'p', x: 0, y: 0 },
      { id: 'q', label: 'q', x: 160, y: 0 },
    ],
    transitions: [{ from: 'p', to: 'q', symbols: ['a'], bend: -240 }],
  },
  'a long label on an upright arrow': {
    states: [
      { id: 'p', label: 'p', x: 0, y: 0 },
      { id: 'q', label: 'q', x: 0, y: 160 },
    ],
    transitions: [{ from: 'p', to: 'q', symbols: Array.from('abcdefghijkl') }],
  },
  'wide symbols on a sideways loop': {
    states: [{ id: 'p', label: 'p', x: 0, y: 0 }],
    transitions: [{ from: 'p', to: 'p', symbols: Array.from('漢字語文学校日本'), loopAngle: 0 }],
  },
};

for (const [name, drawn] of Object.entries(CASES)) {
  test(`exported pictures show the whole of ${name}`, async ({ page }) => {
    const automaton = {
      id: 'frame',
      name: 'Frame',
      kind: 'NFA',
      alphabet: [...new Set(drawn.transitions?.flatMap((t) => t.symbols) ?? [])],
      starts: [drawn.states[0]!.id],
      accepting: [],
      states: drawn.states,
      transitions: (drawn.transitions ?? []).map((t) => ({ id: `${t.from}->${t.to}`, ...t })),
    };
    await openApp(page, { clear: true });
    await page.getByLabel('Import file').setInputFiles({
      name: 'frame.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ format: 'automotion', version: 2, automata: [automaton] }),
      ),
    });
    await item(page, 'Frame').click();
    await expect(page.getByTestId(`state-${drawn.states[0]!.label}`)).toBeVisible();
    await expectNothingCutOff(page);
  });
}
