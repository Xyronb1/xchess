// Uygulama girişi: menü, dil seçici ve hash tabanlı sayfa yönlendirmesi.
import { h, closeAllModals, openModal, IS_APP } from './util.js';
import { ICONS } from './icons.js';
import { applyTheme, getSettings, getProfile, markActivity } from './store.js';
import { userAvatarEl } from './avatar.js';
import { t, L, LANGS, getLang, setLang } from './i18n.js';
import { initDevConsole } from './devconsole.js';
import { startUpdates } from './updater.js';
import { splash, levelUp } from './scenes.js';
import { levelOf, setLevelUpScene } from './missions.js';

const NAV = [
  { route: '', key: 'nav.home', icon: 'home' },
  { route: 'play', key: 'nav.play', icon: 'play' },
  { route: 'puzzles', key: 'nav.puzzles', icon: 'puzzle' },
  { route: 'rush', key: 'nav.rush', icon: 'rush' },
  { route: 'mates', key: 'nav.mates', icon: 'mates' },
  { route: 'lessons', key: 'nav.lessons', icon: 'learn' },
  { route: 'analysis', key: 'nav.analysis', icon: 'analysis' },
  { route: 'mistakes', key: 'nav.mistakes', icon: 'mistakes' },
  { route: 'vision', key: 'nav.vision', icon: 'vision' },
  { route: 'stats', key: 'nav.stats', icon: 'stats' },
  { route: 'settings', key: 'nav.settings', icon: 'settings' },
];

// Sayfa modülleri ihtiyaç anında yüklenir
const PAGES = {
  '': () => import('./pages/home.js'),
  play: () => import('./pages/play.js'),
  local: () => import('./pages/play.js'),
  lan: () => import('./pages/lan.js'),
  game: () => import('./pages/game.js'),
  review: () => import('./pages/review.js'),
  analysis: () => import('./pages/analysis.js'),
  puzzles: () => import('./pages/puzzles.js'),
  puzzle: () => import('./pages/puzzles.js'),
  rush: () => import('./pages/rush.js'),
  mates: () => import('./pages/mates.js'),
  lessons: () => import('./pages/lessons.js'),
  lesson: () => import('./pages/lessons.js'),
  mistakes: () => import('./pages/mistakes.js'),
  vision: () => import('./pages/vision.js'),
  stats: () => import('./pages/stats.js'),
  settings: () => import('./pages/settings.js'),
};

const ACTIVE_FOR = { local: 'play', lan: 'play', game: 'play', review: 'stats', puzzle: 'puzzles', lesson: 'lessons' };

let cleanup = null;
let navToken = 0;

// Uygulamada alt menü: 4 ana bölüm + "Daha fazla" (10 öğeyi yana kaydırmak gerekmesin)
const APP_PRIMARY = ['', 'play', 'puzzles', 'lessons'];
const MORE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/></svg>';

function openMoreSheet(active) {
  const p = getProfile();
  const name = getSettings().username;
  let close = null;
  const go = () => close?.();
  const body = h('div', {},
    h('div', { class: 'more-me' }, userAvatarEl(name, 36), h('div', {}, h('div', {}, name), h('div', { class: 'muted' }, `${t('common.elo')} ${p.rating} · ${t('nav.puzzles')} ${p.puzzleRating}`), levelLine(p.xp))),
    h('div', { class: 'more-sheet' }, NAV.filter((item) => !APP_PRIMARY.includes(item.route)).map((item) => {
      const a = h('a', { href: `#/${item.route}`, class: item.route === active ? 'active' : '', html: ICONS[item.icon], onclick: go });
      a.append(h('span', {}, t(item.key)));
      return a;
    })),
    h('div', { class: 'lang-switch more-lang', role: 'group', 'aria-label': t('settings.language') }, LANGS.map((l) => h('button', {
      class: l.id === getLang() ? 'active' : '', title: l.label,
      onclick: () => { if (l.id !== getLang()) { setLang(l.id); go(); route(); } },
    }, l.short))));
  close = openModal({ title: t('nav.more'), body });
}

function renderAppNav(nav, active) {
  for (const item of NAV.filter((n) => APP_PRIMARY.includes(n.route))) {
    const a = h('a', { href: `#/${item.route}`, class: item.route === active ? 'active' : '', html: ICONS[item.icon] });
    a.append(h('span', {}, t(item.key)));
    nav.append(a);
  }
  const inMore = !APP_PRIMARY.includes(active);
  const more = h('button', { type: 'button', class: `more ${inMore ? 'active' : ''}`, html: MORE_ICON, onclick: () => openMoreSheet(active) });
  more.append(h('span', {}, t('nav.more')));
  nav.append(more);
}

/** Seviye satırı: unvan, seviye ve sıradaki seviyeye kalan çubuk. */
export function levelLine(xp) {
  const { level, into, need, rank } = levelOf(xp);
  return h('div', { class: 'level-line', title: `${into}/${need} XP` },
    h('span', { class: 'lv-piece' }, rank.piece), h('span', {}, `${t('quest.level', { n: level })} · ${L(rank.name)}`), h('i', {}, h('u', { style: { transform: `scaleX(${(into / need).toFixed(3)})` } })));
}

function renderNav(route) {
  const nav = document.getElementById('nav');
  const active = ACTIVE_FOR[route] ?? route;
  nav.innerHTML = '';
  if (IS_APP) {
    renderAppNav(nav, active);
    return;
  }
  for (const item of NAV) {
    const a = h('a', { href: `#/${item.route}`, class: item.route === active ? 'active' : '', html: ICONS[item.icon] });
    a.append(h('span', {}, t(item.key)));
    nav.append(a);
  }
  const foot = document.getElementById('sidebar-foot');
  const p = getProfile();
  const name = getSettings().username;
  foot.innerHTML = '';
  foot.append(
    h('div', { class: 'me' }, userAvatarEl(name, 26), name),
    levelLine(p.xp),
    h('div', {}, `${t('common.elo')} ${p.rating} · ${t('nav.puzzles')} ${p.puzzleRating}`),
    p.streak.count ? h('div', {}, `🔥 ${t('home.streakDays', { n: p.streak.count })}`) : null,
    h('div', { class: 'lang-switch', role: 'group', 'aria-label': t('settings.language') }, LANGS.map((l) => h('button', {
      class: l.id === getLang() ? 'active' : '', title: l.label,
      onclick: () => { if (l.id !== getLang()) { setLang(l.id); route(); } },
    }, l.short))));
}

export function refreshNav() {
  renderNav(parseHash().route);
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { route: parts[0] || '', args: parts.slice(1), query: new URLSearchParams(query) };
}

/**
 * Sayfa türünü sınıf olarak işaretler (style.css: .main.board-page / .play-page, .board-stack.no-bars).
 * CSS :has() yerine kullanılır; :has her DOM değişiminde tüm sayfayı yeniden denetlettiği için telefonda yavaştı.
 */
function markLayout(main) {
  main.classList.toggle('board-page', !!main.querySelector('.game-layout'));
  main.classList.toggle('play-page', !!main.querySelector('.play-layout'));
  for (const s of main.querySelectorAll('.board-stack')) s.classList.toggle('no-bars', !s.querySelector('.player-bar'));
}

/** Sayfayı yeniden çizer (dil değişince de çağrılır). */
export async function route() {
  const token = ++navToken;
  const { route: r, args, query } = parseHash();
  const main = document.getElementById('main');
  if (typeof cleanup === 'function') {
    try { cleanup(); } catch (err) { console.error(err); }
  }
  cleanup = null;
  closeAllModals();
  document.documentElement.lang = getLang();
  renderNav(r);
  const loader = PAGES[r];
  if (!loader) { location.hash = '#/'; return; }
  main.innerHTML = '<div class="page" style="display:grid;place-items:center;min-height:50vh"><div class="spinner"></div></div>';
  markLayout(main);
  try {
    const mod = await loader();
    if (token !== navToken) return;
    main.innerHTML = '';
    window.scrollTo({ top: 0 });
    const fn = (await mod.render(main, { route: r, args, query })) || null;
    if (token !== navToken) { if (typeof fn === 'function') fn(); return; }
    cleanup = fn;
    markLayout(main);
  } catch (err) {
    console.error(err);
    if (token !== navToken) return;
    main.innerHTML = '';
    main.append(h('div', { class: 'page card' }, h('h2', {}, t('err.generic')), h('p', { class: 'muted' }, String(err.message || err)),
      h('a', { class: 'btn primary', href: '#/' }, t('common.backHome'))));
  }
}

// Uygulamada hafif görünüm ve tek ekran yerleşimi (style.css: html.app)
if (IS_APP) document.documentElement.classList.add('app');
applyTheme();
markActivity();
window.addEventListener('hashchange', route);
route();
setLevelUpScene((info) => { levelUp(info); refreshNav(); });
splash().catch(() => document.getElementById('splash')?.remove());
startUpdates().catch((err) => console.error('Güncelleme ekranı açılamadı:', err));
// Gizli test konsolu: logoya 7 kez bas
initDevConsole({
  trigger: document.querySelector('.brand'),
  onProfileChange: () => {
    refreshNav();
    // Puanın göründüğü sayfalar yeniden çizilir (oyun sayfası bozulmasın diye dokunulmaz)
    if (['', 'play', 'stats', 'puzzles'].includes(parseHash().route)) route();
  },
});
