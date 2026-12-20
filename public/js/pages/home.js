// Ana sayfa (chess.com düzeni): profil başlığı, tahta + oyna düğmeleri, eğitim listesi, sağda istatistik ve günün bulmacası.
import { h, storage, todayKey } from '../util.js';
import { ICONS } from '../icons.js';
import { createBoard } from '../components.js';
import { userAvatarEl } from '../avatar.js';
import { getProfile, getSettings, getGames, getMistakes } from '../store.js';
import { BOTS } from '../data/bots.js';
import { t } from '../i18n.js';

const TRAIN = [
  { href: '#/lessons', icon: 'learn', key: 'lessons' },
  { href: '#/puzzles', icon: 'puzzle', key: 'puzzles' },
  { href: '#/rush', icon: 'rush', key: 'rush' },
  { href: '#/analysis', icon: 'analysis', key: 'analysis' },
  { href: '#/mistakes', icon: 'mistakes', key: 'mistakes' },
  { href: '#/vision', icon: 'vision', key: 'vision' },
  { href: '#/local', icon: 'friends', key: 'local' },
  { href: '#/stats', icon: 'stats', key: 'stats' },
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
  const kv = (label, value) => h('div', { class: 'kv' }, h('span', { class: 'muted' }, label), h('b', {}, value));
  const page = h('div', { class: 'page' },
    h('header', { class: 'home-head' },
      userAvatarEl(s.username, 52),
      h('div', {},
        h('h1', {}, s.username),
        h('div', { class: 'sub' },
          h('span', {}, `${t('common.elo')} `, h('b', {}, p.rating)),
          h('span', {}, `${t('nav.puzzles')} `, h('b', {}, p.puzzleRating)),
          p.streak.count ? h('span', {}, t('home.streakDays', { n: p.streak.count })) : null))),
    h('div', { class: 'home-grid' },
      h('div', {},
        h('section', { class: 'hero' },
          boardHolder,
          h('div', {},
            h('h2', {}, t('home.title1'), h('br'), h('span', { class: 'gold' }, t('home.title2'))),
            h('p', { class: 'muted' }, t('home.welcome', { name: s.username })),
            h('div', { class: 'hero-actions' },
              playing ? h('a', { class: 'btn primary big', href: '#/game', html: `${ICONS.play}<span>${t('home.continue')}</span>` }) : null,
              h('a', { class: `btn ${playing ? '' : 'primary'} big`, href: '#/play', html: `${ICONS.bot}<span>${t('home.playBots')}</span>` }),
              h('a', { class: 'btn big', href: '#/puzzles', html: `${ICONS.puzzle}<span>${t('home.solvePuzzles')}</span>` })))),
        h('h2', {}, t('home.whatsInside')),
        h('nav', { class: 'list-rows' }, TRAIN.map((x) => h('a', { class: 'list-row', href: x.href, html: ICONS[x.icon] },
          h('div', {}, h('b', {}, t(`tile.${x.key}`)), h('span', {}, t(`tile.${x.key}.d`, { n: BOTS.length }))),
          h('span', { class: 'chev' }, '›'))))),
      h('aside', {},
        h('section', { class: 'side-card' },
          h('h3', {}, t('home.daily')),
          h('div', { class: 'pad' },
            h('div', { class: 'muted small' }, dailyDone ? t('puz.dailyDone') : t('puz.dailySub')),
            h('a', { class: `btn ${dailyDone ? '' : 'primary'}`, href: '#/puzzles?daily=1', html: `${ICONS.star}<span>${t('home.daily')}</span>` }))),
        h('section', { class: 'side-card' },
          h('h3', {}, t('nav.stats')),
          kv(t('home.statElo'), p.rating),
          kv(t('home.statPuzzle'), p.puzzleRating),
          kv(t('home.statSolved'), `${solved}`),
          kv(t('home.statLessons'), lessons),
          kv(t('home.statGames'), games.length),
          kv(t('home.statStreak'), p.streak.count),
          mistakesDue ? kv(t('home.statMistakes'), mistakesDue) : null))),
    h('p', { class: 'muted small', style: { marginTop: '26px' } }, t('home.credits', { n: BOTS.length })));
  main.append(page);

  const board = createBoard(boardHolder, { movable: null });
  board.setPosition('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', { animate: false });
  board.setArrows([{ from: 'h5', to: 'f7', color: 'orange' }]);
  return () => board.destroy();
}
