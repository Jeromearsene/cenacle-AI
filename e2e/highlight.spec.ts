import { highlightSegments } from '../src/shared/highlight';
import { expect, test } from './fixtures';

test.describe('highlightSegments', () => {
  test('no query: the whole text, unmatched', () => {
    expect(highlightSegments('a title', '')).toEqual([{ text: 'a title', match: false }]);
    expect(highlightSegments('a title', '   ')).toEqual([{ text: 'a title', match: false }]);
  });

  test('empty text: one empty, unmatched segment', () => {
    expect(highlightSegments('', 'widget')).toEqual([{ text: '', match: false }]);
  });

  test('a single match in the middle', () => {
    expect(highlightSegments('a widget on a shelf', 'widget')).toEqual([
      { text: 'a ', match: false },
      { text: 'widget', match: true },
      { text: ' on a shelf', match: false },
    ]);
  });

  test('a match at the very start, and at the very end', () => {
    expect(highlightSegments('widget', 'widget')).toEqual([{ text: 'widget', match: true }]);
    expect(highlightSegments('a widget', 'widget')).toEqual([
      { text: 'a ', match: false },
      { text: 'widget', match: true },
    ]);
  });

  test('case-insensitive: the matched text keeps its own casing, not the query’s', () => {
    expect(highlightSegments('a Widget here', 'widget')).toEqual([
      { text: 'a ', match: false },
      { text: 'Widget', match: true },
      { text: ' here', match: false },
    ]);
  });

  test('no match at all: one unmatched segment, unchanged', () => {
    expect(highlightSegments('a gearbox', 'widget')).toEqual([{ text: 'a gearbox', match: false }]);
  });

  test('every occurrence is matched, not just the first', () => {
    expect(highlightSegments('widget meets widget', 'widget')).toEqual([
      { text: 'widget', match: true },
      { text: ' meets ', match: false },
      { text: 'widget', match: true },
    ]);
  });

  test('a multi-word query highlights each of its words, even apart and out of order', () => {
    expect(highlightSegments("On No Man's Sky, improving an animal", 'No Man')).toEqual([
      { text: 'On ', match: false },
      { text: 'No', match: true },
      { text: ' ', match: false },
      { text: 'Man', match: true },
      { text: "'s Sky, improving an animal", match: false },
    ]);
  });

  test('a repeated word in the query is still just one alternative, not a duplicated match', () => {
    expect(highlightSegments('a widget', 'widget widget')).toEqual([
      { text: 'a ', match: false },
      { text: 'widget', match: true },
    ]);
  });

  test('a longer query word is not split by a shorter one it contains', () => {
    // "widget" must not be cut into "widg" + "et" because "widg" is also in the query.
    expect(highlightSegments('a widget here', 'widg widget')).toEqual([
      { text: 'a ', match: false },
      { text: 'widget', match: true },
      { text: ' here', match: false },
    ]);
  });

  test('regex metacharacters in the query are treated literally, not as a pattern', () => {
    expect(highlightSegments('a (widget) here', '(widget)')).toEqual([
      { text: 'a ', match: false },
      { text: '(widget)', match: true },
      { text: ' here', match: false },
    ]);
  });

  test('accented characters match like any other, whole word', () => {
    expect(highlightSegments('une référence précise', 'référence')).toEqual([
      { text: 'une ', match: false },
      { text: 'référence', match: true },
      { text: ' précise', match: false },
    ]);
  });
});
