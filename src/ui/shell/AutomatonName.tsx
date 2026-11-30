import { useState } from 'react';
import { renameAutomaton } from '../../core/edit';
import { appStore, useAppStore } from '../../store/store';

/**
 * The open automaton's name; click to rename it in place. Switching, creating, deleting and
 * files live in the history bar.
 */
export function AutomatonName(): React.JSX.Element {
  const current = useAppStore((s) => s.automata.find((a) => a.id === s.activeId));
  const tracing = useAppStore((s) => s.trace !== null);
  // By id: another tab can delete the open automaton midway, which opens a different one.
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const renaming = current !== undefined && current.id === renamingId;

  const commit = (id: string, name: string): void => {
    setRenamingId(null);
    const trimmed = name.trim();
    const { activeId, edit } = appStore.getState();
    if (activeId !== id || trimmed === '' || trimmed === current?.name) return;
    edit((a) => renameAutomaton(a, trimmed));
  };

  return (
    <div className="av-switcher">
      {renaming ? (
        <input
          className="av-switcher-input"
          aria-label="Automaton name"
          defaultValue={current.name}
          size={Math.max(8, current.name.length + 1)}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => commit(current.id, e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            else if (e.key === 'Escape') {
              e.stopPropagation();
              e.currentTarget.value = current.name;
              e.currentTarget.blur();
            }
          }}
        />
      ) : (
        <button
          type="button"
          className="av-switcher-name"
          title={tracing ? undefined : 'Rename'}
          disabled={!current || tracing}
          onClick={() => setRenamingId(current?.id ?? null)}
        >
          {current?.name ?? 'No automaton'}
        </button>
      )}
    </div>
  );
}
