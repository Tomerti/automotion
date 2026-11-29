/**
 * Links to a new GitHub issue, prefilled through the issue forms in `.github/ISSUE_TEMPLATE/`:
 * each query parameter is a field's `id` there, so the two must change together.
 */

export const REPO_URL = 'https://github.com/Tomerti/automotion';

/** Longer new-issue URLs aren't sent with the automaton's link in them (GitHub refuses ~8 KB). */
export const MAX_ISSUE_URL = 8000;

/** The automaton field of a bug report whose link didn't fit: AutoMotion copied it instead. */
export const TOO_LONG_NOTE =
  'Too long for the address bar: paste the link AutoMotion copied (or use Share link).';

export function issueUrl(template: 'bug' | 'idea', fields: Record<string, string>): string {
  const query = new URLSearchParams({ template: `${template}.yml` });
  const all = { version: __APP_VERSION__, browser: navigator.userAgent, ...fields };
  for (const [id, value] of Object.entries(all)) if (value) query.set(id, value);
  return `${REPO_URL}/issues/new?${query.toString()}`;
}

/** A bug report, with a link to the automaton (or the note in its place) when given. */
export function bugReportUrl(automaton?: string): string {
  return issueUrl('bug', automaton ? { automaton } : {});
}

export function ideaUrl(): string {
  return issueUrl('idea', {});
}

export function fitsInIssueUrl(url: string): boolean {
  return url.length <= MAX_ISSUE_URL;
}
