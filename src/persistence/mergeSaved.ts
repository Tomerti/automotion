import type { Automaton } from '../core/model';

export interface MergeInput {
  /** This tab's automata, less the running lesson's. */
  ours: readonly Automaton[];
  /** What is saved now: another tab saved since this one last looked. */
  stored: readonly Automaton[];
  /**
   * This tab's automata as of its last look or save, by id. One that is no longer the same object
   * has been changed here since, and one that is gone has been deleted here.
   */
  synced: ReadonlyMap<string, Automaton>;
  /** Ids deleted in any tab. */
  deleted: ReadonlySet<string>;
}

export interface MergeResult {
  automata: Automaton[];
  /** The next `synced`: changes and deletions made here still count until they are saved. */
  synced: Map<string, Automaton>;
  /** A saved automaton was overwritten by another tab's save: save again to put it back. */
  lost: boolean;
}

/** JSON with sorted keys: a loaded automaton's keys come in the schema's order. */
function canonical(a: Automaton): string {
  return JSON.stringify(a, (_key, value: unknown) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => (x < y ? -1 : 1)))
      : value,
  );
}

/**
 * Combine this tab's automata with what another tab saved. What changed here since the last sync
 * wins; everything else follows what is saved, in its order. An automaton missing from it was
 * deleted only if its id is in `deleted`: two tabs saving at the same moment can overwrite each
 * other, and that must not look like a deletion. Unchanged automata keep their object (and so
 * their undo history).
 */
export function mergeSaved({ ours, stored, synced, deleted }: MergeInput): MergeResult {
  const storedIds = new Set(stored.map((a) => a.id));
  const isChanged = (a: Automaton): boolean => synced.get(a.id) !== a;
  const overwritten = ours.filter(
    (a) => !isChanged(a) && !storedIds.has(a.id) && !deleted.has(a.id),
  );
  const first = ours.filter((a) => isChanged(a) || overwritten.includes(a));

  const firstIds = new Set(first.map((a) => a.id));
  const oursById = new Map(ours.map((a) => [a.id, a]));
  const nextSynced = new Map<string, Automaton>();
  for (const a of first) {
    const before = synced.get(a.id);
    if (before) nextSynced.set(a.id, before);
  }

  const rest: Automaton[] = [];
  for (const theirs of stored) {
    if (firstIds.has(theirs.id)) continue;
    const own = oursById.get(theirs.id);
    const before = synced.get(theirs.id);
    if (!own && before) {
      // Deleted here, not saved yet.
      nextSynced.set(theirs.id, before);
      continue;
    }
    const next = own && canonical(own) === canonical(theirs) ? own : theirs;
    nextSynced.set(next.id, next);
    rest.push(next);
  }
  return { automata: [...first, ...rest], synced: nextSynced, lost: overwritten.length > 0 };
}
