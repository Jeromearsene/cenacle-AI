import { messages } from './i18n.js';

const REPO = 'Jeromearsene/cenacle-AI';
const RELEASES_URL = `https://github.com/${REPO}/releases/latest`;
const LANG_KEY = 'cenacle-lang';
const THEME_KEY = 'cenacle-theme';
const RELEASE_CACHE_KEY = 'cenacle-release';
const STARS_CACHE_KEY = 'cenacle-stars';
const CACHE_MS = 10 * 60 * 1000;
const SLIDE_MS = 7000;
const COPIED_MS = 2000;

// Installer names look like Cenacle-0.7.0-mac-arm64.dmg (see artifactName in electron-builder.yml).
const ASSET_PATTERNS = {
  macArm: /-mac-arm64\.dmg$/,
  macIntel: /-mac-x64\.dmg$/,
  win: /-win-x64\.exe$/,
  appImage: /\.AppImage$/,
  deb: /\.deb$/,
};

const OS_NAMES = { mac: 'macOS', win: 'Windows', linux: 'Linux' };
const OS_HERO = {
  mac: { meta: 'metaMac', other: 'otherMac', asset: 'macArm' },
  win: { meta: 'metaWin', other: 'otherWin', asset: 'win' },
  linux: { meta: 'metaLinux', other: 'otherLinux', asset: 'appImage' },
};

// One slide per tab of the carousel. `shot` is an image name (see shotSource).
const SLIDES = [
  // `video`: shown instead of the picture, unless motion is reduced; `ms` is its length.
  { shot: 'grid-drag', alt: 'shot1a', video: 'grid-loop', ms: 11500 },
  { shot: 'quota', alt: 'shot2a', lens: true },
  { shot: 'grid', alt: 'shot3a' },
];

const root = document.documentElement;
const state = {
  lang: 'en',
  themeMode: 'auto',
  os: detectOs(),
  release: null,
  stars: null,
  slide: 0,
  tabOs: 'mac',
};

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

function readStored(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked: the choice then only lasts until the page is closed.
  }
}

// The page is served once per language (see scripts/site/build.mjs): its lang attribute says which.
function detectLang() {
  return root.lang === 'fr' ? 'fr' : 'en';
}

function detectOs() {
  const platform = (navigator.userAgentData?.platform || navigator.platform || '').toLowerCase();
  const ua = navigator.userAgent.toLowerCase();
  if (/android|iphone|ipad|ipod/.test(ua)) return 'mobile';
  // iPadOS announces itself as a Mac, with a touch screen.
  if (platform.includes('mac') && navigator.maxTouchPoints > 1) return 'mobile';
  if (platform.includes('win') || ua.includes('windows')) return 'win';
  if (platform.includes('mac') || ua.includes('macintosh')) return 'mac';
  if (platform.includes('linux') || ua.includes('x11') || ua.includes('cros')) return 'linux';
  return 'unknown';
}

function text(key) {
  return messages[state.lang][key] ?? messages.en[key] ?? key;
}

function isDark() {
  return root.dataset.theme === 'dark';
}

function formatNumber(n) {
  return new Intl.NumberFormat(state.lang).format(n);
}

// ---------------------------------------------------------------- texts and images

function applyTexts() {
  root.lang = state.lang;
  for (const el of $$('[data-i18n]')) el.textContent = text(el.dataset.i18n);
  for (const el of $$('[data-i18n-alt]')) el.setAttribute('alt', text(el.dataset.i18nAlt));
  for (const el of $$('[data-i18n-label]')) {
    el.setAttribute('aria-label', text(el.dataset.i18nLabel));
  }
  for (const el of $$('[data-href-en]')) {
    el.setAttribute('href', state.lang === 'fr' ? el.dataset.hrefFr : el.dataset.hrefEn);
  }
}

// Images are WebP, in two widths (name.webp is 2560 px wide, name-1280.webp half of it).
const SHOT_SIZES = '(min-width: 1000px) 900px, 100vw';

function imageUrl(file) {
  return new URL(`assets/${file}`, import.meta.url).href;
}

function shotName(name, dark = isDark()) {
  const prefix = state.lang === 'fr' ? 'fr-' : '';
  return `${prefix}${name === 'grid' && dark ? 'grid-dark' : name}`;
}

function shotSource(name) {
  return imageUrl(`${shotName(name)}.webp`);
}

function shotSrcset(name) {
  return `${imageUrl(`${shotName(name)}-1280.webp`)} 1280w, ${shotSource(name)} 2560w`;
}

function applyShots() {
  // The hero picture follows the system theme by itself (the dark source), so the right image is
  // the only one downloaded. A theme picked with the buttons overrides it.
  const hero = $('[data-shot-dark]');
  if (hero) {
    hero.media =
      state.themeMode === 'auto' ? '(prefers-color-scheme: dark)' : isDark() ? 'all' : 'not all';
  }
  applySlide();
}

// ---------------------------------------------------------------- header

function applyTools() {
  $('#lang-switch').setAttribute('aria-label', text('langLabel'));
  $('#theme-switch').setAttribute('aria-label', text('themeLabel'));
  const labels = { auto: 'themeAuto', light: 'themeLight', dark: 'themeDark' };
  for (const button of $$('[data-theme-mode]')) {
    const mode = button.dataset.themeMode;
    button.setAttribute('aria-pressed', String(mode === state.themeMode));
    button.setAttribute('aria-label', text(labels[mode]));
    button.setAttribute('title', text(labels[mode]));
  }
}

function applyStars() {
  const count = state.stars;
  for (const link of $$('[data-stars-link]')) {
    const label = link.querySelector('[data-stars-text]');
    if (Number.isInteger(count) && count >= 0) {
      const template = text(count === 1 ? 'starsOne' : 'starsCount');
      label.textContent = template.replace('{n}', formatNumber(count));
      link.setAttribute('aria-label', text('githubStars').replace('{n}', formatNumber(count)));
    } else {
      label.textContent = 'GitHub';
      link.setAttribute('aria-label', text('githubPlain'));
    }
  }
}

// ---------------------------------------------------------------- downloads

function findAsset(key) {
  const assets = state.release?.assets;
  if (!Array.isArray(assets)) return null;
  return assets.find((asset) => ASSET_PATTERNS[key].test(asset.name)) ?? null;
}

function assetUrl(key) {
  const url = findAsset(key)?.browser_download_url;
  // Only ever link to GitHub: anything else falls back to the releases page.
  return typeof url === 'string' && url.startsWith('https://github.com/') ? url : RELEASES_URL;
}

function assetSize(key) {
  const bytes = findAsset(key)?.size;
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return `${Math.round(bytes / 1048576)} ${state.lang === 'fr' ? 'Mo' : 'MB'}`;
}

function releaseTag() {
  const tag = state.release?.tag_name;
  return typeof tag === 'string' && /^v?[\w.-]{1,20}$/.test(tag) ? tag : null;
}

function applyHero() {
  const hero = OS_HERO[state.os];
  const button = $('#hero-download');
  const version = $('#hero-version');
  const tag = releaseTag();

  if (state.os === 'mobile') {
    // A desktop app: offer to send the link to a computer instead of a download.
    $('#hero-label').textContent = text('dlMobile');
    $('#hero-meta').textContent = text('metaMobile');
    $('#hero-other').textContent = text('otherGeneric');
    button.setAttribute('href', location.href.split('#')[0]);
    version.hidden = true;
    return;
  }
  if (hero) {
    $('#hero-label').textContent = text('dlFor').replace('{os}', OS_NAMES[state.os]);
    $('#hero-meta').textContent = text(hero.meta);
    $('#hero-other').textContent = text(hero.other);
    button.setAttribute('href', assetUrl(hero.asset));
  } else {
    $('#hero-label').textContent = text('dlGeneric');
    $('#hero-meta').textContent = text('metaGeneric');
    $('#hero-other').textContent = text('otherGeneric');
    button.setAttribute('href', RELEASES_URL);
  }
  const size = hero ? assetSize(hero.asset) : '';
  const parts = [tag, size].filter(Boolean);
  version.textContent = parts.length ? ` · ${parts.join(' · ')}` : '';
  version.hidden = parts.length === 0;
}

function applyDownloads() {
  applyHero();

  for (const link of $$('[data-asset]')) link.setAttribute('href', assetUrl(link.dataset.asset));
  for (const el of $$('[data-size]')) el.textContent = assetSize(el.dataset.size);

  const tag = releaseTag();
  const version = $('#dl-version');
  version.textContent = tag ? ` ${text('dlVersion').replace('{version}', tag)}` : '';
  version.hidden = !tag;

  for (const tab of $$('.os-tabs [data-os]')) {
    tab.querySelector('.detected').hidden = tab.dataset.os !== state.os;
  }
}

function selectOs(os, { focus = false } = {}) {
  state.tabOs = os;
  for (const tab of $$('.os-tabs [data-os]')) {
    const selected = tab.dataset.os === os;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
    $(`#ospanel-${tab.dataset.os}`).hidden = !selected;
  }
}

function initOsTabs() {
  const tabs = $$('.os-tabs [data-os]');
  const detected = OS_NAMES[state.os] ? state.os : 'mac';
  selectOs(detected);
  for (const tab of tabs) {
    tab.addEventListener('click', () => selectOs(tab.dataset.os));
    tab.addEventListener('keydown', (event) => {
      const index = tabs.indexOf(tab);
      let next = null;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      if (next === null) return;
      event.preventDefault();
      selectOs(tabs[next].dataset.os, { focus: true });
    });
  }
}

async function flash(element) {
  element.hidden = false;
  await new Promise((resolve) => setTimeout(resolve, COPIED_MS));
  element.hidden = true;
}

async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

function initCopy() {
  $('#brew-copy').addEventListener('click', async () => {
    const code = $('#brew-code');
    if (await copyText(code.textContent ?? '')) {
      flash($('#brew-copied'));
      return;
    }
    // No clipboard access: select the commands so that Ctrl+C / ⌘C works.
    const range = document.createRange();
    range.selectNodeContents(code);
    const selection = getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
  });

  // On a phone, the download button sends the link to a computer.
  $('#hero-download').addEventListener('click', async (event) => {
    if (state.os !== 'mobile') return;
    event.preventDefault();
    const url = location.href.split('#')[0];
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Cénacle', url });
        return;
      }
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
    if (await copyText(url)) flash($('#hero-copied'));
  });
}

// ---------------------------------------------------------------- carousel

const carousel = $('#carousel');
const tabEls = $$('#carousel [role="tab"]');
const carouselState = { user: false, hover: false, focus: false, visible: true, modal: false };

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** The video of the current slide, or null when it shows a picture. */
function slideVideo() {
  return reducedMotion.matches ? null : (SLIDES[state.slide].video ?? null);
}

function videoFile(name, end) {
  const prefix = state.lang === 'fr' ? 'fr-' : '';
  return imageUrl(`${prefix}${name}${isDark() ? '-dark' : ''}${end}`);
}

/** Loads the video of the slide in this element, or hides it. Restarts it only if it changes. */
function applyVideo(video, name) {
  video.hidden = !name;
  if (!name) {
    video.pause();
    return;
  }
  const source = videoFile(name, '.mp4');
  if (video.getAttribute('src') === source) return;
  video.setAttribute('poster', videoFile(name, '-poster.webp'));
  video.setAttribute('src', source);
}

/** The video plays while it can be seen; hovering it must not stop what is being watched. */
function applyPlayback() {
  const video = $('#carousel-video');
  const still = video.hidden || carouselState.user || carouselState.modal || !carouselState.visible;
  if (still || document.hidden) video.pause();
  else video.play().catch(() => {});
}

function applySlide() {
  const slide = SLIDES[state.slide];
  const img = $('#carousel-img');
  const video = slideVideo();
  img.hidden = Boolean(video);
  applyVideo($('#carousel-video'), video);
  carousel.style.setProperty('--slide-ms', `${(video && slide.ms) || SLIDE_MS}ms`);
  img.setAttribute('src', shotSource(slide.shot));
  img.setAttribute('srcset', shotSrcset(slide.shot));
  img.setAttribute('sizes', SHOT_SIZES);
  img.setAttribute('alt', text(slide.alt));
  $('#shots-panel').setAttribute('aria-labelledby', `tab-${state.slide}`);

  const lens = $('#carousel-lens');
  lens.hidden = !slide.lens;
  lens.style.setProperty('--lens', `url("${shotSource('quota')}")`);

  tabEls.forEach((tab, index) => {
    const selected = index === state.slide;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  applyPlayback();
}

function restartBar() {
  const bar = tabEls[state.slide].querySelector('.tab-bar span');
  bar.style.animation = 'none';
  void bar.offsetWidth;
  bar.style.animation = '';
}

function selectSlide(index, { focus = false } = {}) {
  state.slide = index;
  $('#carousel-video').removeAttribute('src');
  applySlide();
  restartBar();
  if (focus) tabEls[index].focus();
}

function applyPaused() {
  const paused =
    carouselState.user ||
    carouselState.hover ||
    carouselState.focus ||
    carouselState.modal ||
    !carouselState.visible ||
    document.hidden;
  carousel.toggleAttribute('data-paused', paused);
  carousel.toggleAttribute('data-user-paused', carouselState.user);
  const toggle = $('#carousel-toggle');
  toggle.setAttribute('aria-label', text(carouselState.user ? 'playAria' : 'pauseAria'));
  $('#carousel-toggle-label').textContent = text(carouselState.user ? 'play' : 'pause');
  applyPlayback();
}

function initCarousel() {
  reducedMotion.addEventListener('change', applySlide);

  tabEls.forEach((tab, index) => {
    tab.addEventListener('click', () => selectSlide(index));
    tab.addEventListener('keydown', (event) => {
      let next = null;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
        next = (index + 1) % tabEls.length;
      } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
        next = (index + tabEls.length - 1) % tabEls.length;
      } else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabEls.length - 1;
      if (next === null) return;
      event.preventDefault();
      selectSlide(next, { focus: true });
    });
  });

  // The bar of the selected tab fills in SLIDE_MS: when it is full, the next slide comes.
  carousel.addEventListener('animationend', (event) => {
    if (event.target instanceof Element && event.target.matches('.tab-bar span')) {
      selectSlide((state.slide + 1) % SLIDES.length);
    }
  });

  carousel.addEventListener('pointerenter', () => {
    carouselState.hover = true;
    applyPaused();
  });
  carousel.addEventListener('pointerleave', () => {
    carouselState.hover = false;
    applyPaused();
  });
  // Only keyboard focus pauses: a button focused by a click (or given back the focus when the
  // lightbox closes) must not freeze the slideshow.
  carousel.addEventListener('focusin', (event) => {
    carouselState.focus = event.target instanceof Element && event.target.matches(':focus-visible');
    applyPaused();
  });
  carousel.addEventListener('focusout', () => {
    carouselState.focus = false;
    applyPaused();
  });
  $('#carousel-toggle').addEventListener('click', () => {
    carouselState.user = !carouselState.user;
    applyPaused();
  });
  document.addEventListener('visibilitychange', applyPaused);

  // No slideshow while the carousel is out of sight.
  if ('IntersectionObserver' in window) {
    // Nothing is downloaded before the carousel is known to be in sight.
    carouselState.visible = false;
    new IntersectionObserver(
      (entries) => {
        carouselState.visible = entries.some((entry) => entry.isIntersecting);
        applyPaused();
      },
      { threshold: 0.3 }
    ).observe(carousel);
  }

  const dialog = $('#lightbox');
  $('#enlarge').addEventListener('click', () => {
    const img = $('#carousel-img');
    const big = $('#lightbox-img');
    const video = slideVideo();
    const bigVideo = $('#lightbox-video');
    big.hidden = Boolean(video);
    applyVideo(bigVideo, video);
    bigVideo.setAttribute('aria-label', $('#carousel-video').getAttribute('aria-label') ?? '');
    if (video) bigVideo.play().catch(() => {});
    big.setAttribute('src', img.getAttribute('src') ?? '');
    big.setAttribute('alt', img.getAttribute('alt') ?? '');
    carouselState.modal = true;
    applyPaused();
    dialog.showModal();
  });
  $('#lightbox-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    $('#lightbox-video').pause();
    carouselState.modal = false;
    applyPaused();
    $('#enlarge').focus();
  });
}

// ---------------------------------------------------------------- data from GitHub

async function fetchCached(cacheKey, url) {
  try {
    const cached = JSON.parse(sessionStorage.getItem(cacheKey) ?? 'null');
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  } catch {
    // No cache: ask GitHub.
  }
  try {
    const response = await fetch(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!response.ok) return null;
    const value = await response.json();
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), value }));
    } catch {
      // The cache only saves a request.
    }
    return value;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- start

function render() {
  applyTexts();
  applyTools();
  applyStars();
  applyDownloads();
  applyShots();
  applyPaused();
}

function applyTheme() {
  const dark =
    state.themeMode === 'dark' ||
    (state.themeMode === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'dark' : 'light';
  applyTools();
  applyShots();
}

function setThemeMode(mode) {
  state.themeMode = mode;
  writeStored(THEME_KEY, mode);
  applyTheme();
}

function init() {
  state.lang = detectLang();
  const savedTheme = readStored(THEME_KEY);
  state.themeMode = savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : 'auto';

  // A language link opens the page of that language; the choice is kept for the next visit.
  for (const link of $$('[data-lang]')) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      writeStored(LANG_KEY, link.dataset.lang ?? 'en');
      const target = new URL(link.href);
      target.hash = location.hash;
      location.assign(target);
    });
  }
  for (const button of $$('[data-theme-mode]')) {
    button.addEventListener('click', () => setThemeMode(button.dataset.themeMode ?? 'auto'));
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (state.themeMode === 'auto') applyTheme();
  });

  initOsTabs();
  initCopy();
  initCarousel();
  applyTheme();
  render();

  fetchCached(RELEASE_CACHE_KEY, `https://api.github.com/repos/${REPO}/releases/latest`).then(
    (release) => {
      if (!release) return;
      state.release = release;
      applyDownloads();
    }
  );
  fetchCached(STARS_CACHE_KEY, `https://api.github.com/repos/${REPO}`).then((repo) => {
    const count = repo?.stargazers_count;
    if (!Number.isInteger(count)) return;
    state.stars = count;
    applyStars();
  });
}

init();
