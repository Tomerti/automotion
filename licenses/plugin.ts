import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

interface PackageJson {
  version: string;
  license?: string;
  dependencies?: Record<string, string>;
}

/** Shown above a package's license, where the license asks for more than its text. */
const NOTES: Record<string, string> = {
  elkjs:
    'Distributed with AutoMotion under the Eclipse Public License 2.0, unchanged except for\n' +
    'minification. Its source code is at https://github.com/kieler/elkjs; it is built from the\n' +
    'Eclipse Layout Kernel, https://github.com/eclipse-elk/elk.',
};

const RULE = '='.repeat(80);
const root = (path: string): string => fileURLToPath(new URL(`../${path}`, import.meta.url));

function readPackage(path: string): PackageJson {
  return JSON.parse(readFileSync(root(path), 'utf8')) as PackageJson;
}

/** The packages the site ships: AutoMotion's dependencies, and theirs. */
function shippedPackages(): string[] {
  const found = new Set<string>();
  const visit = (pkg: PackageJson): void => {
    for (const name of Object.keys(pkg.dependencies ?? {})) {
      if (found.has(name)) continue;
      found.add(name);
      visit(readPackage(`node_modules/${name}/package.json`));
    }
  };
  visit(readPackage('package.json'));
  return [...found].sort();
}

function packageEntry(name: string): string {
  const { version, license } = readPackage(`node_modules/${name}/package.json`);
  const file = readdirSync(root(`node_modules/${name}`)).find((f) => /^licen[cs]e/i.test(f));
  if (!file) throw new Error(`licenses: ${name} has no license file`);
  const text = readFileSync(root(`node_modules/${name}/${file}`), 'utf8');
  const note = NOTES[name];
  return [`${name} ${version} (${license ?? 'see below'})`, ...(note ? [note] : []), text].join(
    '\n\n',
  );
}

/**
 * Writes `licenses.txt` next to the built pages: the license of every package the site ships (the
 * fonts too) and of the Lucide icon. They require it, and minifying drops their comments.
 */
export function licenses(): Plugin {
  return {
    name: 'automotion:licenses',
    apply: 'build',
    // Workers are built apart, with their own plugins, so this runs once.
    generateBundle() {
      const lucide = readFileSync(root('licenses/lucide.txt'), 'utf8');
      const entries = [
        ...shippedPackages().map(packageEntry),
        `Lucide (ISC)\n\nThe GitHub icon in the top bar.\n\n${lucide}`,
      ];
      const intro =
        "AutoMotion's own code is MIT licensed: https://github.com/Tomerti/automotion\n" +
        'It includes the fonts, libraries and icon below, under their own licenses.';
      this.emitFile({
        type: 'asset',
        fileName: 'licenses.txt',
        source: [intro, ...entries].map((s) => s.trim()).join(`\n\n${RULE}\n\n`) + '\n',
      });
    },
  };
}
