import { afterEach, describe, expect, it, vi } from 'vitest';
import { LESSON_IDS } from './engine';
import {
  allLessonsFinished,
  finishedLessons,
  LESSONS_DONE_KEY,
  markLessonFinished,
} from './lessonsDone';

describe('every lesson finished', () => {
  it('is true only with every lesson', () => {
    expect(allLessonsFinished(LESSON_IDS.slice(0, -1))).toBe(false);
    expect(allLessonsFinished([...LESSON_IDS])).toBe(true);
  });

  it('reads the saved lessons by default', () => {
    for (const id of LESSON_IDS) markLessonFinished(id);
    expect(allLessonsFinished()).toBe(true);
  });

  it('counts seven lessons, as the certificate says', () => {
    expect(LESSON_IDS).toHaveLength(7);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(LESSONS_DONE_KEY);
});

describe('finished lessons', () => {
  it('reads nothing before any lesson is finished', () => {
    expect(finishedLessons()).toEqual([]);
  });

  it('round-trips, without repeats', () => {
    markLessonFinished('basics');
    markLessonFinished('nfa');
    markLessonFinished('basics');
    expect(finishedLessons()).toEqual(['basics', 'nfa']);
    expect(JSON.parse(localStorage.getItem(LESSONS_DONE_KEY)!)).toEqual(['basics', 'nfa']);
  });

  it.each(['nope', '{}', '[1]', 'null', '"basics"', '{"length":1}'])(
    'reads %s as nothing',
    (raw) => {
      localStorage.setItem(LESSONS_DONE_KEY, raw);
      expect(finishedLessons()).toEqual([]);
    },
  );

  it('drops unknown ids', () => {
    localStorage.setItem(LESSONS_DONE_KEY, JSON.stringify(['basics', 'test', 'zzz', 3]));
    expect(finishedLessons()).toEqual(['basics']);
  });

  it('never throws when storage does', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(finishedLessons()).toEqual([]);
    expect(() => markLessonFinished('basics')).not.toThrow();
  });
});
