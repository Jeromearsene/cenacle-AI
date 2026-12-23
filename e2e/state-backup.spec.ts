import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readState } from '../src/main/state';
import { expect, savedState, test, waitForServices } from './fixtures';

const NOW = new Date('2026-01-02T03:04:05.006Z');
const BACKUP = 'state.unreadable-2026-01-02T03-04-05-006Z.json';
const account = { id: 'abcd1234', name: 'Claude 1', color: '#d97757' };

/** Reads a state.json holding `content`; gives what was read and the files left next to it. */
function read(content: string | null) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-state-'));
  const file = path.join(dir, 'state.json');
  if (content !== null) fs.writeFileSync(file, content);
  const { state, backup } = readState(file, NOW);
  const kept = backup ? fs.readFileSync(backup, 'utf8') : null;
  const files = fs.readdirSync(dir).sort();
  fs.rmSync(dir, { recursive: true, force: true });
  return { state, backup: backup && path.basename(backup), kept, files };
}

test('a first launch and a readable state.json leave no copy', () => {
  expect(read(null)).toMatchObject({ backup: null, files: [] });
  const fine = read(JSON.stringify({ accounts: [account] }));
  expect(fine).toMatchObject({ backup: null, files: ['state.json'] });
  expect(fine.state.accounts.map((a) => a.id)).toEqual(['abcd1234']);
});

for (const [what, content] of [
  ['cut in the middle', '{"accounts":[{"id":"abcd'],
  ['empty', ''],
  ['without a list of accounts', '{"theme":"dark"}'],
  ['with an account that cannot be read', JSON.stringify({ accounts: [account, { id: 'x' }] })],
] as const) {
  test(`a state.json ${what} is copied aside as it was`, () => {
    expect(read(content)).toMatchObject({ backup: BACKUP, kept: content });
  });
}

test('a state.json that cannot be copied is moved aside', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-state-'));
  const file = path.join(dir, 'state.json');
  // A folder of that name can be neither read nor copied, only renamed.
  fs.mkdirSync(file);
  const { backup } = readState(file, NOW);
  expect(backup).toBe(path.join(dir, BACKUP));
  expect(fs.readdirSync(dir)).toEqual([BACKUP]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('the app keeps a damaged state.json when it writes a new one', async ({
  launch,
  service,
  userDataDir,
}) => {
  const damaged = '{"accounts":[{"id":"abcd1234","name":"Work"';
  fs.writeFileSync(path.join(userDataDir, 'state.json'), damaged);

  const { app } = await launch();
  await waitForServices(app, new URL(service.url).origin, 1);
  await app.close();

  const copies = fs.readdirSync(userDataDir).filter((f) => f.startsWith('state.unreadable-'));
  expect(copies).toHaveLength(1);
  expect(fs.readFileSync(path.join(userDataDir, copies[0] as string), 'utf8')).toBe(damaged);
  expect(savedState(userDataDir).accounts).toHaveLength(1);
  const journal = fs.readFileSync(path.join(userDataDir, 'diagnostics.json'), 'utf8');
  expect(journal).toContain('state-unreadable');
});
