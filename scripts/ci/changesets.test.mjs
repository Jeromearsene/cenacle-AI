import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (file) => readFileSync(new URL(file, root), 'utf8');

// A wrong name passes every other check and only fails once on main, where it blocks the release.
test('every changeset names the package of package.json', () => {
  const { name } = JSON.parse(read('package.json'));
  const files = readdirSync(new URL('.changeset/', root)).filter(
    (file) => file.endsWith('.md') && file !== 'README.md'
  );
  for (const file of files) {
    const [, header] = read(`.changeset/${file}`).match(/^---\r?\n([\s\S]*?)\r?\n?---/) ?? [];
    assert.notEqual(header, undefined, `${file} has no header`);
    for (const line of header.split('\n').filter((l) => l.trim())) {
      const named = line.match(/^['"]?([^'":]+)['"]?\s*:/)?.[1];
      assert.equal(named, name, `${file} names the wrong package`);
    }
  }
});
