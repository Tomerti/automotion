import { useEffect, useState } from 'react';
import { Certificate } from './Certificate';
import { parseCertificateHash } from './certificateData';
import './certificate.css';

/** The AutoMotion mark (the favicon's drawing), for the page without a certificate. */
function Mark(): React.JSX.Element {
  return (
    <svg
      width={44}
      height={44}
      viewBox="0 0 64 64"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M34.17 22.08L42.98 11.75A8 8 0 1 1 54.86 22.45L49.64 27.94"
        stroke="var(--av-highlighter, #f76707)"
        strokeWidth={4.5}
      />
      <path
        d="M45.5 32.29L46.45 24.91L52.83 30.97z"
        fill="var(--av-highlighter, #f76707)"
        stroke="var(--av-highlighter, #f76707)"
        strokeWidth={2}
      />
      <circle
        cx={31}
        cy={37}
        r={13}
        stroke="var(--av-ink, #1c2333)"
        strokeWidth={4.5}
        fill="var(--av-surface-raised, #fff)"
      />
      <circle cx={31} cy={37} r={5.75} stroke="var(--av-ink, #1c2333)" strokeWidth={4} />
      <path d="M4 37H9" stroke="var(--av-ink, #1c2333)" strokeWidth={4.5} />
      <path
        d="M15.5 37L9 42L9 32z"
        fill="var(--av-ink, #1c2333)"
        stroke="var(--av-ink, #1c2333)"
        strokeWidth={2}
      />
    </svg>
  );
}

/** The address's hash, kept current: a link that changes only the hash doesn't reload the page. */
function useLocationHash(): string {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const update = (): void => setHash(location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return hash;
}

/**
 * The certificate page (`/automotion/certificate/#n=…&d=…`), where a shared certificate link
 * lands: the certificate the hash describes, or, without a valid one, an invitation to earn one.
 * Reads the address unless given `hash`.
 */
export function CertificatePage({ hash }: { hash?: string }): React.JSX.Element {
  const locationHash = useLocationHash();
  const record = parseCertificateHash(hash ?? locationHash);
  const open = (
    <a className="av-go av-cert-open" href="../">
      Open AutoMotion
    </a>
  );
  if (!record) {
    return (
      <main className="av-cert-page" data-testid="certificate-fallback">
        <Mark />
        <h1 className="av-cert-invite">Finish all seven AutoMotion lessons to earn one</h1>
        {open}
      </main>
    );
  }
  return (
    <main className="av-cert-page" data-testid="certificate-page">
      <div className="av-cert-page-frame">
        <Certificate name={record.name} date={record.date} />
      </div>
      {open}
    </main>
  );
}
