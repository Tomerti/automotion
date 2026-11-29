import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Certificate } from './Certificate';

afterEach(cleanup);

it('shows the name, the date and the fixed text, always in the light palette', () => {
  render(<Certificate name="Dana Cohen" date="2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('Dana Cohen');
  expect(screen.getByTestId('certificate-date')).toHaveTextContent('29 November 2026');
  const svg = screen.getByTestId('certificate');
  expect(svg).toHaveTextContent('AutoMotion certifies that');
  expect(svg).toHaveTextContent('has finished all seven lessons on finite automata');
  expect(svg).toHaveAccessibleName('Certificate: Dana Cohen finished all seven AutoMotion lessons');
  expect(svg.closest('.av-theme-light')).not.toBeNull();
});

it("keeps the name's descenders (g, j, p, y) clear of the transition under it", () => {
  render(<Certificate name="Gregory Jay" date="2026-11-29" />);
  const name = screen.getByTestId('certificate-name');
  const band = screen.getByTestId('certificate-band');
  const baseline = Number(name.getAttribute('y'));
  const size = Number(name.getAttribute('font-size'));
  const bandY = Number(/^M\S+ (\S+)H/.exec(band.getAttribute('d')!)![1]);
  const bandTop = bandY - Number(band.getAttribute('stroke-width')) / 2;
  // Geist Bold's descenders reach just under 0.3 em below the baseline.
  expect(baseline + 0.3 * size).toBeLessThanOrEqual(bandTop);
});

it('shows a muted placeholder without a name', () => {
  render(<Certificate name="" date="2026-11-29" />);
  const name = screen.getByTestId('certificate-name');
  expect(name).toHaveTextContent('Your name');
  expect(name).toHaveAttribute('data-placeholder', 'true');
});

it('sets a Hebrew name right to left, and a Latin one left to right', () => {
  const { unmount } = render(<Certificate name="דנה כהן" date="2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveTextContent('דנה כהן');
  expect(screen.getByTestId('certificate-name')).toHaveAttribute('direction', 'rtl');
  unmount();
  render(<Certificate name="Dana כהן" date="2026-11-29" />);
  expect(screen.getByTestId('certificate-name')).toHaveAttribute('direction', 'ltr');
});

it('keeps two certificates on one page apart (unique ids for the seal text)', () => {
  render(
    <>
      <Certificate name="A" date="2026-11-29" />
      <Certificate name="B" date="2026-11-29" />
    </>,
  );
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
});
