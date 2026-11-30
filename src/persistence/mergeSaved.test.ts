import { describe, expect, it } from 'vitest';
import type { Automaton } from '../core/model';
import { emptyAutomaton } from '../core/model';
import { mergeSaved } from './mergeSaved';

const make = (id: string, name = id): Automaton => ({ ...emptyAutomaton(name, 'DFA'), id });
const synced = (...list: Automaton[]): Map<string, Automaton> =>
  new Map(list.map((a) => [a.id, a]));
const none: ReadonlySet<string> = new Set();

describe('mergeSaved', () => {
  it('adds what another tab added, after this tab’s own unsaved change', () => {
    const mine = make('mine');
    const theirs = make('theirs');
    const out = mergeSaved({ ours: [mine], stored: [theirs], synced: synced(), deleted: none });
    expect(out.automata).toEqual([mine, theirs]);
    expect(out.lost).toBe(false);
  });

  it('takes another tab’s edit of an automaton this tab has not changed', () => {
    const old = make('a', 'old');
    const stored = [make('a', 'new')];
    const out = mergeSaved({ ours: [old], stored, synced: synced(old), deleted: none });
    expect(out.automata.map((a) => a.name)).toEqual(['new']);
  });

  it('keeps this tab’s unsaved edit over another tab’s copy', () => {
    const before = make('a', 'before');
    const edited = make('a', 'edited');
    const stored = [make('a', 'theirs')];
    const out = mergeSaved({ ours: [edited], stored, synced: synced(before), deleted: none });
    expect(out.automata).toEqual([edited]);
  });

  it('keeps the same object when only the order of its keys differs', () => {
    const a = make('a');
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as unknown as Automaton;
    const out = mergeSaved({ ours: [a], stored: [reordered], synced: synced(a), deleted: none });
    expect(out.automata[0]).toBe(a);
  });

  it('follows the stored order for what this tab has not changed', () => {
    const a = make('a');
    const b = make('b');
    const out = mergeSaved({ ours: [a, b], stored: [b, a], synced: synced(a, b), deleted: none });
    expect(out.automata).toEqual([b, a]);
  });

  it('leaves out what this tab deleted but has not saved yet', () => {
    const a = make('a');
    const out = mergeSaved({ ours: [], stored: [a], synced: synced(a), deleted: none });
    expect(out.automata).toEqual([]);
  });

  it('drops what another tab deleted', () => {
    const a = make('a');
    const out = mergeSaved({ ours: [a], stored: [], synced: synced(a), deleted: new Set(['a']) });
    expect(out.automata).toEqual([]);
    expect(out.lost).toBe(false);
  });

  it('keeps an unsaved edit of what another tab deleted', () => {
    const edited = make('a', 'edited');
    const out = mergeSaved({
      ours: [edited],
      stored: [],
      synced: synced(make('a')),
      deleted: new Set(['a']),
    });
    expect(out.automata).toEqual([edited]);
  });

  it('keeps, and reports as lost, what is missing without having been deleted', () => {
    const a = make('a');
    const b = make('b');
    const out = mergeSaved({ ours: [a], stored: [b], synced: synced(a), deleted: none });
    expect(out.automata).toEqual([a, b]);
    expect(out.lost).toBe(true);
  });
});
