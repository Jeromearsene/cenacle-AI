// Makes a release the "latest" one, once all its installers are attached.
//
// The Release workflow turns a new release into a pre-release right after it is created, so that
// the website, the app's updater and the Homebrew cask stay on the previous, complete release.
// This script gives it "latest" back, but only if it is still a pre-release and its version is
// higher than the latest one: a manual run on an old tag, or a release whose builds were retried
// until after a newer one came out, never takes "latest" back.
//
//   node scripts/ci/promote-release.mjs --tag v1.3.0 [--repo owner/name]
//
// GITHUB_TOKEN (or GH_TOKEN) is needed, with the `contents: write` permission.

import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

/** `v1.2.3` -> [1, 2, 3], null for anything else (`v2.0.0-beta.1` included). */
export function parseTag(tag) {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag ?? '');
  return match ? match.slice(1).map(Number) : null;
}

const isHigher = (a, b) => {
  const i = a.findIndex((part, index) => part !== b[index]);
  return i !== -1 && a[i] > b[i];
};

/**
 * Decides whether to make a release the latest one.
 * - release: the release, as the GitHub API gives it;
 * - latestTag: the tag of the latest release, null if there is none yet.
 * Returns { promote, reason }.
 */
export function decidePromotion({ release, latestTag }) {
  const no = (reason) => ({ promote: false, reason });
  const tag = release.tag_name;
  if (!release.prerelease) return no(`${tag} is not a pre-release`);
  const version = parseTag(tag);
  if (!version) return no(`${tag} is not a final version: it stays a pre-release`);
  if (latestTag !== null) {
    const latest = parseTag(latestTag);
    if (!latest) throw new Error(`Cannot compare with the latest release: ${latestTag}`);
    if (!isHigher(version, latest)) return no(`${tag} is not newer than ${latestTag}`);
  }
  return { promote: true, reason: `${tag} is complete and newer than ${latestTag ?? 'nothing'}` };
}

/** Runs the script. `fetchImpl` is injectable for the tests. Returns the decision. */
export async function run(argv, env = process.env, fetchImpl = fetch) {
  const { values } = parseArgs({
    args: argv,
    options: {
      tag: { type: 'string' },
      repo: { type: 'string', default: env.GITHUB_REPOSITORY },
    },
  });
  if (!/^v[\w.+-]+$/.test(values.tag ?? '')) throw new Error('Missing or invalid --tag');
  if (!/^[\w.-]+\/[\w.-]+$/.test(values.repo ?? '')) {
    throw new Error(`Missing or invalid --repo (owner/name): ${values.repo}`);
  }

  const token = env.GITHUB_TOKEN || env.GH_TOKEN;
  async function api(path, { method = 'GET', body, allow404 = false } = {}) {
    const response = await fetchImpl(`https://api.github.com/repos/${values.repo}/${path}`, {
      method,
      headers: {
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28',
        'user-agent': 'cenacle-promote-release',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (allow404 && response.status === 404) return null;
    if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}`);
    return response.json();
  }

  const release = await api(`releases/tags/${values.tag}`);
  const latest = await api('releases/latest', { allow404: true });
  const decision = decidePromotion({ release, latestTag: latest?.tag_name ?? null });
  if (decision.promote) {
    await api(`releases/${release.id}`, {
      method: 'PATCH',
      body: { prerelease: false, make_latest: 'true' },
    });
  }
  console.log(`${decision.promote ? 'Promoted' : 'Left alone'}: ${decision.reason}.`);
  return decision;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch((error) => {
    console.error(`promote-release: ${error.message}`);
    process.exit(1);
  });
}
