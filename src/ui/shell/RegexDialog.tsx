import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { isPartialCommand, normalizeRegexText, parseRegex } from '../../core/regex';
import { canBuildFromRegex } from '../../core/regexToDfa';
import { createFromRegex } from '../../store/regexActions';
import { fitActive } from '../canvas/useCanvasEditing';
import { useRewritingChange } from '../useRewritingChange';
import { CloseIcon } from './icons';
import { closeRegexDialog, useRegexDialog } from './regexDialogStore';
import { toast } from './toastStore';
import { isTouchOnly } from './touch';
import { useModalDialog } from './useModalDialog';

/** The open regex dialog, if any (rendered once, in `App`). */
export function RegexDialog(): React.JSX.Element | null {
  const open = useRegexDialog((s) => s.open);
  return open ? <RegexModal /> : null;
}

/**
 * The empty canvas's regex link ("or build one from a regex", on a phone "Create a DFA from a
 * regex"): a box for a regular expression. Create DFA builds the regex's minimal DFA in the empty
 * automaton (or adds it as a new one); a syntax error is shown under the offending character.
 */
function RegexModal(): React.JSX.Element {
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const caretRef = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const onChange = useRewritingChange(inputRef, text, setText, normalizeRegexText);
  // Where the caret is: a `\` right before it may still be `\eps` or `\emptyset` being typed.
  const [caret, setCaret] = useState(0);
  const id = useId();
  useModalDialog(dialogRef, closeRegexDialog);
  // After the dialog's own focus (effects run in order): the box is what to use first. Not on a
  // touch-only device, where focusing it opens the keyboard over the dialog: the box waits for a tap.
  useEffect(() => {
    if (!isTouchOnly()) inputRef.current?.focus();
  }, []);

  const refusal = useMemo(() => canBuildFromRegex(text), [text]);
  const parsed = text === '' ? null : parseRegex(text);
  const error = parsed && !parsed.ok && !isPartialCommand(text, parsed.at, caret) ? parsed : null;
  // Parses but can't be built (too long, too many states): said under the box too, not only as a tooltip.
  const tooLong = parsed?.ok && refusal !== null ? refusal : null;

  const submit = (): void => {
    if (refusal !== null) return;
    closeRegexDialog();
    // The DFA lands in the canvas the dialog came from: fit it, whatever that canvas was panned to.
    void createFromRegex(text, (m) => toast(m, 'error')).then((id) => {
      if (id !== null) fitActive();
    });
  };

  return (
    // A click or tap outside the dialog doesn't close it, so a stray one never loses the regex
    // being typed: Escape and the close button do.
    <div className="av-modal-backdrop" data-testid="modal-backdrop">
      <div
        ref={dialogRef}
        className="av-modal av-regex"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
      >
        <header className="av-modal-head">
          <h2 id={`${id}-title`}>Create a DFA from a regex</h2>
          <button
            type="button"
            className="av-icon-button"
            aria-label="Close"
            title="Close (Esc)"
            data-focus-stop
            onClick={closeRegexDialog}
          >
            <CloseIcon />
          </button>
        </header>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            ref={inputRef}
            className="av-regex-input"
            data-testid="regex-input"
            aria-label="Regex"
            aria-invalid={error !== null || tooLong !== null}
            aria-describedby={error || tooLong ? `${id}-error` : `${id}-syntax`}
            data-focus-stop
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            placeholder="(a|b)*abb"
            value={text}
            onChange={(e) => {
              const { value, selectionStart } = e.target;
              setCaret(normalizeRegexText(value.slice(0, selectionStart ?? value.length)).length);
              onChange(e);
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart ?? 0)}
            onScroll={(e) => {
              if (caretRef.current) caretRef.current.scrollLeft = e.currentTarget.scrollLeft;
            }}
          />
          {error && (
            <div
              id={`${id}-error`}
              className="av-regex-error"
              data-testid="regex-error"
              role="alert"
            >
              <div
                ref={caretRef}
                className="av-regex-caret"
                data-testid="regex-caret"
                aria-hidden="true"
              >
                {/* The text before the error, invisible: same glyphs and widths as the box. */}
                <span data-testid="regex-caret-pad">{text.slice(0, error.at)}</span>
                <span data-testid="regex-caret-mark">^</span>
              </div>
              <p>{error.error}</p>
            </div>
          )}
          {tooLong && (
            <div
              id={`${id}-error`}
              className="av-regex-error"
              data-testid="regex-error"
              role="alert"
            >
              <p>{tooLong}</p>
            </div>
          )}
          {/* Each operator in a chip, commas between: a · could be read as concatenation. */}
          <p id={`${id}-syntax`} className="av-regex-syntax">
            <code>|</code> or, <code>+</code> one or more, <code>*</code> any number,{' '}
            <span className="av-regex-pair">
              ε as <code>{String.raw`\eps`}</code>
            </span>
            ,{' '}
            <span className="av-regex-pair">
              ∅ as <code>{String.raw`\emptyset`}</code>
            </span>
          </p>
          <div className="av-regex-foot">
            <button
              type="submit"
              className="av-go"
              data-testid="regex-build"
              data-focus-stop
              disabled={refusal !== null}
              title={refusal ?? undefined}
            >
              Create DFA
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
