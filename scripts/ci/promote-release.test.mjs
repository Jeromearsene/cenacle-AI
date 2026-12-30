import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decidePromotion, parseTag, run } from './promote-release.mjs';

const REPO = 'Jeromearsene/cenacle-ai';
const pre = (tag_name) => ({ id: 1, tag_name, prerelease: true });

test('parseTag: only final versions', () => {
  assert.deepEqual(parseTag('v1.10.0'), [1, 10, 0]);
  assert.equal(parseTag('v2.0.0-beta.1'), null);
  assert.equal(parseTag('1.2.3'), null);
});

test('decidePromotion: a pre-release newer than the latest one is promoted', () => {
  assert.equal(decidePromotion({ release: pre('v1.3.0'), latestTag: 'v1.2.1' }).promote, true);
  // Numbers, not text: 1.10.0 comes after 1.9.0.
  assert.equal(decidePromotion({ release: pre('v1.10.0'), latestTag: 'v1.9.0' }).promote, true);
  assert.equal(decidePromotion({ release: pre('v1.0.0'), latestTag: null }).promote, true);
});

test('decidePromotion: an older release never takes "latest" back', () => {
  assert.equal(decidePromotion({ release: pre('v1.2.0'), latestTag: 'v1.3.0' }).promote, false);
  assert.equal(decidePromotion({ release: pre('v1.9.0'), latestTag: 'v1.10.0' }).promote, false);
  assert.equal(decidePromotion({ release: pre('v1.3.0'), latestTag: 'v1.3.0' }).promote, false);
});

test('decidePromotion: a full release, or a beta, is left as it is', () => {
  const full = { tag_name: 'v1.4.0', prerelease: false };
  assert.equal(decidePromotion({ release: full, latestTag: 'v1.3.0' }).promote, false);
  assert.equal(decidePromotion({ release: pre('v2.0.0-beta.1'), latestTag: null }).promote, false);
});

test('decidePromotion: a latest tag that cannot be compared is an error', () => {
  assert.throws(() => decidePromotion({ release: pre('v1.3.0'), latestTag: 'nightly' }), /compare/);
});

/** A fake GitHub API: `latest` is the latest release, or undefined when there is none. */
function fakeFetch({ release, latest }) {
  const calls = [];
  const fetchImpl = async (url, { method, body }) => {
    calls.push({ url, method, body: body && JSON.parse(body) });
    const answer = url.endsWith('/releases/latest') ? latest : release;
    return { ok: !!answer, status: answer ? 200 : 404, json: async () => answer };
  };
  return { fetchImpl, calls };
}

const env = { GITHUB_REPOSITORY: REPO, GITHUB_TOKEN: 'secret' };

test('run: promotes through the API, saying "latest" explicitly', async () => {
  const { fetchImpl, calls } = fakeFetch({ release: pre('v1.3.0'), latest: pre('v1.2.1') });
  await run(['--tag', 'v1.3.0'], env, fetchImpl);
  assert.deepEqual(calls.at(-1), {
    url: `https://api.github.com/repos/${REPO}/releases/1`,
    method: 'PATCH',
    body: { prerelease: false, make_latest: 'true' },
  });
});

test('run: a first release has no latest one before it', async () => {
  const { fetchImpl } = fakeFetch({ release: pre('v1.0.0') });
  assert.equal((await run(['--tag', 'v1.0.0'], env, fetchImpl)).promote, true);
});

test('run: a manual run on an old release changes nothing', async () => {
  const old = { id: 2, tag_name: 'v1.1.0', prerelease: false };
  const { fetchImpl, calls } = fakeFetch({ release: old, latest: { tag_name: 'v1.3.0' } });
  await run(['--tag', 'v1.1.0'], env, fetchImpl);
  assert.equal(
    calls.some((call) => call.method !== 'GET'),
    false
  );
});

test('run: checks its arguments, and fails on an unknown release', async () => {
  await assert.rejects(run([], env), /--tag/);
  await assert.rejects(run(['--tag', 'v1/../x'], env), /--tag/);
  await assert.rejects(run(['--tag', 'v1.0.0'], {}), /--repo/);
  await assert.rejects(run(['--tag', 'v9.9.9'], env, fakeFetch({}).fetchImpl), /404/);
});
