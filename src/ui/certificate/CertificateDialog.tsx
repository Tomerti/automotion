import { useEffect, useId, useRef, useState } from 'react';
import { track } from '../../analytics';
import { CloseIcon } from '../shell/icons';
import { useModalDialog } from '../shell/useModalDialog';
import { Confetti } from '../tutorial/FinishedCard';
import { Certificate } from './Certificate';
import {
  certificateUrl,
  cleanName,
  ensureCertificateDate,
  linkedInShareUrl,
  loadCertificate,
  MAX_NAME_LENGTH,
  saveCertificateName,
} from './certificateData';
import '../tutorial/tutorial.css';

/**
 * The certificate for finishing every lesson, with the name box and Share on LinkedIn. `earned`
 * opens it as the reward (confetti, "You finished all seven"); `view` reopens it from the Lessons
 * tab. A click or tap outside leaves it open: it holds a name being typed, and shows once.
 */
export function CertificateDialog({
  mode,
  onClose,
}: {
  mode: 'earned' | 'view';
  onClose: () => void;
}): React.JSX.Element {
  const dialogRef = useRef<HTMLDivElement>(null);
  useModalDialog(dialogRef, onClose);
  const id = useId();
  const [date] = useState(() => ensureCertificateDate());
  const [name, setName] = useState(() => loadCertificate().name);
  const cleaned = cleanName(name);
  const title = mode === 'earned' ? 'All lessons complete!' : 'Your certificate';

  useEffect(() => {
    track('certificate');
  }, []);

  const share = (): void => {
    window.open(linkedInShareUrl(certificateUrl(cleaned, date)), '_blank', 'noopener');
    track('certificate-share');
  };

  return (
    <div className="av-modal-backdrop av-welcome-backdrop" data-testid="modal-backdrop">
      <div
        ref={dialogRef}
        className="av-modal av-welcome av-finished av-certificate-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
      >
        {mode === 'earned' && <Confetti />}
        <header className="av-modal-head">
          <h2 id={`${id}-title`}>{title}</h2>
          <button
            type="button"
            className="av-icon-button"
            aria-label="Close"
            title="Close (Esc)"
            data-focus-stop
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </header>
        {mode === 'earned' && (
          <p className="av-finished-cheer">You finished all seven. Here&apos;s your certificate.</p>
        )}
        <div className="av-certificate-frame">
          <Certificate name={name} date={date} />
        </div>
        <label className="av-certificate-label" htmlFor={`${id}-name`}>
          Name on the certificate
        </label>
        <input
          id={`${id}-name`}
          className="av-certificate-input"
          data-testid="certificate-name-input"
          data-focus-stop
          maxLength={MAX_NAME_LENGTH}
          autoComplete="name"
          spellCheck={false}
          value={name}
          aria-describedby={`${id}-note`}
          onChange={(e) => {
            setName(e.target.value);
            saveCertificateName(e.target.value);
          }}
        />
        <p id={`${id}-note`} className="av-certificate-note">
          Your name stays in your browser until you share it on LinkedIn.
        </p>
        <div className="av-welcome-actions">
          <button
            type="button"
            className="av-go"
            data-testid="certificate-share"
            data-focus-stop
            disabled={cleaned === ''}
            title={cleaned === '' ? 'Type your name first' : undefined}
            onClick={share}
          >
            Share on LinkedIn
          </button>
          <button type="button" data-focus-stop onClick={onClose}>
            Back to building
          </button>
        </div>
      </div>
    </div>
  );
}
