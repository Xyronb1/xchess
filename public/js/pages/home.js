// Ana sayfa: hızlı başlangıç, günlük bulmaca, özellik kutuları ve özet istatistikler.
import { h, storage, todayKey } from '../util.js';
import { ICONS } from '../icons.js';
import { createBoard } from '../components.js';
import { getProfile, getSettings, getGames, getMistakes } from '../store.js';
import { BOTS } from '../data/bots.js';
import { t } from '../i18n.js';

const TILES = [
  { href: '#/play', icon: 'play', color: '#d8ab62', key: 'bots' },
  { href: '#/puzzles', icon: 'puzzle', color: '#f2a541', key: 'puzzles' },
  { href: '#/rush', icon: 'rush', color: '#e6602d', key: 'rush' },
  { href: '#/lessons', icon: 'learn', color: '#5a9bd5', key: 'lessons' },
  { href: '#/analysis', icon: 'analysis', color: '#9b6dd6', key: 'analysis' },
  { href: '#/mistakes', icon: 'mistakes', color: '#d94f70', key: 'mistakes' },
  { href: '#/vision', icon: 'vision', color: '#26c2a3', key: 'vision' },
  { href: '#/local', icon: 'friends', color: '#c9a227', key: 'local' },
  { href: '#/stats', icon: 'stats', color: '#8a95a3', key: 'stats' },
];

export function render(main) {
  const p = getProfile();
  const s = getSettings();
  const current = storage.get('current', null);
  const playing = current && !current.result;
  const games = getGames();
  const mistakesDue = getMistakes().filter((m) => m.due <= Date.now()).length;
  const solved = Object.values(p.puzzles).filter((x) => x.solved).length;
  const lessons = Object.keys(p.lessons).length;
  const dailyDone = p.daily.date === todayKey() && p.daily.solved;

  const boardHolder = h('div', { class: 'hero-board' });
  const page = h('div', { class: 'page' },
    h('div', { class: 'hero' },
      boardHolder,
      h('div', {},
        h('h1', {}, t('home.title1'), h('br'), h('span', { class: 'gold' }, t('home.title2'))),
        h('p', { class: 'muted' }, t('home.welcome', { name: s.username })),
        h('div', { class: 'hero-actions' },
          playing ? h('a', { class: 'btn primary big', href: '#/game', html: `${ICONS.play}<span>${t('home.continue')}</span>` }) : null,
          h('a', { class: `btn ${playing ? '' : 'primary'} big`, href: '#/play', html: `${ICONS.bot}<span>${t('home.playBots')}</span>` }),
          h('a', { class: 'btn big', href: '#/puzzles', html: `${ICONS.puzzle}<span>${t('home.solvePuzzles')}</span>` }),
          h('a', { class: 'btn big', href: '#/puzzles?daily=1', html: `${ICONS.star}<span>${t('home.daily')}${dailyDone ? ' ✓' : ''}</span>` })))),
    h('div', { class: 'stat-row' },
      stat(p.rating, t('home.statElo')), stat(p.puzzleRating, t('home.statPuzzle')), stat(`${solved}/300`, t('home.statSolved')),
      stat(lessons, t('home.statLessons')), stat(games.length, t('home.statGames')), stat(`🔥 ${p.streak.count}`, t('home.statStreak')),
      mistakesDue ? stat(mistakesDue, t('home.statMistakes')) : null),
    h('h2', {}, t('home.whatsInside')),
    h('div', { class: 'tiles' }, TILES.map((x) => h('a', { class: 'tile', href: x.href },
      h('div', { class: 'ico', style: { background: `${x.color}26`, color: x.color }, html: ICONS[x.icon] }),
      h('div', {}, h('b', {}, t(`tile.${x.key}`)), h('span', {}, t(`tile.${x.key}.d`, { n: BOTS.length })))))),
    h('p', { class: 'muted small', style: { marginTop: '26px' } }, t('home.credits', { n: BOTS.length })));
  main.append(page);

  const board = createBoard(boardHolder, { movable: null, coords: false });
  board.setPosition('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', { animate: false });
  board.setArrows([{ from: 'h5', to: 'f7', color: 'orange' }]);
  return () => board.destroy();
}

function stat(v, l) {
  return h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
}
