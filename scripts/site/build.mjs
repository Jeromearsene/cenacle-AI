// Builds the website: one static page per language, ready for GitHub Pages.
//
//   yarn site:build            writes the site to _site/
//   yarn site:dev              builds, then serves _site/ on http://localhost:8080
//
// site/index.html is the template, in English. The texts come from site/i18n.js, so the build
// writes two complete pages: / (English) and /fr/ (French). The text is in the HTML itself, with
// the right <title>, description, canonical and hreflang links, share image and structured
// data: search engines and link previews do not have to run any script. At runtime, main.js only
// adds what changes (OS detection, GitHub numbers, carousel, theme).
//
// No dependency: plain Node.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { messages } from '../../site/i18n.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = path.join(ROOT, 'site');

// GitHub Pages serves the repository under its name, so every URL starts with this.
const BASE_URL = 'https://jeromearsene.github.io/cenacle-AI/';
const RELEASES_URL = 'https://github.com/Jeromearsene/cenacle-AI/releases/latest';
const LANGS = ['en', 'fr'];
const LOCALES = { en: 'en_US', fr: 'fr_FR' };
const IMAGE = { width: 1200, height: 630 };
const THEME_COLORS = { light: '#f5f4ee', dark: '#1f1e1d' };

const args = process.argv.slice(2);
const OUT = path.resolve(ROOT, args.includes('--out') ? args[args.indexOf('--out') + 1] : '_site');

function pageUrl(lang) {
  return lang === 'en' ? BASE_URL : `${BASE_URL}${lang}/`;
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function message(lang, key) {
  const value = messages[lang][key];
  if (typeof value !== 'string') throw new Error(`Missing text "${key}" (${lang})`);
  return value;
}

// ---------------------------------------------------------------- the texts of the page

function setAttribute(tag, name, value) {
  const attribute = new RegExp(`(\\s${name}=)"[^"]*"`);
  if (attribute.test(tag)) return tag.replace(attribute, `$1"${escapeHtml(value)}"`);
  return tag.replace(/\s*\/?>$/, (end) => ` ${name}="${escapeHtml(value)}"${end}`);
}

function translate(html, lang) {
  let result = html;

  // <span data-i18n="key">English text</span>
  result = result.replace(
    /(<([a-z0-9]+)\b[^>]*?\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(<\/\2\s*>)/g,
    (_all, open, _name, key, _old, close) => `${open}${escapeHtml(message(lang, key))}${close}`
  );
  // Any element still holding markup would be flattened by main.js: refuse it here too.
  const nested = result.match(/<([a-z0-9]+)\b[^>]*?\sdata-i18n="[^"]+"[^>]*>[^<]*<(?!\/)/);
  if (nested) throw new Error(`A data-i18n element holds markup: ${nested[0].slice(0, 80)}`);

  // Attributes: data-i18n-alt -> alt, data-i18n-label -> aria-label.
  for (const [data, attribute] of [
    ['data-i18n-alt', 'alt'],
    ['data-i18n-label', 'aria-label'],
  ]) {
    const tags = new RegExp(`<[a-z][^>]*\\s${data}="([^"]+)"[^>]*>`, 'g');
    result = result.replace(tags, (tag, key) => setAttribute(tag, attribute, message(lang, key)));
  }

  // Links that differ by language.
  result = result.replace(/<a\b[^>]*\sdata-href-en="[^"]*"[^>]*>/g, (tag) => {
    const target = tag.match(new RegExp(`\\sdata-href-${lang}="([^"]*)"`))?.[1];
    if (!target) throw new Error(`No data-href-${lang} in ${tag.slice(0, 80)}`);
    return setAttribute(tag, 'href', target);
  });

  return result;
}

// ---------------------------------------------------------------- one page per language

// The French page lives in fr/: everything it loads is one folder up, and its captures are the
// French ones (fr- prefix).
function relocate(html, lang) {
  if (lang === 'en') return html;
  return html
    .replace(/assets\/(grid|quota|tour)/g, 'assets/fr-$1')
    .replace(/(["\s,])assets\//g, '$1../assets/')
    .replace('href="styles.css"', 'href="../styles.css"')
    .replace('src="main.js"', 'src="../main.js"');
}

function languageLinks(html, lang) {
  const targets = { en: lang === 'en' ? './' : '../', fr: lang === 'fr' ? './' : 'fr/' };
  return html.replace(/<a\b[^>]*\sdata-lang="(en|fr)"[^>]*>/g, (tag, code) => {
    let link = setAttribute(tag, 'href', targets[code]);
    if (code === lang) link = link.replace(/>$/, ' aria-current="true">');
    return link;
  });
}

function structuredData(lang) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Cénacle',
    description: message(lang, 'metaDesc'),
    url: pageUrl(lang),
    inLanguage: lang,
    image: `${BASE_URL}assets/og-${lang}.png`,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'macOS, Windows, Linux',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    downloadUrl: RELEASES_URL,
    license: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
    author: { '@type': 'Person', name: 'Jeromearsene', url: 'https://github.com/Jeromearsene' },
  };
  return JSON.stringify(data, null, 2).replaceAll('<', '\\u003c');
}

// A first visit of the English page, from a browser set to French: go to the French page.
// A choice made with the language links (kept by main.js) always wins.
const REDIRECT = `(() => {
        let saved = null;
        try {
          saved = localStorage.getItem('cenacle-lang');
        } catch {
          // Storage can be blocked: follow the browser language.
        }
        const first = String((navigator.languages || [navigator.language])[0] || '').toLowerCase();
        if (saved === 'fr' || (saved !== 'en' && first.startsWith('fr'))) {
          location.replace('fr/' + location.hash);
        }
      })();`;

function head(lang) {
  const other = LANGS.find((code) => code !== lang);
  const image = `${BASE_URL}assets/og-${lang}.png`;
  const title = escapeHtml(message(lang, 'titleTag'));
  const description = escapeHtml(message(lang, 'metaDesc'));
  const share = escapeHtml(message(lang, 'ogDesc'));
  const alt = escapeHtml(message(lang, 'ogAlt'));
  const lines = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${pageUrl(lang)}" />`,
    ...LANGS.map((code) => `<link rel="alternate" hreflang="${code}" href="${pageUrl(code)}" />`),
    `<link rel="alternate" hreflang="x-default" href="${BASE_URL}" />`,
    '<link rel="icon" type="image/png" sizes="64x64" href="assets/favicon-64.png" />',
    '<link rel="apple-touch-icon" href="assets/apple-touch-icon.png" />',
    ...Object.entries(THEME_COLORS).map(
      ([scheme, color]) =>
        `<meta name="theme-color" content="${color}" media="(prefers-color-scheme: ${scheme})" />`
    ),
    '<link rel="preconnect" href="https://api.github.com" crossorigin />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Cénacle" />',
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${share}" />`,
    `<meta property="og:url" content="${pageUrl(lang)}" />`,
    `<meta property="og:locale" content="${LOCALES[lang]}" />`,
    `<meta property="og:locale:alternate" content="${LOCALES[other]}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:type" content="image/png" />',
    `<meta property="og:image:width" content="${IMAGE.width}" />`,
    `<meta property="og:image:height" content="${IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${alt}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${share}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${alt}" />`,
    `<script type="application/ld+json">\n${structuredData(lang)}\n    </script>`,
  ];
  if (lang === 'en') lines.push(`<script>\n      ${REDIRECT}\n    </script>`);
  return lines.map((line, index) => (index === 0 ? line : `    ${line}`)).join('\n');
}

function buildPage(template, lang) {
  let html = translate(template, lang);
  html = html.replace('<html lang="en">', `<html lang="${lang}">`);
  html = html.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/, () => head(lang));
  html = languageLinks(html, lang);
  return relocate(html, lang);
}

// ---------------------------------------------------------------- checks

function check(pages) {
  const problems = [];
  const keys = (lang) => Object.keys(messages[lang]).sort();
  const missing = keys('en').filter((key) => !(key in messages.fr));
  const extra = keys('fr').filter((key) => !(key in messages.en));
  if (missing.length || extra.length) problems.push(`Texts differ: ${[...missing, ...extra]}`);

  for (const [lang, html] of Object.entries(pages)) {
    const dir = lang === 'en' ? OUT : path.join(OUT, lang);
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]));
    for (const [, anchor] of html.matchAll(/\shref="#([^"]+)"/g)) {
      if (!ids.has(anchor)) problems.push(`${lang}: #${anchor} points to nothing`);
    }
    const files = [
      ...html.matchAll(
        /(?:src|href|poster)="((?:\.\.\/)?(?:assets\/|styles\.css|main\.js)[^"]*)"/g
      ),
      ...[...html.matchAll(/srcset="([^"]+)"/g)].flatMap(([, set]) =>
        set.split(',').map((part) => [null, part.trim().split(/\s+/)[0]])
      ),
    ].map((match) => match[1]);
    for (const file of files) {
      if (!fs.existsSync(path.join(dir, file))) problems.push(`${lang}: ${file} does not exist`);
    }
    if (/data-i18n="/.test(html) === false) problems.push(`${lang}: no translated element`);
  }
  if (problems.length) throw new Error(`The site is not valid:\n- ${problems.join('\n- ')}`);
}

// ---------------------------------------------------------------- build

function copyFolder(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const source = path.join(from, entry.name);
    const target = path.join(to, entry.name);
    if (entry.isDirectory()) copyFolder(source, target);
    else fs.copyFileSync(source, target);
  }
}

function sitemap() {
  const alternates = LANGS.map(
    (code) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${pageUrl(code)}"/>`
  ).concat(`    <xhtml:link rel="alternate" hreflang="x-default" href="${BASE_URL}"/>`);
  const urls = LANGS.map(
    (code) => `  <url>\n    <loc>${pageUrl(code)}</loc>\n${alternates.join('\n')}\n  </url>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`;
}

function build() {
  fs.rmSync(OUT, { recursive: true, force: true });
  copyFolder(path.join(SITE, 'assets'), path.join(OUT, 'assets'));
  for (const file of ['styles.css', 'main.js', 'i18n.js']) {
    fs.copyFileSync(path.join(SITE, file), path.join(OUT, file));
  }
  const template = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
  const pages = {};
  for (const lang of LANGS) {
    pages[lang] = buildPage(template, lang);
    const dir = lang === 'en' ? OUT : path.join(OUT, lang);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), pages[lang]);
  }
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), sitemap());
  // GitHub Pages would otherwise run Jekyll on the folder.
  fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
  check(pages);
  console.log(`Website written to ${path.relative(ROOT, OUT) || '.'}: /, /fr/, sitemap.xml`);
}

// ---------------------------------------------------------------- local server

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.xml': 'application/xml',
};

function serve(port) {
  // Like GitHub Pages, the site is served under /cenacle-AI/.
  const prefix = '/cenacle-AI/';
  http
    .createServer((request, response) => {
      const url = new URL(request.url ?? '/', 'http://localhost');
      if (!url.pathname.startsWith(prefix)) {
        response.writeHead(302, { Location: prefix }).end();
        return;
      }
      let file = path.join(OUT, decodeURIComponent(url.pathname.slice(prefix.length)));
      if (!file.startsWith(OUT)) {
        response.writeHead(403).end();
        return;
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
        file = path.join(file, 'index.html');
      }
      if (!fs.existsSync(file)) {
        response.writeHead(404).end('Not found');
        return;
      }
      const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
      response.writeHead(200, { 'Content-Type': type }).end(fs.readFileSync(file));
    })
    .listen(port, () => console.log(`http://localhost:${port}${prefix}`));
}

build();
if (args.includes('--serve')) {
  const index = args.indexOf('--port');
  serve(index === -1 ? 8080 : Number(args[index + 1]));
}
