import {
  applySearchResult,
  flattenHits,
  sameIds,
  searchSettled,
  splitBufferedResults,
  startSearchGroups,
} from '../src/shared/search-groups';
import { expect, test } from './fixtures';

const hit = (title: string) => ({
  accountId: 'acc1',
  provider: 'claude',
  title,
  snippet: null,
  date: null,
  target: { kind: 'url' as const, url: `https://example.com/${title}` },
});

test.describe('sameIds', () => {
  test('true for two distinct arrays with the same ids in the same order', () => {
    expect(sameIds(['a', 'b'], ['a', 'b'])).toBe(true);
  });

  test('false when the order differs, even with the same members', () => {
    expect(sameIds(['a', 'b'], ['b', 'a'])).toBe(false);
  });

  test('false when the length differs', () => {
    expect(sameIds(['a'], ['a', 'b'])).toBe(false);
    expect(sameIds(['a', 'b'], ['a'])).toBe(false);
  });

  test('false when an id differs', () => {
    expect(sameIds(['a', 'b'], ['a', 'c'])).toBe(false);
  });

  test('two empty lists are the same', () => {
    expect(sameIds([], [])).toBe(true);
  });
});

test.describe('startSearchGroups', () => {
  test('every named account starts out loading, with no hits, tagged with the query', () => {
    expect(startSearchGroups(['acc1', 'acc2'], 'widget')).toEqual({
      acc1: { status: 'loading', hits: [], query: 'widget' },
      acc2: { status: 'loading', hits: [], query: 'widget' },
    });
  });

  test('no accounts at all: an empty map, not an error', () => {
    expect(startSearchGroups([], 'widget')).toEqual({});
  });
});

test.describe('applySearchResult', () => {
  test('replaces only the named account, keeping the query it was started with', () => {
    const groups = startSearchGroups(['acc1', 'acc2'], 'widget');
    const next = applySearchResult(groups, { accountId: 'acc1', status: 'ok', hits: [hit('a')] });
    expect(next.acc1).toEqual({ status: 'ok', hits: [hit('a')], query: 'widget' });
    // acc2 is untouched, and not even the same object (callers may rely on reference equality).
    expect(next.acc2).toBe(groups.acc2);
  });

  test('a result for an account that was never started is still accepted, with no query to replay', () => {
    const next = applySearchResult({}, { accountId: 'acc3', status: 'ok', hits: [] });
    expect(next).toEqual({ acc3: { status: 'ok', hits: [], query: '' } });
  });

  test('search-unavailable replaces loading the same way ok does', () => {
    const groups = startSearchGroups(['acc1'], 'widget');
    const next = applySearchResult(groups, {
      accountId: 'acc1',
      status: 'search-unavailable',
      hits: [],
    });
    expect(next.acc1).toEqual({ status: 'search-unavailable', hits: [], query: 'widget' });
  });
});

test.describe('searchSettled', () => {
  test('false while any named account is still loading', () => {
    const groups = applySearchResult(startSearchGroups(['acc1', 'acc2'], 'q'), {
      accountId: 'acc1',
      status: 'ok',
      hits: [],
    });
    expect(searchSettled(groups, ['acc1', 'acc2'])).toBe(false);
  });

  test('true once every named account has settled, whichever status', () => {
    let groups = startSearchGroups(['acc1', 'acc2'], 'q');
    groups = applySearchResult(groups, { accountId: 'acc1', status: 'ok', hits: [] });
    groups = applySearchResult(groups, {
      accountId: 'acc2',
      status: 'search-unavailable',
      hits: [],
    });
    expect(searchSettled(groups, ['acc1', 'acc2'])).toBe(true);
  });

  test('an account missing from groups entirely counts as settled — nothing was ever asked of it', () => {
    expect(searchSettled({}, ['acc1'])).toBe(true);
  });

  test('no accounts named at all: vacuously settled', () => {
    expect(searchSettled({ acc1: { status: 'loading', hits: [], query: 'q' } }, [])).toBe(true);
  });
});

test.describe('flattenHits', () => {
  test('a loading or hit-less group contributes nothing', () => {
    const groups = {
      acc1: { status: 'loading' as const, hits: [], query: 'q' },
      acc2: { status: 'ok' as const, hits: [], query: 'q' },
    };
    expect(flattenHits(groups, ['acc1', 'acc2'])).toEqual([]);
  });

  test('hits come back in account order, then in each group’s own order, tagged with its query', () => {
    const groups = {
      acc1: { status: 'ok' as const, hits: [hit('a'), hit('b')], query: 'first' },
      acc2: { status: 'ok' as const, hits: [hit('c')], query: 'second' },
    };
    expect(flattenHits(groups, ['acc1', 'acc2'])).toEqual([
      { accountId: 'acc1', hit: hit('a'), query: 'first' },
      { accountId: 'acc1', hit: hit('b'), query: 'first' },
      { accountId: 'acc2', hit: hit('c'), query: 'second' },
    ]);
  });

  test('`order` controls the result, not insertion order into the groups map', () => {
    const groups = {
      acc2: { status: 'ok' as const, hits: [hit('c')], query: 'q' },
      acc1: { status: 'ok' as const, hits: [hit('a')], query: 'q' },
    };
    expect(flattenHits(groups, ['acc1', 'acc2']).map((f) => f.accountId)).toEqual(['acc1', 'acc2']);
  });

  test('an account in `order` with no entry at all in groups is skipped, not a crash', () => {
    expect(flattenHits({}, ['acc1'])).toEqual([]);
  });
});

test.describe('splitBufferedResults', () => {
  const event = (gen: number, accountId = 'acc1') => ({
    gen,
    accountId,
    status: 'ok' as const,
    hits: [],
  });

  test('an event tagged with the generation asked for comes back matched, buffer left empty', () => {
    const { matched, remaining } = splitBufferedResults([event(2)], 2);
    expect(matched).toEqual([event(2)]);
    expect(remaining).toEqual([]);
  });

  test('an older generation is dropped — it only resolved this late, and is never coming again', () => {
    const { matched, remaining } = splitBufferedResults([event(1)], 2);
    expect(matched).toEqual([]);
    expect(remaining).toEqual([]);
  });

  test('a newer generation (not reached yet) is kept, to try again once it is', () => {
    const { matched, remaining } = splitBufferedResults([event(3)], 2);
    expect(matched).toEqual([]);
    expect(remaining).toEqual([event(3)]);
  });

  test('a mix is sorted three ways in one pass, order preserved within each outcome', () => {
    const buffered = [event(1, 'old'), event(2, 'a'), event(3, 'future'), event(2, 'b')];
    const { matched, remaining } = splitBufferedResults(buffered, 2);
    expect(matched).toEqual([event(2, 'a'), event(2, 'b')]);
    expect(remaining).toEqual([event(3, 'future')]);
  });

  test('an empty buffer stays empty', () => {
    expect(splitBufferedResults([], 5)).toEqual({ matched: [], remaining: [] });
  });
});
