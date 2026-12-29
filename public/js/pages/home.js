// Ana sayfa: hızlı başlangıç, günlük bulmaca, özellik kutuları ve özet istatistikler.
import { Chess } from '../../vendor/chess.js';
import { h, storage, todayKey, IS_APP } from '../util.js';
import { ICONS } from '../icons.js';
import { createBoard, afterMove } from '../components.js';
import { getProfile, getSettings, getGames, getMistakes } from '../store.js';
import { BOTS } from '../data/bots.js';
import { SHOWCASE } from '../data/showcase.js';
import { levelOf, today } from '../missions.js';
import { t, L, getLang } from '../i18n.js';

const SUPPORT_URL = 'https://github.com/Xyronb1';

const TILES = [
  { href: '#/play', icon: 'play', color: '#d8ab62', key: 'bots' },
  { href: '#/puzzles', icon: 'puzzle', color: '#f2a541', key: 'puzzles' },
  { href: '#/rush', icon: 'rush', color: '#e6602d', key: 'rush' },
  { href: '#/mates', icon: 'mates', color: '#e0584f', key: 'mates' },
  { href: '#/lessons', icon: 'learn', color: '#5a9bd5', key: 'lessons' },
  { href: '#/analysis', icon: 'analysis', color: '#9b6dd6', key: 'analysis' },
  { href: '#/mistakes', icon: 'mistakes', color: '#d94f70', key: 'mistakes' },
  { href: '#/vision', icon: 'vision', color: '#26c2a3', key: 'vision' },
  { href: '#/lan', icon: 'wifi', color: '#6fae5c', key: 'lan' },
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
  const caption = h('p', { class: 'hero-caption' });
  const page = h('div', { class: 'page home-page' },
    supportLink(),
    h('div', { class: 'hero' },
      h('div', {}, boardHolder, caption),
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
    questCard(p.xp),
    h('h2', {}, t('home.whatsInside')),
    h('div', { class: 'tiles' }, TILES.map((x) => h('a', { class: 'tile', href: x.href },
      h('div', { class: 'ico', style: { background: `${x.color}26`, color: x.color }, html: ICONS[x.icon] }),
      h('div', {}, h('b', {}, t(`tile.${x.key}`)), h('span', {}, t(`tile.${x.key}.d`, { n: BOTS.length })))))),
    h('p', { class: 'muted small', style: { marginTop: '26px' } }, t('home.credits', { n: BOTS.length })));
  main.append(page);
  for (const list of [page.querySelectorAll('.stat'), page.querySelectorAll('.quest'), page.querySelectorAll('.tile')]) list.forEach((el, i) => el.style.setProperty('--i', i));

  const board = createBoard(boardHolder, { movable: null, onFeel: null }); // ana sayfa sessiz
  board.setPosition('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', { animate: false });
  board.setArrows([{ from: 'h5', to: 'f7', color: 'orange' }]);
  const stop = board.anime ? playShowcase(board, boardHolder, caption) : null;
  return () => { stop?.(); board.destroy(); };
}

/**
 * Ünlü oyunları anime sahneleriyle oynatır. Liste bir kez döner, sonra son matta kalır (pil ve işlemci boşa gitmesin);
 * sayfa gizliyken veya tahta ekranda değilken bekler.
 */
function playShowcase(board, holder, caption) {
  let timer = 0;
  let visible = true;
  const watch = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { threshold: 0.4 });
  watch.observe(holder);
  const later = (fn, ms) => {
    timer = setTimeout(() => { if (document.hidden || !visible) later(fn, 600); else fn(); }, ms);
  };
  function play(n) {
    const game = SHOWCASE[n];
    if (!game) return;
    const chess = new Chess();
    const moves = game.moves.split(' ');
    let i = 0;
    while (i < game.skip) chess.move(moves[i++]);
    board.setArrows([]);
    board.setPosition(chess.fen(), { animate: false });
    caption.textContent = getLang() === 'tr' ? game.title : game.en;
    const step = () => {
      const m = chess.move(moves[i++]);
      board.setPosition(chess.fen(), afterMove(chess, m));
      if (!chess.isCheckmate()) { later(step, 1150); return; }
      board.showMate(chess.turn());
      later(() => play(n + 1), 5200);
    };
    later(step, 1300);
  }
  later(() => play(0), 2600);
  return () => { clearTimeout(timer); watch.disconnect(); };
}

/** Seviye ve günün üç görevi. */
function questCard(xp) {
  const { level, into, need, rank } = levelOf(xp);
  const bar = (v) => h('i', {}, h('u', { style: { transform: `scaleX(${v.toFixed(3)})` } }));
  return h('section', { class: 'card quests', 'aria-label': t('quest.title') },
    h('div', { class: 'quest-level' },
      h('div', { class: 'row' }, h('span', { class: 'lv-piece' }, rank.piece), h('div', {}, h('b', {}, t('quest.level', { n: level })), h('span', { class: 'muted' }, L(rank.name)))),
      h('div', { class: 'level-line' }, bar(into / need)), h('div', { class: 'small muted' }, t('quest.next', { n: need - into }))),
    h('div', { class: 'quest-list' }, h('b', {}, t('quest.title')), today().map((m) => h('div', { class: `quest ${m.done ? 'done' : ''}` },
      h('span', {}, m.done ? '✓' : m.icon), h('span', {}, t(`quest.${m.id}`)), h('span', { class: 'n' }, `${m.count}/${m.goal} · ${m.xp} XP`), bar(m.count / m.goal)))));
}

/** Sağ üstteki "Destek": geliştiricinin GitHub sayfası. Exe'de kabuk kullanıcının kendi tarayıcısını açar. */
function supportLink() {
  return h('a', {
    class: 'support-link', href: SUPPORT_URL, target: '_blank', rel: 'noopener', title: SUPPORT_URL,
    onclick: async (e) => {
      if (IS_APP) return; // Android bağlantıyı tarayıcıya kendisi verir
      e.preventDefault();
      const res = await fetch('/__xchess_support', { method: 'POST', headers: { 'X-Xchess': '1' } }).catch(() => null);
      if (!res?.ok) window.open(SUPPORT_URL, '_blank', 'noopener');
    },
  }, h('span', {}, t('home.support')), h('i', { html: ICONS.github, 'aria-hidden': 'true' }));
}

function stat(v, l) {
  return h('div', { class: 'stat' }, h('div', { class: 'v' }, v), h('div', { class: 'l' }, l));
}
