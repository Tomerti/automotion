import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyAutomaton } from '../../core/model';
import type { Automaton } from '../../core/model';
import { fixture } from '../../core/testing/fixtures';
import * as shareLink from '../../persistence/shareLink';
import { appStore, resetAppStore } from '../../store/store';
import { startRun } from '../../store/traceActions';
import { BugReportDialog } from './BugReportDialog';
import { openBugReport, useBugReport } from './bugReportStore';
import { bugReportUrl, fitsInIssueUrl, TOO_LONG_NOTE } from './feedback';
import { toastStore } from './toastStore';

const parity = fixture({
  kind: 'DFA',
  alphabet: 'a',
  states: ['q0', 'q1'],
  start: 'q0',
  accepting: ['q1'],
  edges: [
    ['q0', 'a', 'q1'],
    ['q1', 'a', 'q0'],
  ],
  name: 'Parity',
});

/** Far too many states with unrepetitive names for its share link to fit in a GitHub URL. */
function huge(): Automaton {
  let seed = 7;
  const word = (): string =>
    Array.from({ length: 12 }, () => {
      seed = (seed * 48271) % 2147483647;
      return String.fromCharCode(97 + (seed % 26));
    }).join('');
  const states = Array.from({ length: 600 }, word);
  return fixture({ kind: 'NFA', alphabet: 'a', states, start: states[0], name: 'Huge' });
}

const base = (): string => location.origin + location.pathname;
const box = (): HTMLElement | null => screen.queryByRole('checkbox');
const cont = (): HTMLElement => screen.getByRole('button', { name: 'Continue to GitHub' });
const openedUrl = (open: ReturnType<typeof vi.spyOn>): URL =>
  new URL(String(open.mock.calls[0]?.[0]));

let open: ReturnType<typeof vi.spyOn>;

/** After `userEvent.setup()`, which installs a clipboard of its own. */
function stubClipboard<T extends (text: string) => Promise<void>>(writeText: T): T {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

function show(automata: Automaton[], activeId: string | null): void {
  resetAppStore({ automata, activeId });
  act(() => openBugReport());
  render(<BugReportDialog />);
}

beforeEach(() => {
  open = vi.spyOn(window, 'open').mockReturnValue(null);
  toastStore.setState({ toasts: [] });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useBugReport.setState({ open: false });
});

describe('BugReportDialog', () => {
  it('names the automaton and starts ticked', () => {
    show([parity], parity.id);
    expect(screen.getByRole('dialog', { name: 'Report a bug' })).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', {
        name: 'Include a link to “Parity” so the bug can be seen',
      }),
    ).toBeChecked();
  });

  it('Continue opens the bug template with the link', async () => {
    const user = userEvent.setup();
    show([parity], parity.id);
    await waitFor(() => expect(cont()).toBeEnabled());
    await user.click(cont());
    expect(open).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0]?.slice(1)).toEqual(['_blank', 'noopener']);
    const url = openedUrl(open);
    expect(url.searchParams.get('template')).toBe('bug.yml');
    const link = url.searchParams.get('automaton') ?? '';
    expect(link.startsWith(`${base()}#a=`)).toBe(true);
    const decoded = await shareLink.decodeShare(link.slice(`${base()}#a=`.length), new Set());
    expect(decoded.ok && decoded.automata[0]?.states.map((s) => s.label)).toEqual(['q0', 'q1']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Continue is disabled until the link is ready', async () => {
    let resolve: (url: string) => void = () => {};
    vi.spyOn(shareLink, 'shareUrl').mockReturnValue(new Promise((r) => (resolve = r)));
    show([parity], parity.id);
    expect(cont()).toBeDisabled();
    await act(async () => resolve(`${base()}#a=abc`));
    expect(cont()).toBeEnabled();
  });

  it('no box when the link cannot be built', async () => {
    const user = userEvent.setup();
    vi.spyOn(shareLink, 'shareUrl').mockRejectedValue(new Error('no CompressionStream'));
    show([parity], parity.id);
    await waitFor(() => expect(box()).toBeNull());
    await user.click(cont());
    expect(openedUrl(open).searchParams.has('automaton')).toBe(false);
  });

  it('unticked, the link is left out', async () => {
    const user = userEvent.setup();
    show([parity], parity.id);
    await waitFor(() => expect(cont()).toBeEnabled());
    await user.click(screen.getByRole('checkbox'));
    await user.click(cont());
    expect(openedUrl(open).searchParams.has('automaton')).toBe(false);
  });

  it('no box for an empty automaton or none', async () => {
    const user = userEvent.setup();
    const blank = { ...emptyAutomaton('Blank', 'DFA'), id: 'blank' };
    show([blank], blank.id);
    expect(box()).toBeNull();
    await user.click(cont());
    expect(openedUrl(open).searchParams.has('automaton')).toBe(false);
    cleanup();
    open.mockClear();
    show([], null);
    expect(box()).toBeNull();
    await user.click(cont());
    expect(openedUrl(open).searchParams.get('template')).toBe('bug.yml');
  });

  it('a link too long for the URL is copied instead', async () => {
    const big = huge();
    const link = await shareLink.shareUrl(big, base());
    expect(fitsInIssueUrl(bugReportUrl(link))).toBe(false);
    const user = userEvent.setup();
    const writeText = stubClipboard(vi.fn().mockResolvedValue(undefined));
    show([big], big.id);
    await waitFor(() => expect(cont()).toBeEnabled());
    await user.click(cont());
    expect(openedUrl(open).searchParams.get('automaton')).toBe(TOO_LONG_NOTE);
    expect(writeText).toHaveBeenCalledWith(link);
    await waitFor(() =>
      expect(toastStore.getState().toasts.map((t) => t.message)).toEqual([
        'Link copied: paste it into the report',
      ]),
    );
  });

  it('says so when the long link cannot be copied', async () => {
    const big = huge();
    const user = userEvent.setup();
    stubClipboard(vi.fn().mockRejectedValue(new Error('denied')));
    show([big], big.id);
    await waitFor(() => expect(cont()).toBeEnabled());
    await user.click(cont());
    await waitFor(() =>
      expect(toastStore.getState().toasts).toEqual([
        expect.objectContaining({
          message: 'Could not copy the link: use Share link',
          kind: 'error',
        }),
      ]),
    );
  });

  it('says up front that a link too long for GitHub will be copied', async () => {
    const user = userEvent.setup();
    const note = 'Too long to fill in on GitHub: it will be copied for you to paste.';
    show([parity], parity.id);
    await waitFor(() => expect(cont()).toBeEnabled());
    expect(screen.queryByText(note)).toBeNull();
    cleanup();
    const big = huge();
    show([big], big.id);
    expect(await screen.findByText(note)).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox'));
    expect(screen.queryByText(note)).toBeNull();
  });

  it('without a clipboard API, a long link still opens GitHub and says so', async () => {
    const big = huge();
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    show([big], big.id);
    await waitFor(() => expect(cont()).toBeEnabled());
    await user.click(cont());
    expect(openedUrl(open).searchParams.get('automaton')).toBe(TOO_LONG_NOTE);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(toastStore.getState().toasts).toEqual([
      expect.objectContaining({
        message: 'Could not copy the link: use Share link',
        kind: 'error',
      }),
    ]);
  });

  it('works on a read-only automaton with a trace open', async () => {
    const user = userEvent.setup();
    resetAppStore({ automata: [parity], activeId: parity.id });
    act(() => startRun('aa'));
    expect(appStore.getState().trace).not.toBeNull();
    appStore.setState({ readOnly: [parity.id] });
    act(() => openBugReport());
    render(<BugReportDialog />);
    await waitFor(() => expect(cont()).toBeEnabled());
    await user.click(cont());
    expect(openedUrl(open).searchParams.get('automaton')).toMatch(/#a=/);
  });

  it.each(['Cancel', 'Escape', 'backdrop'])('%s closes it', async (how) => {
    const user = userEvent.setup();
    show([parity], parity.id);
    if (how === 'Cancel') await user.click(screen.getByRole('button', { name: 'Cancel' }));
    else if (how === 'Escape') await user.keyboard('{Escape}');
    else await user.pointer({ keys: '[MouseLeft]', target: screen.getByTestId('modal-backdrop') });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });
});
