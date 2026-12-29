// Oyun ekranı: bota, aynı cihazdaki veya aynı Wi-Fi'daki arkadaşa karşı oyun, saat, canlı koç, ipucu, geri alma, tehdit radarı, kör mod.
import { Chess } from '../../vendor/chess.js';
import { h, svgEl, storage, openModal, confirmModal, formatClock, sleep, toast, uciToMove } from '../util.js';
import { botById } from '../data/bots.js';
import { avatarEl, liveAvatar, userAvatarEl } from '../avatar.js';
import { createBoard, playerBar, EvalBar, MoveList, navControls, bindNavKeys } from '../components.js';
import { chooseBotMove } from '../botplayer.js';
import { getAnalysisEngine, createReviewPool, negate } from '../engine.js';
import { classify, reviewGame, renderComment } from '../review.js';
import { soundForMove, playSound } from '../sound.js';
import { ICONS, CLASSES, classIcon, clsName } from '../icons.js';
import { t, L } from '../i18n.js';
import { getSettings, getProfile, updateProfile, eloUpdate, saveGame, checkAchievements, markActivity } from '../store.js';
import { openingName } from '../data/openings.js';
import { refreshNav } from '../app.js';
import { versus } from '../scenes.js';
import { track } from '../missions.js';
import { attachGame, sendLan, isLinked, closeGame, leaveLan, offerRematch } from '../lan.js';
import { compareLines, readLine, lineOf } from '../lan-sync.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const reasonText = (r) => t(`reason.${r}`);
const ABANDON_MS = 30000; // rakip bu kadar süre dönmezse galibiyet istenebilir
const CLAIM_MS = 4000; // rakibin süresi bitti ama haberi gelmediyse

export function render(main) {
  const game = storage.get('current', null);
  if (!game || game.result) {
    main.append(h('div', { class: 'page card' }, h('h2', {}, t('game.noGame')), h('p', { class: 'muted' }, t('game.startNew')),
      h('a', { class: 'btn primary', href: '#/play' }, t('nav.play'))));
    return null;
  }
  const settings = getSettings();
  const bot = game.mode === 'bot' ? botById(game.botId) : null;
  const lan = game.mode === 'lan'; // aynı Wi-Fi'daki rakip
  if (!lan) leaveLan();
  const userColor = game.userColor;
  const opts = game.options || {};
  const chess = new Chess(game.startFen);
  const fens = [chess.fen()];
  const history = [];
  for (const uci of game.moves) {
    try {
      history.push(chess.move(uciToMove(uci)));
      fens.push(chess.fen());
    } catch {
      break;
    }
  }
  game.moves = history.map((m) => m.lan);

  let viewPly = fens.length - 1;
  let destroyed = false;
  let botToken = 0;
  let lastTick = null;
  const evals = [];
  const moveClasses = [];
  const comments = [];
  /** Geri alma veya ipucu kullanılan bot oyunu puansız olur (puan şişirmeyi önler). */
  function markAssisted() {
    if (game.mode !== 'bot' || game.assisted) return;
    game.assisted = true;
    save();
    toast(t('game.nowUnrated'));
  }
  let analysisChain = Promise.resolve();
  let analysisGen = 0;
  const needAnalysis = () => opts.coach || opts.evalBar;
  const analysisEngine = needAnalysis() ? getAnalysisEngine('lite') : null;

  // ---------- Arayüz ----------
  const page = h('div', { class: 'page' });
  main.append(page);
  const evalBar = opts.evalBar ? new EvalBar() : null;
  const boardWrap = h('div', { style: { position: 'relative' } });
  const oppColor = userColor === 'w' ? 'b' : 'w';
  const p = getProfile();
  const userName = lan ? game.myName : settings.username || t('common.you');
  const rival = game.mode === 'bot' ? liveAvatar(bot, 40) : null; // hamlelere yüz ifadesiyle karşılık veren rakip
  const topBar = rival
    ? playerBar({ avatar: rival.el, name: bot.name, rating: bot.elo, flagCc: bot.country, clock: !!game.tc, isWhiteClock: oppColor === 'w' })
    : lan ? playerBar({ avatar: userAvatarEl(game.oppName, 40), name: game.oppName, clock: !!game.tc, isWhiteClock: oppColor === 'w' })
    : playerBar({ avatar: userAvatarEl('S', 40), name: t('common.black'), clock: !!game.tc, isWhiteClock: false });
  const bottomBar = game.mode !== 'local'
    ? playerBar({ avatar: userAvatarEl(userName, 40), name: userName, rating: lan ? null : p.rating, clock: !!game.tc, isWhiteClock: userColor === 'w' })
    : playerBar({ avatar: userAvatarEl('B', 40), name: t('common.white'), clock: !!game.tc, isWhiteClock: true });
  const boardStack = h('div', { class: 'board-stack' }, topBar.el, boardWrap, bottomBar.el);
  const boardCol = h('div', { class: 'board-col' }, evalBar ? evalBar.el : null, boardStack);

  const coachBubble = h('div', { class: 'bubble' }, bot ? bot.hello : lan ? t('lan.hello', { name: game.oppName }) : t('game.localHello'));
  const coachBox = h('div', { class: 'coach-box' }, bot ? avatarEl(bot, 38) : lan ? userAvatarEl(game.oppName, 38) : h('span', { html: ICONS.learn, style: { width: '38px', height: '38px', color: '#d8ab62', display: 'inline-block' } }), coachBubble);
  const openingEl = h('div', { class: 'opening-name' }, t('game.startPos'));
  const moveList = new MoveList((ply) => view(ply));
  moveList.setStart(game.startFen);
  const sideBody = h('div', { class: 'side-body' }, moveList.el);

  const btn = (icon, label, fn, extra = {}) => h('button', { class: 'btn small', onclick: fn, title: label, ...extra, html: `${ICONS[icon]}<span>${label}</span>` });
  const hintBtn = opts.hints && game.mode === 'bot' ? btn('hint', t('game.hint'), showHint) : null;
  const undoBtn = opts.takebacks ? btn('undo', t('game.undo'), takeback) : null;
  const drawBtn = btn('handshake', t('game.draw'), offerDraw);
  const resignBtn = btn('flag', t('game.resign'), resign);
  const peekBtn = opts.blind ? btn('eye', t('game.peek'), () => {}, {}) : null;
  if (peekBtn) {
    const on = () => board.setPeek(true);
    const off = () => board.setPeek(false);
    peekBtn.addEventListener('pointerdown', on);
    peekBtn.addEventListener('pointerup', off);
    peekBtn.addEventListener('pointerleave', off);
  }
  const actionRow = h('div', { class: 'row wrap', style: { justifyContent: 'center', gap: '6px' } }, hintBtn, undoBtn, peekBtn, drawBtn, resignBtn);
  const nav = navControls({
    onFirst: () => view(0), onPrev: () => view(viewPly - 1), onNext: () => view(viewPly + 1), onLast: () => view(fens.length - 1),
    onFlip: () => { board.flip(); swapBars(); },
  });
  const modeTag = game.mode === 'bot'
    ? h('span', {}, t('game.vsBot', { name: bot.name }), game.tc ? h('span', { class: 'muted' }, ` · ${game.tc.label}`) : null)
    : h('span', {}, lan ? t('game.vsBot', { name: game.oppName }) : t('game.vsFriend'), game.tc ? h('span', { class: 'muted' }, ` · ${game.tc.label}`) : null);
  const linkTag = lan ? h('span', { class: 'tag' }, t('lan.connecting')) : null;
  const tags = h('div', { class: 'row', style: { gap: '4px', marginLeft: 'auto' } }, linkTag,
    opts.blind ? h('span', { class: 'tag' }, t('game.tagBlind')) : null, opts.threats ? h('span', { class: 'tag' }, t('game.tagRadar')) : null, opts.coach ? h('span', { class: 'tag gold' }, t('game.tagCoach')) : null);
  const side = h('div', { class: 'side-panel' },
    h('div', { class: 'side-head game-head', html: ICONS.play }, modeTag, tags),
    coachBox, openingEl, sideBody,
    h('div', { class: 'side-foot' }, nav, actionRow));
  page.append(h('div', { class: 'game-layout' }, boardCol, side));

  let barsSwapped = false;
  function syncLocalOrientation() {
    if (game.mode !== 'local' || settings.autoFlipLocal === false) return;
    board.setOrientation(chess.turn() === 'w' ? 'white' : 'black');
    if ((board.opts.orientation === 'black') !== barsSwapped) swapBars();
  }
  function swapBars() {
    barsSwapped = !barsSwapped;
    const [a, b2] = barsSwapped ? [bottomBar.el, topBar.el] : [topBar.el, bottomBar.el];
    boardStack.innerHTML = '';
    boardStack.append(a, boardWrap, b2);
    evalBar?.setFlipped(board.opts.orientation === 'black');
    refreshCaptured();
  }

  const board = createBoard(boardWrap, {
    orientation: userColor === 'w' ? 'white' : 'black',
    getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
    onMove: (from, to, promotion) => userMove(from, to, promotion),
  });
  if (game.mode === 'local') board.set({ premove: false });
  board.setBlind(!!opts.blind);
  evalBar?.setFlipped(userColor === 'b');

  // ---------- Yardımcılar ----------
  const whiteBar = () => (game.mode === 'local' ? bottomBar : (userColor === 'w' ? bottomBar : topBar));
  const blackBar = () => (game.mode === 'local' ? topBar : (userColor === 'b' ? bottomBar : topBar));

  function refreshCaptured() {
    const fen = fens[viewPly];
    whiteBar().setCaptured(fen, 'w');
    blackBar().setCaptured(fen, 'b');
  }

  function refreshClocks() {
    if (!game.tc) return;
    for (const [c, bar] of [['w', whiteBar()], ['b', blackBar()]]) {
      const ms = game.clocks[c];
      bar.clockEl.textContent = formatClock(ms);
      bar.clockEl.classList.toggle('active', !game.result && chess.turn() === c && history.length > 0);
      bar.clockEl.classList.toggle('low', ms < 20000);
    }
  }

  /** Görüntülenen pozisyonda kim oynayabilir: yalnızca güncel pozisyonda ve oyun sürerken. */
  function movableNow() {
    const turn = chess.turn();
    if (game.result || viewPly !== fens.length - 1) return { movable: null, turn };
    return { movable: game.mode === 'local' ? turn : userColor, turn };
  }

  function threatSquares(fen) {
    if (!opts.threats) return [];
    const c = new Chess(fen);
    const me = game.mode === 'local' ? c.turn() : userColor;
    const them = me === 'w' ? 'b' : 'w';
    const out = [];
    for (const row of c.board()) for (const pc of row) {
      if (!pc || pc.color !== me || pc.type === 'k') continue;
      const attackers = c.attackers(pc.square, them);
      if (!attackers.length) continue;
      const defenders = c.attackers(pc.square, me);
      const minAtt = Math.min(...attackers.map((s) => VAL[c.get(s).type]));
      if (!defenders.length || minAtt < VAL[pc.type]) out.push(pc.square);
    }
    return out;
  }

  function checkSquare(fen) {
    const c = new Chess(fen);
    if (!c.inCheck()) return null;
    return c.findPiece({ type: 'k', color: c.turn() })[0];
  }

  function view(ply, animate = true) {
    ply = Math.max(0, Math.min(fens.length - 1, ply));
    viewPly = ply;
    const last = ply > 0 ? history[ply - 1] : null;
    board.setPosition(fens[ply], { lastMove: last ? [last.from, last.to] : null, check: checkSquare(fens[ply]), animate, ...movableNow() });
    board.setArrows([]);
    board.setSquareClass('hint', []);
    board.setSquareClass('threat', threatSquares(fens[ply]));
    board.setBadge(last ? last.to : null, last ? moveClasses[ply - 1] : null);
    moveList.setCurrent(ply);
    refreshCaptured();
    updateEvalBar();
  }

  function updateEvalBar() {
    if (!evalBar) return;
    const e = evals[viewPly];
    if (!e) return;
    const turn = fens[viewPly].split(' ')[1];
    if (e.best.mate === 0) { evalBar.set({ mate: 0, winner: turn === 'w' ? 'b' : 'w' }); return; }
    evalBar.set(turn === 'w' ? e.best : negate(e.best));
  }

  function refreshMoveList() {
    moveList.set(history.map((m) => m.san), moveClasses);
    const name = openingName(history.map((m) => m.san));
    if (game.startFen === new Chess().fen()) openingEl.textContent = name ? L(name) : (history.length ? t('game.opening') : t('game.startPos'));
    else openingEl.textContent = t('game.customStart');
  }

  function save() {
    if (!game.result) storage.set('current', game);
  }

  // ---------- Hamleler ----------
  function applyMove(mv) {
    let m;
    try { m = chess.move(mv); } catch { return null; }
    const mover = m.color;
    history.push(m);
    fens.push(chess.fen());
    game.moves.push(m.lan);
    if (game.tc && history.length > 1) game.clocks[mover] += game.tc.inc;
    clearAsk();
    lastTick = performance.now();
    soundForMove(m, chess.inCheck());
    rivalReact(m);
    refreshMoveList();
    view(fens.length - 1);
    if (!game.result) syncLocalOrientation();
    save();
    queueAnalysis(fens.length - 1);
    if (!checkEnd()) {
      refreshClocks();
      if (game.mode === 'bot' && chess.turn() !== userColor) maybeBotMove();
    }
    return m;
  }

  /** Rakibin tepkisi yalnızca tahtada zaten görünen olaylara bağlıdır; hamlenin iyi mi kötü mü olduğunu ele vermez. */
  function rivalReact(m) {
    if (!rival || chess.isGameOver()) return;
    const mine = m.color === userColor;
    if (mine && m.captured === 'q') track('queen');
    if (m.captured === 'q') rival.react(mine ? 'sad' : 'happy', 1700);
    else if (mine && (chess.inCheck() || m.promotion)) rival.react('wow', 1300);
  }

  function userMove(from, to, promotion) {
    if (game.result || viewPly !== fens.length - 1) return;
    if (game.mode !== 'local' && chess.turn() !== userColor) return;
    playMine({ from, to, promotion });
  }

  /** Oyuncunun hamlesi; Wi-Fi oyununda rakibe de gider (bağlantı yoksa geri gelince eşitlenir). */
  function playMine(mv) {
    const m = applyMove(mv);
    if (!m) view(viewPly, false);
    else if (lan) sendLan({ t: 'move', id: game.id, rev: game.rev, ply: history.length, uci: m.lan, left: game.clocks?.[userColor] });
  }

  async function maybeBotMove() {
    if (game.result || game.mode !== 'bot' || chess.turn() === userColor) return;
    const my = ++botToken;
    const t0 = performance.now();
    let uci = null;
    try {
      const maxTime = game.tc ? Math.max(150, Math.min(3000, game.clocks[chess.turn()] / 25)) : Infinity;
      uci = await chooseBotMove(bot, chess, { maxTime });
    } catch (err) {
      console.error('Bot move failed:', err);
      toast(t('game.botEngineError'));
    }
    if (my !== botToken || destroyed || game.result) return;
    if (!uci) {
      const legal = chess.moves({ verbose: true });
      if (!legal.length) return;
      uci = legal[Math.floor(Math.random() * legal.length)].lan;
    }
    const minDelay = game.tc ? 250 : 450 + Math.random() * 600;
    const spent = performance.now() - t0;
    if (spent < minDelay) await sleep(minDelay - spent);
    if (my !== botToken || destroyed || game.result) return;
    applyMove(uciToMove(uci));
    playPremove();
  }

  /** Sıradaki ön hamleyi oynar; artık yasal değilse zincirin tamamı iptal edilir. */
  function playPremove() {
    const pre = board.shiftPremove();
    if (!pre) return;
    const legal = game.result || chess.turn() !== userColor ? [] : chess.moves({ square: pre.from, verbose: true }).filter((m) => m.to === pre.to);
    if (!legal.length) { board.cancelPremove(); return; }
    playMine({ from: pre.from, to: pre.to, promotion: legal.some((x) => x.promotion) ? 'q' : undefined });
  }

  // ---------- Canlı koç / değerlendirme ----------
  function queueAnalysis(ply) {
    if (!needAnalysis() || !analysisEngine) return;
    const gen = analysisGen;
    analysisChain = analysisChain.then(async () => {
      for (let i = 0; i <= ply; i++) {
        if (destroyed || gen !== analysisGen) return;
        if (evals[i] && evals[i].fen === fens[i]) continue;
        const fen = fens[i];
        if (!fen) return;
        const pos = new Chess(fen);
        let e;
        if (pos.isCheckmate()) e = { fen, best: { cp: null, mate: 0 }, second: null, bestMove: null, pv: [] };
        else if (pos.isDraw()) e = { fen, best: { cp: 0, mate: null }, second: null, bestMove: null, pv: [] };
        else {
          const res = await analysisEngine.analyse(fen, { depth: 12, multipv: 2 });
          if (destroyed || gen !== analysisGen || fens[i] !== fen) return;
          const l = res.lines;
          e = { fen, best: l[0] ? { cp: l[0].cp, mate: l[0].mate } : { cp: 0, mate: null }, second: l[1] ? { cp: l[1].cp, mate: l[1].mate } : null, bestMove: res.bestmove, pv: l[0]?.pv || [] };
        }
        evals[i] = e;
        if (i === viewPly) updateEvalBar();
        if (i >= 1 && opts.coach && !moveClasses[i - 1]) classifyUpTo(i);
      }
    }).catch((err) => console.error('Analiz hatası:', err));
  }

  function classifyUpTo(ply) {
    if (evals.slice(0, ply + 1).some((e) => !e)) return;
    const res = classify({ startFen: game.startFen, fens: fens.slice(0, ply + 1), played: history.slice(0, ply), evals: evals.slice(0, ply + 1) });
    const r = res.moves[ply - 1];
    moveClasses[ply - 1] = r.cls;
    comments[ply - 1] = r.comment;
    refreshMoveList();
    if (viewPly === ply) board.setBadge(r.to, r.cls);
    const mine = game.mode === 'local' || r.color === userColor;
    const c = CLASSES[r.cls];
    coachBubble.innerHTML = '';
    coachBubble.append(h('b', { class: 'cls', style: { color: c.color } }, svgEl(classIcon(r.cls, 18)), `${mine ? '' : `${t('game.opponent')}: `}${r.san} — ${clsName(r.cls)}`), h('br'),
      mine ? renderComment(r.comment) : (['mistake', 'blunder'].includes(r.cls) ? t('game.oppErred') : t('game.oppMoved')));
    if (mine && r.cls === 'brilliant') updateProfile((pr) => { pr.stats.brilliants += 1; });
  }

  // ---------- Saat ----------
  let flagged = null;
  const clockTimer = setInterval(() => {
    if (!game.tc || game.result || history.length === 0 || destroyed) return;
    const now = performance.now();
    // Wi-Fi oyununda bağlantı yokken saat durur
    if (lastTick === null || (lan && !isLinked())) lastTick = now;
    const turn = chess.turn();
    const before = game.clocks[turn];
    game.clocks[turn] -= lan ? Math.min(12000, now - lastTick) : now - lastTick;
    lastTick = now;
    // Son 10 saniyede her saniye tik sesi (yalnızca oyuncunun kendi saati)
    if ((game.mode === 'local' || turn === userColor) && before <= 10000 && Math.ceil(before / 1000) !== Math.ceil(game.clocks[turn] / 1000)) playSound('tick');
    if (game.clocks[turn] <= 0) {
      game.clocks[turn] = 0;
      // Rakibin süresini kendi cihazı bitirir; haberi gelmezse kısa süre sonra biz bitiririz
      if (lan && turn !== userColor) { flagged ??= now; if (!isLinked()) flagged = now; if (now - flagged < CLAIM_MS) { refreshClocks(); return; } }
      const other = turn === 'w' ? 'b' : 'w';
      finish(hasMatingMaterial(other) ? { winner: other, reason: 'timeout' } : { winner: null, reason: 'timeoutDraw' });
    }
    refreshClocks();
  }, 100);

  function hasMatingMaterial(color) {
    const pieces = chess.board().flat().filter((x) => x && x.color === color && x.type !== 'k');
    if (!pieces.length) return false;
    if (pieces.length === 1 && (pieces[0].type === 'n' || pieces[0].type === 'b')) return false;
    return true;
  }

  // ---------- Oyun sonu ----------
  function checkEnd() {
    if (chess.isCheckmate()) return finish({ winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'checkmate' });
    if (chess.isStalemate()) return finish({ winner: null, reason: 'stalemate' });
    if (chess.isInsufficientMaterial()) return finish({ winner: null, reason: 'insufficient' });
    if (chess.isThreefoldRepetition()) return finish({ winner: null, reason: 'repetition' });
    if (chess.isDrawByFiftyMoves()) return finish({ winner: null, reason: 'fifty' });
    return false;
  }

  /** remote: sonuç karşıdan geldi, geri gönderilmez. */
  function finish(result, remote = false) {
    if (game.result) return true;
    game.result = result;
    clearAsk();
    if (lan) {
      const message = { t: 'sync', id: game.id, ...lineOf(game) };
      closeGame(game, message);
      if (!remote) sendLan(message);
      refreshLink();
    }
    botToken++;
    board.set({ movable: null });
    board.cancelPremove();
    refreshClocks();
    const pr = getProfile();
    const ratingBefore = pr.rating;
    let ratingAfter = ratingBefore;
    let score = null;
    // Puansız: iki taraf da hamle yapmadan biten (chess.com'daki iptal) veya yardım alınan oyun
    let unrated = null;
    if (game.mode === 'bot') {
      score = result.winner === null ? 0.5 : result.winner === userColor ? 1 : 0;
      const early = history.length < 2;
      unrated = early ? 'early' : game.assisted ? 'assist' : null;
      if (!unrated) {
        const k = pr.ratingHistory.length < 10 ? 40 : 24;
        ratingAfter = eloUpdate(ratingBefore, bot.elo, score, k);
      }
      if (!early) {
        updateProfile((x) => {
          if (!unrated) {
            x.rating = ratingAfter;
            x.ratingHistory.push({ t: Date.now(), r: ratingAfter });
            if (x.ratingHistory.length > 500) x.ratingHistory.shift();
          }
          if (score === 1) { x.stats.wins++; x.beatenBots[bot.id] = { elo: bot.elo, country: bot.country, t: Date.now() }; } else if (score === 0) x.stats.losses++; else x.stats.draws++;
        });
      }
    }
    if (lan) score = result.winner === null ? 0.5 : result.winner === userColor ? 1 : 0;
    const pgn = buildPgn(result);
    saveGame({
      id: game.id, date: Date.now(), mode: game.mode, botId: game.botId, userColor, startFen: game.startFen, moves: game.moves.slice(),
      result, ratingBefore, ratingAfter, unrated, pgn, tc: game.tc ? game.tc.label : null,
      ...(lan ? { oppName: game.oppName } : {}),
    });
    storage.remove('current');
    markActivity();
    checkAchievements();
    refreshNav();
    if (score === 1) playSound('win'); else playSound('end');
    const mate = result.reason === 'checkmate';
    if (mate) board.showMate(chess.turn(), score === null ? null : score === 1);
    const rewarded = game.mode !== 'local' && history.length >= 2;
    // Mat sahnesi görünsün diye sonuç penceresi ve ödüller biraz daha geç gelir
    setTimeout(() => {
      if (!destroyed) showResult(result, ratingBefore, ratingAfter, score, unrated);
      if (!rewarded) return;
      track('game');
      if (bot && score === 1) track('win');
      if (bot && score === 1 && mate) track('mate');
      refreshNav();
    }, mate && board.anime ? 2300 : mate && settings.effects !== 'off' ? 1300 : 600);
    return true;
  }

  function buildPgn(result) {
    const c = new Chess(game.startFen);
    for (const m of history) c.move(m.san);
    const opponent = bot ? bot.name : game.oppName;
    const white = game.mode !== 'local' ? (userColor === 'w' ? userName : opponent) : t('common.white');
    const black = game.mode !== 'local' ? (userColor === 'b' ? userName : opponent) : t('common.black');
    const res = result.winner === 'w' ? '1-0' : result.winner === 'b' ? '0-1' : '1/2-1/2';
    c.setHeader('Event', 'XR Chess');
    c.setHeader('Date', new Date().toISOString().slice(0, 10).replace(/-/g, '.'));
    c.setHeader('White', white);
    c.setHeader('Black', black);
    c.setHeader('Result', res);
    if (game.startFen !== new Chess().fen()) { c.setHeader('SetUp', '1'); c.setHeader('FEN', game.startFen); }
    return c.pgn();
  }

  function showResult(result, rb, ra, score, unrated) {
    let title;
    if (game.mode !== 'local') title = score === 1 ? t('result.youWon') : score === 0 ? t('result.botWon', { name: bot ? bot.name.split(' ')[0] : game.oppName }) : t('result.draw');
    else title = result.winner === 'w' ? t('result.whiteWon') : result.winner === 'b' ? t('result.blackWon') : t('result.draw');
    const diff = ra - rb;
    const you = h('div', { class: `p ${score === 1 ? 'win' : ''}` }, userAvatarEl(userName, 64), h('div', {}, userName), game.mode === 'bot' ? h('div', { class: 'muted' }, unrated ? `${ra} (${t('result.unrated')})` : `${ra} (${diff >= 0 ? '+' : ''}${diff})`) : null);
    const rivalBig = game.mode === 'bot' ? liveAvatar(bot, 64) : null;
    const them = rivalBig ? h('div', { class: `p ${score === 0 ? 'win' : ''}` }, rivalBig.el, h('div', {}, bot.name), h('div', { class: 'muted' }, bot.elo))
      : lan ? h('div', { class: `p ${score === 0 ? 'win' : ''}` }, userAvatarEl(game.oppName, 64), h('div', {}, game.oppName)) : null;
    if (bot) coachBubble.textContent = score === 1 ? bot.lose : score === 0 ? bot.win : t('result.drawChat');
    // Kazanırsa sevinir; kaybederse önce üzülür, sonra el sallayıp tebrik eder
    rival?.react(score === 1 ? 'sad' : 'happy', score === 0.5 ? 1500 : 0);
    if (score === 0) rivalBig?.react('happy', 0);
    else if (score === 1) rivalBig?.react('sad', 1700).then(() => setTimeout(rivalBig.greet, 1700));
    else rivalBig?.greet();
    const quick = buildQuickReview();
    openModal({
      title: h('div', {}, h('div', { class: 'result-title' }, title), h('div', { class: 'result-sub' }, reasonText(result.reason))),
      body: h('div', {}, them ? h('div', { class: 'result-players' }, you, h('div', { class: 'vs' }, 'vs'), them) : null,
        unrated ? h('p', { class: 'muted unrated-note' }, t(unrated === 'early' ? 'result.unratedEarly' : 'result.unratedAssist')) : null, quick.el),
      onClose: quick.cancel,
      actions: [
        { label: `⭐ ${t('result.review')}`, primary: true, big: true, onClick: () => { location.hash = `#/review/${game.id}`; } },
        result.reason === 'checkmate' && board.anime ? { label: t('result.replay'), onClick: () => replayMate(() => showResult(result, rb, ra, score, unrated)) } : null,
        ...(lan ? [
          { label: t('result.rematch'), onClick: offerRematch, keepOpen: true },
          { label: t('lan.leave'), onClick: () => { leaveLan(); location.hash = '#/lan'; } },
        ] : [
          { label: t(game.mode === 'bot' ? 'result.rematch' : 'result.newGame'), onClick: rematch },
          { label: t('result.newBot'), onClick: () => { location.hash = '#/play'; } },
        ]),
      ],
    });
  }

  /** Mat hamlesini ağır çekimde yeniden oynatır, sonra sonuç penceresini geri açar. */
  async function replayMate(reopen) {
    const last = history[history.length - 1];
    board.setPosition(fens[fens.length - 2], { animate: false });
    await sleep(420);
    if (destroyed) return;
    board.setSlow(2.2);
    board.setPosition(fens[fens.length - 1], { lastMove: [last.from, last.to], check: checkSquare(fens[fens.length - 1]) });
    board.showMate(chess.turn(), game.mode === 'local' ? null : game.result.winner === userColor);
    await sleep(4300);
    if (destroyed) return;
    board.setSlow(1);
    reopen();
  }

  /** Oyun sonu ön değerlendirme: hızlı (Lite, derinlik 10) analizle isabet ve hamle sınıfları. */
  function buildQuickReview() {
    const signal = { cancelled: false };
    const prog = h('div', { class: 'progress' }, h('div', { style: { width: '0%' } }));
    const el = h('div', { class: 'quick-review' },
      h('div', { class: 'row', style: { gap: '8px', marginBottom: '10px' } }, h('div', { class: 'spinner', style: { width: '18px', height: '18px' } }), h('b', {}, t('quick.title'))),
      prog);
    if (game.moves.length < 2) { el.remove(); return { el: null, cancel: () => {} }; }
    const pool = createReviewPool('lite');
    (async () => {
      try {
        const rv = await reviewGame({
          startFen: game.startFen, moves: game.moves, engines: pool.engines, depth: 10, budgetMs: 4000, signal,
          onProgress: (i, n) => { prog.firstChild.style.width = `${Math.round((i / n) * 100)}%`; },
        });
        if (!rv || signal.cancelled) return;
        const keyCls = ['brilliant', 'great', 'best', 'mistake', 'miss', 'blunder'];
        const mine = game.mode === 'local' ? 'w' : userColor;
        el.innerHTML = '';
        el.append(
          h('div', { class: 'row', style: { justifyContent: 'center', gap: '8px', marginBottom: '8px' } }, h('b', {}, t('quick.title')), h('span', { class: 'tag' }, t('quick.preliminary'))),
          h('div', { class: 'qr-acc' },
            h('div', {}, h('div', { class: 'num' }, rv.accuracy.w ?? '-'), h('div', { class: 'lbl' }, `${t('common.white')} · ${t('review.accuracy')}`)),
            h('div', { class: 'muted' }, 'vs'),
            h('div', {}, h('div', { class: 'num' }, rv.accuracy.b ?? '-'), h('div', { class: 'lbl' }, `${t('common.black')} · ${t('review.accuracy')}`))),
          h('div', { class: 'qr-cls' }, keyCls.filter((c) => rv.counts[mine][c]).map((c) => h('span', { title: clsName(c), style: { color: CLASSES[c].color } }, svgEl(classIcon(c, 18)), rv.counts[mine][c]))),
          h('p', { class: 'small muted', style: { margin: '10px 0 0', textAlign: 'center' } }, quickComment(rv.accuracy[mine], rv.counts[mine])));
      } catch (err) {
        if (signal.cancelled) return;
        console.error(err);
        el.innerHTML = '';
        el.append(h('div', { class: 'small muted' }, t('quick.failed')));
      } finally {
        pool.release(); // yardımcı Stockfish işçileri kapatılır (bellek)
      }
    })();
    return { el, cancel: () => { signal.cancelled = true; pool.release(); } };
  }

  function quickComment(acc, counts) {
    if ((counts.brilliant || 0) > 0) return t('quick.cBrilliant');
    if ((counts.blunder || 0) >= 2) return t('quick.cBlunders', { n: counts.blunder });
    if (acc >= 90) return t('quick.cGreat', { acc });
    if (acc >= 75) return t('quick.cGood', { acc });
    return t('quick.cWork', { acc: acc ?? '-' });
  }

  function rematch() {
    const next = {
      ...game, id: `g${Date.now()}`, moves: [], result: null, startedAt: Date.now(), assisted: false,
      userColor: game.mode === 'bot' ? (userColor === 'w' ? 'b' : 'w') : 'w',
      clocks: game.tc ? { w: game.tc.base, b: game.tc.base } : null,
    };
    storage.set('current', next);
    if (location.hash === '#/game') window.dispatchEvent(new HashChangeEvent('hashchange'));
    else location.hash = '#/game';
  }

  // ---------- Eylemler ----------
  async function showHint() {
    if (game.result || chess.turn() !== userColor) { toast(t('game.hintOnlyYourTurn')); return; }
    hintBtn.disabled = true;
    try {
      const engine = getAnalysisEngine('lite');
      const fen = chess.fen();
      const res = await engine.analyse(fen, { depth: 14, multipv: 1 });
      if (destroyed || chess.fen() !== fen || !res.bestmove) return;
      markAssisted();
      const from = res.bestmove.slice(0, 2);
      board.setSquareClass('hint', [from]);
      board.setArrows([{ from, to: res.bestmove.slice(2, 4), color: 'teal' }]);
      coachBubble.textContent = new Chess(fen).get(from).type === 'p' ? t('game.hintPawn') : t('game.hintPiece');
    } catch (err) {
      toast(t('game.hintFailed'));
      console.error(err);
    } finally {
      if (hintBtn) hintBtn.disabled = false;
    }
  }

  function takeback() {
    if (game.result || !history.length) return;
    if (lan) { requestUndo(); return; }
    let n = 1;
    // Bota karşı sıra kullanıcıdaysa son bot hamlesi + kullanıcı hamlesi geri alınır
    if (game.mode === 'bot') n = Math.min(history.length, chess.turn() === userColor ? 2 : 1);
    undoPlies(n);
    coachBubble.textContent = t('game.undone');
    markAssisted();
    if (game.mode === 'bot' && chess.turn() !== userColor) maybeBotMove();
  }

  /** Son n yarım hamleyi siler ve ekranı tazeler. */
  function undoPlies(n) {
    board.cancelPremove();
    botToken++;
    analysisGen++;
    analysisChain = Promise.resolve();
    analysisEngine?.stop();
    for (let i = 0; i < n; i++) {
      chess.undo();
      history.pop();
      fens.pop();
      game.moves.pop();
    }
    evals.length = Math.min(evals.length, fens.length);
    moveClasses.length = Math.min(moveClasses.length, history.length);
    comments.length = moveClasses.length;
    refreshMoveList();
    view(fens.length - 1, false);
    syncLocalOrientation();
    save();
    refreshClocks();
    queueAnalysis(fens.length - 1);
  }

  async function offerDraw() {
    if (game.result) return;
    if (game.mode === 'local') {
      if (await confirmModal(t('game.drawConfirm'), t('game.drawAccept'))) finish({ winner: null, reason: 'agreement' });
      return;
    }
    if (lan) { requestDraw(); return; }
    if (history.length < 20) { coachBubble.textContent = `${bot.name.split(' ')[0]}: ${t('game.drawTooEarly')}`; return; }
    try {
      const res = await getAnalysisEngine('lite').analyse(chess.fen(), { depth: 12 });
      const l = res.lines[0];
      if (!l || game.result || destroyed) return;
      // Bot açısından değerlendirme
      const botPov = chess.turn() === userColor ? negate(l) : l;
      const botEval = botPov.mate !== null ? (botPov.mate > 0 ? 9999 : -9999) : botPov.cp;
      if (botEval <= 30) { toast(t('game.drawAccepted')); finish({ winner: null, reason: 'agreement' }); } else coachBubble.textContent = `${bot.name.split(' ')[0]}: ${t('game.drawDeclined')}`;
    } catch (err) {
      console.error(err);
    }
  }

  async function resign() {
    if (game.result) return;
    if (game.mode === 'local') {
      if (await confirmModal(t('game.resignSide', { side: chess.turn() === 'w' ? t('common.white') : t('common.black') }), t('game.resign'))) finish({ winner: chess.turn() === 'w' ? 'b' : 'w', reason: 'resign' });
      return;
    }
    if (settings.confirmResign && !(await confirmModal(t('game.resignConfirm'), t('game.resign')))) return;
    finish({ winner: oppColor, reason: 'resign' });
  }

  // ---------- Wi-Fi rakibi ----------
  let askKind = null; // baloncukta bekleyen teklif: 'draw' | 'undo'
  let offered = null; // benim bekleyen teklifim
  let awayTimer = 0;

  /** Rakibin teklifini baloncukta iki düğmeyle sorar: tahtayı kapatmaz, saat işlerken oyunu bölmez. */
  function ask(kind, text, onYes) {
    askKind = kind;
    const answer = (yes) => { clearAsk(); if (yes) onYes(); else sendLan({ t: 'no', id: game.id, what: kind }); };
    coachBubble.replaceChildren(h('div', {}, text), h('div', { class: 'row', style: { gap: '6px', marginTop: '8px' } },
      h('button', { class: 'btn small primary', onclick: () => answer(true) }, t('lan.accept')), h('button', { class: 'btn small', onclick: () => answer(false) }, t('lan.decline'))));
  }
  function clearAsk() {
    offered = null;
    if (!askKind) return;
    askKind = null;
    coachBubble.textContent = '';
  }
  function offer(kind, text) {
    if (!isLinked()) { toast(t('lan.lost')); return; }
    offered = kind;
    coachBubble.textContent = text;
    sendLan({ t: kind, id: game.id, ply: history.length });
  }
  function requestDraw() {
    if (askKind === 'draw') { clearAsk(); finish({ winner: null, reason: 'agreement' }); return; } // ikisi de istiyor
    offer('draw', t('lan.drawSent'));
  }
  function requestUndo() {
    if (!history.some((m) => m.color === userColor)) return;
    offer('undo', t('lan.undoSent'));
  }

  function refreshLink() {
    if (!lan) return;
    const on = isLinked();
    linkTag.textContent = t(on ? 'lan.on' : game.result ? 'lan.off' : 'lan.connecting');
    linkTag.classList.toggle('gold', on);
    clearTimeout(awayTimer);
    if (on || game.result) { if (awayNote) { awayNote = false; coachBubble.textContent = game.result ? '' : t('lan.back', { name: game.oppName }); } return; }
    awayNote = true;
    coachBubble.textContent = t('lan.away', { name: game.oppName });
    if (history.length) awayTimer = setTimeout(() => {
      coachBubble.append(h('div', { style: { marginTop: '8px' } }, h('button', { class: 'btn small', onclick: () => finish({ winner: userColor, reason: 'abandon' }) }, t('lan.claim'))));
    }, ABANDON_MS);
  }
  let awayNote = false;

  const sendSync = () => sendLan({ t: 'sync', id: game.id, ...lineOf(game) });
  function setRivalClock(ms) {
    if (game.tc && Number.isFinite(ms)) game.clocks[oppColor] = Math.max(0, Math.min(24 * 3600000, ms));
  }

  /** Karşı tarafın oyun hâlini bizimkiyle birleştirir (kurallar: lan-sync.js). */
  function merge(m) {
    const theirs = readLine(m, game.id);
    if (!theirs) return;
    if (game.result) { if (!theirs.result) sendSync(); return; }
    const verdict = compareLines(game, theirs);
    if (verdict === 'give') { if (theirs.result) finish(theirs.result, true); else sendSync(); return; }
    if (verdict === 'broken') { console.error('Oyunlar uyuşmuyor'); toast(t('lan.broken'), '', 5000); return; }
    if (theirs.rev !== game.rev) {
      let same = 0;
      while (same < game.moves.length && game.moves[same] === theirs.moves[same]) same++;
      game.rev = theirs.rev;
      if (same < game.moves.length) { undoPlies(game.moves.length - same); coachBubble.textContent = t('lan.undone'); }
    }
    for (const uci of theirs.moves.slice(game.moves.length)) if (!game.result) applyMove(uciToMove(uci));
    setRivalClock(theirs.clocks?.[oppColor]);
    save();
    if (theirs.result && !game.result) finish(theirs.result, true);
    else if (!game.result) playPremove();
    refreshClocks();
  }

  function onLanMessage(m) {
    if (m.t === 'bye') {
      if (!game.result) finish({ winner: userColor, reason: 'abandon' }, true);
      leaveLan();
      return;
    }
    if (m.id !== game.id) return;
    if (m.t === 'sync' || m.t === 'start') { merge(m); return; }
    if (game.result) { sendSync(); return; }
    if (m.t === 'move') {
      // Sıradaki hamle değilse aradaki bir mesaj kaçmıştır: bütün oyun istenir
      const legal = m.rev === game.rev && m.ply === history.length + 1 && chess.turn() === oppColor && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m.uci);
      if (!legal || !applyMove(uciToMove(m.uci))) { sendSync(); return; }
      setRivalClock(m.left);
      flagged = null;
      save();
      refreshClocks();
      if (!game.result) playPremove();
    } else if (m.t === 'draw') {
      if (offered === 'draw') finish({ winner: null, reason: 'agreement' });
      else ask('draw', t('lan.drawAsk', { name: game.oppName }), () => finish({ winner: null, reason: 'agreement' }));
    } else if (m.t === 'undo' && opts.takebacks && m.ply === history.length) {
      ask('undo', t('lan.undoAsk', { name: game.oppName }), () => {
        undoPlies(Math.min(history.length, chess.turn() === oppColor ? 2 : 1));
        game.rev++;
        save();
        sendSync();
      });
    } else if (m.t === 'no' && offered === m.what) {
      offered = null;
      coachBubble.textContent = t(m.what === 'draw' ? 'lan.drawNo' : 'lan.undoNo', { name: game.oppName });
    }
  }
  const detach = lan ? attachGame({ onMessage: onLanMessage, onLink: (on) => { lastTick = null; refreshLink(); if (on) sendSync(); } }) : null;

  // ---------- Başlat ----------
  refreshMoveList();
  view(fens.length - 1, false);
  refreshClocks();
  // Yeni oyun: kapışma sahnesi, ardından taşlar dizilir. Bot beyazsa sahne bitmeden oynamaz.
  const opening = history.length === 0 && (bot || lan) ? versus(boardWrap, { bot, opponent: game.oppName, name: userName, rating: lan ? '' : p.rating }) : Promise.resolve();
  if (history.length === 0) opening.then(() => { if (destroyed) return; playSound('start'); if (!history.length) board.playIntro(); rival?.greet(); });
  queueAnalysis(fens.length - 1);
  const unbind = bindNavKeys({
    onFirst: () => view(0), onPrev: () => view(viewPly - 1), onNext: () => view(viewPly + 1), onLast: () => view(fens.length - 1),
    onFlip: () => { board.flip(); swapBars(); },
  });
  opening.then(() => { if (!destroyed && game.mode === 'bot' && chess.turn() !== userColor) maybeBotMove(); });

  return () => {
    destroyed = true;
    detach?.();
    clearTimeout(awayTimer);
    botToken++;
    analysisGen++;
    clearInterval(clockTimer);
    unbind();
    analysisEngine?.stop();
    board.destroy();
    save();
  };
}
