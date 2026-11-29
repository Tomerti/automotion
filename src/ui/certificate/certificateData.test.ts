import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CERTIFICATE_KEY,
  certificateUrl,
  cleanName,
  ensureCertificateDate,
  formatCertificateDate,
  linkedInShareUrl,
  loadCertificate,
  parseCertificateHash,
  saveCertificateName,
  SHARE_TEXT,
  todayIso,
} from './certificateData';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(CERTIFICATE_KEY);
});

describe('the name', () => {
  it('is trimmed, with inner runs of whitespace collapsed', () => {
    expect(cleanName('  Dana   Cohen ')).toBe('Dana Cohen');
    expect(cleanName('   ')).toBe('');
  });

  it('is capped at 40 code points, not UTF-16 units', () => {
    expect([...cleanName('🎓'.repeat(50))]).toHaveLength(40);
  });

  it('is saved cleaned', () => {
    saveCertificateName('  Dana  Cohen ');
    expect(loadCertificate().name).toBe('Dana Cohen');
  });
});

describe('the date', () => {
  it('is shown in English whatever the locale', () => {
    expect(formatCertificateDate('2026-11-29')).toBe('29 November 2026');
    expect(formatCertificateDate('2027-01-03')).toBe('3 January 2027');
  });

  it('is the local day', () => {
    expect(todayIso(new Date(2026, 10, 29, 23, 59))).toBe('2026-11-29');
    expect(todayIso(new Date(2027, 0, 3, 0, 1))).toBe('2027-01-03');
  });

  it('keeps the first one stored', () => {
    expect(ensureCertificateDate('2026-11-29')).toBe('2026-11-29');
    expect(ensureCertificateDate('2026-12-01')).toBe('2026-11-29');
    expect(loadCertificate().date).toBe('2026-11-29');
  });
});

describe('blocked storage', () => {
  it('still dates the certificate and never throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(ensureCertificateDate('2026-12-01')).toBe('2026-12-01');
    expect(loadCertificate()).toEqual({ name: '', date: '' });
    expect(() => saveCertificateName('Dana')).not.toThrow();
  });

  it.each(['nope', '[]', 'null', '{"name":3,"date":"2026-11-29"}'])('reads %s as empty', (raw) => {
    localStorage.setItem(CERTIFICATE_KEY, raw);
    expect(loadCertificate()).toEqual({ name: '', date: '' });
  });
});

describe('the link', () => {
  it.each(['Dana Cohen', 'דנה כהן', 'A&B #1 = 100% + 🎓', 'Zoë'])('round-trips %s', (name) => {
    const url = certificateUrl(name, '2026-11-29');
    expect(url.startsWith('https://tomerti.github.io/automotion/certificate/#n=')).toBe(true);
    expect(parseCertificateHash(new URL(url).hash)).toEqual({ name, date: '2026-11-29' });
  });

  it.each([
    '',
    '#',
    '#n=&d=2026-11-29',
    '#n=Dana',
    '#n=Dana&d=2026-02-30',
    '#n=Dana&d=29-11-2026',
    `#n=${'a'.repeat(41)}&d=2026-11-29`,
    '#n=%20Dana&d=2026-11-29',
    '#n=%E0%A4%A&d=2026-11-29',
  ])('rejects %s', (hash) => {
    expect(parseCertificateHash(hash)).toBeNull();
  });
});

describe('the LinkedIn URL', () => {
  it('opens the post editor with the text and the link', () => {
    const url = new URL(linkedInShareUrl('https://x.test/c#n=A&d=2026-11-29'));
    expect(url.origin + url.pathname).toBe('https://www.linkedin.com/feed/');
    expect(url.searchParams.get('shareActive')).toBe('true');
    expect(url.searchParams.get('text')).toBe(`${SHARE_TEXT} https://x.test/c#n=A&d=2026-11-29`);
  });

  it('says what was learned', () => {
    expect(SHARE_TEXT).toBe(
      'I finished all seven lessons of AutoMotion, a free playground for finite automata: DFAs, NFAs, ε-moves, converting and minimizing. 🎓',
    );
  });
});
