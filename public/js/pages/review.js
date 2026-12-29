// Oyun İncelemesi sayfası: Stockfish 19 koç; isabet, sınıflandırma, grafik, kritik anlar, hataları tekrar çöz.
import { Chess } from '../../vendor/chess.js';
import { h, svgEl, toast, download, uciToMove, storage } from '../util.js';
import { botById } from '../data/bots.js';
import { avatarEl, userAvatarEl } from '../avatar.js';
import { createBoard, EvalBar, MoveList, navControls, bindNavKeys, evalGraph, playerBar } from '../components.js';
import { createReviewPool } from '../engine.js';
import { reviewGame, extractMistakes, renderComment } from '../review.js';
import { classIcon, CLASSES, CLASS_ORDER, ICONS, clsName, clsLong } from '../icons.js';
import { getGame, updateGame, getSettings, addMistakes, updateProfile, checkAchievements } from '../store.js';
import { soundForMove } from '../sound.js';
import { t, L } from '../i18n.js';

/** Normal inceleme için hedef süre; yavaş cihazda derinlik buna göre ayarlanır. */
const REVIEW_BUDGET_MS = 6500;

export function render(main, { args }) {
  const game = getGame(args[0]);
  if (!game) {
    main.append(h('div', { class: 'page card' }, h('h2', {}, t('review.notFound')), h('a', { class: 'btn primary', href: '#/stats' }, t('review.history'))));
    return null;
  }
  const settings = getSettings();
  const bot = game.botId ? botById(game.botId) : null;
  const chess = new Chess(game.startFen);
  const fens = [chess.fen()];
  const history = [];
  for (const uci of game.moves) { history.push(chess.move(uciToMove(uci))); fens.push(chess.fen()); }

  let destroyed = false;
  const signal = { cancelled: false };
  let viewPly = 0;
  let review = game.review || null;
  let mode = 'summary';
  const showBest = true; // hatalı hamlelerde en iyi hamle oku
  let bestView = false; // "En iyi hamle" düğmesiyle en iyi hamle tahtada gösteriliyor mu
  const bestBtn = h('button', { class: 'btn small best-btn', onclick: () => toggleBestMove(), html: `${ICONS.star}<span>${t('review.bestMove')}</span>` });
  let graph = null;

  const page = h('div', { class: 'page review-page' });
  main.append(page);
  const evalBar = new EvalBar();
  const boardWrap = h('div');
  const userName = settings.username;
  const oppName = bot ? bot.name : game.oppName; // aynı cihazdaki oyunda yok
  const whiteName = oppName ? (game.userColor === 'w' ? userName : oppName) : t('common.white');
  const blackName = oppName ? (game.userColor === 'b' ? userName : oppName) : t('common.black');
  const mkAvatar = (color, size = 40) => (game.mode === 'bot' && game.userColor !== color ? avatarEl(bot, size) : userAvatarEl(color === 'w' ? whiteName : blackName, size));
  const topColor = game.userColor === 'b' ? 'w' : 'b';
  const topBar = playerBar({ avatar: mkAvatar(topColor), name: topColor === 'w' ? whiteName : blackName, rating: game.mode === 'bot' && topColor !== game.userColor ? bot.elo : null });
  const bottomBar = playerBar({ avatar: mkAvatar(game.userColor), name: game.userColor === 'w' ? whiteName : blackName, rating: game.mode === 'bot' ? game.ratingAfter : null });
  const boardStack = h('div', { class: 'board-stack' }, topBar.el, boardWrap, bottomBar.el);
  const side = h('div', { class: 'side-panel' });
  page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, evalBar.el, boardStack), side));

  const board = createBoard(boardWrap, { orientation: game.userColor === 'b' ? 'black' : 'white', movable: null });
  evalBar.setFlipped(game.userColor === 'b');

  const coachBubble = h('div', { class: 'bubble' }, t('review.analyzing'));
  const coachBox = h('div', { class: 'coach-box' }, h('span', { html: ICONS.learn, style: { width: '38px', height: '38px', color: '#d8ab62', display: 'inline-block', flex: '0 0 38px' } }), coachBubble);
  const body = h('div', { class: 'side-body' });
  const moveList = new MoveList((ply) => { mode = 'moves'; renderBody(); view(ply); });
  moveList.setStart(game.startFen);
  const flip = () => { board.flip(); evalBar.setFlipped(board.opts.orientation === 'black'); };
  // ---------- Otomatik oynatma (chess.com gibi varsayılan 1 sn / hamle) ----------
  const AUTOPLAY_DELAYS = [500, 1000, 2000, 3000];
  let autoDelay = Number(storage.get('reviewAutoplayDelay', 1000));
  if (!AUTOPLAY_DELAYS.includes(autoDelay)) autoDelay = 1000;
  let autoTimer = 0;
  let autoOn = false;
  const playBtn = h('button', { class: 'icon-btn play-btn', onclick: () => toggleAutoplay() });
  const speedBtn = h('button', { class: 'chip speed-chip', title: t('review.autoplaySpeed'), 'aria-label': t('review.autoplaySpeed'), onclick: cycleSpeed });
  function refreshPlayBtn() {
    playBtn.innerHTML = autoOn ? ICONS.pause : ICONS.autoplay;
    playBtn.classList.toggle('active', autoOn);
    const label = autoOn ? t('review.pause') : t('review.autoplay');
    playBtn.title = `${label} (Space)`;
    playBtn.setAttribute('aria-label', label);
    speedBtn.textContent = `${autoDelay / 1000}s`;
  }
  function stopAutoplay() {
    clearTimeout(autoTimer);
    autoTimer = 0;
    if (!autoOn) return;
    autoOn = false;
    refreshPlayBtn();
  }
  function autoStep() {
    autoTimer = 0;
    if (destroyed || !autoOn) return;
    view(viewPly + 1, true, true);
    if (viewPly >= fens.length - 1) stopAutoplay();
    else autoTimer = setTimeout(autoStep, autoDelay);
  }
  function startAutoplay() {
    if (fens.length <= 1) return;
    if (review && mode !== 'moves') { mode = 'moves'; renderBody(); }
    // Sondaysa baştan başlar
    if (viewPly >= fens.length - 1) view(0, false, true);
    autoOn = true;
    refreshPlayBtn();
    autoStep();
  }
  function toggleAutoplay() { if (autoOn) stopAutoplay(); else startAutoplay(); }
  function cycleSpeed() {
    autoDelay = AUTOPLAY_DELAYS[(AUTOPLAY_DELAYS.indexOf(autoDelay) + 1) % AUTOPLAY_DELAYS.length];
    storage.set('reviewAutoplayDelay', autoDelay);
    refreshPlayBtn();
    // Çalışırken yeni hız bir sonraki hamleden itibaren geçerli
    if (autoOn) { clearTimeout(autoTimer); autoTimer = setTimeout(autoStep, autoDelay); }
  }
  refreshPlayBtn();
  const nav = navControls({ onFirst: () => view(0), onPrev: () => view(viewPly - 1), onNext: () => view(viewPly + 1, true), onLast: () => view(fens.length - 1), onFlip: flip, center: playBtn, extra: [speedBtn] });
  const tabSummary = h('button', { class: 'chip active', onclick: () => { mode = 'summary'; renderBody(); } }, t('review.summary'));
  const tabMoves = h('button', { class: 'chip', onclick: () => { mode = 'moves'; renderBody(); } }, t('review.moves'));
  const footButtons = h('div', { class: 'row wrap', style: { justifyContent: 'center', gap: '6px' } },
    bestBtn,
    h('button', { class: 'btn small', onclick: retryMistakes, html: `${ICONS.retry}<span>${t('review.retry')}</span>` }),
    h('button', { class: 'btn small', onclick: () => download(`xchess-${game.id}.pgn`, game.pgn || ''), html: `${ICONS.download}<span>PGN</span>` }),
    h('a', { class: 'btn small', href: `#/analysis?game=${encodeURIComponent(game.id)}`, html: `${ICONS.analysis}<span>${t('nav.analysis')}</span>` }));
  side.append(
    h('div', { class: 'side-head', html: classIcon('best', 22) }, h('span', {}, t('review.title')), h('div', { class: 'row', style: { marginLeft: 'auto', gap: '4px' } }, tabSummary, tabMoves)),
    coachBox, body, h('div', { class: 'side-foot' }, nav, footButtons));

  function setCoach(content) {
    coachBubble.innerHTML = '';
    coachBubble.append(content);
  }

  function view(ply, sound = false, fromAuto = false) {
    // Elle gezinme otomatik oynatmayı durdurur
    if (!fromAuto) stopAutoplay();
    setBestView(false);
    ply = Math.max(0, Math.min(fens.length - 1, ply));
    const forward = ply === viewPly + 1;
    viewPly = ply;
    const m = ply > 0 ? history[ply - 1] : null;
    const c = new Chess(fens[ply]);
    const check = c.inCheck() ? c.findPiece({ type: 'k', color: c.turn() })[0] : null;
    board.setPosition(fens[ply], { lastMove: m ? [m.from, m.to] : null, check });
    if (forward && c.isCheckmate()) board.showMate(c.turn());
    if (sound && forward && m) soundForMove(m, c.inCheck());
    topBar.setCaptured(fens[ply], topColor);
    bottomBar.setCaptured(fens[ply], game.userColor);
    moveList.setCurrent(ply);
    graph?.setCursor(ply);
    board.setArrows([]);
    board.setBadge(null, null);
    if (!review) return;
    const we = review.whiteEvals[ply];
    if (we) evalBar.set(we.mate === 0 ? { mate: 0, winner: we.white > 0.5 ? 'w' : 'b' } : we);
    if (ply === 0) { setCoach(h('span', {}, t('review.startHint'))); return; }
    const r = review.moves[ply - 1];
    board.setBadge(r.to, r.cls);
    if (showBest && r.bestMove && r.bestMove !== r.uci && !['book', 'forced', 'best', 'brilliant', 'great'].includes(r.cls)) {
      board.setArrows([{ from: r.bestMove.slice(0, 2), to: r.bestMove.slice(2, 4), color: 'green', opacity: 0.85 }]);
    }
    setCoach(h('div', {}, h('b', { class: 'cls', style: { color: CLASSES[r.cls].color } }, svgEl(classIcon(r.cls, 18)), `${r.san} — ${clsLong(r.cls)}`), h('br'), renderComment(r.comment)));
  }

  function setBestView(on) {
    if (bestView === on) return;
    bestView = on;
    bestBtn.classList.toggle('active', on);
    bestBtn.innerHTML = `${on ? ICONS.prev : ICONS.star}<span>${t(on ? 'review.backToMove' : 'review.bestMove')}</span>`;
  }

  /** chess.com gibi: o anki hamlenin yerine en iyi hamleyi tahtada oynatır. Tekrar basınca geri döner. */
  function toggleBestMove() {
    if (bestView) { view(viewPly); return; }
    if (!review) { toast(t('review.analyzing')); return; }
    if (viewPly === 0) { toast(t('review.bestPickMove')); return; }
    const ply = viewPly;
    const r = review.moves[ply - 1];
    const beforeFen = fens[ply - 1];
    const c = new Chess(beforeFen);
    let mv = null;
    try { mv = r?.bestMove ? c.move(uciToMove(r.bestMove)) : null; } catch { mv = null; }
    if (!mv) { toast(t('review.bestNone')); return; }
    stopAutoplay();
    setBestView(true);
    board.setArrows([]);
    board.setBadge(null, null);
    // Önce hamle öncesi konuma dön, sonra en iyi hamleyi animasyonla oyna
    const prevMove = ply > 1 ? history[ply - 2] : null;
    board.setPosition(beforeFen, { lastMove: prevMove ? [prevMove.from, prevMove.to] : null, animate: false });
    void board.el.offsetWidth; // konumun uygulanması için yeniden düzen
    const check = c.inCheck() ? c.findPiece({ type: 'k', color: c.turn() })[0] : null;
    board.setPosition(c.fen(), { lastMove: [mv.from, mv.to], check });
    board.setBadge(mv.to, 'best');
    soundForMove(mv, c.inCheck());
    topBar.setCaptured(c.fen(), topColor);
    bottomBar.setCaptured(c.fen(), game.userColor);
    const we = review.whiteEvals[ply - 1];
    if (we) evalBar.set(we.mate === 0 ? { mate: 0, winner: we.white > 0.5 ? 'w' : 'b' } : we);
    const already = r.bestMove === r.uci;
    setCoach(h('div', {},
      h('b', { class: 'cls', style: { color: CLASSES.best.color } }, svgEl(classIcon('best', 18)), t('review.bestIs', { san: r.bestSan || mv.san })), h('br'),
      already ? t('review.alreadyBest') : (r.bestPv ? t('review.bestLine', { line: r.bestPv }) : '')));
  }

  function renderBody() {
    tabSummary.classList.toggle('active', mode === 'summary');
    tabMoves.classList.toggle('active', mode === 'moves');
    body.innerHTML = '';
    if (!review) return;
    if (mode === 'moves') {
      moveList.set(history.map((m) => m.san), review.moves.map((r) => r.cls));
      body.append(moveList.el);
      moveList.setCurrent(viewPly);
      return;
    }
    graph = evalGraph(review.whiteEvals, review.moves.map((r) => r.cls), (ply) => view(ply), viewPly);
    const rows = CLASS_ORDER.map((cls) => h('div', { style: { display: 'contents' } },
      h('div', { class: 'n', style: { color: CLASSES[cls].color } }, review.counts.w[cls] || 0),
      h('div', { class: 'lab' }, svgEl(classIcon(cls, 22)), clsName(cls)),
      h('div', { class: 'n', style: { color: CLASSES[cls].color } }, review.counts.b[cls] || 0)));
    const key = review.moves.filter((r) => ['brilliant', 'great', 'blunder', 'mistake', 'miss'].includes(r.cls));
    body.append(h('div', { class: 'review-summary' },
      graph,
      h('div', { class: 'review-players' },
        h('div', { class: 'who' }, mkAvatar('w', 52), whiteName, h('div', { class: 'acc-box' }, review.accuracy.w ?? '-')),
        h('div', { class: 'acc-label' }, t('review.accuracy')),
        h('div', { class: 'who' }, mkAvatar('b', 52), blackName, h('div', { class: 'acc-box black' }, review.accuracy.b ?? '-'))),
      h('div', { class: 'perf' }, h('b', {}, review.elo.w ?? '-'), h('span', { class: 'muted small' }, t('review.perf')), h('b', {}, review.elo.b ?? '-')),
      h('div', { class: 'cls-table' }, rows),
      review.opening ? h('p', { class: 'muted small', style: { marginTop: '12px' } }, `${t('review.opening')}: ${L(review.opening)}`) : null,
      key.length ? h('div', { style: { marginTop: '12px' } }, h('div', { class: 'small muted', style: { marginBottom: '6px' } }, t('review.keyMoments')),
        h('div', { class: 'key-moments' }, key.map((r) => h('button', { class: 'chip', onclick: () => { mode = 'moves'; renderBody(); view(r.ply + 1); }, html: `${classIcon(r.cls, 14)} ${Math.floor(r.ply / 2) + 1}${r.color === 'w' ? '.' : '...'} ${r.san}` })))) : null,
      h('p', { class: 'small muted', style: { marginTop: '12px' } }, t('review.method')),
      h('button', { class: 'btn primary big', style: { marginTop: '6px' }, onclick: () => { mode = 'moves'; renderBody(); view(1, true); } }, t('review.start'))));
  }

  function retryMistakes() {
    if (!review) return;
    const mine = game.mode === 'local' ? null : game.userColor;
    const items = mine ? extractMistakes(review, fens, mine, { gameId: game.id, opponent: bot?.name || '' }) : [
      ...extractMistakes(review, fens, 'w', { gameId: game.id }), ...extractMistakes(review, fens, 'b', { gameId: game.id })];
    if (!items.length) { toast(t('review.noMistakes')); return; }
    addMistakes(items);
    location.hash = '#/mistakes';
  }

  const unbindKeys = bindNavKeys({ onFirst: () => view(0), onPrev: () => view(viewPly - 1), onNext: () => view(viewPly + 1, true), onLast: () => view(fens.length - 1), onFlip: flip });
  const onSpace = (e) => {
    if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof Element && e.target.matches('input, textarea, select, [contenteditable]')) return;
    e.preventDefault();
    if (!e.repeat) toggleAutoplay();
  };
  window.addEventListener('keydown', onSpace);
  const unbind = () => { unbindKeys(); window.removeEventListener('keydown', onSpace); };

  function showReady() {
    renderBody();
    view(0);
    const mine = game.mode === 'local' ? 'w' : game.userColor;
    const acc = review.accuracy[mine];
    setCoach(h('span', {}, acc >= 90 ? t('review.cGreat', { acc }) : acc >= 75 ? t('review.cGood', { acc }) : t('review.cWork', { acc: acc ?? '-' })));
  }

  let reviewPool = null;
  async function runReview() {
    // İnceleme hep Lite NNUE ile: tam motor 3-4 kat yavaş ve bellekten dolayı en fazla 2 işçi çalışır
    const flavor = 'lite';
    const progress = h('div', { class: 'progress' }, h('div', { style: { width: '0%' } }));
    const label = h('div', { class: 'small muted', style: { marginTop: '6px' } }, flavor === 'full' ? t('review.loadingFull') : t('review.loadingLite'));
    body.append(h('div', { style: { padding: '20px' } }, h('div', { class: 'row' }, h('div', { class: 'spinner' }), h('b', {}, t('review.coachWorking'))), h('div', { style: { marginTop: '14px' } }, progress, label)));
    setCoach(h('span', {}, t('review.coachIntro')));
    // Pozisyonlar birden çok Stockfish işçisine paylaştırılır (telefonda belirgin hızlanma)
    reviewPool = createReviewPool(flavor);
    try {
      const engine = reviewPool.engines[0];
      await engine.ready;
      if (destroyed) return;
      const depth = Number(settings.reviewDepth) || 14;
      label.textContent = `Stockfish 19 · ${t('review.depth')} ${depth}`;
      const result = await reviewGame({
        startFen: game.startFen, moves: game.moves, engines: reviewPool.engines, depth, signal,
        // 14 ve altı: yavaş cihazda da ~8 sn içinde biter; 16/18 (Derin) seçilirse süre sınırı yok
        budgetMs: depth <= 14 ? REVIEW_BUDGET_MS : null,
        onProgress: (i, n) => { progress.firstChild.style.width = `${Math.round((i / n) * 100)}%`; label.textContent = t('review.progress', { i, n }); },
      });
      if (!result || destroyed) return;
      review = result;
      updateGame(game.id, { review });
      const mine = game.mode === 'local' ? null : game.userColor;
      if (mine) {
        const acc = review.accuracy[mine];
        const brill = review.moves.filter((r) => r.color === mine && r.cls === 'brilliant').length;
        updateProfile((p) => {
          // Çok kısa oyunlar (8'den az kitap dışı hamle) rekor sayılmaz
          if (acc !== null && review.elo[mine] !== null && (!p.stats.bestAccuracy || acc > p.stats.bestAccuracy)) p.stats.bestAccuracy = acc;
          if (brill && !storage.get(`brillCounted:${game.id}`, false)) p.stats.brilliants += brill;
        });
        if (brill) storage.set(`brillCounted:${game.id}`, true);
        const added = addMistakes(extractMistakes(review, fens, mine, { gameId: game.id, opponent: bot?.name || '' }));
        if (added) toast(t('review.mistakesAdded', { n: added }));
        checkAchievements();
      }
      showReady();
    } catch (err) {
      console.error(err);
      if (destroyed) return;
      body.innerHTML = '';
      body.append(h('div', { style: { padding: '20px' } }, h('b', {}, t('review.failed')), h('p', { class: 'muted' }, String(err.message || err))));
    } finally {
      reviewPool?.release();
      reviewPool = null;
    }
  }

  view(0);
  if (review) showReady();
  else runReview();

  return () => { destroyed = true; stopAutoplay(); signal.cancelled = true; reviewPool?.release(); unbind(); board.destroy(); };
}
