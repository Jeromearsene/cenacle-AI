import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  decide,
  isUnacquired,
  MAX_ATTEMPTS,
  releaseTag,
  retryUnacquired,
  run,
} from './retry-unacquired.mjs';

const REPO = 'Jeromearsene/cenacle-ai';

/** The two annotations GitHub puts on a job that never got a runner (the real wording). */
const NO_RUNNER = [
  'The job was not acquired by Runner of type hosted even after multiple attempts',
  'Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.',
];
/** What a job that did run, and failed, can carry on a busy day. */
const BUSY_DAY_ONLY = [
  'The process /opt/homebrew/bin/git failed with exit code 1',
  'Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.',
];

const job = (id, name, conclusion) => ({ id, name, conclusion });
const notes = (...entries) => new Map(entries);

test('isUnacquired: only the "not acquired" message counts, not the capacity notice', () => {
  assert.equal(isUnacquired(NO_RUNNER), true);
  assert.equal(isUnacquired(BUSY_DAY_ONLY), false);
  assert.equal(isUnacquired([]), false);
});

test('decide: runs again when the only failed jobs are those that got no runner', () => {
  const jobs = [
    job(1, 'Lint, types, build', 'success'),
    job(2, 'E2E (macos-latest, 2/4)', 'cancelled'),
    job(3, 'E2E (macos-latest, 3/4)', 'cancelled'),
    job(4, 'E2E (ubuntu-latest, 1/2)', 'success'),
    job(5, 'Installers (windows-latest)', 'skipped'),
  ];
  const decision = decide({ attempt: 1, jobs, annotations: notes([2, NO_RUNNER], [3, NO_RUNNER]) });
  assert.equal(decision.retry, true);
  assert.match(decision.reason, /2 job\(s\) never got a runner/);
  assert.match(decision.reason, /E2E \(macos-latest, 2\/4\)/);
});

test('decide: a failed test next to a job without runner needs a person', () => {
  const jobs = [
    job(1, 'E2E (macos-latest, 2/4)', 'cancelled'),
    job(2, 'E2E (windows-latest, 1/3)', 'failure'),
  ];
  const decision = decide({
    attempt: 1,
    jobs,
    annotations: notes([1, NO_RUNNER], [2, ['Process completed with exit code 1']]),
  });
  assert.equal(decision.retry, false);
  assert.match(decision.reason, /E2E \(windows-latest, 1\/3\)/);
});

test('decide: a cancelled job without the message (newer push, run stopped by hand) is left alone', () => {
  const jobs = [job(1, 'E2E (macos-latest, 1/4)', 'cancelled')];
  assert.equal(decide({ attempt: 1, jobs, annotations: notes([1, []]) }).retry, false);
  assert.equal(decide({ attempt: 1, jobs, annotations: notes() }).retry, false);
});

test('decide: a job that ran and failed on a busy day is not mistaken for a lost one', () => {
  const jobs = [job(1, 'Screenshots', 'failure')];
  assert.equal(decide({ attempt: 1, jobs, annotations: notes([1, BUSY_DAY_ONLY]) }).retry, false);
});

test('decide: nothing failed, nothing to do', () => {
  const decision = decide({
    attempt: 1,
    jobs: [job(1, 'a', 'success'), job(2, 'b', 'skipped')],
    annotations: notes(),
  });
  assert.deepEqual(decision, { retry: false, reason: 'no job failed' });
});

test('decide: stops after the last attempt', () => {
  const jobs = [job(1, 'E2E (macos-latest, 1/4)', 'cancelled')];
  const annotations = notes([1, NO_RUNNER]);
  assert.equal(decide({ attempt: MAX_ATTEMPTS - 1, jobs, annotations }).retry, true);
  assert.equal(decide({ attempt: MAX_ATTEMPTS, jobs, annotations }).retry, false);
});

test('decide: an out-of-date run is left alone', () => {
  const jobs = [job(1, 'E2E (macos-latest, 1/4)', 'cancelled')];
  const decision = decide({
    attempt: 1,
    jobs,
    annotations: notes([1, NO_RUNNER]),
    headIsCurrent: false,
  });
  assert.equal(decision.retry, false);
  assert.match(decision.reason, /out of date/);
});

/**
 * A fake GitHub API. `state` describes the run; every call is recorded in `calls`.
 * `branches` maps a branch name to the sha of its newest commit.
 */
function fakeApi(state) {
  const calls = [];
  const api = async (path, { method = 'GET' } = {}) => {
    calls.push(`${method} ${path}`);
    if (path === `repos/${REPO}/actions/runs/${state.runId}`) return state.run;
    if (path.startsWith(`repos/${REPO}/actions/runs/${state.runId}/attempts/`))
      return { jobs: state.jobs };
    const annotationsOf = path.match(/check-runs\/(\d+)\/annotations/);
    if (annotationsOf)
      return (state.annotations[annotationsOf[1]] ?? []).map((message) => ({ message }));
    const branch = path.match(/^repos\/[^/]+\/[^/]+\/branches\/(.+)$/);
    if (branch) {
      const name = decodeURIComponent(branch[1]).replace(/%2F/g, '/');
      const sha = state.branches[name];
      if (!sha) throw Object.assign(new Error('not found'), { status: 404 });
      return { commit: { sha } };
    }
    if (method === 'POST' && path.endsWith('/rerun-failed-jobs')) return null;
    throw new Error(`unexpected call: ${method} ${path}`);
  };
  return { api, calls };
}

const ciState = (overrides = {}) => ({
  runId: 4242,
  run: {
    status: 'completed',
    run_attempt: 1,
    name: 'CI',
    head_branch: 'feat/thing',
    head_sha: 'abc123',
    head_repository: { full_name: REPO },
  },
  jobs: [job(10, 'Lint, types, build', 'success'), job(11, 'E2E (macos-latest, 2/4)', 'cancelled')],
  annotations: { 11: NO_RUNNER },
  branches: { 'feat/thing': 'abc123' },
  ...overrides,
});

const rerunCalls = (calls) => calls.filter((call) => call.startsWith('POST'));

test('retryUnacquired: re-runs the failed jobs of a CI run whose commit is still the newest', async () => {
  const { api, calls } = fakeApi(ciState());
  const decision = await retryUnacquired({ api, repo: REPO, runId: 4242 });
  assert.equal(decision.retry, true);
  assert.deepEqual(rerunCalls(calls), [`POST repos/${REPO}/actions/runs/4242/rerun-failed-jobs`]);
});

test('retryUnacquired: a dry run decides but does not re-run anything', async () => {
  const { api, calls } = fakeApi(ciState());
  const decision = await retryUnacquired({ api, repo: REPO, runId: 4242, dryRun: true });
  assert.equal(decision.retry, true);
  assert.deepEqual(rerunCalls(calls), []);
});

test('retryUnacquired: a newer commit on the branch means the run is out of date', async () => {
  const { api, calls } = fakeApi(ciState({ branches: { 'feat/thing': 'def456' } }));
  const decision = await retryUnacquired({ api, repo: REPO, runId: 4242 });
  assert.equal(decision.retry, false);
  assert.deepEqual(rerunCalls(calls), []);
});

test('retryUnacquired: a deleted branch, or a fork, counts as out of date', async () => {
  const gone = fakeApi(ciState({ branches: {} }));
  assert.equal((await retryUnacquired({ api: gone.api, repo: REPO, runId: 4242 })).retry, false);

  const fork = ciState();
  fork.run.head_repository = { full_name: 'someone/cenacle-ai' };
  const forked = fakeApi(fork);
  assert.equal((await retryUnacquired({ api: forked.api, repo: REPO, runId: 4242 })).retry, false);
});

test('retryUnacquired: a release is run again whatever the newest commit is', async () => {
  const state = ciState({ branches: { main: 'newer-than-the-run' } });
  state.run = {
    ...state.run,
    name: 'Release',
    head_branch: 'main',
    head_sha: 'the-release-commit',
  };
  state.jobs = [job(20, 'Installers (macos-latest)', 'cancelled')];
  state.annotations = { 20: NO_RUNNER };
  const { api, calls } = fakeApi(state);
  const { sleep } = fakeSleep();
  const decision = await retryUnacquired({ api, repo: REPO, runId: 4242, sleep });
  assert.equal(decision.retry, true);
  assert.equal(rerunCalls(calls).length, 1);
  assert.equal(
    calls.some((call) => call.includes('/branches/')),
    false
  );
});

test('retryUnacquired: a run already run again, or still running, is left alone', async () => {
  const again = ciState();
  again.run.run_attempt = 2;
  const first = await retryUnacquired({
    api: fakeApi(again).api,
    repo: REPO,
    runId: 4242,
    attempt: 1,
  });
  assert.equal(first.retry, false);
  assert.match(first.reason, /already followed by attempt 2/);

  const running = ciState();
  running.run.status = 'in_progress';
  const second = await retryUnacquired({ api: fakeApi(running).api, repo: REPO, runId: 4242 });
  assert.deepEqual(second, { retry: false, reason: 'the run is not finished' });
});

test('retryUnacquired: asks for the annotations of the failed jobs only', async () => {
  const { api, calls } = fakeApi(ciState());
  await retryUnacquired({ api, repo: REPO, runId: 4242 });
  const asked = calls.filter((call) => call.includes('/annotations'));
  assert.deepEqual(asked, [`GET repos/${REPO}/check-runs/11/annotations?per_page=100`]);
});

test('run: checks its arguments', async () => {
  await assert.rejects(run([], { GITHUB_REPOSITORY: REPO }), /--run/);
  await assert.rejects(run(['--run', '12; rm -rf /'], { GITHUB_REPOSITORY: REPO }), /--run/);
  await assert.rejects(
    run(['--run', '12', '--attempt', '0'], { GITHUB_REPOSITORY: REPO }),
    /--attempt/
  );
  await assert.rejects(run(['--run', '12'], {}), /--repo/);
});

test('run: talks to the API with the token and gives the decision back', async () => {
  const seen = [];
  const answers = {
    [`https://api.github.com/repos/${REPO}/actions/runs/7`]: {
      status: 'completed',
      run_attempt: 1,
      name: 'Release',
    },
    [`https://api.github.com/repos/${REPO}/actions/runs/7/attempts/1/jobs?per_page=100`]: {
      jobs: [job(30, 'Installers (macos-latest)', 'cancelled')],
    },
    [`https://api.github.com/repos/${REPO}/check-runs/30/annotations?per_page=100`]: NO_RUNNER.map(
      (message) => ({ message })
    ),
  };
  const fetchImpl = async (url, options) => {
    seen.push({ url, method: options.method, authorization: options.headers.authorization });
    const body = answers[url];
    return {
      ok: true,
      status: 200,
      text: async () => (body === undefined ? '' : JSON.stringify(body)),
    };
  };
  const decision = await run(
    ['--run', '7', '--dry-run'],
    { GITHUB_REPOSITORY: REPO, GITHUB_TOKEN: 'secret' },
    fetchImpl
  );
  assert.equal(decision.retry, true);
  assert.equal(
    seen.every((call) => call.authorization === 'Bearer secret'),
    true
  );
  assert.equal(
    seen.some((call) => call.method === 'POST'),
    false
  );
});

/** A release whose macOS build got no runner. `wait` records the sleeps, in minutes. */
function releaseState(attempt = 1) {
  const state = ciState({
    jobs: [job(20, 'Installers (macos-latest)', 'cancelled')],
    annotations: { 20: NO_RUNNER },
  });
  state.run = { ...state.run, name: 'Release', head_branch: 'main', run_attempt: attempt };
  return state;
}

function fakeSleep(during = () => {}) {
  const waited = [];
  const sleep = async (milliseconds) => {
    waited.push(milliseconds / 60_000);
    during();
  };
  return { sleep, waited };
}

test('retryUnacquired: a release waits 30 minutes, then 60, before being run again', async () => {
  for (const [attempt, minutes] of [
    [1, 30],
    [2, 60],
  ]) {
    const { api, calls } = fakeApi(releaseState(attempt));
    let postedBeforeTheWait = false;
    const { sleep, waited } = fakeSleep(() => {
      postedBeforeTheWait = rerunCalls(calls).length > 0;
    });
    const decision = await retryUnacquired({ api, repo: REPO, runId: 4242, sleep });
    assert.equal(decision.retry, true);
    assert.deepEqual(waited, [minutes]);
    assert.equal(postedBeforeTheWait, false);
    assert.equal(rerunCalls(calls).length, 1);
  }
});

test('retryUnacquired: no wait for a CI run, a dry run or a run left alone', async () => {
  const { sleep, waited } = fakeSleep();
  await retryUnacquired({ api: fakeApi(ciState()).api, repo: REPO, runId: 4242, sleep });
  const dry = fakeApi(releaseState());
  await retryUnacquired({ api: dry.api, repo: REPO, runId: 4242, dryRun: true, sleep });
  const spent = fakeApi(releaseState(MAX_ATTEMPTS));
  await retryUnacquired({ api: spent.api, repo: REPO, runId: 4242, sleep });
  assert.deepEqual(waited, []);
});

test('retryUnacquired: a release run again by hand during the wait is left alone', async () => {
  for (const change of [{ run_attempt: 2 }, { status: 'in_progress' }]) {
    const state = releaseState();
    const { api, calls } = fakeApi(state);
    const { sleep } = fakeSleep(() => Object.assign(state.run, change));
    const decision = await retryUnacquired({ api, repo: REPO, runId: 4242, sleep });
    assert.deepEqual(decision, { retry: false, reason: 'it was run again during the wait' });
    assert.deepEqual(rerunCalls(calls), []);
  }
});

test('releaseTag: read from the installer jobs that ran', () => {
  const jobs = [
    job(1, 'Version or tag', 'success'),
    job(2, 'Installers (macos-latest, v1.3.0)', 'cancelled'),
  ];
  assert.equal(releaseTag(jobs), 'v1.3.0');
  assert.equal(releaseTag([job(1, 'Installers (macos-latest, )', 'skipped')]), null);
  assert.equal(releaseTag([job(1, 'Version or tag', 'cancelled')]), null);
});

/** A release at its last attempt, with `issues` already open. POSTed issues are kept. */
function spentRelease(issues = [], attempt = MAX_ATTEMPTS) {
  const state = releaseState(attempt);
  state.jobs = [job(20, 'Installers (macos-latest, v1.3.0)', 'cancelled')];
  const fake = fakeApi(state);
  const opened = [];
  const api = async (path, options = {}) => {
    if (path.startsWith(`repos/${REPO}/issues?`)) return issues;
    if (path === `repos/${REPO}/issues` && options.method === 'POST') {
      opened.push(options.body);
      return { number: 7 };
    }
    return fake.api(path, options);
  };
  return { api, opened, state, calls: fake.calls };
}

test('retryUnacquired: a release with no attempt left gets an issue with its tag', async () => {
  const { api, opened, calls } = spentRelease();
  const decision = await retryUnacquired({ api, repo: REPO, runId: 4242 });
  assert.equal(decision.retry, false);
  assert.match(decision.reason, /opened issue #7 for v1\.3\.0/);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].title, 'Release v1.3.0 needs to be run again');
  assert.match(opened[0].body, /tag `v1\.3\.0`/);
  assert.deepEqual(rerunCalls(calls), []);
});

test('retryUnacquired: no second issue for the same tag, and none in a dry run', async () => {
  const known = spentRelease([{ number: 3, title: 'Release v1.3.0 needs to be run again' }]);
  const first = await retryUnacquired({ api: known.api, repo: REPO, runId: 4242 });
  assert.match(first.reason, /issue #3 is already open/);
  assert.deepEqual(known.opened, []);

  const dry = spentRelease();
  const second = await retryUnacquired({ api: dry.api, repo: REPO, runId: 4242, dryRun: true });
  assert.match(second.reason, /would open an issue for v1\.3\.0/);
  assert.deepEqual(dry.opened, []);
});

test('retryUnacquired: no issue with attempts left, for a CI run or a real failure', async () => {
  const early = spentRelease([], MAX_ATTEMPTS - 1);
  await retryUnacquired({ api: early.api, repo: REPO, runId: 4242, sleep: fakeSleep().sleep });
  assert.deepEqual(early.opened, []);

  const ci = spentRelease();
  ci.state.run.name = 'CI';
  await retryUnacquired({ api: ci.api, repo: REPO, runId: 4242 });
  assert.deepEqual(ci.opened, []);

  const broken = spentRelease();
  broken.state.annotations = { 20: ['Process completed with exit code 1'] };
  await retryUnacquired({ api: broken.api, repo: REPO, runId: 4242 });
  assert.deepEqual(broken.opened, []);
});
