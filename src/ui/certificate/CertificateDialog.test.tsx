import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { recordEvents } from '../../test/goatcounter';
import {
  CERTIFICATE_KEY,
  formatCertificateDate,
  loadCertificate,
  todayIso,
} from './certificateData';
import { CertificateDialog } from './CertificateDialog';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem(CERTIFICATE_KEY);
});

it('earned: its title, line and confetti, and the name fills the certificate as it is typed', async () => {
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  const dialog = screen.getByRole('dialog', { name: 'All lessons complete!' });
  expect(dialog).toHaveTextContent("You finished all seven. Here's your certificate.");
  expect(dialog).toHaveTextContent(
    'Your name stays in your browser until you share it on LinkedIn.',
  );
  expect(dialog.querySelector('.av-confetti')).not.toBeNull();
  await userEvent.type(screen.getByLabelText('Name on the certificate'), 'Dana Cohen');
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana Cohen');
  expect(loadCertificate().name).toBe('Dana Cohen');
});

it('view: its own title, no line, no confetti, and the saved name', () => {
  localStorage.setItem(CERTIFICATE_KEY, JSON.stringify({ name: 'Dana', date: '2026-11-29' }));
  render(<CertificateDialog mode="view" onClose={() => {}} />);
  const dialog = screen.getByRole('dialog', { name: 'Your certificate' });
  expect(dialog).not.toHaveTextContent('You finished all seven');
  expect(dialog.querySelector('.av-confetti')).toBeNull();
  expect(screen.getByTestId('certificate-name-input')).toHaveValue('Dana');
  expect(screen.getByTestId('certificate-date')).toHaveTextContent('29 November 2026');
});

it('Share is disabled until a real name is typed', async () => {
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  const share = screen.getByTestId('certificate-share');
  expect(share).toHaveAccessibleName('Share on LinkedIn');
  expect(share).toBeDisabled();
  expect(share).toHaveAttribute('title', 'Type your name first');
  await userEvent.type(screen.getByTestId('certificate-name-input'), '   ');
  expect(share).toBeDisabled();
  expect(loadCertificate().name).toBe('');
  await userEvent.type(screen.getByTestId('certificate-name-input'), 'D');
  expect(share).toBeEnabled();
});

it('Tab skips Share while it is disabled, reaching Back to building', async () => {
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  screen.getByTestId('certificate-name-input').focus();
  await userEvent.tab();
  expect(screen.getByRole('button', { name: 'Back to building' })).toHaveFocus();
});

it('caps the name at 40 characters', () => {
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  expect(screen.getByTestId('certificate-name-input')).toHaveAttribute('maxLength', '40');
});

it('Share opens LinkedIn with the certificate link, and counts it', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  const events = recordEvents();
  localStorage.setItem(CERTIFICATE_KEY, JSON.stringify({ name: 'Dana', date: '2026-11-29' }));
  render(<CertificateDialog mode="view" onClose={() => {}} />);
  await userEvent.click(screen.getByTestId('certificate-share'));
  const url = new URL(open.mock.calls[0]![0] as string);
  expect(url.hostname).toBe('www.linkedin.com');
  expect(url.searchParams.get('text')).toContain(
    'https://tomerti.github.io/automotion/certificate/#n=Dana&d=2026-11-29',
  );
  expect(events).toEqual(['certificate', 'certificate-share']);
});

it('a click or tap outside leaves it open; Back to building closes it', async () => {
  const onClose = vi.fn();
  render(<CertificateDialog mode="earned" onClose={onClose} />);
  const backdrop = screen.getByTestId('modal-backdrop');
  await userEvent.pointer({ keys: '[MouseLeft]', target: backdrop });
  await userEvent.pointer({ keys: '[TouchA]', target: backdrop });
  expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Back to building' }));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it('Escape and the close button close it', async () => {
  const onClose = vi.fn();
  render(<CertificateDialog mode="earned" onClose={onClose} />);
  await userEvent.keyboard('{Escape}');
  await userEvent.click(screen.getByRole('button', { name: 'Close' }));
  expect(onClose).toHaveBeenCalledTimes(2);
});

it('opens with blocked storage, dated today', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  render(<CertificateDialog mode="earned" onClose={() => {}} />);
  expect(screen.getByTestId('certificate-date')).toHaveTextContent(
    formatCertificateDate(todayIso()),
  );
});
