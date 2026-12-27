import { parseState } from '../src/main/state';
import {
  addPinned,
  MAX_PINNED,
  type PinnedConversation,
  parsePinned,
  prunePinned,
  removePinned,
  setPinnedBroken,
} from '../src/shared/pinned';
import { expect, test } from './fixtures';

const url = (u: string) => ({ kind: 'url' as const, url: u });

const pin: PinnedConversation = {
  id: 'p1',
  accountId: 'a',
  provider: 'claude',
  title: 'Weekend trip',
  target: url('https://claude.ai/chat/abc'),
  pinnedAt: 1000,
};

test.describe('pinned conversations (without launching the app)', () => {
  test('what state.json holds is checked', () => {
    const ids = new Set(['a', 'b']);
    expect(parsePinned([pin], ids)).toEqual([pin]);
    expect(parsePinned('nope', ids)).toEqual([]);
    expect(
      parsePinned(
        [
          null,
          { ...pin, id: '../x' }, // not a valid id
          { ...pin, id: 'p2', accountId: 'nope' }, // account not in the set
          { ...pin, id: 'p3', title: '   ' }, // title blank once trimmed
          { ...pin, id: 'p4', target: { kind: 'replay', resultId: 'r1' } }, // not a url target
          { ...pin, id: 'p5', target: { nonsense: true } }, // not even a SearchTarget
          { ...pin, id: 'p6', pinnedAt: 'yesterday' }, // not a number
          pin,
          { ...pin, id: 'p1', title: 'Duplicate id' }, // id already seen
        ],
        ids
      )
    ).toEqual([pin]);

    // a title past the limit is trimmed, not dropped
    const long = parsePinned([{ ...pin, title: ` ${'x'.repeat(250)} ` }], ids);
    expect(long[0]?.title).toHaveLength(200);

    // broken is kept only when it is exactly `true`
    expect(parsePinned([{ ...pin, broken: true }], ids)[0]?.broken).toBe(true);
    expect(parsePinned([{ ...pin, broken: 'yes' }], ids)[0]?.broken).toBeUndefined();

    const many = Array.from({ length: MAX_PINNED + 3 }, (_, i) => ({ ...pin, id: `p${i}` }));
    expect(parsePinned(many, ids)).toHaveLength(MAX_PINNED);
  });

  test('an account that is removed takes its pins with it', () => {
    const other: PinnedConversation = { ...pin, id: 'p2', accountId: 'b' };
    expect(prunePinned([pin, other], new Set(['a']))).toEqual([pin]);
    expect(prunePinned([pin, other], new Set(['a', 'b']))).toEqual([pin, other]);
    expect(prunePinned([pin], new Set())).toEqual([]);
  });

  test('a state saved without pinned conversations has an empty library', () => {
    const state = parseState({ accounts: [{ id: 'a', name: 'A', color: '#000000' }] });
    expect(state.pinned).toEqual([]);
  });

  test('pinning adds, refuses duplicates, blank titles, non-url targets and a full library', () => {
    const added = addPinned(
      [],
      'p1',
      'a',
      'claude',
      'Weekend trip',
      url('https://claude.ai/chat/abc'),
      1000
    );
    expect(added).toEqual([pin]);

    // the same conversation, already pinned for that account
    expect(
      addPinned([pin], 'p2', 'a', 'claude', 'Again', url('https://claude.ai/chat/abc'), 2000)
    ).toBeNull();
    // the same url, but a different account: that's a separate pin
    expect(
      addPinned([pin], 'p2', 'b', 'claude', 'Again', url('https://claude.ai/chat/abc'), 2000)
    ).toHaveLength(2);
    // an id already used
    expect(addPinned([pin], 'p1', 'c', 'claude', 'Collides', url('https://x/2'), 2000)).toBeNull();
    // no title left once trimmed
    expect(addPinned([], 'p1', 'a', 'claude', '   ', url('https://x/1'), 1000)).toBeNull();
    // Perplexity's replay targets are never pinned (see shared/pinned.ts's doc comment)
    expect(
      addPinned([], 'p1', 'a', 'perplexity', 'Title', { kind: 'replay', resultId: 'r1' }, 1000)
    ).toBeNull();

    const full = Array.from({ length: MAX_PINNED }, (_, i) => ({ ...pin, id: `p${i}` }));
    expect(addPinned(full, 'new', 'a', 'claude', 'One more', url('https://x/3'), 1000)).toBeNull();
  });

  test('unpinning removes it, and is a no-op on an id that is not there', () => {
    const other: PinnedConversation = { ...pin, id: 'p2' };
    expect(removePinned([pin, other], 'p1')).toEqual([other]);
    expect(removePinned([pin], 'nope')).toBeNull();
  });

  test('marking a pin broken, and working again', () => {
    expect(setPinnedBroken([pin], 'p1', true)).toEqual([{ ...pin, broken: true }]);
    const broken = { ...pin, broken: true as const };
    expect(setPinnedBroken([broken], 'p1', false)).toEqual([pin]);
    // already in that state, or not found: no change
    expect(setPinnedBroken([pin], 'p1', false)).toBeNull();
    expect(setPinnedBroken([broken], 'p1', true)).toBeNull();
    expect(setPinnedBroken([pin], 'nope', true)).toBeNull();
  });
});
