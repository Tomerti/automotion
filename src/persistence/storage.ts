import { z } from 'zod';
import type { Automaton } from '../core/model';
import { emptyAutomaton } from '../core/model';
import { parseFile, serialize } from './fileFormat';
import type { SavedEntries, SavedEntry } from './mergeSaved';
import { isUntouchedOldExample } from './oldExamples';

export const STORAGE_KEY = 'automotion:v1';
export const BACKUP_KEY = 'automotion:v1:corrupt-backup';
/** Open tabs hear of a deletion right away, so only recent ones matter. */
const MAX_DELETED = 500;

const rev = z.number().int().nonnegative();
/**
 * What the autosave adds to the file format, for `mergeSaved`: revisions and deletions by id. Other
 * readers, older versions included, ignore it, and a list saved by one of those lacks it.
 */
const revisionsSchema = z.object({
  revs: z.record(z.string(), rev),
  deleted: z.record(z.string(), rev),
});

/** Set once the first release's untouched example automata have been removed. */
export const OLD_EXAMPLES_CHECKED_KEY = 'automotion:old-examples-checked';

/** Every key's prefix before the project was renamed AutoMotion. */
const LEGACY_PREFIX = 'automaton-vis:';
const PREFIX = 'automotion:';

/**
 * Move keys saved under the old name to the new one (same origin, so they are still here),
 * keeping any new key that already exists. Runs before anything reads storage. Best-effort.
 */
export function migrateLegacyKeys(storage: Storage | null): void {
  if (storage === null) return;
  try {
    const legacy: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key?.startsWith(LEGACY_PREFIX)) legacy.push(key);
    }
    for (const key of legacy) {
      const value = storage.getItem(key);
      const renamed = PREFIX + key.slice(LEGACY_PREFIX.length);
      if (value !== null && storage.getItem(renamed) === null) storage.setItem(renamed, value);
      storage.removeItem(key);
    }
  } catch {
    // Storage may be unavailable or full; the old keys stay where they are.
  }
}

export const NO_PERSIST_WARNING = "Changes won't persist — export to save";
const CORRUPT_WARNING =
  'Saved data could not be read; a backup was kept and a blank automaton was opened';

/** First launch (or unreadable data): one blank DFA to draw on. Examples load only on request. */
function blank(): Automaton[] {
  return [emptyAutomaton('Untitled', 'DFA')];
}

/**
 * True the first time this browser loads since the old-example cleanup shipped, and marks it done,
 * so the cleanup runs once: examples imported later are left alone. Without storage, never.
 */
function claimOldExampleCleanup(storage: Storage): boolean {
  try {
    if (storage.getItem(OLD_EXAMPLES_CHECKED_KEY) !== null) return false;
    storage.setItem(OLD_EXAMPLES_CHECKED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

/** Remove the first release's seeded examples that were never changed, and save the result. */
function dropOldExamples(storage: Storage, automata: Automaton[]): Automaton[] {
  const kept = automata.filter((a) => !isUntouchedOldExample(a));
  if (kept.length === automata.length) return automata;
  const out = kept.length > 0 ? kept : blank();
  saveToStorage(storage, out);
  return out;
}

export function loadFromStorage(storage: Storage | null): {
  automata: Automaton[];
  warning?: string;
} {
  if (storage === null) return { automata: blank(), warning: NO_PERSIST_WARNING };
  let raw: string | null;
  try {
    raw = storage.getItem(STORAGE_KEY);
  } catch {
    return { automata: blank(), warning: NO_PERSIST_WARNING };
  }
  const cleanup = claimOldExampleCleanup(storage);
  if (raw === null) return { automata: blank() };
  const parsed = parseFile(raw, new Set(), { repair: true });
  if (parsed.ok) {
    const automata = cleanup ? dropOldExamples(storage, parsed.automata) : parsed.automata;
    return { automata: automata.length > 0 ? automata : blank() };
  }
  try {
    storage.setItem(BACKUP_KEY, raw);
  } catch {
    // The backup is best-effort.
  }
  return { automata: blank(), warning: CORRUPT_WARNING };
}

export interface SavedList {
  automata: Automaton[];
  /** The same automata, in their order, then the deletions; `null` in a list without revisions. */
  entries: SavedEntries | null;
}

/** The list in the saved text; `null` when there is none or it can't be read. */
export function parseSavedList(raw: string | null): SavedList | null {
  const parsed = raw === null ? null : parseFile(raw, new Set(), { repair: true });
  if (raw === null || !parsed?.ok) return null;
  const { automata } = parsed;
  const revisions = revisionsSchema.safeParse(JSON.parse(raw));
  if (!revisions.success) return { automata, entries: null };
  const revs = new Map(Object.entries(revisions.data.revs));
  const entries = new Map<string, SavedEntry>();
  for (const a of automata) entries.set(a.id, { rev: revs.get(a.id) ?? 0, automaton: a });
  for (const [id, rev] of Object.entries(revisions.data.deleted)) {
    if (!entries.has(id)) entries.set(id, { rev, automaton: null });
  }
  return { automata, entries };
}

/**
 * Save `automata` with their revisions and the latest deletions from `entries`: all in one value,
 * so they can't get out of step. The saved text, or `null` if saving failed.
 */
export function saveList(
  storage: Storage | null,
  automata: readonly Automaton[],
  entries: SavedEntries,
): string | null {
  const revs = automata.map((a) => [a.id, entries.get(a.id)?.rev ?? 0]);
  const deleted = [...entries]
    .filter(([, entry]) => entry.automaton === null)
    .slice(-MAX_DELETED)
    .map(([id, entry]) => [id, entry.rev]);
  const text = serialize([...automata], {
    revs: Object.fromEntries(revs),
    deleted: Object.fromEntries(deleted),
  });
  if (storage === null) return null;
  try {
    storage.setItem(STORAGE_KEY, text);
    return text;
  } catch {
    return null;
  }
}

export function saveToStorage(storage: Storage | null, automata: Automaton[]): boolean {
  if (storage === null) return false;
  try {
    storage.setItem(STORAGE_KEY, serialize(automata));
    return true;
  } catch {
    return false;
  }
}
