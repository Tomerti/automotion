/**
 * The certificate for finishing every lesson: the name and date it carries, where they are kept,
 * and the link that shares it. Imports nothing from the lessons or the store, so the certificate
 * page (`certificate/index.html`) can use it without loading the app.
 */

export const CERTIFICATE_KEY = 'automotion:certificate';
export const MAX_NAME_LENGTH = 40;
export const CERTIFICATE_BASE = 'https://tomerti.github.io/automotion/certificate/';
export const SHARE_TEXT =
  'I finished all seven lessons of AutoMotion, a free playground for finite automata: DFAs, NFAs, ε-moves, converting and minimizing. 🎓';

export interface CertificateRecord {
  name: string;
  /** `YYYY-MM-DD`, or '' before the certificate is earned. */
  date: string;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Trimmed, inner runs of whitespace as one space, at most `MAX_NAME_LENGTH` code points. */
export function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ');
  return [...name].slice(0, MAX_NAME_LENGTH).join('').trimEnd();
}

const pad = (n: number): string => String(n).padStart(2, '0');

/** The local calendar day as `YYYY-MM-DD`. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** `[year, month, day]` of a real `YYYY-MM-DD` day, else null. */
function dayParts(iso: string): [number, number, number] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d
    ? [y, mo, d]
    : null;
}

/** "29 November 2026", in English whatever the browser's locale (the UI is English). */
export function formatCertificateDate(iso: string): string {
  const parts = dayParts(iso);
  if (!parts) return '';
  const [y, mo, d] = parts;
  return `${d} ${MONTHS[mo - 1]} ${y}`;
}

/** The saved certificate; missing, corrupt or blocked storage reads as empty. Never throws. */
export function loadCertificate(): CertificateRecord {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CERTIFICATE_KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const { name, date } = raw as Record<string, unknown>;
      if (typeof name === 'string' && typeof date === 'string') return { name, date };
    }
  } catch {
    /* unreadable */
  }
  return { name: '', date: '' };
}

function save(record: CertificateRecord): void {
  try {
    localStorage.setItem(CERTIFICATE_KEY, JSON.stringify(record));
  } catch {
    /* not remembered */
  }
}

/** Remember the name, cleaned (best effort). */
export function saveCertificateName(name: string): void {
  save({ ...loadCertificate(), name: cleanName(name) });
}

/** The certificate's date: the stored one, else `today`, stored from now on (best effort). */
export function ensureCertificateDate(today = todayIso()): string {
  const record = loadCertificate();
  if (dayParts(record.date)) return record.date;
  save({ ...record, date: today });
  return today;
}

/** The certificate page's address for `name` and `date`. */
export function certificateUrl(name: string, date: string): string {
  return `${CERTIFICATE_BASE}#n=${encodeURIComponent(name)}&d=${date}`;
}

/** The name and date in a certificate link's hash, or null unless both are valid. */
export function parseCertificateHash(hash: string): CertificateRecord | null {
  const fields = new Map<string, string>();
  for (const pair of hash.replace(/^#/, '').split('&')) {
    const at = pair.indexOf('=');
    if (at < 0) continue;
    try {
      fields.set(pair.slice(0, at), decodeURIComponent(pair.slice(at + 1)));
    } catch {
      return null;
    }
  }
  const name = fields.get('n') ?? '';
  const date = fields.get('d') ?? '';
  if (name === '' || cleanName(name) !== name || [...name].length > MAX_NAME_LENGTH) return null;
  if (!dayParts(date)) return null;
  return { name, date };
}

/** LinkedIn's post editor with the share text and `link` written in. */
export function linkedInShareUrl(link: string): string {
  return `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(`${SHARE_TEXT} ${link}`)}`;
}
