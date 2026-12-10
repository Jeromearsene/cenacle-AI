// Takes the screenshots of the README, the docs and the website, from the built app.
//
//   yarn screenshots                      every screenshot, in English and French, at 2×
//   yarn screenshots --lang fr            one language (fr or en)
//   yarn screenshots --only grid,quota    some scenes only (grid, grid-dark, grid-drag, quota)
//   yarn screenshots --scale 1            another pixel density (2 by default: sharp on any screen)
//   yarn screenshots --out some/folder    another destination (docs/images by default)
//   yarn screenshots --site               also copy the images to site/assets
//
// The app runs against a fake local "service" that shows demo conversations (no account, no
// network, no personal data), with its own temporary data folder. Nothing of the real settings of
// the machine is read or changed.
//
// How the window is captured: the service pages are views laid over the interface window, which a
// screenshot of the interface page alone does not contain. So each visible view is captured on its
// own, then laid over the interface page at its position, and the whole page is captured once.
// The native window frame (macOS traffic lights) is not part of the image.

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from '@playwright/test';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const WINDOW = { width: 1280, height: 800 };

// ------------------------------------------------------------------ options

function parseArgs(argv) {
  const options = {
    langs: ['en', 'fr'],
    only: null,
    scale: 2,
    out: path.join(ROOT, 'docs/images'),
    site: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`${arg} needs a value`);
      return v;
    };
    if (arg === '--lang') options.langs = value().split(',');
    else if (arg === '--only') options.only = value().split(',');
    else if (arg === '--scale') options.scale = Number(value());
    else if (arg === '--out') options.out = path.resolve(value());
    else if (arg === '--site') options.site = true;
    else throw new Error(`Unknown option ${arg}`);
  }
  for (const lang of options.langs) {
    if (!(lang in TEXTS)) throw new Error(`Unknown language ${lang} (en or fr)`);
  }
  if (!(options.scale >= 1 && options.scale <= 4)) throw new Error('--scale takes 1 to 4');
  return options;
}

// ------------------------------------------------------------------ demo content

/** Interface labels (src/shared/i18n.ts) and the demo conversations, per language. */
const TEXTS = {
  en: {
    prefix: '',
    add: '+ Add account',
    grid: 'Grid',
    theme: 'Theme',
    dark: 'Dark',
    move: 'Drag to rearrange',
    names: ['Personal', 'Work', 'Research'],
    banner: (time) => `You are out of free messages until ${time}.`,
    placeholder: 'Write a message…',
    scenes: [
      {
        brand: 'claude',
        messages: [
          { role: 'user', text: 'Can you plan a weekend in Lisbon for two, without a car?' },
          {
            role: 'assistant',
            text: 'Happily. Here is a relaxed plan:\n- Saturday: Alfama on foot, tram 28, sunset at Miradouro da Senhora do Monte\n- Sunday: train to Belém, then a long lunch by the river\nWant me to add restaurants?',
          },
        ],
      },
      {
        brand: 'chatgpt',
        messages: [
          { role: 'user', text: 'Summarize these meeting notes in three points.' },
          {
            role: 'assistant',
            text: 'Here is the summary:\n- The launch moves to the 14th, pending the design review\n- Support gets a shared inbox next week\n- Two open questions remain on pricing',
          },
        ],
      },
      {
        brand: 'gemini',
        messages: [
          { role: 'user', text: 'Explain how a heat pump works, in simple terms.' },
          {
            role: 'assistant',
            text: 'A heat pump moves heat instead of making it. A fluid absorbs warmth outside, a compressor raises its temperature, and it gives that heat to your home. A fridge does the same, in reverse.',
          },
        ],
      },
    ],
  },
  fr: {
    prefix: 'fr-',
    add: '+ Ajouter un compte',
    grid: 'Grille',
    theme: 'Thème',
    dark: 'Sombre',
    move: 'Glisser pour réorganiser',
    names: ['Perso', 'Travail', 'Recherche'],
    banner: (time) => `Vous n’avez plus de messages gratuits jusqu’à ${time}.`,
    placeholder: 'Écrivez un message…',
    scenes: [
      {
        brand: 'claude',
        messages: [
          {
            role: 'user',
            text: 'Peux-tu organiser un week-end à Lisbonne pour deux, sans voiture ?',
          },
          {
            role: 'assistant',
            text: 'Avec plaisir. Voici un programme tranquille :\n- Samedi : l’Alfama à pied, le tram 28, coucher de soleil au Miradouro da Senhora do Monte\n- Dimanche : train pour Belém, puis un long déjeuner au bord du fleuve\nJe peux ajouter des restaurants ?',
          },
        ],
      },
      {
        brand: 'chatgpt',
        messages: [
          { role: 'user', text: 'Résume ces notes de réunion en trois points.' },
          {
            role: 'assistant',
            text: 'Voici le résumé :\n- Le lancement passe au 14, sous réserve de la revue de design\n- Le support aura une boîte partagée la semaine prochaine\n- Deux questions restent ouvertes sur les tarifs',
          },
        ],
      },
      {
        brand: 'gemini',
        messages: [
          { role: 'user', text: 'Explique simplement comment fonctionne une pompe à chaleur.' },
          {
            role: 'assistant',
            text: 'Une pompe à chaleur déplace la chaleur au lieu d’en produire. Un fluide capte la chaleur dehors, un compresseur la porte à plus haute température, puis la cède à votre logement. Un réfrigérateur fait l’inverse.',
          },
        ],
      },
    ],
  },
};

/** The fake service: one conversation page, filled by `window.__scene(scene)`. */
const PAGE = `<!doctype html><meta charset="utf-8"><title>demo</title>
<style>
  :root { color-scheme: light; --accent: #888; --bg: #ffffff; --fg: #1f1e1d; --muted: #6b6a66;
    --bubble: #f0eee6; --line: #dcd9cf; --warn-bg: #fbeee9; --warn-fg: #8a3d1f; }
  /* Set by the script (window.__dark): the dark theme of the page does not depend on the system. */
  :root.dark { color-scheme: dark; --bg: #262624; --fg: #f1efe8; --muted: #a8a69d;
    --bubble: #35332f; --line: #46443f; --warn-bg: #3a2a24; --warn-fg: #f0b9a3; }
  * { box-sizing: border-box; }
  html, body { height: 100%; margin: 0; }
  body { display: flex; flex-direction: column; background: var(--bg); color: var(--fg);
    font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
  #thread { flex: 1; overflow: hidden; padding: 22px 18px 8px; display: flex; flex-direction: column; gap: 16px; }
  .msg.user { align-self: flex-end; max-width: 88%; background: var(--bubble); padding: 9px 13px; border-radius: 14px; }
  .msg.assistant p { margin: 0 0 8px; } .msg.assistant ul { margin: 0 0 8px; padding-left: 18px; }
  .msg.assistant li { margin-bottom: 4px; }
  .msg.assistant::before { content: ""; display: block; width: 8px; height: 8px; margin-bottom: 8px;
    border-radius: 50%; background: var(--accent); }
  [data-testid="message-warning"] { margin: 0 14px 8px; padding: 9px 12px; border-radius: 10px;
    background: var(--warn-bg); color: var(--warn-fg); font-size: 13px; }
  #composer { margin: 0 14px 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 14px;
    color: var(--muted); display: flex; justify-content: space-between; align-items: center; }
  #composer i { width: 22px; height: 22px; border-radius: 50%; background: var(--accent); display: block; }
</style>
<main id="thread"></main>
<div id="composer"><span id="ph"></span><i></i></div>
<script>
window.__dark = (on) => document.documentElement.classList.toggle('dark', on);
const COLORS = { claude: '#d97757', chatgpt: '#10a37f', gemini: '#4285f4' };
window.__scene = (scene) => {
  document.documentElement.style.setProperty('--accent', COLORS[scene.brand] || '#888');
  document.getElementById('ph').textContent = scene.placeholder;
  const thread = document.getElementById('thread');
  thread.textContent = '';
  for (const m of scene.messages) {
    const el = document.createElement('div');
    el.className = 'msg ' + m.role;
    let list = null;
    for (const line of m.text.split('\\n')) {
      if (line.startsWith('- ')) {
        if (!list) { list = document.createElement('ul'); el.append(list); }
        const li = document.createElement('li'); li.textContent = line.slice(2); list.append(li);
      } else {
        list = null;
        if (m.role === 'user') { el.append(line); continue; }
        const p = document.createElement('p'); p.textContent = line; el.append(p);
      }
    }
    thread.append(el);
  }
};
</script>`;

function startService() {
  const server = http.createServer((_req, res) => {
    // The app also fetches the start page to look for an icon, and the services get POSTs: any
    // answer will do.
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(PAGE);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        url: `http://127.0.0.1:${server.address().port}/`,
        close: () => new Promise((done) => server.close(() => done())),
      });
    });
  });
}

// ------------------------------------------------------------------ the app

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitUntil(check, message, timeout = 20_000) {
  const start = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - start > timeout) throw new Error(`Timeout: ${message}`);
    await sleep(100);
  }
}

async function launch({ serviceUrl, lang, scale }) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-screenshots-'));
  // On Linux, Chromium's sandbox is refused as root (containers).
  const asRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  const noSandbox = process.platform === 'linux' && asRoot;
  const app = await electron.launch({
    args: [
      `--force-device-scale-factor=${scale}`,
      ROOT,
      `--user-data-dir=${userDataDir}`,
      ...(noSandbox ? ['--no-sandbox'] : []),
    ],
    env: {
      ...process.env,
      MULTI_TEST_URL: serviceUrl,
      CENACLE_LANG: lang,
      CENACLE_ANIMATIONS: '0',
      CENACLE_DISABLE_UPDATES: '1',
    },
  });
  const isSidebar = (page) => page.url().includes('renderer/index.html');
  await waitUntil(() => app.windows().some(isSidebar), 'interface window');
  const sidebar = app.windows().find(isSidebar);
  await sidebar.waitForSelector('.account');
  await app.evaluate(({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setContentSize(size.width, size.height);
    win.center();
    win.show();
    win.focus();
  }, WINDOW);
  await waitUntil(
    async () => (await sidebar.evaluate(() => window.innerWidth)) === WINDOW.width,
    'window size'
  );
  return {
    app,
    sidebar,
    async close() {
      await app.close().catch(() => {});
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

/** The service pages laid over the window, as `{ index, x, y, width, height }`, left to right. */
async function visibleViews(app) {
  const views = await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    return win.contentView.children
      .map((view, index) => ({ view, index }))
      .filter(({ view }) => view.webContents && view.getVisible())
      .map(({ view, index }) => ({ index, ...view.getBounds() }));
  });
  return views.sort((a, b) => a.y - b.y || a.x - b.x);
}

/** Runs JavaScript in the service page of the view at `index` of the window. */
function runInView(app, index, code) {
  return app.evaluate(
    ({ BrowserWindow }, { index, code }) =>
      BrowserWindow.getAllWindows()[0].contentView.children[index].webContents.executeJavaScript(
        code
      ),
    { index, code }
  );
}

/** Waits for `count` visible service pages, loaded, then fills each with its demo conversation. */
async function fillViews(app, texts, count) {
  const views = await waitUntil(async () => {
    const list = await visibleViews(app);
    if (list.length < count) return null;
    for (const v of list) {
      const ready = await runInView(app, v.index, `typeof window.__scene === 'function'`).catch(
        () => false
      );
      if (!ready) return null;
    }
    return list;
  }, `${count} service page(s) loaded`);
  views.forEach((view, i) => {
    const scene = texts.scenes[i];
    if (scene) view.scene = { ...scene, placeholder: texts.placeholder };
  });
  for (const view of views) {
    if (view.scene) {
      await runInView(app, view.index, `window.__scene(${JSON.stringify(view.scene)})`);
    }
  }
  return views;
}

/** Adds an account of a service and names it. */
async function addAccount(sidebar, texts, provider, name) {
  await sidebar.getByRole('button', { name: texts.add }).click();
  await sidebar.getByRole('menuitem', { name: provider }).click();
  await sidebar.locator('input.rename').fill(name);
  await sidebar.locator('input.rename').press('Enter');
}

async function renameFirst(sidebar, name) {
  await sidebar.locator('.account .name').first().dblclick();
  await sidebar.locator('input.rename').fill(name);
  await sidebar.locator('input.rename').press('Enter');
}

/** Widens the sidebar (drags its handle) until the name of the app is no longer cut short. */
async function widenSidebar(sidebar) {
  const missing = () =>
    sidebar.locator('.brand').evaluate((el) => Math.max(0, el.scrollWidth - el.clientWidth));
  const extra = await missing();
  if (extra === 0) return;
  const box = await sidebar.locator('.sidebar-handle').boundingBox();
  if (!box) throw new Error('sidebar handle not visible');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await sidebar.mouse.move(x, y);
  await sidebar.mouse.down();
  await sidebar.mouse.move(x + extra + 8, y, { steps: 10 });
  await sidebar.mouse.up();
  await waitUntil(async () => (await missing()) === 0, 'the app name fits in the sidebar');
}

/** Three accounts (Claude, ChatGPT, Gemini), named and with their demo conversation. */
async function setUpAccounts(session, texts) {
  const { sidebar } = session;
  await renameFirst(sidebar, texts.names[0]);
  await addAccount(sidebar, texts, 'ChatGPT', texts.names[1]);
  await addAccount(sidebar, texts, 'Gemini', texts.names[2]);
  await sidebar.locator('.account').nth(2).waitFor();
  await widenSidebar(sidebar);
}

async function setGrid(session, texts) {
  const { sidebar, app } = session;
  await sidebar.getByRole('radio', { name: texts.grid }).click();
  await sidebar.locator('.cell-head').nth(2).waitFor();
  await fillViews(app, texts, 3);
  // The account added last is the active one: put the first one (on the left) back instead.
  await sidebar.locator('.account').first().click();
  await sleep(300);
}

async function setDarkTheme(session, texts) {
  const { sidebar, app } = session;
  const count = (await visibleViews(app)).length;
  await sidebar.locator('#settings > button').click();
  const dialog = sidebar.locator('[role="dialog"]');
  await dialog
    .getByRole('radiogroup', { name: texts.theme })
    .getByRole('radio', { name: texts.dark })
    .click();
  await sidebar.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await waitUntil(
    () => app.evaluate(({ nativeTheme }) => nativeTheme.shouldUseDarkColors),
    'dark theme'
  );
  // The service pages follow the system theme only on some platforms: dress the demo page itself.
  // The service pages stay hidden while the Settings dialog is open: wait for them to come back.
  const views = await waitUntil(async () => {
    const list = await visibleViews(app);
    return list.length >= count ? list : null;
  }, 'the service pages are back');
  for (const view of views) await runInView(app, view.index, 'window.__dark(true)');
  await sleep(500);
}

// ------------------------------------------------------------------ capture

/** Takes the focus off whatever has it (a clicked account shows its buttons while focused). */
const blurSidebar = (sidebar) => sidebar.evaluate(() => document.activeElement?.blur());

/** The whole window, service pages included, as a PNG file. */
async function captureWindow(session, file) {
  const { app, sidebar } = session;
  await blurSidebar(sidebar);
  // Nothing under the mouse: no hover highlight on the picture.
  if (!session.keepMouse) await sidebar.mouse.move(2, WINDOW.height - 2);
  await sleep(300);
  const views = await app.evaluate(async ({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    const shots = [];
    for (const view of win.contentView.children) {
      if (!view.webContents || !view.getVisible()) continue;
      const image = await view.webContents.capturePage();
      shots.push({ bounds: view.getBounds(), url: image.toDataURL() });
    }
    return shots;
  });
  await sidebar.evaluate(async (shots) => {
    const loaded = shots.map(({ bounds, url }) => {
      const img = document.createElement('img');
      img.dataset.screenshotOverlay = '';
      img.style.cssText = `position:fixed;left:${bounds.x}px;top:${bounds.y}px;width:${bounds.width}px;height:${bounds.height}px;z-index:2147483647;pointer-events:none`;
      img.src = url;
      document.body.append(img);
      return img.decode();
    });
    await Promise.all(loaded);
  }, views);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sidebar.screenshot({ path: file, animations: 'disabled' });
  await sidebar.evaluate(() => {
    for (const img of document.querySelectorAll('[data-screenshot-overlay]')) img.remove();
  });
}

// ------------------------------------------------------------------ scenes

/** `time` as shown by a banner: HH:MM, 2 h 24 from now. */
function resetTime() {
  const d = new Date(Date.now() + (2 * 60 + 24) * 60_000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

const SCENES = {
  /** Three accounts side by side. */
  async grid(session, texts, file) {
    await setUpAccounts(session, texts);
    await setGrid(session, texts);
    await captureWindow(session, file);
  },

  /** The same, in the dark theme. */
  async 'grid-dark'(session, texts, file) {
    await setUpAccounts(session, texts);
    await setGrid(session, texts);
    await setDarkTheme(session, texts);
    await captureWindow(session, file);
  },

  /** An account being dragged over another one (the service pages hide meanwhile). */
  async 'grid-drag'(session, texts, file) {
    const { sidebar } = session;
    await setUpAccounts(session, texts);
    await setGrid(session, texts);
    const heads = sidebar.locator('.cell-head');
    const box = async (locator) => {
      const b = await locator.boundingBox();
      if (!b) throw new Error('element not visible');
      return b;
    };
    const grip = await box(heads.nth(0).getByRole('button', { name: texts.move }));
    const target = await box(heads.nth(2));
    await sidebar.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await sidebar.mouse.down();
    await sidebar.mouse.move(target.x + target.width / 2, target.y + 220, { steps: 14 });
    await sleep(500);
    session.keepMouse = true;
    await captureWindow(session, file);
    await sidebar.mouse.up();
  },

  /** A Claude account at its limit: pill, return time and hourglass bar. */
  async quota(session, texts, file) {
    const { app, sidebar } = session;
    await setUpAccounts(session, texts);
    await sidebar.locator('.account').first().click();
    // The pill hides while the mouse is over its account or the row has the focus (the row shows
    // its buttons instead).
    await sidebar.mouse.move(2, WINDOW.height - 2);
    await blurSidebar(sidebar);
    const [view] = await fillViews(app, texts, 1);
    const banner = texts.banner(resetTime());
    await runInView(
      app,
      view.index,
      `(() => { const el = document.createElement('div');
        el.setAttribute('data-testid', 'message-warning');
        el.textContent = ${JSON.stringify(banner)};
        document.body.append(el); })()`
    );
    await sidebar.locator('.account .quota-pill').first().waitFor();
    await sidebar.locator('.account .quota-at').first().waitFor();
    await captureWindow(session, file);
  },
};

// ------------------------------------------------------------------ main

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const scenes = options.only ?? Object.keys(SCENES);
  for (const name of scenes) {
    if (!(name in SCENES))
      throw new Error(`Unknown scene ${name} (${Object.keys(SCENES).join(', ')})`);
  }
  if (!fs.existsSync(path.join(ROOT, 'out/main/index.js'))) {
    throw new Error(
      'The app is not built: run `yarn screenshots` (it builds first) or `yarn build`.'
    );
  }
  const service = await startService();
  const written = [];
  try {
    for (const lang of options.langs) {
      const texts = TEXTS[lang];
      for (const name of scenes) {
        const file = path.join(options.out, `${texts.prefix}${name}.png`);
        process.stdout.write(`${path.relative(ROOT, file)} … `);
        const session = await launch({ serviceUrl: service.url, lang, scale: options.scale });
        try {
          await SCENES[name](session, texts, file);
        } finally {
          await session.close();
        }
        const { width, height } = pngSize(file);
        console.log(`${width}×${height}`);
        written.push(file);
      }
    }
  } finally {
    await service.close();
  }
  if (options.site) {
    const dir = path.join(ROOT, 'site/assets');
    for (const file of written) fs.copyFileSync(file, path.join(dir, path.basename(file)));
    console.log(`Copied ${written.length} image(s) to ${path.relative(ROOT, dir)}`);
  }
}

function pngSize(file) {
  const head = fs.readFileSync(file).subarray(16, 24);
  return { width: head.readUInt32BE(0), height: head.readUInt32BE(4) };
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
