import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { CertificatePage } from './CertificatePage';

afterEach(cleanup);

it('renders the certificate from the hash, with a way into the app', () => {
  render(<CertificatePage hash="#n=Dana%20Cohen&d=2026-11-29" />);
  expect(screen.getByTestId('certificate-page')).toBeInTheDocument();
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana Cohen');
  expect(screen.getByTestId('certificate-date')).toHaveTextContent('29 November 2026');
  expect(screen.getByRole('link', { name: 'Open AutoMotion' })).toHaveAttribute('href', '../');
});

it('follows the address: another certificate link opened in the same tab shows that one', () => {
  location.hash = '#n=Dana&d=2026-11-29';
  render(<CertificatePage />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana');
  act(() => {
    location.hash = '#n=Noa&d=2026-11-30';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Noa');
  location.hash = '';
});

it.each(['', '#n=&d=nope', '#n=Dana'])('falls back without a valid certificate (%s)', (hash) => {
  render(<CertificatePage hash={hash} />);
  expect(screen.getByTestId('certificate-fallback')).toHaveTextContent(
    'Finish all seven AutoMotion lessons to earn one',
  );
  expect(screen.queryByTestId('certificate')).toBeNull();
  expect(screen.getByRole('link', { name: 'Open AutoMotion' })).toHaveAttribute('href', '../');
});
