/**
 * The site's `third-party-licenses.txt`: every runtime dependency (from `package.json`, and their
 * own), read from `node_modules` at build time so versions and texts are the shipped ones, plus
 * what no package says, in `licenses/`.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

export const LICENSES_FILE = 'third-party-licenses.txt';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RULE = '='.repeat(80);

interface PackageJson {
  version: string;
  license?: string;
  repository?: string | { url: string };
  dependencies?: Record<string, string>;
}

interface Section {
  title: string;
  about: string[];
  text: string;
}

const readText = (path: string): string => readFileSync(path, 'utf8').replace(/\r\n/g, '\n').trim();

const readPackage = (dir: string): PackageJson =>
  JSON.parse(readText(join(dir, 'package.json'))) as PackageJson;

/** Where `name` is installed for code in `from`: the nearest `node_modules` up the tree. */
function packageDir(name: string, from: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const found = join(dir, 'node_modules', name);
    if (existsSync(join(found, 'package.json'))) return found;
    if (dirname(dir) === dir) throw new Error(`licenses: ${name} is not installed`);
  }
}

/** The directories of the packages `dir` depends on at run time, and of theirs, by name. */
function runtimePackages(dir: string, found = new Map<string, string>()): Map<string, string> {
  for (const name of Object.keys(readPackage(dir).dependencies ?? {})) {
    if (found.has(name)) continue;
    const at = packageDir(name, dir);
    found.set(name, at);
    runtimePackages(at, found);
  }
  return found;
}

/** A package's section: its version, license, repository, and its license and notice files. */
function packageSection(name: string, dir: string): Section {
  const { version, license, repository } = readPackage(dir);
  const files = readdirSync(dir).filter((f) => /^(licen[cs]e|copying|notice)(\.|$)/i.test(f));
  if (license === undefined || !files.some((f) => !/^notice/i.test(f))) {
    throw new Error(`licenses: ${name} ${version} has no license file or name; add it by hand`);
  }
  const url = typeof repository === 'string' ? repository : repository?.url;
  return {
    title: `${name} ${version}`,
    about: [`License: ${license}`, ...(url ? [url.replace(/^git\+|\.git$/g, '')] : [])],
    text: files.map((f) => readText(join(dir, f))).join('\n\n'),
  };
}

/** elkjs's section opens with its notice, which names the exact versions of what it holds. */
function withElkNotice(section: Section): Section {
  const notice = readText(join(ROOT, 'licenses/elkjs-notice.txt'));
  if (!notice.startsWith(`${section.title},`)) {
    throw new Error(
      `licenses: licenses/elkjs-notice.txt is not for ${section.title}; update it (its source ` +
        `links, and the versions in elkjs's build.gradle)`,
    );
  }
  return { ...section, text: `${notice}\n\n${section.text}` };
}

export function thirdPartyLicenses(): string {
  const sections = [...runtimePackages(ROOT)]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, dir]) => {
      const section = packageSection(name, dir);
      return name === 'elkjs' ? withElkNotice(section) : section;
    });

  // The bundler adds small helpers of its own (module loading and preloading).
  const vite = packageDir('vite', ROOT);
  for (const [name, dir] of [
    ['rolldown', packageDir('rolldown', vite)],
    ['vite', vite],
  ] as const) {
    const section = packageSection(name, dir);
    sections.push({
      ...section,
      about: [...section.about, 'Only the small helpers it adds to the built scripts.'],
      // Vite's file goes on to the licenses of what its own build tool contains.
      text: section.text.split('\n# Licenses of bundled dependencies')[0]!.trim(),
    });
  }

  const own = (file: string): string => readText(join(ROOT, 'licenses', `${file}.txt`));
  sections.push(
    {
      title: 'Lucide',
      about: [
        'License: ISC, with portions derived from Feather under MIT',
        'https://github.com/lucide-icons/lucide',
        'Only the outline of the GitHub icon.',
      ],
      text: own('Lucide'),
    },
    {
      title: 'Apache License 2.0',
      about: ['For the parts of GWT and Guava in elkjs.'],
      text: own('Apache-2.0'),
    },
    {
      title: 'Eclipse Public License 1.0',
      about: ['For the parts of EMF in elkjs.'],
      text: own('EPL-1.0'),
    },
  );

  const intro = [
    'AutoMotion (https://github.com/Tomerti/automotion) is under the MIT license. Its site also',
    'includes the software and fonts below, each under its own license:',
    '',
    ...sections.map((s) => `- ${s.title}`),
  ];
  return (
    [
      intro.join('\n'),
      ...sections.map((s) => [RULE, s.title, ...s.about, RULE, '', s.text].join('\n')),
    ].join('\n\n') + '\n'
  );
}

/** Adds the file to the built site, and a comment saying where it is to every page. */
export function thirdPartyLicensesPlugin(): Plugin {
  let base = '/';
  return {
    name: 'automotion:third-party-licenses',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: LICENSES_FILE, source: thirdPartyLicenses() });
    },
    transformIndexHtml: (html) =>
      html.replace('<head>', `<head>\n    <!-- Third-party licenses: ${base}${LICENSES_FILE} -->`),
  };
}
