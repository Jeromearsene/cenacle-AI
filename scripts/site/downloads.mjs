// Writes the download counts shown by the README badges, as shields.io "endpoint" files.
// Only installers count: the release files also include the update manifests (latest*.yml, read
// at every update check), blockmaps and the macOS zips, which would more than double the total.
//
// Usage: node scripts/site/downloads.mjs [out folder, default _site/badges]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO = process.env.GITHUB_REPOSITORY || 'Jeromearsene/cenacle-AI';

const SYSTEMS = { macos: /\.dmg$/, windows: /\.exe$/, linux: /\.(AppImage|deb)$/ };

export function countInstallers(releases) {
  const counts = { total: 0, macos: 0, windows: 0, linux: 0 };
  for (const asset of releases.flatMap((release) => release.assets)) {
    const system = Object.keys(SYSTEMS).find((name) => SYSTEMS[name].test(asset.name));
    if (!system) continue;
    counts[system] += asset.download_count;
    counts.total += asset.download_count;
  }
  return counts;
}

async function fetchReleases() {
  const headers = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const releases = [];
  for (let page = 1; ; page++) {
    const url = `https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`;
    const response = await fetch(url, { headers });
    // Failing keeps the site already online, instead of publishing wrong numbers.
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${url}`);
    const batch = await response.json();
    releases.push(...batch);
    if (batch.length < 100) return releases;
  }
}

async function main(out) {
  const counts = countInstallers(await fetchReleases());
  await mkdir(out, { recursive: true });
  for (const [name, count] of Object.entries(counts)) {
    const badge = { schemaVersion: 1, label: 'downloads', message: `${count}`, color: 'blue' };
    await writeFile(join(out, `downloads-${name}.json`), `${JSON.stringify(badge)}\n`);
  }
  console.log(counts);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2] ?? '_site/badges');
}
