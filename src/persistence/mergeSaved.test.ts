import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Automaton } from '../core/model';
import { emptyAutomaton } from '../core/model';
import { canonical, legacyEntries, mergeSaved, nextEntries } from './mergeSaved';
import type { SavedEntries, SavedEntry } from './mergeSaved';

const make = (id: string, name = id): Automaton => ({ ...emptyAutomaton(name, 'DFA'), id });
const at = (rev: number, automaton: Automaton): [string, SavedEntry] => [
  automaton.id,
  { rev, automaton },
];
const gone = (rev: number, id: string): [string, SavedEntry] => [id, { rev, automaton: null }];
const names = (list: readonly Automaton[]): string[] => list.map((a) => a.name);

describe('mergeSaved', () => {
  it('adds what another tab added, after this tab’s own unsaved change', () => {
    const mine = make('mine');
    const theirs = make('theirs');
    const out = mergeSaved({ ours: [mine], known: new Map(), stored: new Map([at(1, theirs)]) });
    expect(out.automata).toEqual([mine, theirs]);
    expect(out.lost).toBe(false);
  });

  it('takes a newer copy of an automaton not changed here', () => {
    const old = make('a', 'old');
    const stored = new Map([at(2, make('a', 'new'))]);
    const out = mergeSaved({ ours: [old], known: new Map([at(1, old)]), stored });
    expect(names(out.automata)).toEqual(['new']);
    expect(out.lost).toBe(false);
  });

  it('keeps, and reports as lost, a saved edit that an older copy overwrote', () => {
    const edited = make('a', 'edited');
    const stored = new Map([at(1, make('a', 'old')), at(1, make('b'))]);
    const out = mergeSaved({ ours: [edited], known: new Map([at(2, edited)]), stored });
    expect(out.automata[0]).toBe(edited);
    expect(names(out.automata)).toEqual(['edited', 'b']);
    expect(out.lost).toBe(true);
  });

  it('keeps, and reports as lost, a saved automaton that is missing', () => {
    const a = make('a');
    const out = mergeSaved({
      ours: [a],
      known: new Map([at(1, a)]),
      stored: new Map([at(1, make('b'))]),
    });
    expect(names(out.automata)).toEqual(['a', 'b']);
    expect(out.lost).toBe(true);
  });

  it('keeps this tab’s unsaved edit over a newer copy, and saves it as newer still', () => {
    const before = make('a', 'before');
    const edited = make('a', 'edited');
    const stored = new Map([at(5, make('a', 'theirs'))]);
    const out = mergeSaved({ ours: [edited], known: new Map([at(1, before)]), stored });
    expect(out.automata).toEqual([edited]);
    expect(nextEntries(out.automata, out.known, 3).get('a')).toEqual({ rev: 6, automaton: edited });
  });

  it('keeps the same object when only the order of its keys differs', () => {
    const a = make('a');
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as unknown as Automaton;
    for (const rev of [1, 2]) {
      const stored = new Map([at(rev, reordered)]);
      const out = mergeSaved({ ours: [a], known: new Map([at(1, a)]), stored });
      expect(out.automata[0]).toBe(a);
      expect(out.known.get('a')).toEqual({ rev, automaton: a });
      expect(out.lost).toBe(false);
    }
  });

  it('follows the stored order for what this tab has not changed', () => {
    const a = make('a');
    const b = make('b');
    const known = new Map([at(1, a), at(1, b)]);
    const out = mergeSaved({ ours: [a, b], known, stored: new Map([at(1, b), at(1, a)]) });
    expect(out.automata).toEqual([b, a]);
  });

  it('drops what another tab deleted', () => {
    const a = make('a');
    const out = mergeSaved({
      ours: [a],
      known: new Map([at(1, a)]),
      stored: new Map([gone(2, 'a')]),
    });
    expect(out.automata).toEqual([]);
    expect(out.lost).toBe(false);
  });

  it('keeps a deletion, and reports it as lost, when an older copy comes back', () => {
    const out = mergeSaved({
      ours: [],
      known: new Map([gone(2, 'a')]),
      stored: new Map([at(1, make('a'))]),
    });
    expect(out.automata).toEqual([]);
    expect(out.lost).toBe(true);
  });

  it('does not save again only because an old deletion is no longer listed', () => {
    const out = mergeSaved({ ours: [], known: new Map([gone(2, 'a')]), stored: new Map() });
    expect(out.lost).toBe(false);
  });

  it('leaves out what this tab deleted but has not saved yet', () => {
    const a = make('a');
    const known = new Map([at(1, a)]);
    const out = mergeSaved({ ours: [], known, stored: new Map([at(1, a)]) });
    expect(out.automata).toEqual([]);
    expect(nextEntries([], out.known, 9).get('a')).toEqual({ rev: 2, automaton: null });
  });

  it('keeps another tab’s newer edit of what this tab deleted but has not saved yet', () => {
    const known = new Map([at(1, make('a', 'old'))]);
    const stored = new Map([at(2, make('a', 'edited'))]);
    expect(names(mergeSaved({ ours: [], known, stored }).automata)).toEqual(['edited']);
  });

  it('keeps an unsaved edit of what another tab deleted', () => {
    const edited = make('a', 'edited');
    const known = new Map([at(1, make('a'))]);
    const out = mergeSaved({ ours: [edited], known, stored: new Map([gone(2, 'a')]) });
    expect(out.automata).toEqual([edited]);
    expect(nextEntries(out.automata, out.known, 1).get('a')!.rev).toBeGreaterThan(2);
  });

  it('settles two different edits with the same revision the same way in both tabs', () => {
    const x = make('a', 'x');
    const y = make('a', 'y');
    const inX = mergeSaved({ ours: [x], known: new Map([at(5, x)]), stored: new Map([at(5, y)]) });
    const inY = mergeSaved({ ours: [y], known: new Map([at(5, y)]), stored: new Map([at(5, x)]) });
    expect(names(inX.automata)).toEqual(names(inY.automata));
    expect([inX.lost, inY.lost].sort()).toEqual([false, true]);
  });
});

describe('nextEntries', () => {
  it('numbers edits by the clock, but always past what they replace', () => {
    const before = new Map([at(100, make('a'))]);
    const edited = make('a', 'edited');
    expect(nextEntries([edited], before, 500).get('a')!.rev).toBe(500);
    expect(nextEntries([edited], before, 50).get('a')!.rev).toBe(101);
  });

  it('leaves unchanged automata as they were', () => {
    const a = make('a');
    const before = new Map([at(100, a)]);
    expect(nextEntries([a], before, 500)).toEqual(before);
  });

  it('lets an edit made elsewhere at the same time win over a deletion', () => {
    const before = new Map([at(100, make('a'))]);
    const deleted = nextEntries([], before, 900).get('a')!;
    const edited = nextEntries([make('a', 'edited')], before, 500).get('a')!;
    expect(deleted).toEqual({ rev: 101, automaton: null });
    expect(edited.rev).toBeGreaterThan(deleted.rev);
  });
});

describe('legacyEntries (a save by a tab on the version without revisions)', () => {
  const opened = make('a', 'as opened');
  const base = new Map([['a', canonical(opened)]]);

  it('counts what that tab has not changed as old, so a newer edit or deletion stays', () => {
    const edited = make('a', 'edited');
    const known = new Map([at(7, edited)]);
    const stored = legacyEntries([make('a', 'as opened')], known, base);
    const out = mergeSaved({ ours: [edited], known, stored });
    expect(out.automata).toEqual([edited]);
    expect(out.lost).toBe(true);

    const deleted = new Map([gone(8, 'a')]);
    const back = legacyEntries([make('a', 'as opened')], deleted, base);
    expect(mergeSaved({ ours: [], known: deleted, stored: back }).automata).toEqual([]);
  });

  it('takes what that tab has changed or added', () => {
    const known = new Map([at(7, opened)]);
    const stored = legacyEntries([make('b'), make('a', 'edited there')], known, base);
    const out = mergeSaved({ ours: [opened], known, stored });
    expect(names(out.automata)).toEqual(['b', 'edited there']);
  });

  it('keeps the revision of what is the same here', () => {
    const known = new Map([at(7, opened)]);
    expect(legacyEntries([make('a', 'as opened')], known, base).get('a')!.rev).toBe(7);
  });
});

/**
 * Tabs sharing one saved list, as browsers do: each sees the others' saves late (`view`), so two
 * can save over each other. Only what `useAutosave` does with storage is modelled.
 */
describe('several tabs', () => {
  type Saved = { order: string[]; entries: SavedEntries };
  const IDS = ['a', 'b', 'c'];

  interface Tab {
    ours: Automaton[];
    known: SavedEntries;
    view: Saved;
    seen: Saved | null;
  }

  const op = fc.record({
    tab: fc.nat({ max: 3 }),
    id: fc.constantFrom(...IDS, 'd'),
    kind: fc.constantFrom('edit', 'edit', 'delete', 'save', 'save', 'look', 'look'),
  });

  function stored(saved: Saved): SavedEntries {
    const listed = saved.order.map((id): [string, SavedEntry] => [id, saved.entries.get(id)!]);
    return new Map([...listed, ...saved.entries]);
  }

  function run(tabCount: number, ops: { tab: number; id: string; kind: string }[]) {
    const start = IDS.map((id) => make(id, `${id}0`));
    let disk: Saved = { order: IDS, entries: new Map(start.map((a) => at(1, a))) };
    let clock = 10;
    const tabs: Tab[] = Array.from({ length: tabCount }, () => ({
      ours: [...start],
      known: disk.entries,
      view: disk,
      seen: disk,
    }));
    /** Who last changed an automaton, and to what (`null`: deleted); `null` if several tabs did. */
    const last = new Map<string, { tab: number; name: string | null } | null>();

    const pull = (t: Tab): boolean => {
      if (t.view === t.seen) return false;
      t.seen = t.view;
      const out = mergeSaved({ ours: t.ours, known: t.known, stored: stored(t.view) });
      t.ours = out.automata;
      t.known = out.known;
      return out.lost;
    };
    const save = (t: Tab): void => {
      pull(t);
      t.known = nextEntries(t.ours, t.known, clock);
      disk = { order: t.ours.map((a) => a.id), entries: t.known };
      t.view = t.seen = disk;
    };

    ops.forEach(({ tab: n, id, kind }, i) => {
      const tab = n % tabCount;
      const t = tabs[tab]!;
      clock += 1;
      const touch = (name: string | null): void => {
        const before = last.get(id);
        last.set(id, before === null || (before && before.tab !== tab) ? null : { tab, name });
      };
      if (kind === 'edit') {
        const edited = make(id, `${id}${i + 1}`);
        t.ours = [edited, ...t.ours.filter((a) => a.id !== id)];
        touch(edited.name);
      } else if (kind === 'delete' && t.ours.some((a) => a.id === id)) {
        t.ours = t.ours.filter((a) => a.id !== id);
        touch(null);
      } else if (kind === 'save') {
        save(t);
      } else if (kind === 'look') {
        t.view = disk;
        if (pull(t)) save(t);
      }
    });

    // Everyone's pending changes are saved, at first without seeing each other's.
    for (const t of tabs) save(t);
    // Then each hears of the others' saves until none has anything to do.
    let rounds = 0;
    for (; tabs.some((t) => t.view !== disk) && rounds < 20; rounds++) {
      const before = disk;
      for (const t of tabs) {
        // All act on the same save, the worst case.
        if (t.view === before) continue;
        t.view = before;
        if (pull(t)) save(t);
      }
    }
    return { tabs, disk, last, rounds };
  }

  const shown = (list: readonly Automaton[]): string[] => names(list).sort();

  it('settle on the same automata, and keep each one’s last change', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 4 }),
        fc.array(op, { maxLength: 40 }),
        (tabCount, ops) => {
          const { tabs, disk, last, rounds } = run(tabCount, ops);
          expect(rounds).toBeLessThan(20);
          const saved = disk.order.map((id) => disk.entries.get(id)!.automaton!);
          for (const t of tabs) expect(shown(t.ours)).toEqual(shown(saved));
          const byId = new Map(saved.map((a) => [a.id, a.name]));
          for (const [id, change] of last) {
            // Changed in one tab only: nothing the others did may undo it.
            if (change) expect(byId.get(id) ?? null, id).toBe(change.name);
          }
        },
      ),
      { numRuns: 2000 },
    );
  });
});
