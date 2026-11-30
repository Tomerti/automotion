import type { Automaton } from '../core/model';

/** An automaton as saved, or its deletion (`null`). Of two entries, the higher `rev` is newer. */
export interface SavedEntry {
  rev: number;
  automaton: Automaton | null;
}

/** By automaton id. Deletions stay, so that an older copy can't bring the automaton back. */
export type SavedEntries = ReadonlyMap<string, SavedEntry>;

export interface MergeInput {
  /** This tab's automata, less the running lesson's. */
  ours: readonly Automaton[];
  /**
   * The newest saved entries this tab knows of. An automaton of ours that isn't the same object as
   * its entry's has been changed here since, and one that is gone has been deleted here.
   */
  known: SavedEntries;
  /** What is saved now, in its order. */
  stored: SavedEntries;
}

export interface MergeResult {
  automata: Automaton[];
  /** The next `known`: changes and deletions made here still count until they are saved. */
  known: SavedEntries;
  /** What is saved is missing something, or has an older copy: save again to put it back. */
  lost: boolean;
}

/** JSON with sorted keys: a loaded automaton's keys come in the schema's order. */
export function canonical(a: Automaton): string {
  return JSON.stringify(a, (_key, value: unknown) =>
    typeof value === 'object' && value !== null && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([x], [y]) => (x < y ? -1 : 1)))
      : value,
  );
}

/**
 * Whether `a` replaces `b`. Two tabs can save different entries with the same `rev`: every tab must
 * then pick the same one, so an automaton beats a deletion, and otherwise their text decides.
 */
function isNewer(a: SavedEntry, b: SavedEntry): boolean {
  if (a.rev !== b.rev) return a.rev > b.rev;
  if (!a.automaton || !b.automaton) return a.automaton !== null && b.automaton === null;
  return canonical(a.automaton) > canonical(b.automaton);
}

/**
 * Combine this tab's automata with what is saved. For each automaton the newest entry wins,
 * whichever tab saved last: two tabs saving at the same moment can overwrite each other, and the
 * one that knows of something newer puts it back (`lost`). What changed here and isn't saved yet
 * wins over both; a deletion not saved yet gives way to a newer edit. Own changes come first, and
 * the rest keeps the saved order. Unchanged automata keep their object (and so their undo history).
 */
export function mergeSaved({ ours, known, stored }: MergeInput): MergeResult {
  const next = new Map(known);
  const restored = new Set<string>();
  for (const [id, mine] of known) {
    const theirs = stored.get(id);
    // Only so many deletions are saved, so one may be missing. It matters only if an older copy
    // of its automaton is saved.
    if (theirs ? isNewer(mine, theirs) : mine.automaton !== null) restored.add(id);
  }
  for (const [id, theirs] of stored) {
    const mine = known.get(id);
    if (mine && !isNewer(theirs, mine)) continue;
    const same =
      mine?.automaton &&
      theirs.automaton &&
      canonical(mine.automaton) === canonical(theirs.automaton);
    next.set(id, same ? { rev: theirs.rev, automaton: mine.automaton } : theirs);
  }

  const isChanged = (a: Automaton): boolean => known.get(a.id)?.automaton !== a;
  const first = ours.filter((a) => isChanged(a) || restored.has(a.id));
  const firstIds = new Set(first.map((a) => a.id));
  const ourIds = new Set(ours.map((a) => a.id));
  const rest: Automaton[] = [];
  for (const id of stored.keys()) {
    const automaton = next.get(id)?.automaton;
    if (!automaton || firstIds.has(id)) continue;
    const deletedHere = !ourIds.has(id) && known.get(id)?.automaton === automaton;
    if (!deletedHere) rest.push(automaton);
  }
  return { automata: [...first, ...rest], known: next, lost: restored.size > 0 };
}

/**
 * The entries to save for `ours`: `known` with this tab's changes and deletions. An edit's `rev` is
 * the time, `now`, but always higher than what it replaces. A deletion's is only one higher, so an
 * edit another tab makes at the same time wins.
 */
export function nextEntries(
  ours: readonly Automaton[],
  known: SavedEntries,
  now: number,
): SavedEntries {
  const next = new Map(known);
  for (const a of ours) {
    const before = known.get(a.id);
    if (before?.automaton === a) continue;
    next.set(a.id, { rev: Math.max(now, (before?.rev ?? 0) + 1), automaton: a });
  }
  const ids = new Set(ours.map((a) => a.id));
  for (const [id, entry] of known) {
    if (!entry.automaton || ids.has(id)) continue;
    // Last, as the newest deletion.
    next.delete(id);
    next.set(id, { rev: entry.rev + 1, automaton: null });
  }
  return next;
}

/**
 * Entries for a save without revisions, by a tab still on the version before them (it never looks
 * at what others save). `base` is the last content such a tab is known to have had, by id, as
 * `canonical` text: an automaton that is still the same there is old, and any other change was made
 * there, so it is newer. A missing one may only be unknown there, so it never counts as deleted.
 */
export function legacyEntries(
  automata: readonly Automaton[],
  known: SavedEntries,
  base: ReadonlyMap<string, string>,
): SavedEntries {
  return new Map(
    automata.map((automaton): [string, SavedEntry] => {
      const before = known.get(automaton.id);
      const text = canonical(automaton);
      let rev = 0;
      if (before?.automaton && canonical(before.automaton) === text) rev = before.rev;
      else if (before && base.get(automaton.id) !== text) rev = before.rev + 1;
      return [automaton.id, { rev, automaton }];
    }),
  );
}
