// Mat Arenası: mat meydan okumaları (merdiven, sprint, seri, hafıza), motora karşı elle mat ve mat kalıpları atlası.
import { Chess } from '../../vendor/chess.js';
import { h, formatClock, shuffle, sleep, uciToMove } from '../util.js';
import { createBoard, afterMove } from '../components.js';
import { PuzzleRunner } from '../puzzle-runner.js';
import { loadThemePuzzles } from '../data/puzzle-data.js';
import { PATTERNS, BOSSES } from '../data/patterns.js';
import { parsePlacement, pieceUrl } from '../board.js';
import { getAnalysisEngine } from '../engine.js';
import { getProfile, updateProfile, checkAchievements, markActivity, addRetry, noteThemes } from '../store.js';
import { soundForMove, playSound } from '../sound.js';
import { track } from '../missions.js';
import { refreshNav } from '../app.js';
import { ICONS } from '../icons.js';
import { t, L } from '../i18n.js';

const LOOK_MS = 6000; // hafıza modunda pozisyona bakma süresi
const SPRINT_MS = 90000;
const PER_FLOOR = 3;

const pieceCount = (fen) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length;
/** Sıralı listenin [a, b] oranları arasından karışık örnek. */
const slice = (list, a, b) => shuffle(list.slice(Math.floor(list.length * a), Math.ceil(list.length * b)));

/** Merdiven katı: iki katta bir hamle sayısı artar, ikinci kat aynı uzunluğun zorudur. */
export const floorOf = (floor) => ({ theme: `mateIn${Math.min(5, Math.ceil(floor / 2))}`, from: floor % 2 ? 0.05 : 0.4, to: floor % 2 ? 0.4 : 0.9 });

const MODES = {
  ladder: {
    icon: 'mates', hearts: 3,
    async *source() {
      for (let floor = 1; ; floor++) {
        const f = floorOf(floor);
        const list = slice(await loadThemePuzzles(f.theme), f.from, f.to);
        for (let i = 0; i < PER_FLOOR; i++) yield list[(i + (floor > 10 ? floor * PER_FLOOR : 0)) % list.length];
      }
    },
    label: (solved) => t('mate.floor', { n: Math.floor(solved / PER_FLOOR) + 1 }),
    score: (solved) => Math.floor(solved / PER_FLOOR) + 1,
  },
  sprint: {
    icon: 'rush', time: SPRINT_MS, penalty: 10000,
    async *source() { const list = await loadThemePuzzles('mateIn1'); yield* [...slice(list, 0, 0.3), ...slice(list, 0.3, 0.65), ...slice(list, 0.65, 1)]; },
  },
  streak: {
    icon: 'star', hearts: 1, skips: 1,
    async *source() {
      const lists = await Promise.all(['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', ...PATTERNS.filter((p) => p.theme).map((p) => p.theme)].map((x) => loadThemePuzzles(x).catch(() => [])));
      const all = [...new Map(lists.flat().map((p) => [p.id, p])).values()].sort((a, b) => a.rating - b.rating);
      // Her adımda zorluk biraz artar
      for (let step = 0, target = 550; all.length; step++, target += 45) {
        let i = all.findIndex((p) => p.rating >= target);
        if (i < 0) i = all.length - 1;
        yield all.splice(Math.min(all.length - 1, i + Math.floor(Math.random() * 8)), 1)[0];
      }
    },
  },
  memory: {
    icon: 'eye', hearts: 3, blind: true,
    async *source() { const list = (await loadThemePuzzles('mateIn1')).slice().sort((a, b) => pieceCount(a.fen) - pieceCount(b.fen)); yield* [...slice(list, 0, 0.12), ...slice(list, 0.12, 0.3), ...slice(list, 0.3, 0.6)]; },
  },
};

export function render(main, { args }) {
  const [kind, id] = args;
  if (kind === 'run' && MODES[id]) return renderRun(main, id);
  if (kind === 'boss' && BOSSES.some((b) => b.id === id)) return renderBoss(main, BOSSES.find((b) => b.id === id));
  if (kind === 'pattern' && PATTERNS.some((p) => p.id === id)) return renderPattern(main, PATTERNS.find((p) => p.id === id));
  return renderHub(main);
}

const mates = () => { const m = getProfile().mates || {}; return { best: m.best || {}, patterns: m.patterns || {}, boss: m.boss || {} }; };
const saveMates = (fn) => updateProfile((p) => { p.mates = mates(); fn(p.mates); });

/** Küçük, hareketsiz tahta: kareler tek zemin, taşlar resim (atlasta 20 tane birden durur). */
function miniBoard(fen, marks = [], flip = false) {
  const at = (sq) => { const c = sq.charCodeAt(0) - 97; const r = 8 - Number(sq[1]); return flip ? [7 - c, 7 - r] : [c, r]; };
  const place = (sq) => { const [c, r] = at(sq); return { left: `${c * 12.5}%`, top: `${r * 12.5}%` }; };
  return h('div', { class: 'mini-board', 'aria-hidden': 'true' },
    marks.map((sq) => h('i', { style: place(sq) })),
    [...parsePlacement(fen)].map(([sq, code]) => h('img', { src: pieceUrl(code), alt: '', loading: 'lazy', style: place(sq) })));
}


const starText = (n) => '★'.repeat(n) + '☆'.repeat(3 - n);

// ---------- Ana ekran ----------
function renderHub(main) {
  const m = mates();
  const learned = PATTERNS.filter((p) => m.patterns[p.id]).length;
  main.append(h('div', { class: 'page' },
    h('header', { class: 'page-head' }, h('h1', {}, t('nav.mates')), h('div', { class: 'head-stat' }, h('span', { class: 'muted' }, t('mate.learned')), h('b', {}, `${learned}/${PATTERNS.length}`))),
    h('p', { class: 'muted' }, t('mate.intro')),
    h('div', { class: 'mode-grid' }, Object.entries(MODES).map(([id, mode]) => h('a', { class: 'mode-card', href: `#/mates/run/${id}` },
      h('span', { class: 'mode-icon', html: ICONS[mode.icon] }),
      h('div', {}, h('div', { class: 'mode-title' }, t(`mate.${id}`)), h('div', { class: 'mode-sub' }, t(`mate.${id}.d`)), h('div', { class: 'mode-best' }, `${t('rush.best')}: ${m.best[id] || 0}`))))),
    h('section', { class: 'theme-group' }, h('h2', {}, t('mate.bosses')), h('p', { class: 'muted small' }, t('mate.bossesSub')),
      h('div', { class: 'theme-grid' }, BOSSES.map((b) => h('a', { class: 'theme-card', href: `#/mates/boss/${b.id}` },
        h('div', { class: 'theme-name' }, L(b.name)), h('div', { class: 'theme-meta' }, t('mate.par', { n: b.par })),
        h('div', { class: 'boss-stars' }, starText(m.boss[b.id]?.stars || 0)))))),
    h('section', { class: 'theme-group' }, h('h2', {}, t('mate.atlas')), h('p', { class: 'muted small' }, t('mate.atlasSub')),
      h('div', { class: 'pattern-grid' }, PATTERNS.map((p) => {
        const c = new Chess(p.fen);
        const black = c.turn() === 'b';
        const mv = c.move(uciToMove(p.move));
        return h('a', { class: `pattern-card ${m.patterns[p.id] ? 'done' : ''}`, href: `#/mates/pattern/${p.id}` }, miniBoard(c.fen(), [mv.to], black), h('b', {}, L(p.name)));
      })))));
  return null;
}

/** Tahta + yan panel iskeleti. */
function layout(main, title, ...body) {
  const wrap = h('div');
  const side = h('div', { class: 'side-panel compact' },
    h('div', { class: 'side-head' }, h('a', { class: 'back-link', href: '#/mates', html: ICONS.prev, title: t('common.back') }), h('span', {}, title)),
    h('div', { class: 'side-body pad' }, body));
  main.append(h('div', { class: 'page' }, h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, wrap)), side)));
  return wrap;
}

// ---------- Kalıp dersi ----------
function renderPattern(main, p) {
  const status = h('div', { class: 'puzzle-status' });
  const next = PATTERNS[(PATTERNS.indexOf(p) + 1) % PATTERNS.length];
  const hint = h('button', { class: 'btn', html: `${ICONS.hint}<span>${t('game.hint')}</span>` });
  const again = h('button', { class: 'btn', html: `${ICONS.retry}<span>${t('puz.retry')}</span>` });
  const go = h('a', { class: 'btn big', href: `#/mates/pattern/${next.id}`, html: `<span>${t('mate.nextPattern')}</span>${ICONS.next}` });
  const wrap = layout(main, t('mate.atlas'), h('h2', { style: { margin: '0 0 8px' } }, L(p.name)), h('p', {}, L(p.text)), status,
    h('div', { class: 'btn-row' }, hint, again),
    p.theme ? h('a', { class: 'btn', href: `#/puzzle/theme/${p.theme}`, html: `${ICONS.puzzle}<span>${t('mate.practice')}</span>` }) : null, go);
  const board = createBoard(wrap, { movable: null });
  const say = (cls, text) => { status.className = `puzzle-status ${cls}`; status.textContent = text; };
  const runner = new PuzzleRunner({
    board, puzzle: { fen: p.fen, moves: [p.move] }, setup: false,
    onWrong: () => say('bad', t('puz.notThis')),
    onSolved: () => {
      say('ok', t('mate.patternDone'));
      go.classList.add('primary');
      if (mates().patterns[p.id]) return;
      saveMates((m) => { m.patterns[p.id] = Date.now(); });
      track('puzzle');
      markActivity();
      checkAchievements();
      refreshNav();
    },
  });
  const start = () => { runner.start(); say('', `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${t('mate.findMate')}`); };
  hint.onclick = () => runner.hint();
  again.onclick = start;
  start();
  return () => { runner.stop(); board.destroy(); };
}

// ---------- Meydan okumalar ----------
function renderRun(main, id) {
  const mode = MODES[id];
  const scoreEl = h('div', { class: 'run-score' }, '0');
  const labelEl = h('div', { class: 'run-label' });
  const metaEl = h('div', { class: 'run-meta' });
  const status = h('div', { class: 'puzzle-status' }, t('rush.ready'));
  const skipBtn = mode.skips ? h('button', { class: 'btn', onclick: () => skip() }, t('mate.skip')) : null;
  const panel = h('div', { style: { display: 'grid', gap: '12px' } }, metaEl, scoreEl, labelEl, status, skipBtn);
  const wrap = layout(main, t(`mate.${id}`), panel);
  // Hızlı modlarda her matta şerit yazısı geçmez, vuruş ve çatlak yeter
  const board = createBoard(wrap, { movable: null, labels: {}, ...(mode.time ? { animMs: 110 } : {}), ...(mode.blind ? { showDests: false } : {}) });
  let hearts = mode.hearts || 0;
  let solved = 0;
  let combo = 0;
  let over = false;
  let left = mode.time || 0;
  let runner = null;
  let current = null;
  let turn = 0; // her bulmacada artar: geç gelen zamanlayıcılar eskisine dokunmasın
  const source = mode.source();

  const drawMeta = () => {
    metaEl.textContent = mode.time ? formatClock(Math.max(0, left)) : '♥'.repeat(hearts) + '♡'.repeat(mode.hearts - hearts);
    metaEl.classList.toggle('low', mode.time ? left < 15000 : hearts === 1 && mode.hearts > 1);
  };
  const say = (cls, text) => { status.className = `puzzle-status ${cls}`; status.textContent = text; };
  let last = performance.now();
  const timer = mode.time ? setInterval(() => {
    const now = performance.now();
    left -= now - last;
    last = now;
    drawMeta();
    if (left <= 0) end(t('rush.timeUp'));
  }, 100) : 0;

  async function next(delay = 0) {
    const my = ++turn;
    if (delay) await sleep(delay);
    if (over || my !== turn) return;
    let item;
    try { item = await source.next(); } catch (err) { say('bad', `${t('err.puzzlesLoad')}: ${err.message}`); return; }
    if (over || my !== turn) return;
    if (item.done || !item.value) { end(t('rush.allDone')); return; }
    current = item.value;
    let failed = false;
    runner?.stop();
    const puzzle = mode.blind ? afterSetup(current) : current;
    runner = new PuzzleRunner({
      board, puzzle, setup: !mode.blind,
      onCorrect: () => say('ok', t('common.continue')),
      onWrong: () => {
        if (failed || over) return;
        failed = true;
        combo = 0;
        runner.stop();
        board.el.classList.remove('blind');
        addRetry(current);
        noteThemes(current.themes, false);
        if (mode.time) left -= mode.penalty; else hearts--;
        drawMeta();
        say('bad', t('common.wrong'));
        if (!mode.time && hearts <= 0) { setTimeout(() => end(t('mate.outOfHearts')), 700); return; }
        next(mode.blind ? 1600 : 800);
      },
      onSolved: () => {
        if (failed || over) return;
        solved++;
        combo++;
        noteThemes(current.themes, true);
        board.el.classList.remove('blind');
        scoreEl.textContent = String(solved);
        labelEl.textContent = mode.label?.(solved) || '';
        if (mode.label && solved % PER_FLOOR === 0) board.callout(mode.label(solved));
        else if (combo >= 3) board.callout(t('rush.combo', { n: combo }));
        say('ok', t('common.correct'));
        next(mode.time ? 480 : 1350);
      },
    });
    say('', `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${t('mate.findMate')}`);
    runner.start();
    if (mode.blind) hideLater(my);
  }

  /** Hafıza modu: süre dolunca taşlar görünmez olur, matı ezberden bulman gerekir. */
  async function hideLater(my) {
    board.el.classList.remove('blind');
    board.set({ movable: null });
    for (let s = LOOK_MS / 1000; s > 0; s--) {
      say('', t('mate.memorize', { n: s }));
      await sleep(1000);
      if (over || my !== turn) return;
    }
    board.el.classList.add('blind');
    say('', t('mate.nowMate'));
    // Hamle yapılınca taşlar yeniden görünür: sahne ve sonuç görülsün
    const active = runner;
    board.set({ onMove: (from, to, promotion) => { board.el.classList.remove('blind'); active.userMove(from, to, promotion); } });
    runner.enable();
  }

  function skip() {
    if (over || !mode.skips || skipBtn.disabled) return;
    skipBtn.disabled = true;
    runner?.stop();
    next();
  }

  function end(reason) {
    if (over) return;
    over = true;
    clearInterval(timer);
    runner?.stop();
    board.set({ movable: null });
    playSound('end');
    const score = mode.score ? mode.score(solved) : solved;
    const best = mates().best[id] || 0;
    const record = solved > 0 && score > best;
    if (record) saveMates((m) => { m.best[id] = score; });
    markActivity();
    checkAchievements();
    track('arena', solved);
    refreshNav();
    panel.replaceChildren(h('div', { class: 'card flat', style: { textAlign: 'center' } },
      h('h2', { style: { margin: '0 0 4px' } }, reason), h('div', { class: 'run-score' }, score), h('div', { class: 'muted' }, t(mode.score ? 'mate.scoreFloor' : 'rush.score')),
      h('div', { class: record ? 'mode-best' : 'muted' }, record ? `🎉 ${t('rush.newRecord')}` : `${t('rush.record')}: ${best}`),
      h('div', { class: 'grid', style: { gap: '8px', marginTop: '14px' } },
        h('button', { class: 'btn primary', onclick: () => { location.hash = `#/mates/run/${id}?n=${Date.now() % 100000}`; } }, t('common.again')),
        h('a', { class: 'btn', href: '#/mates' }, t('nav.mates')))));
  }

  labelEl.textContent = mode.label?.(0) || '';
  drawMeta();
  next();
  return () => { over = true; turn++; clearInterval(timer); runner?.stop(); board.destroy(); };
}

/** Rakibin ilk hamlesi oynanmış hâli: hafıza modunda pozisyon baştan sabit durur. */
function afterSetup(p) {
  const c = new Chess(p.fen);
  c.move(uciToMove(p.moves[0]));
  return { ...p, fen: c.fen(), moves: p.moves.slice(1) };
}

// ---------- Motora karşı elle mat ----------
function renderBoss(main, boss) {
  const status = h('div', { class: 'puzzle-status' });
  const counter = h('div', { class: 'run-meta' });
  const hint = h('button', { class: 'btn', html: `${ICONS.hint}<span>${t('game.hint')}</span>` });
  const again = h('button', { class: 'btn', html: `${ICONS.retry}<span>${t('les.restart')}</span>` });
  const next = BOSSES[(BOSSES.indexOf(boss) + 1) % BOSSES.length];
  const go = h('a', { class: 'btn', href: `#/mates/boss/${next.id}`, html: `<span>${L(next.name)}</span>${ICONS.next}` });
  const wrap = layout(main, t('mate.bosses'), h('h2', { style: { margin: '0 0 6px' } }, L(boss.name)), h('p', { class: 'muted' }, L(boss.tip)), counter, status, h('div', { class: 'btn-row' }, hint, again), go);
  const board = createBoard(wrap, { movable: null });
  const engine = getAnalysisEngine('lite');
  let chess; let moves; let over; let hints; let token = 0;
  const say = (cls, text) => { status.className = `puzzle-status ${cls}`; status.textContent = text; };
  const count = () => { counter.textContent = `${moves} / ${boss.par}`; counter.classList.toggle('low', moves > boss.par); };
  const lost = (text) => { over = true; board.set({ movable: null }); say('bad', text); playSound('wrong'); };

  function won() {
    over = true;
    board.set({ movable: null });
    board.showMate(chess.turn(), true);
    const stars = hints ? 1 : moves <= boss.par ? 3 : moves <= boss.par * 1.5 ? 2 : 1;
    say('ok', `${t('mate.bossDone', { n: moves })} ${starText(stars)}`);
    const old = mates().boss[boss.id];
    if (!old || stars > old.stars || (stars === old.stars && moves < old.moves)) saveMates((m) => { m.boss[boss.id] = { stars, moves }; });
    if (!old) track('arena', 3);
    markActivity();
    checkAchievements();
    refreshNav();
    go.classList.add('primary');
  }

  /** Beraberlik veya hamle sınırı: kazanılmış oyun kaçtı. */
  function drawn() {
    if (chess.isStalemate()) lost(t('goal.stalemate'));
    else if (chess.isDraw()) lost(t('goal.drawFail'));
    else if (moves >= boss.limit) lost(t('goal.outOfMoves', { n: boss.limit }));
    else return false;
    return true;
  }

  async function onMove(from, to, promotion) {
    if (over || chess.turn() !== 'w') return;
    const my = token;
    let m;
    try { m = chess.move({ from, to, promotion }); } catch { board.setPosition(chess.fen()); return; }
    moves++;
    count();
    board.setArrows([]);
    board.setPosition(chess.fen(), afterMove(chess, m));
    soundForMove(m, chess.inCheck());
    if (chess.isCheckmate()) { won(); return; }
    if (drawn()) return;
    board.set({ movable: null, waiting: 'w' });
    let reply;
    try { reply = (await engine.analyse(chess.fen(), { depth: 16, movetime: 450, multipv: 1 })).bestmove; } catch { if (my === token) say('bad', t('err.engine')); return; }
    if (my !== token || over || !reply) return;
    const r = chess.move(uciToMove(reply));
    board.setPosition(chess.fen(), { ...afterMove(chess, r), movable: 'w', turn: 'w' });
    soundForMove(r, chess.inCheck());
    drawn();
  }

  function start() {
    token++;
    engine.stop();
    chess = new Chess(boss.fen);
    moves = 0; hints = 0; over = false;
    board.setArrows([]);
    board.setPosition(boss.fen, { animate: false });
    board.set({ movable: 'w', turn: 'w', premove: false, onMove, getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })) });
    count();
    say('', t('mate.bossGoal', { n: boss.par }));
  }
  hint.onclick = async () => {
    if (over || chess.turn() !== 'w') return;
    const my = token;
    const at = moves;
    hints++;
    const r = await engine.analyse(chess.fen(), { depth: 20, movetime: 1200 }).catch(() => null);
    if (r?.bestmove && my === token && at === moves && !over) board.setArrows([{ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4), color: 'teal' }]);
  };
  again.onclick = start;
  start();
  return () => { token++; engine.stop(); board.destroy(); };
}
