// Re-runs the jobs of a workflow run that never got a runner.
//
// GitHub's macOS runners are sometimes all busy. After about 15 minutes GitHub gives up on a job:
// it ends as "cancelled" with the annotation "The job was not acquired by Runner of type hosted
// even after multiple attempts". Nothing is wrong with the code, and running the job again is all
// there is to do. This script does it, but only when it is sure that this is the only thing that
// went wrong; anything else (a test that failed, a run cancelled by hand or by a newer push) is
// left for a person to look at. A release is not run again at once: the runners need time to free
// up, so the script waits first (see RELEASE_WAIT_MINUTES). When the attempts of a release are
// spent, it opens an issue with the tag to run by hand.
//
//   node scripts/ci/retry-unacquired.mjs --run 123456789 [--attempt 1] [--dry-run]
//
// It is started by .github/workflows/retry-unacquired.yml when a CI or Release run ends badly.
// GITHUB_TOKEN (or GH_TOKEN) is needed, with the `actions: write`, `checks: read` and
// `issues: write` permissions; GITHUB_REPOSITORY (owner/name) tells which repository, or pass --repo. `--dry-run` only says
// what it would do.

import { appendFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/** A run is run again at most this many times in all (the first attempt included). */
export const MAX_ATTEMPTS = 3;

/** The runs of this workflow (its name) are only run again while their commit is the newest. */
const CI_WORKFLOW = 'CI';

/**
 * The runs of this workflow (its name) wait before being run again: these many minutes before the
 * 2nd attempt, then before the 3rd. Keep `timeout-minutes` of retry-unacquired.yml above the
 * longest one.
 */
const RELEASE_WORKFLOW = 'Release';
export const RELEASE_WAIT_MINUTES = [30, 60];

const FAILED = new Set(['failure', 'cancelled', 'timed_out']);

/**
 * Does one of the annotations of a job say that no runner ever took it? The other annotation of
 * such jobs ("Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer
 * queue times") also appears on jobs that did run, so it proves nothing.
 */
export function isUnacquired(messages) {
  return messages.some((message) => /was not acquired by Runner/i.test(message));
}

/**
 * Decides whether to run a run again.
 * - attempt: the number of this run's last attempt (1 for the first);
 * - jobs: the jobs of that attempt, as the GitHub API gives them;
 * - annotations: a Map from a job's id to the messages of its annotations (failed jobs only);
 * - headIsCurrent: false when a newer commit has been pushed since (the run is out of date).
 * Returns { retry, reason }.
 */
export function decide({ attempt, jobs, annotations, headIsCurrent = true }) {
  const no = (reason) => ({ retry: false, reason });
  if (attempt >= MAX_ATTEMPTS) return no(`${attempt} attempts were already made (the limit)`);

  const failed = jobs.filter((job) => FAILED.has(job.conclusion));
  if (failed.length === 0) return no('no job failed');

  const lost = failed.filter((job) => isUnacquired(annotations.get(job.id) ?? []));
  if (lost.length === 0) return no('no job lacked a runner: it needs a look');
  if (lost.length < failed.length) {
    const others = failed.filter((job) => !lost.includes(job)).map((job) => job.name);
    return no(`other jobs failed or were cancelled (${others.join(', ')}): it needs a look`);
  }
  if (!headIsCurrent)
    return no('a newer commit was pushed on this branch: this run is out of date');

  return {
    retry: true,
    reason: `${lost.length} job(s) never got a runner: ${lost.map((job) => job.name).join(', ')}`,
  };
}

/**
 * The tag a release run was building, read from the names of its installer jobs, "Installers
 * (macos-latest, v1.2.3)" (see release.yml): a manual run does not give its inputs to the API.
 * null when the run built nothing.
 */
export function releaseTag(jobs) {
  for (const job of jobs) {
    const match = /^Installers \([^,()]+, (v\d+\.\d+\.\d+)\)$/.exec(job.name);
    if (match && job.conclusion !== 'skipped') return match[1];
  }
  return null;
}

/** Opens an issue asking to run a release by hand, unless one is already open. */
async function reportSpentRelease({ api, repo, tag, workflowRun, lost, dryRun }) {
  const title = `Release ${tag} needs to be run again`;
  // Those this workflow opened: a short list, whatever the number of issues of the repository.
  const open = await api(
    `repos/${repo}/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100`
  );
  const existing = open.find((issue) => issue.title === title);
  if (existing) return `issue #${existing.number} is already open for ${tag}`;
  if (dryRun) return `would open an issue for ${tag}`;
  const body = [
    `The release run got no runner and its ${MAX_ATTEMPTS} attempts are spent: ${workflowRun.html_url}`,
    '',
    `Jobs without a runner: ${lost.map((job) => job.name).join(', ')}.`,
    '',
    `Run it by hand (Actions > Release > Run workflow) with the tag \`${tag}\`, then close this issue.`,
  ].join('\n');
  const issue = await api(`repos/${repo}/issues`, { method: 'POST', body: { title, body } });
  return `opened issue #${issue.number} for ${tag}`;
}

/** GitHub REST API, with a token if there is one. `fetchImpl` is injectable for the tests. */
export function makeApi({ token, fetchImpl = fetch }) {
  return async function api(path, { method = 'GET', body } = {}) {
    const response = await fetchImpl(`https://api.github.com/${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'cenacle-retry-unacquired',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) {
      const error = new Error(`${method} ${path} answered ${response.status}`);
      error.status = response.status;
      throw error;
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  };
}

/** Is the run's commit still the newest of its branch? A deleted branch or a fork counts as no. */
async function isHeadCurrent(api, repo, workflowRun) {
  if (!workflowRun.head_branch || workflowRun.head_repository?.full_name !== repo) return false;
  const branch = workflowRun.head_branch.split('/').map(encodeURIComponent).join('/');
  try {
    const { commit } = await api(`repos/${repo}/branches/${branch}`);
    return commit.sha === workflowRun.head_sha;
  } catch (error) {
    if (error.status === 404) return false;
    throw error;
  }
}

/**
 * Looks at a finished run and runs its failed jobs again if that is the right thing to do.
 * Returns { retry, reason }. `attempt` defaults to the run's last attempt; when a newer attempt
 * exists than the one asked for, somebody already ran it again and nothing is done. A release is
 * only run again after a wait, and the run is looked at again once it is over.
 */
export async function retryUnacquired({
  api,
  repo,
  runId,
  attempt,
  dryRun = false,
  sleep = delay,
}) {
  const workflowRun = await api(`repos/${repo}/actions/runs/${runId}`);
  if (workflowRun.status !== 'completed')
    return { retry: false, reason: 'the run is not finished' };
  const asked = attempt ?? workflowRun.run_attempt;
  if (asked !== workflowRun.run_attempt) {
    return {
      retry: false,
      reason: `attempt ${asked} was already followed by attempt ${workflowRun.run_attempt}`,
    };
  }

  const { jobs } = await api(
    `repos/${repo}/actions/runs/${runId}/attempts/${asked}/jobs?per_page=100`
  );
  const annotations = new Map();
  for (const job of jobs.filter((job) => FAILED.has(job.conclusion))) {
    const found = await api(`repos/${repo}/check-runs/${job.id}/annotations?per_page=100`);
    annotations.set(
      job.id,
      found.map((annotation) => annotation.message ?? '')
    );
  }

  let decision = decide({ attempt: asked, jobs, annotations });
  // Only worth a call when the rest says yes. A release is tied to its tag, not to the newest
  // commit, so only the CI runs have to be the newest.
  if (
    decision.retry &&
    workflowRun.name === CI_WORKFLOW &&
    !(await isHeadCurrent(api, repo, workflowRun))
  ) {
    decision = decide({ attempt: asked, jobs, annotations, headIsCurrent: false });
  }

  // No attempt left for a release that still lacks runners: somebody has to know.
  if (workflowRun.name === RELEASE_WORKFLOW && asked >= MAX_ATTEMPTS) {
    const lost = jobs.filter(
      (job) => FAILED.has(job.conclusion) && isUnacquired(annotations.get(job.id) ?? [])
    );
    const tag = releaseTag(jobs);
    if (lost.length > 0 && tag) {
      const report = await reportSpentRelease({ api, repo, tag, workflowRun, lost, dryRun });
      return { retry: false, reason: `${decision.reason}; ${report}` };
    }
  }

  if (decision.retry && !dryRun) {
    const minutes =
      workflowRun.name === RELEASE_WORKFLOW ? (RELEASE_WAIT_MINUTES[asked - 1] ?? 0) : 0;
    if (minutes > 0) {
      console.log(`Waiting ${minutes} minutes before running run ${runId} again.`);
      await sleep(minutes * 60_000);
      // Somebody may have run it again by hand in the meantime.
      const now = await api(`repos/${repo}/actions/runs/${runId}`);
      if (now.status !== 'completed' || now.run_attempt !== asked) {
        return { retry: false, reason: 'it was run again during the wait' };
      }
    }
    await api(`repos/${repo}/actions/runs/${runId}/rerun-failed-jobs`, { method: 'POST' });
  }
  return decision;
}

/** Runs the script. Returns the decision. */
export async function run(argv, env = process.env, fetchImpl = fetch, sleep = delay) {
  const { values } = parseArgs({
    args: argv,
    options: {
      run: { type: 'string' },
      attempt: { type: 'string' },
      repo: { type: 'string', default: env.GITHUB_REPOSITORY },
      'dry-run': { type: 'boolean', default: false },
    },
  });
  if (!/^\d+$/.test(values.run ?? '')) throw new Error('Missing or invalid --run (a run id)');
  if (values.attempt !== undefined && !/^[1-9]\d*$/.test(values.attempt)) {
    throw new Error(`Invalid --attempt: ${values.attempt}`);
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(values.repo ?? '')) {
    throw new Error(`Missing or invalid --repo (owner/name): ${values.repo}`);
  }

  const api = makeApi({ token: env.GITHUB_TOKEN || env.GH_TOKEN, fetchImpl });
  const decision = await retryUnacquired({
    api,
    repo: values.repo,
    runId: values.run,
    attempt: values.attempt === undefined ? undefined : Number(values.attempt),
    dryRun: values['dry-run'],
    sleep,
  });

  const verb = decision.retry
    ? values['dry-run']
      ? 'Would run again'
      : 'Run again'
    : 'Left alone';
  const line = `${verb}: run ${values.run}, ${decision.reason}.`;
  console.log(line);
  if (env.GITHUB_STEP_SUMMARY) await appendFile(env.GITHUB_STEP_SUMMARY, `${line}\n`);
  return decision;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(`retry-unacquired: ${error.message}`);
    process.exit(1);
  });
}
