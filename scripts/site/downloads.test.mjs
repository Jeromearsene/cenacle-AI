import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countInstallers } from './downloads.mjs';

const asset = (name, download_count) => ({ name, download_count });

test('counts the installers of every release, and nothing else', () => {
  const releases = [
    {
      assets: [
        asset('Cenacle-2.0.0-mac-arm64.dmg', 3),
        asset('Cenacle-2.0.0-mac-arm64.dmg.blockmap', 10),
        asset('Cenacle-2.0.0-mac-arm64.zip', 10),
        asset('Cenacle-2.0.0-win-x64.exe', 2),
        asset('latest.yml', 100),
      ],
    },
    {
      assets: [
        asset('Cenacle-1.0.0-linux-amd64.deb', 1),
        asset('Cenacle-1.0.0-linux-x86_64.AppImage', 4),
      ],
    },
  ];
  assert.deepEqual(countInstallers(releases), { total: 10, macos: 3, windows: 2, linux: 5 });
});
