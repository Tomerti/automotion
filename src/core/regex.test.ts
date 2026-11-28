import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  isPartialCommand,
  normalizeRegexText,
  parseRegex,
  printRegex,
  regexSymbols,
} from './regex';
import { arbRegex } from './testing/arbitraries';

const ok = (s: string) => {
  const r = parseRegex(s);
  if (!r.ok) throw new Error(r.error);
  return r.regex;
};

describe('regex parser and printer', () => {
  it('precedence: star binds tighter than concat, concat tighter than union', () => {
    expect(printRegex(ok('ab*|c'))).toBe('ab*|c');
    expect(ok('ab*|c')).toMatchObject({
      type: 'union',
      branches: [{ type: 'concat' }, { type: 'sym', sym: 'c' }],
    });
  });
  it('a union is one node with all its branches', () => {
    expect(ok('a|b|c')).toMatchObject({
      type: 'union',
      branches: [{ sym: 'a' }, { sym: 'b' }, { sym: 'c' }],
    });
  });
  it('concat is left-associative', () => {
    expect(ok('abc')).toMatchObject({
      type: 'concat',
      left: { type: 'concat' },
      right: { sym: 'c' },
    });
  });
  it('postfix operators stack', () =>
    expect(ok('a*+')).toMatchObject({ type: 'plus', body: { type: 'star' } }));
  it('whitespace is ignored', () => {
    const r = parseRegex('(a | \\eps)*');
    expect(r).toMatchObject({ ok: true, text: '(a | ε)*' });
  });
  it('\\epsilon is ε too, not ε followed by ilon', () => {
    expect(normalizeRegexText(String.raw`(a|\epsilon)\emptyset\eps`)).toBe('(a|ε)∅ε');
    expect(parseRegex(String.raw`\epsilon`)).toMatchObject({ ok: true, text: 'ε' });
  });
  it('a \\eps being typed is ε at once', () => {
    expect(normalizeRegexText(String.raw`(a|\eps`)).toBe('(a|ε');
    expect(normalizeRegexText(String.raw`(a|\emptyset\eps`)).toBe('(a|∅ε');
  });
  it('a \\ the caret may still extend to \\eps or \\emptyset is a command being typed', () => {
    // The caret right after `\`, `\e`, `\ep`, `\emp`… of `(\…`: the `\` is at 1.
    expect(isPartialCommand('(\\', 1, 2)).toBe(true);
    expect(isPartialCommand('(\\e', 1, 3)).toBe(true);
    expect(isPartialCommand('(\\ep', 1, 4)).toBe(true);
    expect(isPartialCommand('(\\empty', 1, 7)).toBe(true);
    // In the middle of the text: only the letters before the caret count.
    expect(isPartialCommand('a\\eb', 1, 3)).toBe(true);
    // Not a start of either, or the caret has left it.
    expect(isPartialCommand('(\\x', 1, 3)).toBe(false);
    expect(isPartialCommand('(\\epx', 1, 5)).toBe(false);
    expect(isPartialCommand('(\\e', 1, 1)).toBe(false);
    expect(isPartialCommand('(\\e', 1, 0)).toBe(false);
    expect(isPartialCommand('a|', 1, 2)).toBe(false);
  });
  it('deep nesting is an error, never a throw', () => {
    const deep = '('.repeat(20000) + 'a' + ')'.repeat(20000);
    expect(parseRegex(deep)).toEqual({ ok: false, error: 'Nested too deeply', at: 0 });
    expect(parseRegex('('.repeat(100) + 'a' + ')'.repeat(100)).ok).toBe(true);
  });
  it('astral symbol is one symbol', () => {
    const r = parseRegex('😀*א');
    expect(r.ok && regexSymbols(r.regex)).toEqual(['א', '😀'].sort());
  });
  it.each([
    ['', 'Type a regex', 0],
    ['   ', 'Type a regex', 0],
    ['*a', 'Nothing to repeat before *', 0],
    ['a|+', 'Nothing to repeat before +', 2],
    ['(a', 'Missing )', 2],
    ['a)', 'Unexpected )', 1],
    ['()', 'Empty ( )', 0],
    ['a|', 'Nothing after |', 1],
    ['|a', 'Nothing before |', 0],
    ['a||b', 'Nothing before |', 2],
    ['\\x', 'Unknown \\ command', 0],
    ['a,b', "',' can't be a symbol", 1],
  ])('error for %j', (input, error, at) =>
    expect(parseRegex(input)).toEqual({ ok: false, error, at }),
  );
  it('printing minimal parentheses', () => {
    expect(printRegex(ok('(a|b)*abb'))).toBe('(a|b)*abb');
    expect(printRegex(ok('((a))(b)'))).toBe('ab');
    expect(printRegex(ok('(ab)*'))).toBe('(ab)*');
    expect(printRegex(ok('(a*)+'))).toBe('a*+');
  });
  it('print is a fixed point of parse ∘ print', () => {
    fc.assert(
      fc.property(arbRegex(), (r) => {
        const once = printRegex(r);
        expect(printRegex(ok(once))).toBe(once);
      }),
    );
  });
});
