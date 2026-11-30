import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const read = (path: string): string =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n').trim();

const version = (name: string): string =>
  (JSON.parse(read(`node_modules/${name}/package.json`)) as { version: string }).version;

// What the site ships: the runtime dependencies, and React DOM's own (scheduler).
const PACKAGES: Record<string, string> = {
  '@fontsource/geist': 'LICENSE',
  '@fontsource/ibm-plex-mono': 'LICENSE',
  elkjs: 'LICENSE.md',
  immer: 'LICENSE',
  react: 'LICENSE',
  'react-dom': 'LICENSE',
  scheduler: 'LICENSE',
  zod: 'LICENSE',
  zustand: 'LICENSE',
};

test('the site carries its third-party licenses', async ({ page, request }) => {
  const response = await request.get('./third-party-licenses.txt');
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toContain('text/plain');
  const text = await response.text();

  const { dependencies } = JSON.parse(read('package.json')) as {
    dependencies: Record<string, string>;
  };
  expect(Object.keys(PACKAGES)).toEqual(expect.arrayContaining(Object.keys(dependencies)));
  for (const [name, license] of Object.entries(PACKAGES)) {
    expect(text).toContain(`${name} ${version(name)}`);
    expect(text).toContain(read(`node_modules/${name}/${license}`));
  }
  // Not in any package: the GitHub icon, and what is compiled into elkjs.
  for (const file of ['Lucide', 'Apache-2.0', 'EPL-1.0']) {
    expect(text).toContain(read(`licenses/${file}.txt`));
  }

  // elkjs's source, at the version the site ships.
  expect(text).toContain(`https://github.com/kieler/elkjs/tree/${version('elkjs')}`);
  expect(text).toContain('https://github.com/eclipse-elk/elk/tree/v');

  // Both pages say where the file is.
  for (const path of ['./', './certificate/']) {
    const html = await (await page.request.get(path)).text();
    expect(html).toContain('/automotion/third-party-licenses.txt');
  }
});
