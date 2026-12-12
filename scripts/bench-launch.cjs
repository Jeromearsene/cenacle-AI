// Temporary: measures what starting the app costs with different Chromium switches.
// Switch sets are run in turn, so that slow moments of the machine hit all of them alike.
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const http = require('node:http');
const ROOT = path.resolve(__dirname, '..');
const { _electron: electron } = require('@playwright/test');

const BG = ['--disable-background-networking', '--disable-component-update'];
const THROTTLE = [
  '--disable-renderer-backgrounding',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
];
const CONFIGS = {
  baseline: [],
  'no-background-net': BG,
  'no-gpu': ['--disable-gpu'],
  'no-throttling': THROTTLE,
  'no-win-occlusion': ['--disable-features=CalculateNativeWinOcclusion'],
  all: [...BG, '--disable-gpu', ...THROTTLE, '--disable-features=CalculateNativeWinOcclusion'],
};
const N = Number(process.argv[2] || 10);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function once(extra, url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-'));
  const t0 = performance.now();
  const noSandbox = process.platform === 'linux';
  const app = await electron.launch({
    args: [ROOT, `--user-data-dir=${dir}`, ...(noSandbox ? ['--no-sandbox'] : []), ...extra],
    env: {
      ...process.env,
      MULTI_TEST_URL: url,
      CENACLE_LANG: 'en',
      CENACLE_ANIMATIONS: '0',
      CENACLE_ICONS_DIR: path.join(dir, 'no-icons'),
    },
  });
  const tLaunched = performance.now();
  const isSidebar = (p) => p.url().includes('renderer/index.html') && !p.url().endsWith('#switcher');
  let page;
  while (!(page = app.windows().find(isSidebar))) await sleep(25);
  await page.waitForSelector('.account');
  await page.evaluate(() => new Promise((d) => requestAnimationFrame(() => setTimeout(d, 0))));
  const tReady = performance.now();
  // A service page is loaded from the fake service: what waitForServices waits for.
  const loaded = () =>
    app.evaluate(
      ({ webContents }, origin) =>
        webContents.getAllWebContents().some((w) => w.getURL().startsWith(origin)),
      url
    );
  while (!(await loaded())) await sleep(25);
  const tService = performance.now();
  await app.close().catch(() => {});
  const tClosed = performance.now();
  fs.rmSync(dir, { recursive: true, force: true });
  return { ready: tReady - t0, service: tService - t0, close: tClosed - tService };
}

(async () => {
  const server = http.createServer((_q, r) => {
    r.setHeader('content-type', 'text/html');
    r.end('<!doctype html><title>x</title>');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/`;
  await once([], url); // warm-up, not counted
  const res = Object.fromEntries(Object.keys(CONFIGS).map((k) => [k, []]));
  for (let i = 0; i < N; i++)
    for (const [name, extra] of Object.entries(CONFIGS)) res[name].push(await once(extra, url));
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const lines = [`${process.platform}, n=${N} per set, ms (median [min..max])`];
  for (const [name, r] of Object.entries(res)) {
    const f = (k) => {
      const v = r.map((x) => x[k]);
      return `${med(v).toFixed(0)} [${Math.min(...v).toFixed(0)}..${Math.max(...v).toFixed(0)}]`;
    };
    lines.push(`${name.padEnd(18)} ready ${f('ready')} | service ${f('service')} | close ${f('close')}`);
  }
  console.log(lines.join('\n'));
  server.close();
})();
