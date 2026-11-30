import { useEffect, useRef } from 'react';
import type { Automaton } from '../core/model';
import { appStore } from '../store/store';
import { parseFile, serialize } from './fileFormat';
import { mergeSaved } from './mergeSaved';
import {
  loadDeleted,
  NO_PERSIST_WARNING,
  saveDeleted,
  saveToStorage,
  STORAGE_KEY,
} from './storage';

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

/** The automata in the saved text; `null` when there is none or it can't be read. */
function parseSaved(raw: string | null): Automaton[] | null {
  const parsed = raw === null ? null : parseFile(raw, new Set(), { repair: true });
  return parsed?.ok ? parsed.automata : null;
}

/**
 * Save the automata, less the running lesson's, to localStorage 500 ms after the last change; a save
 * still pending when the page is hidden or unloaded (`pagehide`) is written immediately.
 *
 * Every open tab saves the whole list, so each first takes in what the others saved since it last
 * looked (`mergeSaved`). It also does so when another tab saves, and when it opens or is shown
 * again (a frozen tab isn't told of saves), so an edit never starts from an old copy. Deleted ids
 * are saved too, before the list, so a missing automaton is known to be deleted, not overwritten.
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
    const savedIds = new Set(parseSaved(readRaw(browserStorage()))?.map((a) => a.id));
    /** See `MergeInput`. A blank automaton that was never saved isn't in it. */
    let synced = new Map(
      ownAutomata()
        .filter((a) => savedIds.has(a.id))
        .map((a) => [a.id, a]),
    );

    /** Take in what other tabs saved; true when this tab must save to put something back. */
    const pull = (storage: Storage | null): boolean => {
      const raw = readRaw(storage);
      if (raw === lastRaw) return false;
      lastRaw = raw;
      const saved = parseSaved(raw);
      if (saved === null) return false;
      const { automata, lessonIds } = appStore.getState();
      // Basics can reuse a saved automaton, which counts as deleting it. If another tab then saves
      // its own edit of it, that one isn't this tab's to show (same id) or to delete.
      const stored = saved.filter((a) => !lessonIds.includes(a.id) || synced.has(a.id));
      const deleted = new Set(loadDeleted(storage));
      const merged = mergeSaved({ ours: ownAutomata(), stored, synced, deleted });
      synced = merged.synced;
      const next = [...automata.filter((a) => lessonIds.includes(a.id)), ...merged.automata];
      if (next.length !== automata.length || next.some((a, i) => a !== automata[i])) {
        adopting = true;
        try {
          appStore.getState().adoptSaved(next);
        } finally {
          adopting = false;
        }
      }
      return merged.lost;
    };

    const push = (storage: Storage | null): boolean => {
      const own = ownAutomata();
      const ids = new Set(own.map((a) => a.id));
      const before = loadDeleted(storage);
      const gone = [...synced.keys()].filter((id) => !before.includes(id));
      saveDeleted(
        storage,
        before,
        [...before, ...gone].filter((id) => !ids.has(id)),
      );
      if (!saveToStorage(storage, own)) return false;
      lastRaw = serialize(own);
      synced = new Map(own.map((a) => [a.id, a]));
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
      if (document.visibilityState === 'visible') catchUp();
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
