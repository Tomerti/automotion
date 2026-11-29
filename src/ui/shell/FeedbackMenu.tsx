import { useEffect, useRef } from 'react';
import { openBugReport } from './bugReportStore';
import { ideaUrl } from './feedback';
import { FeedbackIcon } from './icons';
import { focusFirstItem, onMenuKeyDown, usePopover } from './usePopover';

/**
 * The top bar's Send feedback button: Report a bug opens `BugReportDialog` (which can attach
 * the automaton), Suggest an idea goes straight to GitHub's idea form.
 */
export function FeedbackMenu(): React.JSX.Element {
  const { open, setOpen, rootRef, triggerRef } = usePopover();
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) focusFirstItem(menuRef.current);
  }, [open]);
  // Focus back on the button first: the bug dialog hands focus back to what had it when it opened.
  const close = (): void => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="av-menu-anchor" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="av-icon-button"
        aria-label="Send feedback"
        title="Send feedback"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <FeedbackIcon />
      </button>
      {open && (
        <div
          ref={menuRef}
          className="av-popover av-menu av-menu-end av-feedback-menu"
          role="menu"
          aria-label="Feedback"
          onKeyDown={onMenuKeyDown}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              openBugReport();
            }}
          >
            Report a bug
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close();
              window.open(ideaUrl(), '_blank', 'noopener');
            }}
          >
            Suggest an idea
          </button>
        </div>
      )}
    </div>
  );
}
