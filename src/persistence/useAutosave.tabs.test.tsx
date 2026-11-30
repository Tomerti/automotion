import { cleanup, renderHook } from '@testing-library/react';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Automaton } from '../core/model';
import { fixture } from '../core/testing/fixtures';
import { appStore, resetAppStore } from '../store/store';
import { parseFile, serialize } from './fileFormat';
import { DELETED_KEY, STORAGE_KEY } from './storage';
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

/** Its id is its name. */
const make = (name: string): Automaton =>
  fixture({ kind: 'DFA', alphabet: '', name, states: ['q0'] });

const add = (name: string): void => act(() => appStore.getState().addAutomaton(make(name)));

const wait = (): void => {
  act(() => {
    vi.advanceTimersByTime(600);
  });
};

const names = (): string[] => appStore.getState().automata.map((a) => a.name);

function savedNames(): string[] {
  const parsed = parseFile(localStorage.getItem(STORAGE_KEY) ?? '', new Set());
  return parsed.ok ? parsed.automata.map((a) => a.name) : [];
}

const savedDeletions = (): unknown => JSON.parse(localStorage.getItem(DELETED_KEY) ?? 'null');

/** This tab, opened on `automata` as saved. */
function open(...automata: Automaton[]): void {
  localStorage.setItem(STORAGE_KEY, serialize(automata));
  resetAppStore({ automata });
  renderHook(() => useAutosave());
}

/** The browser telling this tab that another one saved. */
const notify = (): void => {
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
  });
};

/** Another tab saves exactly `automata`; this tab isn't told yet. */
const otherTabSaves = (...automata: Automaton[]): void =>
  localStorage.setItem(STORAGE_KEY, serialize(automata));

describe('useAutosave with another tab open', () => {
  it('a save keeps what another tab saved', () => {
    open(make('A'));
    otherTabSaves(make('B'), make('A'));
    add('C');
    wait();
    expect(savedNames()).toEqual(['C', 'B', 'A']);
    expect(names()).toEqual(['C', 'B', 'A']);
  });

  it('a save on pagehide keeps it too', () => {
    open(make('A'));
    otherTabSaves(make('B'), make('A'));
    add('C');
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(savedNames()).toEqual(['C', 'B', 'A']);
  });

  it('a save keeps another tab’s edit of an automaton not changed here', () => {
    open(make('A'), make('B'));
    otherTabSaves({ ...make('A'), name: 'A edited' }, make('B'));
    add('C');
    wait();
    expect(savedNames()).toEqual(['C', 'A edited', 'B']);
  });

  it('shows another tab’s save at once, keeps the open automaton and writes nothing back', () => {
    open(make('A'));
    otherTabSaves(make('B'), make('A'));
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
    otherTabSaves(make('B'), make('A'));
    notify();
    expect(names()).toEqual(['C', 'B', 'A']);
    wait();
    expect(savedNames()).toEqual(['C', 'B', 'A']);
  });

  it('catches up on opening with a save made after this tab loaded', () => {
    otherTabSaves(make('B'), make('A'));
    resetAppStore({ automata: [make('A')] });
    renderHook(() => useAutosave());
    expect(names()).toEqual(['B', 'A']);
  });

  it('catches up when the tab is shown again', () => {
    open(make('A'));
    otherTabSaves(make('B'), make('A'));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(names()).toEqual(['B', 'A']);
  });

  it('puts back at once what a save at the same moment overwrote', () => {
    open(make('A'));
    otherTabSaves(make('B'));
    notify();
    expect(names()).toEqual(['A', 'B']);
    expect(savedNames()).toEqual(['A', 'B']);
  });

  it('does not bring back what another tab deleted', () => {
    open(make('A'), make('B'));
    localStorage.setItem(DELETED_KEY, JSON.stringify(['A']));
    otherTabSaves(make('B'));
    notify();
    expect(names()).toEqual(['B']);
    expect(appStore.getState().activeId).toBe('B');
    add('C');
    wait();
    expect(savedNames()).toEqual(['C', 'B']);
  });

  it('records a deletion, so other tabs drop it too', () => {
    open(make('A'), make('B'));
    act(() => appStore.getState().deleteAutomaton('A'));
    wait();
    expect(savedNames()).toEqual(['B']);
    expect(savedDeletions()).toEqual(['A']);
  });

  it('a deletion not saved yet survives another tab’s save', () => {
    open(make('A'), make('B'));
    act(() => appStore.getState().deleteAutomaton('A'));
    otherTabSaves(make('C'), make('A'), make('B'));
    notify();
    expect(names()).toEqual(['C', 'B']);
    wait();
    expect(savedNames()).toEqual(['C', 'B']);
    expect(savedDeletions()).toEqual(['A']);
  });

  it('forgets a deletion once the same automaton is added again', () => {
    open(make('B'));
    localStorage.setItem(DELETED_KEY, JSON.stringify(['A']));
    add('A');
    wait();
    expect(savedNames()).toEqual(['A', 'B']);
    expect(savedDeletions()).toEqual([]);
  });

  it('never duplicates or saves a lesson’s automaton', () => {
    // Basics reuses an untouched automaton, which may already be saved.
    open(make('Tutorial'), make('A'));
    act(() => appStore.getState().setLessonIds(['Tutorial']));
    otherTabSaves(make('B'), make('Tutorial'), make('A'));
    notify();
    expect(names()).toEqual(['Tutorial', 'B', 'A']);
    add('C');
    wait();
    expect(savedNames()).toEqual(['C', 'B', 'A']);
  });

  it('never deletes another tab’s edit of an automaton a lesson reused here', () => {
    open(make('Tutorial'), make('A'));
    act(() => appStore.getState().setLessonIds(['Tutorial']));
    add('C');
    wait();
    expect(savedDeletions()).toEqual(['Tutorial']);
    // The other tab had an unsaved edit of it, so it keeps it and forgets the deletion.
    localStorage.setItem(DELETED_KEY, '[]');
    otherTabSaves({ ...make('Tutorial'), name: 'Edited there' }, make('C'), make('A'));
    notify();
    expect(names().filter((n) => n === 'Tutorial' || n === 'Edited there')).toEqual(['Tutorial']);
    add('D');
    wait();
    expect(savedDeletions()).toEqual([]);
  });

  it('ignores a save it cannot read', () => {
    open(make('A'));
    localStorage.setItem(STORAGE_KEY, 'not json');
    notify();
    expect(names()).toEqual(['A']);
  });

  it('ignores an unreadable list of deletions', () => {
    open(make('A'));
    localStorage.setItem(DELETED_KEY, '{');
    otherTabSaves(make('B'), make('A'));
    notify();
    expect(names()).toEqual(['B', 'A']);
  });
});
