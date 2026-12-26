import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { run } from './clean-branches.mjs';

/** A clone and its bare `origin`, with one branch per situation the script has to handle. */
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'cenacle-branches-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const cwd = path.join(root, 'clone');
  const exec = (dir, args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const git = (...args) => exec(cwd, args);
  const commit = async (name) => {
    await writeFile(path.join(cwd, name), name);
    git('add', name);
    git('commit', '-qm', name);
    return git('rev-parse', 'HEAD');
  };

  exec(root, ['init', '-q', '--bare', '-b', 'main', 'origin.git']);
  exec(root, ['clone', '-q', 'origin.git', 'clone']);
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.com');
  git('config', 'commit.gpgsign', 'false');
  git('switch', '-qc', 'main');
  await commit('base');
  git('push', '-q', 'origin', 'main');

  const heads = {};
  for (const name of ['squashed', 'merged', 'extra', 'open', 'wip']) {
    git('switch', '-qc', name, 'main');
    heads[name] = await commit(name);
    git('push', '-q', 'origin', name);
  }
  // A commit added locally after the pull request was merged.
  git('switch', '-q', 'extra');
  await commit('after-merge');

  git('switch', '-q', 'main');
  git('merge', '-q', '--squash', 'squashed');
  git('commit', '-qm', 'squash');
  git('merge', '-q', '--no-ff', '-m', 'merge', 'merged');
  git('push', '-q', 'origin', 'main');

  const gh = (args) =>
    args.includes('merged')
      ? ['squashed', 'extra'].map((name) => ({
          headRefName: name,
          headRefOid: heads[name],
          isCrossRepository: false,
        }))
      : [{ headRefName: 'open', baseRefName: 'main' }];
  const branches = (dir, prefix) =>
    exec(dir, ['for-each-ref', '--format=%(refname:lstrip=2)', prefix]).split('\n').sort();

  return {
    options: { cwd, gh, log: () => {} },
    local: () => branches(cwd, 'refs/heads/'),
    remote: () => branches(path.join(root, 'origin.git'), 'refs/heads/'),
  };
}

test('without --delete, lists the finished branches and deletes nothing', async (t) => {
  const repo = await fixture(t);
  const before = [repo.local(), repo.remote()];

  const found = run([], repo.options);

  assert.deepEqual(found, {
    local: ['merged', 'squashed'],
    remote: ['extra', 'merged', 'squashed'],
  });
  assert.deepEqual([repo.local(), repo.remote()], before);
});

test('--delete keeps open, unmerged and extended branches', async (t) => {
  const repo = await fixture(t);

  run(['--delete'], repo.options);

  assert.deepEqual(repo.local(), ['extra', 'main', 'open', 'wip']);
  assert.deepEqual(repo.remote(), ['main', 'open', 'wip']);
});
