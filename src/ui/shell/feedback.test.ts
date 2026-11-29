import { describe, expect, it } from 'vitest';
import bugYml from '../../../.github/ISSUE_TEMPLATE/bug.yml?raw';
import ideaYml from '../../../.github/ISSUE_TEMPLATE/idea.yml?raw';
import packageJson from '../../../package.json?raw';
import { bugReportUrl, fitsInIssueUrl, ideaUrl, MAX_ISSUE_URL, REPO_URL } from './feedback';

const params = (url: string): URLSearchParams => new URL(url).searchParams;
const version = (JSON.parse(packageJson) as { version: string }).version;

describe('feedback issue links', () => {
  it('a bug report opens the bug template with version and browser', () => {
    const url = bugReportUrl();
    expect(url.startsWith('https://github.com/Tomerti/automotion/issues/new?')).toBe(true);
    expect(params(url).get('template')).toBe('bug.yml');
    expect(params(url).get('version')).toBe(version);
    expect(params(url).get('browser')).toBe(navigator.userAgent);
    expect(params(url).has('automaton')).toBe(false);
  });

  it('an idea opens the idea template', () => {
    expect(ideaUrl().startsWith(`${REPO_URL}/issues/new?`)).toBe(true);
    expect(params(ideaUrl()).get('template')).toBe('idea.yml');
    expect(params(ideaUrl()).get('version')).toBe(version);
  });

  it('fields survive URL-special and non-Latin characters', () => {
    const link = 'https://tomerti.github.io/automotion/#a=x_y-Z&b=1 “x” זוגי';
    expect(params(bugReportUrl(link)).get('automaton')).toBe(link);
  });

  it('a URL fits up to 8,000 characters', () => {
    expect(MAX_ISSUE_URL).toBe(8000);
    expect(fitsInIssueUrl('x'.repeat(8000))).toBe(true);
    expect(fitsInIssueUrl('x'.repeat(8001))).toBe(false);
  });

  it.each([
    ['bug', bugYml, ['what', 'expected', 'steps', 'automaton', 'version', 'browser']],
    ['idea', ideaYml, ['idea', 'why', 'version', 'browser']],
  ])('the %s template has every field the app fills in', (_, yml, ids) => {
    for (const id of ids) expect(yml).toMatch(new RegExp(`^\\s+id: ${id}$`, 'm'));
  });
});
