import { cleanup, renderHook } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renameAutomaton } from '../core/edit';
import type { Automaton } from '../core/model';
import { fixture } from '../core/testing/fixtures';
import { appStore, resetAppStore } from '../store/store';
import { serialize } from './fileFormat';
import { nextEntries } from './mergeSaved';
import { parseSavedList, saveList, STORAGE_KEY } from './storage';
import { useAutosave } from './useAutosave';

beforeEach(() => {
  vi.useFakeTimers();
  resetAppStore();
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Its id is its name, unless `name` is given. */
const make = (id: string, name = id): Automaton => ({
  ...fixture({ kind: 'DFA', alphabet: '', name: id, states: ['q0'] }),
  name,
});

const add = (id: string): void => act(() => appStore.getState().addAutomaton(make(id)));
const remove = (id: string): void => act(() => appStore.getState().deleteAutomaton(id));
const rename = (id: string, name: string): void =>
  act(() => {
    appStore.getState().setActive(id);
    appStore.getState().edit((a) => renameAutomaton(a, name));
  });

const wait = (ms = 600): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

const names = (): string[] => appStore.getState().automata.map((a) => a.name);

const saved = () => parseSavedList(localStorage.getItem(STORAGE_KEY));
const savedNames = (): string[] => saved()?.automata.map((a) => a.name) ?? [];

/** This tab, opened on `automata` as saved by the app. */
function open(...automata: Automaton[]): void {
  saveList(localStorage, automata, nextEntries(automata, new Map(), 1));
  resetAppStore({ automata });
  renderHook(() => useAutosave());
}

/** The browser telling this tab that another one saved. */
const notify = (): void => {
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
  });
};

/**
 * Another tab, opened now. Its `save` writes its list, changed by `change`, without first looking
 * at what is saved, as when two tabs save at the same moment. This tab isn't told (see `notify`).
 */
function openOtherTab(): { save: (change: (list: Automaton[]) => Automaton[]) => void } {
  const opened = saved()!;
  let list = opened.automata;
  let known = opened.entries!;
  return {
    save(change) {
      list = change(list);
      known = nextEntries(list, known, Date.now());
      saveList(localStorage, list, known);
    },
  };
}

describe('useAutosave with another tab open', () => {
  it('a save keeps what another tab added and edited', () => {
    open(make('A'), make('B'));
    openOtherTab().save(([, b]) => [make('C'), make('A', 'A edited'), b!]);
    add('D');
    wait();
    expect(savedNames()).toEqual(['D', 'C', 'A edited', 'B']);
    expect(names()).toEqual(['D', 'C', 'A edited', 'B']);
  });

  it('a save on pagehide keeps it too', () => {
    open(make('A'));
    openOtherTab().save((list) => [make('B'), ...list]);
    add('C');
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(savedNames()).toEqual(['C', 'B', 'A']);
  });

  it('shows another tab’s save at once, keeps the open automaton and writes nothing back', () => {
    open(make('A'));
    openOtherTab().save((list) => [make('B'), ...list]);
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    notify();
    expect(names()).toEqual(['B', 'A']);
    expect(appStore.getState().activeId).toBe('A');
    wait();
    expect(setItem).not.toHaveBeenCalled();
  });

  it('an unsaved change here survives another tab’s save, and is then saved', () => {
    open(make('A'));
    add('C');
    openOtherTab().save((list) => [make('B'), ...list]);
    notify();
    expect(names()).toEqual(['C', 'B', 'A']);
    wait();
    expect(savedNames()).toEqual(['C', 'B', 'A']);
  });

  it('a save made at the same moment doesn’t revert an edit saved here, or its undo', () => {
    open(make('A'), make('B'));
    const other = openOtherTab();
    rename('A', 'A edited');
    wait();
    other.save(([a]) => [make('B', 'B edited'), a!]);
    notify();
    expect(names().sort()).toEqual(['A edited', 'B edited']);
    expect(savedNames().sort()).toEqual(['A edited', 'B edited']);
    act(() => appStore.getState().undo());
    expect(names()).toContain('A');
  });

  it('a save made at the same moment doesn’t drop an automaton saved here', () => {
    open(make('A'));
    const other = openOtherTab();
    add('C');
    wait();
    other.save((list) => [make('B'), ...list]);
    notify();
    expect(names().sort()).toEqual(['A', 'B', 'C']);
    expect(savedNames().sort()).toEqual(['A', 'B', 'C']);
  });

  it('a save made at the same moment doesn’t bring back what was deleted here', () => {
    open(make('A'), make('B'));
    const other = openOtherTab();
    remove('A');
    wait();
    other.save((list) => [make('C'), ...list]);
    notify();
    expect(names()).toEqual(['C', 'B']);
    expect(savedNames()).toEqual(['C', 'B']);
  });

  it('catches up on opening with saves made after this tab loaded', () => {
    open(make('A'), make('B'));
    cleanup();
    openOtherTab().save(() => [make('C'), make('B', 'B edited')]);
    // As loaded before that save, which also deleted A.
    resetAppStore({ automata: [make('A'), make('B')] });
    renderHook(() => useAutosave());
    expect(names()).toEqual(['C', 'B edited']);
  });

  it('catches up when the tab is shown again', () => {
    open(make('A'));
    openOtherTab().save((list) => [make('B'), ...list]);
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(names()).toEqual(['B', 'A']);
  });

  it('saves a pending change when the tab is hidden, before another one is used', () => {
    open(make('A'));
    rename('A', 'A edited');
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(savedNames()).toEqual(['A edited']);
  });

  it('drops what another tab deleted, and doesn’t bring it back', () => {
    open(make('A'), make('B'));
    openOtherTab().save(([, b]) => [b!]);
    notify();
    expect(names()).toEqual(['B']);
    expect(appStore.getState().activeId).toBe('B');
    add('C');
    wait();
    expect(savedNames()).toEqual(['C', 'B']);
  });

  it('a deletion not saved yet survives another tab’s save', () => {
    open(make('A'), make('B'));
    remove('A');
    openOtherTab().save((list) => [make('C'), ...list]);
    notify();
    expect(names()).toEqual(['C', 'B']);
    wait();
    expect(savedNames()).toEqual(['C', 'B']);
  });

  it('deleting an old copy keeps an edit another tab saved before the deletion', () => {
    open(make('A'), make('B'));
    remove('A');
    openOtherTab().save(([, b]) => [make('A', 'work there'), b!]);
    wait();
    expect(names()).toEqual(['work there', 'B']);
    expect(savedNames()).toEqual(['work there', 'B']);
  });

  it('an automaton deleted in another tab can be added again', () => {
    open(make('A'), make('B'));
    openOtherTab().save(([, b]) => [b!]);
    notify();
    add('A');
    wait();
    expect(savedNames()).toEqual(['A', 'B']);
    const { entries } = saved()!;
    expect(entries!.get('A')!.automaton).not.toBeNull();
  });

  it('a failed save keeps its changes pending, whatever another tab saves', () => {
    open(make('A'), make('B'));
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    rename('A', 'A edited');
    remove('B');
    wait();
    full.mockRestore();
    openOtherTab().save((list) => [make('C'), ...list]);
    notify();
    expect(names()).toEqual(['A edited', 'C']);
    add('D');
    wait();
    expect(savedNames()).toEqual(['D', 'A edited', 'C']);
  });

  it('an edit that failed to save still wins over another tab’s later edit', () => {
    open(make('A'));
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    rename('A', 'only here');
    wait();
    full.mockRestore();
    openOtherTab().save(() => [make('A', 'edited there later')]);
    notify();
    expect(names()).toEqual(['only here']);
    add('B');
    wait();
    expect(savedNames()).toEqual(['B', 'only here']);
  });

  it('keeps a lesson’s automata on screen and never saves them', () => {
    open(make('A'));
    add('Lesson');
    act(() => appStore.getState().setLessonIds(['Lesson']));
    openOtherTab().save((list) => [make('B'), ...list]);
    notify();
    expect(names()).toEqual(['Lesson', 'B', 'A']);
    expect(appStore.getState().activeId).toBe('Lesson');
    add('C');
    wait();
    expect(savedNames()).toEqual(['C', 'B', 'A']);
  });

  it('keeps its automata when the saved ones are cleared or can’t be read', () => {
    open(make('A'));
    localStorage.clear();
    notify();
    expect(names()).toEqual(['A']);
    localStorage.setItem(STORAGE_KEY, 'not json');
    notify();
    expect(names()).toEqual(['A']);
    add('B');
    wait();
    expect(savedNames()).toEqual(['B', 'A']);
  });
});

describe('useAutosave with a tab open on the version before revisions', () => {
  /** That version writes its whole list as it has it. */
  const oldTabSaves = (...automata: Automaton[]): void =>
    localStorage.setItem(STORAGE_KEY, serialize(automata));

  it('opens what that version saved, and adds revisions on the first save', () => {
    oldTabSaves(make('A'), make('B'));
    resetAppStore({ automata: [make('A'), make('B')] });
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    renderHook(() => useAutosave());
    wait();
    expect(setItem).not.toHaveBeenCalled();
    rename('A', 'A edited');
    wait();
    expect(savedNames()).toEqual(['A edited', 'B']);
    expect(saved()!.entries!.get('A')!.rev).toBeGreaterThan(0);
  });

  it('its old copies replace nothing, but its own changes are kept', () => {
    open(make('A'), make('B'), make('C'));
    rename('A', 'A edited');
    remove('C');
    wait();
    oldTabSaves(make('D'), make('B', 'B from the old tab'), make('A'), make('C'));
    notify();
    const expected = ['A edited', 'B from the old tab', 'D'];
    expect(names().sort()).toEqual(expected);
    expect(savedNames().sort()).toEqual(expected);
    expect(saved()!.entries).not.toBeNull();
    act(() => {
      appStore.getState().setActive('A');
      appStore.getState().undo();
    });
    expect(names()).toContain('A');
  });

  it('puts the revisions back after its save, even when nothing else changed', () => {
    open(make('A'));
    oldTabSaves(make('A'));
    notify();
    expect(saved()!.entries!.get('A')!.rev).toBe(1);
  });

  it('a change it made once doesn’t replace a later edit when it saves again', () => {
    open(make('A'));
    oldTabSaves(make('A', 'old tab'));
    notify();
    rename('A', 'edited after');
    wait();
    oldTabSaves(make('B'), make('A', 'old tab'));
    notify();
    expect(savedNames().sort()).toEqual(['B', 'edited after']);
  });
});
