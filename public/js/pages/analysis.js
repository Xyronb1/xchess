// Analiz Tahtası: serbest hamle, Stockfish 19 ile canlı çoklu varyant, PGN/FEN içe-dışa aktarma.
import { Chess, validateFen } from '../../vendor/chess.js';
import { h, toast, download } from '../util.js';
import { createBoard, EvalBar, MoveList, navControls, bindNavKeys } from '../components.js';
import { getAnalysisEngine, formatScore, negate } from '../engine.js';
import { getGame, getSettings } from '../store.js';
import { ICONS } from '../icons.js';
import { soundForMove } from '../sound.js';
import { openingName } from '../data/openings.js';
import { t, L } from '../i18n.js';

export function render(main, { query }) {
  const settings = getSettings();
  let startFen = new Chess().fen();
  let moves = []; // chess.js hamle nesneleri
  let fens = [startFen];
  let viewPly = 0;
  let engineOn = true;
  let destroyed = false;
  let searchToken = 0;

  const gameId = query.get('game');
  if (gameId) {
    const g = getGame(gameId);
    if (g) loadLine(g.startFen, g.moves.map((u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })));
  } else if (query.get('fen')) {
    const v = validateFen(query.get('fen'));
    if (v.ok) loadLine(query.get('fen'), []);
  }

  function loadLine(fen, list) {
    const c = new Chess(fen);
    startFen = c.fen();
    moves = [];
    fens = [startFen];
    for (const mv of list) {
      try { moves.push(c.move(mv)); fens.push(c.fen()); } catch { break; }
    }
    viewPly = fens.length - 1;
  }

  const page = h('div', { class: 'page' });
  main.append(page);
  const evalBar = new EvalBar();
  const boardWrap = h('div');
  const linesEl = h('div', { class: 'engine-lines' });
  const engineHead = h('div', { class: 'small muted', style: { padding: '8px 12px' } }, t('an.preparing'));
  const openingEl = h('div', { class: 'opening-name' }, '');
  const moveList = new MoveList((ply) => view(ply));
  const pgnArea = h('textarea', { placeholder: t('an.pastePlaceholder') });
  const engineToggle = h('label', { class: 'toggle', style: { padding: '4px 10px' } }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { engineOn = e.target.checked; analyse(); } }), t('an.engine'));

  const side = h('div', { class: 'side-panel' },
    h('div', { class: 'side-head', html: ICONS.analysis }, h('span', {}, t('nav.analysis')), h('div', { style: { marginLeft: 'auto' } }, engineToggle)),
    engineHead, linesEl, openingEl,
    h('div', { class: 'side-body' }, moveList.el),
    h('div', { class: 'side-foot' },
      navControls({ onFirst: () => view(0), onPrev: () => view(viewPly - 1), onNext: () => view(viewPly + 1), onLast: () => view(fens.length - 1), onFlip: () => { board.flip(); evalBar.setFlipped(board.opts.orientation === 'black'); } }),
      pgnArea,
      h('div', { class: 'row wrap', style: { gap: '6px', justifyContent: 'center' } },
        h('button', { class: 'btn small', onclick: importText, html: `${ICONS.upload}<span>${t('an.load')}</span>` }),
        h('button', { class: 'btn small', onclick: copyFen, html: `${ICONS.copy}<span>FEN</span>` }),
        h('button', { class: 'btn small', onclick: exportPgn, html: `${ICONS.download}<span>PGN</span>` }),
        h('button', { class: 'btn small', onclick: () => { loadLine(new Chess().fen(), []); refresh(); }, html: `${ICONS.retry}<span>${t('an.reset')}</span>` }),
        h('a', { class: 'btn small primary', onclick: (e) => { e.preventDefault(); location.hash = `#/play?fen=${encodeURIComponent(fens[viewPly])}`; }, href: '#/play', html: `${ICONS.bot}<span>${t('an.playBot')}</span>` }))));
  page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, evalBar.el, h('div', { class: 'board-stack' }, boardWrap)), side));

  const board = createBoard(boardWrap, {
    movable: 'both',
    getDests: (sq) => new Chess(fens[viewPly]).moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
    onMove: (from, to, promotion) => userMove({ from, to, promotion }),
  });

  const engine = getAnalysisEngine(settings.analysisEngine === 'full' ? 'full' : 'lite');

  function userMove(mv) {
    const c = new Chess(fens[viewPly]);
    let m;
    try { m = c.move(mv); } catch { view(viewPly); return; }
    // İleriki hamle aynıysa sadece ilerle, değilse yeni varyant (sonrası silinir)
    if (moves[viewPly] && moves[viewPly].lan === m.lan) { view(viewPly + 1); return; }
    moves = moves.slice(0, viewPly);
    fens = fens.slice(0, viewPly + 1);
    moves.push(m);
    fens.push(c.fen());
    soundForMove(m, c.inCheck());
    refresh();
  }

  function refresh() {
    moveList.setStart(startFen);
    moveList.set(moves.map((m) => m.san));
    view(fens.length - 1);
  }

  function view(ply) {
    ply = Math.max(0, Math.min(fens.length - 1, ply));
    const forward = ply === viewPly + 1;
    viewPly = ply;
    const c = new Chess(fens[ply]);
    const last = ply > 0 ? moves[ply - 1] : null;
    board.setPosition(fens[ply], { lastMove: last ? [last.from, last.to] : null, check: c.inCheck() ? c.findPiece({ type: 'k', color: c.turn() })[0] : null });
    if (forward && c.isCheckmate()) board.showMate(c.turn());
    board.set({ movable: 'both', turn: c.turn() });
    moveList.setCurrent(ply);
    openingEl.textContent = startFen === new Chess().fen() ? L(openingName(moves.slice(0, ply).map((m) => m.san)) || '') : t('an.custom');
    analyse();
  }

  async function analyse() {
    const my = ++searchToken;
    engine.stop();
    board.setArrows([]);
    if (!engineOn) { linesEl.innerHTML = ''; engineHead.textContent = t('an.engineOff'); return; }
    const fen = fens[viewPly];
    const c = new Chess(fen);
    if (c.isGameOver()) {
      linesEl.innerHTML = '';
      engineHead.textContent = c.isCheckmate() ? t('an.mate') : t('result.draw');
      evalBar.set(c.isCheckmate() ? { mate: 0, winner: c.turn() === 'w' ? 'b' : 'w' } : { cp: 0, mate: null });
      return;
    }
    try { await engine.ready; } catch { engineHead.textContent = t('an.engineFail'); return; }
    if (my !== searchToken || destroyed) return;
    engineHead.textContent = `${engine.flavor === 'full' ? 'Stockfish 19 NNUE' : 'Stockfish 19 Lite'} · ${t('an.calculating')}`;
    let lastRender = 0;
    engine.analyse(fen, {
      depth: 24, multipv: 2,
      onInfo: (info, lines) => {
        if (my !== searchToken || destroyed) return;
        // Motor saniyede onlarca satır gönderir; listeyi en fazla ~5 kez/sn yeniden çiz
        // (önceden multipv 1 satırlarında sınır yoktu, telefonda arayüzü kasıyordu)
        const now = performance.now();
        if (now - lastRender < 200) return;
        lastRender = now;
        renderLines(fen, lines, info.depth);
      },
    }).then((res) => {
      if (my !== searchToken || destroyed) return;
      if (res.lines.length) renderLines(fen, res.lines, res.lines[0].depth, true);
    }).catch(() => {});
  }

  function renderLines(fen, lines, depth, final = false) {
    const turn = fen.split(' ')[1];
    engineHead.textContent = `${engine.flavor === 'full' ? 'Stockfish 19 NNUE' : 'Stockfish 19 Lite'} · ${t('review.depth')} ${depth}${final ? '' : '...'}`;
    linesEl.innerHTML = '';
    const arrows = [];
    lines.forEach((l, i) => {
      const white = turn === 'w' ? l : negate(l);
      const c = new Chess(fen);
      const sans = [];
      for (const u of l.pv.slice(0, 10)) {
        try { sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; }
      }
      const negative = white.mate !== null ? white.mate < 0 : white.cp < 0;
      linesEl.append(h('div', { class: 'ln', style: { cursor: 'pointer' }, title: t('an.playThis'), onclick: () => userMove({ from: l.move.slice(0, 2), to: l.move.slice(2, 4), promotion: l.move[4] }) },
        h('span', { class: `sc ${negative ? 'neg' : ''}` }, formatScore(white, true)), h('span', {}, sans.join(' '))));
      // En iyi hamle kalın, ikinci öneri ince ok (ikincisi altta kalsın diye başa eklenir)
      if (l.move) {
        const arrow = { from: l.move.slice(0, 2), to: l.move.slice(2, 4), color: 'engine', opacity: i === 0 ? 0.9 : 0.55, width: i === 0 ? 0.24 : 0.1 };
        if (i === 0) arrows.push(arrow); else arrows.unshift(arrow);
      }
      if (i === 0) evalBar.set(white);
    });
    board.setArrows(arrows);
  }

  function importText() {
    const text = pgnArea.value.trim();
    if (!text) { toast(t('an.pasteFirst')); return; }
    const v = validateFen(text);
    if (v.ok) { loadLine(text, []); refresh(); toast(t('an.fenLoaded')); return; }
    try {
      const c = new Chess();
      c.loadPgn(text);
      const hist = c.history({ verbose: true });
      const headerFen = c.getHeaders().FEN;
      loadLine(headerFen || new Chess().fen(), hist.map((m) => ({ from: m.from, to: m.to, promotion: m.promotion })));
      refresh();
      toast(t('an.pgnLoaded', { n: hist.length }));
    } catch (err) {
      toast(`${t('an.badInput')}: ${String(err.message || err).slice(0, 80)}`);
    }
  }

  async function copyFen() {
    const fen = fens[viewPly];
    pgnArea.value = fen;
    try { await navigator.clipboard.writeText(fen); toast(t('an.fenCopied')); } catch { toast(t('an.fenWritten')); }
  }

  function exportPgn() {
    const c = new Chess(startFen);
    for (const m of moves) c.move(m.san);
    if (startFen !== new Chess().fen()) { c.setHeader('SetUp', '1'); c.setHeader('FEN', startFen); }
    c.setHeader('Event', 'XR Chess Analysis');
    download('xchess-analysis.pgn', c.pgn());
  }

  const unbind = bindNavKeys({ onFirst: () => view(0), onPrev: () => view(viewPly - 1), onNext: () => view(viewPly + 1), onLast: () => view(fens.length - 1), onFlip: () => board.flip() });
  refresh();
  return () => { destroyed = true; searchToken++; engine.stop(); unbind(); board.destroy(); };
}
