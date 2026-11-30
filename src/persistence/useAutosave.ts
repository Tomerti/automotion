import { useEffect, useRef } from 'react';
import type { Automaton } from '../core/model';
import { appStore } from '../store/store';
import { canonical, legacyEntries, mergeSaved, nextEntries } from './mergeSaved';
import type { SavedEntries } from './mergeSaved';
import { NO_PERSIST_WARNING, parseSavedList, saveList, STORAGE_KEY } from './storage';

const DEBOUNCE_MS = 500;

export interface AutosaveOptions {
  /** Called once, the first time a save fails (e.g. storage is full or blocked). */
  onFail?: (message: string) => void;
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** The automata that are saved: all but the running lesson's. */
function ownAutomata(): Automaton[] {
  const { automata, lessonIds } = appStore.getState();
  return automata.filter((a) => !lessonIds.includes(a.id));
}

/** The saved list as text; `null` when nothing is saved or storage is blocked. */
function readRaw(storage: Storage | null): string | null {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * Save the automata, less the running lesson's, to localStorage 500 ms after the last change; a save
 * still pending when the page is hidden (`visibilitychange`) or unloaded (`pagehide`) is written
 * immediately.
 *
 * Every open tab saves the whole list, so each first takes in what the others saved since it last
 * looked. It also does so when another tab saves, and when it opens or is shown again (a frozen tab
 * isn't told of saves), so an edit never starts from an old copy. Two tabs can still save over each
 * other, since a save takes a few milliseconds to reach the other tabs. Each automaton's revision
 * says which copy is newer (`mergeSaved`), and the tab that has it saves it again.
 */
export function useAutosave(options: AutosaveOptions = {}): void {
  const onFail = useRef(options.onFail);
  useEffect(() => {
    onFail.current = options.onFail;
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    let warned = false;
    let adopting = false;
    /** The saved text as of this tab's last look or save; `undefined` before the first look. */
    let lastRaw: string | null | undefined;
    /** See `legacyEntries`. */
    const legacyBase = new Map<string, string>();
    // Anything saved or deleted since this tab loaded its automata is newer than them. A blank
    // automaton that was never saved isn't known.
    const first = parseSavedList(readRaw(browserStorage()));
    const savedIds = new Set(first?.entries?.keys() ?? first?.automata.map((a) => a.id));
    let known: SavedEntries = new Map(
      ownAutomata()
        .filter((a) => savedIds.has(a.id))
        .map((a) => [a.id, { rev: -1, automaton: a }]),
    );

    /** Take in what other tabs saved; true when this tab must save to put something back. */
    const pull = (storage: Storage | null): boolean => {
      const raw = readRaw(storage);
      if (raw === lastRaw) return false;
      const opening = lastRaw === undefined;
      lastRaw = raw;
      const saved = parseSavedList(raw);
      if (saved === null) return false;
      // While opening, there is nothing yet to compare an old version's list with.
      const stored =
        saved.entries ?? legacyEntries(saved.automata, opening ? new Map() : known, legacyBase);
      if (opening || saved.entries === null) {
        for (const a of saved.automata) legacyBase.set(a.id, canonical(a));
      }
      const merged = mergeSaved({ ours: ownAutomata(), known, stored });
      known = merged.known;
      const { automata, lessonIds } = appStore.getState();
      const next = [...automata.filter((a) => lessonIds.includes(a.id)), ...merged.automata];
      if (next.length !== automata.length || next.some((a, i) => a !== automata[i])) {
        adopting = true;
        try {
          appStore.getState().adoptSaved(next);
        } finally {
          adopting = false;
        }
      }
      // An old version's save also drops the revisions, so put those back too.
      return merged.lost || (saved.entries === null && !opening);
    };

    const push = (storage: Storage | null): boolean => {
      const own = ownAutomata();
      const entries = nextEntries(own, known, Date.now());
      const raw = saveList(storage, own, entries);
      if (raw === null) return false;
      lastRaw = raw;
      known = entries;
      return true;
    };

    const save = (): void => {
      clearTimeout(timer);
      pending = false;
      const storage = browserStorage();
      pull(storage);
      if (!push(storage) && !warned) {
        warned = true;
        onFail.current?.(NO_PERSIST_WARNING);
      }
    };
    const catchUp = (): void => {
      if (pull(browserStorage())) save();
    };
    const unsubscribe = appStore.subscribe((state, prev) => {
      if (adopting || state.automata === prev.automata) return;
      clearTimeout(timer);
      pending = true;
      timer = setTimeout(save, DEBOUNCE_MS);
    });
    const flush = (): void => {
      if (pending) save();
    };
    const onStorage = (e: StorageEvent): void => {
      if (e.key === STORAGE_KEY) catchUp();
    };
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') flush();
      else catchUp();
    };
    catchUp();
    window.addEventListener('pagehide', flush);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribe();
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      clearTimeout(timer);
    };
  }, []);
}
