import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { resetAppStore } from '../../store/store';
import { TopBar } from './TopBar';

afterEach(cleanup);

it('the GitHub icon opens the repo', () => {
  resetAppStore();
  render(<TopBar onHelp={() => {}} historyOpen={false} onToggleHistory={() => {}} />);
  const link = screen.getByRole('link', { name: 'AutoMotion on GitHub' });
  expect(link).toHaveAttribute('href', 'https://github.com/Tomerti/automotion');
  expect(link).toHaveAttribute('title', 'AutoMotion on GitHub');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toBeInTheDocument();
});
