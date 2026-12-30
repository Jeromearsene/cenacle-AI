#!/usr/bin/env node
// Deletes the local and `origin` branches that are no longer needed: those already in main, and
// those whose pull request was merged (squash and rebase included, which `git branch --merged`
// does not see). Needs the GitHub CLI, signed in (`gh auth login`).
//
//   yarn branches:clean            only lists what would be deleted
//   yarn branches:clean --delete   deletes it
//
// Kept: main, branches checked out in a worktree, the head and base of every open pull request,
// and any branch with commits that were added after its pull request was merged.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const MAIN = 'main';
const REMOTE = 'origin';

function runGh(args, cwd) {
  return JSON.parse(execFileSync('gh', args, { cwd, encoding: 'utf8' }));
}

/** What GitHub knows: the merged heads of each branch, and the branches open PRs rely on. */
function pullRequests(gh, cwd) {
  const list = (state, limit, fields) =>
    gh(['pr', 'list', '--state', state, '--limit', String(limit), '--json', fields], cwd);

  const merged = new Map();
  for (const pr of list('merged', 1000, 'headRefName,headRefOid,isCrossRepository')) {
    // A fork's branch may share its name with one of ours.
    if (pr.isCrossRepository) continue;
    merged.set(pr.headRefName, [...(merged.get(pr.headRefName) ?? []), pr.headRefOid]);
  }
  const inUse = new Set();
  for (const pr of list('open', 200, 'headRefName,baseRefName')) {
    inUse.add(pr.headRefName).add(pr.baseRefName);
  }
  return { merged, inUse };
}

/** Runs the script. `gh` and `log` are injectable for the tests. Returns what was found. */
export function run(argv, { cwd = process.cwd(), gh = runGh, log = console.log } = {}) {
  const { values } = parseArgs({ args: argv, options: { delete: { type: 'boolean' } } });
  const git = (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const isAncestor = (commit, of) => {
    try {
      git('merge-base', '--is-ancestor', commit, of);
      return true;
    } catch {
      // Also when `of` is a commit this clone does not have: the branch is then kept.
      return false;
    }
  };
  const refs = (prefix) =>
    git('for-each-ref', '--format=%(refname) %(objectname)', prefix)
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [ref, sha] = line.split(' ');
        return { name: ref.slice(prefix.length), sha };
      });

  git('fetch', '--prune', REMOTE);
  const { merged, inUse } = pullRequests(gh, cwd);
  const checkedOut = new Set(
    git('worktree', 'list', '--porcelain')
      .split('\n')
      .filter((line) => line.startsWith('branch refs/heads/'))
      .map((line) => line.slice('branch refs/heads/'.length))
  );

  const isDone = ({ name, sha }) =>
    name !== MAIN &&
    name !== 'HEAD' &&
    !inUse.has(name) &&
    [`${REMOTE}/${MAIN}`, ...(merged.get(name) ?? [])].some((target) => isAncestor(sha, target));

  const local = refs('refs/heads/').filter(
    (branch) => !checkedOut.has(branch.name) && isDone(branch)
  );
  const remote = refs(`refs/remotes/${REMOTE}/`).filter(isDone);

  for (const { name } of local) log(`local:  ${name}`);
  for (const { name } of remote) log(`remote: ${name}`);
  const found = { local: local.map((b) => b.name), remote: remote.map((b) => b.name) };

  if (local.length + remote.length === 0) {
    log('Nothing to delete.');
  } else if (!values.delete) {
    log('Nothing was deleted. Run again with --delete to delete these branches.');
  } else {
    for (const { name } of local) git('branch', '-D', name);
    for (const { name, sha } of remote) {
      // The lease refuses the deletion if someone pushed to the branch since the fetch.
      const ref = `refs/heads/${name}`;
      git('push', `--force-with-lease=${ref}:${sha}`, REMOTE, `:${ref}`);
    }
    log(`Deleted ${local.length} local and ${remote.length} remote branches.`);
  }
  return found;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(`clean-branches: ${error.message}`);
    process.exit(1);
  }
}
