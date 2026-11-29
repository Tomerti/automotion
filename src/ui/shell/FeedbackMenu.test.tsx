import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAppStore } from '../../store/store';
import { BugReportDialog } from './BugReportDialog';
import { useBugReport } from './bugReportStore';
import { FeedbackMenu } from './FeedbackMenu';

const trigger = (): HTMLElement => screen.getByRole('button', { name: 'Send feedback' });
let open: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  open = vi.spyOn(window, 'open').mockReturnValue(null);
  resetAppStore();
  render(<FeedbackMenu />);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  useBugReport.setState({ open: false });
});

describe('FeedbackMenu', () => {
  it('opens a menu with the two items, first one focused', async () => {
    const user = userEvent.setup();
    expect(trigger()).toHaveAttribute('title', 'Send feedback');
    await user.click(trigger());
    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    const items = screen.getAllByRole('menuitem').map((el) => el.textContent);
    expect(items).toEqual(['Report a bug', 'Suggest an idea']);
    expect(screen.getByRole('menuitem', { name: 'Report a bug' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Suggest an idea' })).toHaveFocus();
  });

  it('Report a bug opens the dialog', async () => {
    const user = userEvent.setup();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Report a bug' }));
    expect(useBugReport.getState().open).toBe(true);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('Suggest an idea opens the idea template', async () => {
    const user = userEvent.setup();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Suggest an idea' }));
    expect(open).toHaveBeenCalledTimes(1);
    const [url, target, features] = open.mock.calls[0] ?? [];
    expect(new URL(String(url)).searchParams.get('template')).toBe('idea.yml');
    expect([target, features]).toEqual(['_blank', 'noopener']);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(useBugReport.getState().open).toBe(false);
  });

  it('closing the bug dialog gives focus back to Send feedback', async () => {
    const user = userEvent.setup();
    render(<BugReportDialog />);
    trigger().focus();
    await user.keyboard('{Enter}');
    await user.keyboard('{Enter}'); // Report a bug, focused first
    expect(screen.getByRole('dialog', { name: 'Report a bug' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger()).toHaveFocus();
  });

  it('Suggest an idea leaves focus on Send feedback', async () => {
    const user = userEvent.setup();
    await user.click(trigger());
    await user.click(screen.getByRole('menuitem', { name: 'Suggest an idea' }));
    expect(trigger()).toHaveFocus();
  });

  it('Escape closes the menu and gives focus back', async () => {
    const user = userEvent.setup();
    await user.click(trigger());
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger()).toHaveFocus();
  });
});
