import { useEffect, useId, useRef, useState } from 'react';
import { shareUrl } from '../../persistence/shareLink';
import { appStore } from '../../store/store';
import { closeBugReport, useBugReport } from './bugReportStore';
import { bugReportUrl, fitsInIssueUrl, TOO_LONG_NOTE } from './feedback';
import { toast } from './toastStore';
import { useModalDialog } from './useModalDialog';

/** The open Report a bug dialog, if any (rendered once, in `App`). */
export function BugReportDialog(): React.JSX.Element | null {
  const open = useBugReport((s) => s.open);
  return open ? <BugReportModal /> : null;
}

/** The automaton's share link: being built, not possible, or built (and whether it fits the URL). */
type LinkState =
  { status: 'pending' } | { status: 'failed' } | { status: 'ready'; url: string; fits: boolean };

/** Copy a link too long for GitHub's URL, and say whether that worked. */
function copyForReport(link: string): void {
  const failed = (): void => toast('Could not copy the link: use Share link', 'error');
  // No clipboard API off HTTPS and in some in-app browsers: GitHub must still open.
  if (typeof navigator.clipboard?.writeText !== 'function') failed();
  else
    navigator.clipboard
      .writeText(link)
      .then(() => toast('Link copied: paste it into the report'), failed);
}

/** The automaton on screen, if it has anything to show. */
function shownAutomaton() {
  const { automata, activeId } = appStore.getState();
  const a = automata.find((x) => x.id === activeId);
  return a && a.states.length > 0 ? a : undefined;
}

/**
 * Before GitHub's bug form: whether to put a link to the automaton on screen in the report.
 * The link is built as the dialog opens, so Continue opens GitHub within the click itself
 * (Safari and iOS block a `window.open` that follows an `await`).
 */
function BugReportModal(): React.JSX.Element {
  const dialogRef = useRef<HTMLDivElement>(null);
  const id = useId();
  useModalDialog(dialogRef, closeBugReport);
  const [automaton] = useState(shownAutomaton);
  const [link, setLink] = useState<LinkState>({ status: automaton ? 'pending' : 'failed' });
  const [include, setInclude] = useState(true);

  useEffect(() => {
    if (!automaton) return;
    let live = true;
    shareUrl(automaton, location.origin + location.pathname).then(
      (url) => live && setLink({ status: 'ready', url, fits: fitsInIssueUrl(bugReportUrl(url)) }),
      () => live && setLink({ status: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [automaton]);

  const canLink = automaton !== undefined && link.status !== 'failed';
  const withLink = canLink && include;

  const proceed = (): void => {
    let url = bugReportUrl();
    if (withLink && link.status === 'ready') {
      url = bugReportUrl(link.fits ? link.url : TOO_LONG_NOTE);
      if (!link.fits) copyForReport(link.url);
    }
    window.open(url, '_blank', 'noopener');
    closeBugReport();
  };

  return (
    <div
      className="av-modal-backdrop"
      data-testid="modal-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) closeBugReport();
      }}
    >
      <div
        ref={dialogRef}
        className="av-modal av-confirm av-bug-report"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-body`}
        tabIndex={-1}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <h2 id={`${id}-title`} className="av-confirm-title">
          Report a bug
        </h2>
        <div id={`${id}-body`} className="av-confirm-body">
          <p className="av-confirm-note">You’ll describe it on GitHub (you need an account).</p>
        </div>
        {canLink && (
          <label className="av-bug-report-include">
            <input
              type="checkbox"
              data-focus-stop
              checked={include}
              onChange={(e) => setInclude(e.target.checked)}
            />
            <span>Include a link to “{automaton.name}” so the bug can be seen</span>
          </label>
        )}
        {withLink && link.status === 'ready' && !link.fits && (
          <p className="av-bug-report-long">
            Too long to fill in on GitHub: it will be copied for you to paste.
          </p>
        )}
        <div className="av-confirm-actions">
          <button type="button" data-focus-stop onClick={closeBugReport}>
            Cancel
          </button>
          <button
            type="button"
            className="av-primary"
            data-focus-stop
            disabled={withLink && link.status === 'pending'}
            onClick={proceed}
          >
            Continue to GitHub
          </button>
        </div>
      </div>
    </div>
  );
}
