// What `yarn screenshots` and `yarn animations` share: the fake local "service" and its demo
// conversations, and the helpers that launch the built app and set it up.
//
// The app runs against that service (no account, no network, no personal data), with its own
// temporary data folder. Nothing of the real settings of the machine is read or changed.

import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron as electron } from '@playwright/test';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const WINDOW = { width: 1280, height: 800 };

// ------------------------------------------------------------------ demo content

/** Interface labels (src/shared/i18n.ts) and the demo conversations, per language. */
export const TEXTS = {
  en: {
    prefix: '',
    add: '+ Add account',
    grid: 'Grid',
    theme: 'Theme',
    dark: 'Dark',
    move: 'Drag to rearrange',
    names: ['Personal', 'Work', 'Research'],
    searchQuery: 'plan',
    banner: (time) => `You are out of free messages until ${time}.`,
    placeholder: 'Write a message…',
    scenes: [
      {
        brand: 'claude',
        search: [
          { title: 'Weekend in Lisbon: the plan', date: 'Last month' },
          { title: 'Plan B if the train is cancelled', date: 'Past year' },
        ],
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
        search: [
          {
            title: 'Launch plan for the 14th',
            snippet: '…moved to the 14th, pending the design review and a final plan for support…',
            date: 'Dec 3',
          },
          {
            title: 'Meeting notes',
            snippet: '…agreed on a plan for the shared inbox, with an owner still to name…',
            date: 'Nov 21',
          },
        ],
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
        search: [
          {
            title: 'Heat pump installation plan',
            snippet: '“Which plan fits a house with underfloor heating?”',
            date: '3d',
          },
          {
            title: 'The garden in spring',
            snippet: '“Draw up a planting plan for the south border.”',
            date: '2w',
          },
        ],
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
    searchQuery: 'plan',
    banner: (time) => `Vous n’avez plus de messages gratuits jusqu’à ${time}.`,
    placeholder: 'Écrivez un message…',
    scenes: [
      {
        brand: 'claude',
        search: [
          { title: 'Week-end à Lisbonne : le plan', date: 'Mois dernier' },
          { title: 'Plan B si le train est annulé', date: 'Année écoulée' },
        ],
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
        search: [
          {
            title: 'Plan de lancement du 14',
            snippet:
              '…décalé au 14, sous réserve de la revue de design et d’un dernier plan pour le support…',
            date: '3 déc.',
          },
          {
            title: 'Notes de réunion',
            snippet: '…d’accord sur un plan pour la boîte partagée, avec un responsable à nommer…',
            date: '21 nov.',
          },
        ],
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
        search: [
          {
            title: 'Plan d’installation de la pompe à chaleur',
            snippet: '« Quel plan convient à une maison avec plancher chauffant ? »',
            date: '3 j',
          },
          {
            title: 'Le jardin au printemps',
            snippet: '« Établis un plan de plantation pour la bordure sud. »',
            date: '2 sem.',
          },
        ],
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

// What each service shows when its own search is opened (⌘K / Ctrl+K) and a word typed: the
// markup the extractors of the app read (src/main/search-*.ts), in the same shape as the real ones.
let scene = null;
let dialog = null;
const el = (tag, attrs = {}, ...kids) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...kids);
  return node;
};
const row = {
  claude: (h, i) => el('div', { role: 'presentation' },
    el('button', { role: 'option', id: 'command-palette-item-00000000-0000-4000-8000-00000000000' + (i + 1), 'data-item-type': 'conversation' },
      el('div', {}, el('span', { 'aria-hidden': 'true' }), el('span', {}, el('span', {}, h.title)), el('span', {}, ' Conversation')),
      el('span', {}, h.date))),
  chatgpt: (h, i) => el('li', { role: 'presentation' },
    el('a', { role: 'option', href: '/c/00000000-0000-4000-8000-00000000000' + (i + 1) },
      el('span', { 'data-testid': 'global-search-result-preview-trigger' }),
      el('span', {}, el('span', {}, h.title), el('span', {}, h.snippet || '')),
      el('span', {}, el('span', {}, h.date)))),
  gemini: (h, i) => el('li', {},
    el('a', { href: '/app/000000000000000' + (i + 1) },
      el('span', {}, el('span', { 'aria-hidden': 'true' }, 'chat_bubble')),
      el('div', {}, el('span', {}, h.title), el('span', {}, h.snippet || '')),
      el('span', {}, el('span', {}, h.date)))),
};
const list = {
  claude: (rows) => el('div', { id: 'command-palette-results', role: 'listbox' }, el('div', { role: 'group' }, ...rows)),
  chatgpt: (rows) => el('div', { role: 'listbox' }, el('ul', { role: 'presentation' }, ...rows)),
  gemini: (rows) => el('ul', { 'aria-labelledby': 'results-title' }, ...rows),
};
const showResults = () => {
  const query = dialog.querySelector('input').value.trim().toLowerCase();
  const hits = !query ? [] : (scene?.search || []).filter((h) =>
    (h.title + ' ' + (h.snippet || '')).toLowerCase().includes(query));
  const brand = scene?.brand || 'claude';
  dialog.querySelector('.results').replaceChildren(list[brand](hits.map(row[brand])));
};
const openSearch = () => {
  if (dialog) return;
  const input = el('input', { type: 'search', 'aria-label': 'Search', autocomplete: 'off' });
  input.addEventListener('input', showResults);
  dialog = el('div', { role: 'dialog', style: 'position:fixed;inset:0;background:var(--bg);z-index:9' },
    input, el('h2', { id: 'results-title' }, 'Results'), el('div', { class: 'results' }));
  document.body.append(dialog);
  input.focus();
};
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); }
  else if (e.key === 'Escape' && dialog) { dialog.remove(); dialog = null; }
});

window.__dark = (on) => document.documentElement.classList.toggle('dark', on);
const COLORS = { claude: '#d97757', chatgpt: '#10a37f', gemini: '#4285f4' };
window.__scene = (next) => {
  scene = next;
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

export function startService() {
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

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function waitUntil(check, message, timeout = 20_000) {
  const start = Date.now();
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() - start > timeout) throw new Error(`Timeout: ${message}`);
    await sleep(100);
  }
}

export async function launch({ serviceUrl, lang, scale }) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cenacle-screenshots-'));
  // On Linux, Chromium's sandbox is refused as root (containers) and on GitHub runners (Ubuntu
  // 24.04 restricts user namespaces).
  const asRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  const noSandbox = process.platform === 'linux' && (asRoot || Boolean(process.env.CI));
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

/** Stops the clock of the app, so that the quota shows the same times at every run. */
export async function freezeClock({ app, sidebar }) {
  const at = new Date(2026, 0, 15, 11, 24).getTime();
  const freeze = (at) => {
    const Real = Date;
    globalThis.Date = class extends Real {
      constructor(...args) {
        super(...(args.length ? args : [at]));
      }
      static now() {
        return at;
      }
    };
  };
  await app.evaluate((_electron, { source, at }) => new Function(`return ${source}`)()(at), {
    source: freeze.toString(),
    at,
  });
  await sidebar.evaluate(freeze, at);
}

/** The service pages laid over the window, as `{ index, x, y, width, height }`, left to right. */
export async function visibleViews(app) {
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
export function runInView(app, index, code) {
  return app.evaluate(
    ({ BrowserWindow }, { index, code }) =>
      BrowserWindow.getAllWindows()[0].contentView.children[index].webContents.executeJavaScript(
        code
      ),
    { index, code }
  );
}

/** Waits for `count` visible service pages, loaded, then fills each with its demo conversation. */
export async function fillViews(app, texts, count) {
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
export async function addAccount(sidebar, texts, provider, name) {
  await sidebar.getByRole('button', { name: texts.add }).click();
  await sidebar.getByRole('menuitem', { name: provider }).click();
  await sidebar.locator('input.rename').fill(name);
  await sidebar.locator('input.rename').press('Enter');
}

export async function renameFirst(sidebar, name) {
  await sidebar.locator('.account .name').first().dblclick();
  await sidebar.locator('input.rename').fill(name);
  await sidebar.locator('input.rename').press('Enter');
}

/** Widens the sidebar (drags its handle) until the name of the app is no longer cut short. */
export async function widenSidebar(sidebar) {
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
export async function setUpAccounts(session, texts) {
  const { sidebar } = session;
  await renameFirst(sidebar, texts.names[0]);
  await addAccount(sidebar, texts, 'ChatGPT', texts.names[1]);
  await addAccount(sidebar, texts, 'Gemini', texts.names[2]);
  await sidebar.locator('.account').nth(2).waitFor();
  await widenSidebar(sidebar);
}

export async function setGrid(session, texts) {
  const { sidebar, app } = session;
  await sidebar.getByRole('radio', { name: texts.grid }).click();
  await sidebar.locator('.cell-head').nth(2).waitFor();
  await fillViews(app, texts, 3);
  // The account added last is the active one: put the first one (on the left) back instead.
  await sidebar.locator('.account').first().click();
  await sleep(300);
}

export async function setDarkTheme(session, texts) {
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
