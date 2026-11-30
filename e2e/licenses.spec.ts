import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const { dependencies } = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { dependencies: Record<string, string> };

test('the site ships the license of everything in it', async ({ request }) => {
  const response = await request.get('./licenses.txt');
  expect(response.headers()['content-type']).toContain('text/plain');
  const text = await response.text();
  // react-dom brings scheduler along.
  for (const name of [...Object.keys(dependencies), 'scheduler', 'Lucide']) {
    expect(text, name).toMatch(new RegExp(`^${name} `, 'm'));
  }
  // The license texts themselves: the fonts', elkjs's (and where its source is), the icon's.
  expect(text).toContain('The Geist Project Authors');
  expect(text).toContain('IBM Corp.');
  expect(text).toContain('SIL OPEN FONT LICENSE Version 1.1');
  expect(text).toContain('Eclipse Public License - v 2.0');
  expect(text).toContain('https://github.com/kieler/elkjs');
  expect(text).toContain('Lucide Icons and Contributors');
});

for (const path of ['./', './certificate/']) {
  test(`${path} says where the licenses are`, async ({ request }) => {
    expect(await (await request.get(path)).text()).toContain('/automotion/licenses.txt');
  });
}
