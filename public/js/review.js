// Oyun incelemesi (koç): her hamleyi Stockfish ile analiz edip Brilliant'tan Büyük Hata'ya sınıflandırır.
import { Chess } from '../vendor/chess.js';
import { expectedPoints, negate, formatScore } from './engine.js';
import { bookPrefixes, openingName } from './data/openings.js';
import { t, L } from './i18n.js';

const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** Bir pozisyonu, oyun bitmişse motor yerine kurallarla değerlendirir. */
function terminalEval(chess) {
  if (chess.isCheckmate()) return { cp: null, mate: 0 }; // sıra gelen taraf mat oldu
  if (chess.isDraw() || chess.isStalemate()) return { cp: 0, mate: null };
  return null;
}

/** Hamle yapan açısından beklenen puan; mat 0 → kaybetti. */
function ep(score) {
  if (score && score.mate === 0) return 0;
  return expectedPoints(score);
}

function materialOf(chess, color) {
  let sum = 0;
  for (const row of chess.board()) for (const p of row) if (p) sum += (p.color === color ? 1 : -1) * VALUES[p.type];
  return sum;
}

/**
 * Fedakârlık miktarı: hamleden önceki malzeme ile, motorun ana varyantında rakibin cevabı
 * ve bizim karşılığımızdan (2 yarım hamle) sonraki malzeme farkı. Rakibin ilk cevabı bir alma olmalı.
 */
function sacrificeValue(fenBefore, move, pvAfter, moverColor) {
  const pv = pvAfter || [];
  if (!pv.length) return 0;
  const c = new Chess(fenBefore);
  const base = materialOf(c, moverColor);
  c.move(move);
  const victim = c.get(pv[0].slice(2, 4));
  if (!victim || victim.color !== moverColor || victim.type === 'p') return 0;
  for (const uci of pv.slice(0, 2)) {
    try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
  }
  return base - materialOf(c, moverColor);
}
function legalMoveCount(fen) {
  return new Chess(fen).moves().length;
}

function sanOf(fen, uci) {
  if (!uci) return null;
  try {
    const c = new Chess(fen);
    return c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return uci;
  }
}

function pvToSan(fen, pv, max = 4) {
  const c = new Chess(fen);
  const out = [];
  for (const uci of (pv || []).slice(0, max)) {
    try { out.push(c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san); } catch { break; }
  }
  return out.join(' ');
}

/**
 * Hamle isabeti (Lichess formülü): hamle öncesi/sonrası kazanma yüzdesi farkından.
 * +1 "belirsizlik payı" Lichess'teki gibi eklenir.
 */
export function accuracyFromWin(wpBefore, wpAfter) {
  if (wpAfter >= wpBefore) return 100;
  const acc = 103.1668100711649 * Math.exp(-0.04354415386753951 * (wpBefore - wpAfter)) - 3.166924740191411 + 1;
  return Math.max(0, Math.min(100, acc));
}

function stdev(xs) {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length);
}

/**
 * Oyun isabeti: Lichess'in algoritması. Kayan pencerelerdeki oynaklık (standart sapma) ile
 * ağırlıklandırılmış ortalama ve harmonik ortalamanın ortalaması.
 * @param {number[]} whiteWin her pozisyon için beyazın kazanma yüzdesi (0-100)
 * @param {'w'|'b'} startColor ilk hamleyi yapan taraf
 */
export function lichessAccuracy(whiteWin, startColor = 'w') {
  const n = whiteWin.length;
  if (n < 2) return { w: null, b: null };
  const windowSize = Math.min(8, Math.max(2, Math.floor(n / 10)));
  const windows = [];
  const first = whiteWin.slice(0, windowSize);
  for (let i = 0; i < Math.min(windowSize, n) - 2; i++) windows.push(first);
  for (let i = 0; i + windowSize <= n; i++) windows.push(whiteWin.slice(i, i + windowSize));
  const weights = windows.map((xs) => Math.min(12, Math.max(0.5, stdev(xs))));
  const per = { w: [], b: [] };
  for (let i = 0; i < n - 1; i++) {
    const color = (i % 2 === 0) === (startColor === 'w') ? 'w' : 'b';
    const before = color === 'w' ? whiteWin[i] : 100 - whiteWin[i];
    const after = color === 'w' ? whiteWin[i + 1] : 100 - whiteWin[i + 1];
    per[color].push({ acc: accuracyFromWin(before, after), w: weights[Math.min(i, weights.length - 1)] });
  }
  const combine = (list) => {
    if (!list.length) return null;
    const weighted = list.reduce((a, x) => a + x.acc * x.w, 0) / list.reduce((a, x) => a + x.w, 0);
    const harmonic = list.length / list.reduce((a, x) => a + 1 / Math.max(1, x.acc), 0);
    return Math.round(((weighted + harmonic) / 2) * 10) / 10;
  };
  return { w: combine(per.w), b: combine(per.b) };
}

const ELO_MAP = [[0, 100], [40, 400], [55, 700], [65, 1000], [72, 1300], [78, 1600], [84, 1900], [89, 2200], [93, 2500], [96, 2800], [98, 3100], [100, 3300]];
export function estimateElo(acc) {
  if (acc === null || acc === undefined) return null;
  for (let i = 1; i < ELO_MAP.length; i++) {
    const [a1, e1] = ELO_MAP[i - 1]; const [a2, e2] = ELO_MAP[i];
    if (acc <= a2) return Math.round((e1 + ((acc - a1) / (a2 - a1)) * (e2 - e1)) / 50) * 50;
  }
  return 3300;
}

/**
 * Oyunu inceler.
 * @param {object} p { startFen, moves: uci[], engine | engines[], depth, onProgress(i, total) , signal:{cancelled} }
 * engines verilirse pozisyonlar işçiler arasında paylaştırılır (paralel). Yardımcı bir işçi
 * çalışmazsa onun pozisyonları diğerlerine geri verilir; ilk motor hata verirse inceleme hata verir.
 */
export async function reviewGame({ startFen, moves, engine, engines, depth = 14, onProgress, signal }) {
  const chess = new Chess(startFen);
  const fens = [chess.fen()];
  const played = [];
  for (const uci of moves) {
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    played.push(m);
    fens.push(chess.fen());
  }
  const pool = engines?.length ? engines : [engine];
  const evals = new Array(fens.length);
  const retry = [];
  let done = 0;
  // Her işçi art arda gelen pozisyonlardan bir blok alır; bloğu biten işçi, en çok işi
  // kalan bloğun sonundan iş çalar (yük dengesi).
  const size = Math.ceil(fens.length / pool.length);
  const blocks = pool.map((_, k) => ({ next: k * size, end: Math.min(fens.length, (k + 1) * size) }));
  const takeIndex = (k) => {
    if (retry.length) return retry.pop();
    const own = blocks[k];
    if (own.next < own.end) return own.next++;
    let victim = null;
    for (const b of blocks) if (b.end - b.next > 1 && (!victim || b.end - b.next > victim.end - victim.next)) victim = b;
    return victim ? --victim.end : -1;
  };

  const evalAt = async (eng, i) => {
    const term = terminalEval(new Chess(fens[i]));
    if (term) return { best: term, second: null, bestMove: null, pv: [] };
    // fresh: her pozisyon temiz hash ile; sonuç işçi sayısından bağımsız (telefon ve PC aynı inceleme)
    const res = await eng.analyse(fens[i], { depth, multipv: 2, fresh: true });
    const l = res.lines;
    return {
      best: l[0] ? { cp: l[0].cp, mate: l[0].mate } : { cp: 0, mate: null },
      second: l[1] ? { cp: l[1].cp, mate: l[1].mate } : null,
      bestMove: res.bestmove || l[0]?.move || null,
      pv: l[0]?.pv || [],
      secondMove: l[1]?.move || null,
    };
  };

  const runWorker = async (eng, k) => {
    const isMain = k === 0;
    for (;;) {
      if (signal?.cancelled) return;
      const i = takeIndex(k);
      if (i < 0) return;
      try {
        evals[i] = await evalAt(eng, i);
      } catch (err) {
        if (isMain) throw err;
        retry.push(i); // yardımcı işçi bozuldu: pozisyonu diğerleri alır
        return;
      }
      done++;
      onProgress?.(done, fens.length);
    }
  };

  await Promise.all(pool.map((eng, k) => runWorker(eng, k)));
  // Yardımcılar bozulup ana işçi erken bittiyse kalanları ana işçi tamamlar
  if (!signal?.cancelled && (retry.length || evals.some((e) => !e))) {
    retry.length = 0;
    for (let i = 0; i < fens.length; i++) if (!evals[i]) retry.push(i);
    await runWorker(pool[0], 0);
  }
  if (signal?.cancelled) return null;
  return classify({ startFen, fens, played, evals });
}

/** Analiz sonuçlarından sınıflandırma, isabet ve koç yorumları üretir. */
export function classify({ startFen, fens, played, evals }) {
  const book = bookPrefixes();
  const standardStart = startFen.split(' ')[0] === 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';
  const sanHist = [];
  let stillBook = standardStart;
  const results = [];
  const counts = { w: {}, b: {} };

  for (let i = 0; i < played.length; i++) {
    const move = played[i];
    const mover = move.color;
    const before = evals[i];
    const after = evals[i + 1];
    const epBefore = ep(before.best);
    // after.best rakip açısından; hamle yapan açısına çevir
    const afterChess = new Chess(fens[i + 1]);
    let epAfter;
    if (afterChess.isCheckmate()) epAfter = 1;
    else if (afterChess.isDraw() || afterChess.isStalemate()) epAfter = 0.5;
    else epAfter = ep(negate(after.best));
    const uci = move.from + move.to + (move.promotion || '');
    const isBest = before.bestMove === uci;
    if (isBest) epAfter = Math.max(epAfter, epBefore - 0.005);
    const loss = Math.max(0, epBefore - epAfter);

    sanHist.push(move.san.replace(/[+#]/g, ''));
    let inBook = false;
    if (stillBook && book.has(sanHist.join(' '))) inBook = true;
    else stillBook = false;

    let cls;
    const legalCount = legalMoveCount(fens[i]);
    const sac = sacrificeValue(fens[i], move.san, after.pv, mover);
    const forcedMate = after.best && after.best.mate !== null && after.best.mate < 0; // rakip mat ediliyor
    const epSecond = before.second ? ep(before.second) : null;
    const prev = results[i - 1];

    if (legalCount === 1) cls = 'forced';
    else if (inBook) cls = 'book';
    else if ((isBest || loss <= 0.02) && sac >= 2 && (epBefore < 0.97 || (forcedMate && sac >= 3)) && epAfter >= 0.5 && !afterChess.isCheckmate()) cls = 'brilliant';
    else if (isBest && legalCount >= 3 && epSecond !== null && epBefore - epSecond >= 0.15 && epBefore > 0.2 && epBefore < 0.97) cls = 'great';
    else if (isBest) cls = 'best';
    else if (loss < 0.02) cls = 'excellent';
    else if (loss < 0.05) cls = 'good';
    else if (prev && ['mistake', 'blunder', 'miss'].includes(prev.cls) && loss >= 0.06 && epBefore >= 0.6 && !(loss >= 0.2 && epAfter < 0.4)) cls = 'miss';
    else if (loss < 0.1) cls = 'inaccuracy';
    else if (loss < 0.2) cls = 'mistake';
    else cls = 'blunder';

    // Kazanılmış oyunda küçük kayıplar affedilir (chess.com da benzer davranır)
    if (['inaccuracy', 'mistake'].includes(cls) && epAfter > 0.97) cls = 'good';
    else if (cls === 'blunder' && epAfter >= 0.95) cls = 'inaccuracy';

    counts[mover][cls] = (counts[mover][cls] || 0) + 1;
    const r = {
      ply: i, san: move.san, uci, color: mover, cls, loss, epBefore, epAfter,
      evalAfter: afterChess.isCheckmate() ? { cp: null, mate: 0, winner: mover } : after.best,
      bestMove: before.bestMove, bestSan: sanOf(fens[i], before.bestMove), bestPv: pvToSan(fens[i], before.pv, 5),
      to: move.to, from: move.from,
    };
    r.comment = explain(r, { move, fens, i, evals, afterChess, sac, book: inBook ? openingName(sanHist) : null });
    results.push(r);
  }

  // Grafik için beyaz açısından değerlendirme (her pozisyon)
  const whiteEvals = fens.map((fen, i) => {
    const e = evals[i].best;
    const turn = fen.split(' ')[1];
    if (e.mate === 0) return { cp: null, mate: 0, white: turn === 'w' ? 0 : 1 };
    const w = turn === 'w' ? e : negate(e);
    return { ...w, white: expectedPoints(w) };
  });

  const { w: accW, b: accB } = lichessAccuracy(whiteEvals.map((e) => e.white * 100), startFen.split(' ')[1]);
  // Performans tahmini için yeterli sayıda kitap dışı hamle gerekir
  const ownMoves = (c) => results.filter((r) => r.color === c && r.cls !== 'book' && r.cls !== 'forced').length;
  return {
    moves: results,
    whiteEvals,
    accuracy: { w: accW, b: accB },
    elo: { w: ownMoves('w') >= 8 ? estimateElo(accW) : null, b: ownMoves('b') >= 8 ? estimateElo(accB) : null },
    counts,
    opening: openingName(played.map((m) => m.san)),
  };
}

const pick = (arr, seed) => arr[seed % arr.length];

/**
 * Koç yorumu. Dil bağımsız saklanır: [[anahtar, parametreler], ...]; ekranda renderComment ile çevrilir.
 * Parametrelerde piece/pieceAcc taş kodudur ve çeviride taş adına dönüşür.
 */
function explain(r, { move, fens, i, evals, afterChess, sac, book }) {
  const seed = i * 7 + move.to.charCodeAt(1);
  const best = r.bestSan;
  const pv = r.bestPv;
  if (afterChess.isCheckmate()) return [['coach.mate']];
  const replyUci = evals[i + 1]?.bestMove;
  const replySan = replyUci ? sanOf(fens[i + 1], replyUci) : null;
  const afterBest = evals[i + 1]?.best;
  const oppMate = afterBest && afterBest.mate !== null && afterBest.mate > 0 ? afterBest.mate : null;
  let threat = null;
  if (replyUci) {
    const cap = afterChess.get(replyUci.slice(2, 4));
    if (oppMate) threat = oppMate === 1 ? ['coach.threatMate1', { reply: replySan }] : ['coach.threatMateN', { reply: replySan, n: oppMate }];
    else if (cap && cap.color === move.color) threat = ['coach.threatCapture', { reply: replySan, sq: replyUci.slice(2, 4), pieceAcc: cap.type }];
  }
  const hanging = afterChess.attackers(move.to, move.color === 'w' ? 'b' : 'w').length > 0 && afterChess.attackers(move.to, move.color).length === 0 && move.piece !== 'p' && move.piece !== 'k';
  const hang = hanging ? ['coach.hanging', { sq: move.to, piece: move.piece }] : null;
  const evalStr = formatScore(move.color === 'w' ? evals[i].best : negate(evals[i].best), true);

  switch (r.cls) {
    case 'book': return book ? [['coach.book', { name: book }]] : [['coach.bookNoName']];
    case 'forced': return [['coach.forced']];
    case 'brilliant': return [[sac >= 5 ? 'coach.brilliantBig' : 'coach.brilliant']];
    case 'great': return [[pick(['coach.great1', 'coach.great2'], seed)]];
    case 'best': return [[pick(['coach.best1', 'coach.best2', 'coach.best3'], seed)]];
    case 'excellent': return [[pick(['coach.excellent1', 'coach.excellent2'], seed), { best }]];
    case 'good': return [['coach.good', { best }]];
    case 'inaccuracy': return [['coach.inaccuracy'], threat || ['coach.lostSome'], ['coach.better', { best, pv }]];
    case 'mistake': return [['coach.mistake'], hang, threat, ['coach.bestWas', { best, pv }]].filter(Boolean);
    case 'miss': return [['coach.miss', { best, pv }]];
    case 'blunder': return [['coach.blunder'], hang, threat || ['coach.worse'], ['coach.rightWas', { best, eval: evalStr }]].filter(Boolean);
    default: return [];
  }
}

/** Saklanan koç yorumunu seçili dile çevirir (eski kayıtlarda düz metin olabilir). */
export function renderComment(c) {
  if (!c) return '';
  if (typeof c === 'string') return c;
  return c.map(([key, params]) => {
    if (!params) return t(key);
    const p = {};
    for (const [k, v] of Object.entries(params)) p[k] = v && typeof v === 'object' ? L(v) : v;
    if (p.piece) p.piece = t(`piece.${p.piece}`);
    if (p.pieceAcc) p.pieceAcc = t(`piece.acc.${p.pieceAcc}`);
    return t(key, p);
  }).join(' ');
}

/** Oyuncunun hatalarını "Hatalarımdan öğren" destesi için çıkarır. */
export function extractMistakes(review, fens, color, meta = {}) {
  const out = [];
  for (const r of review.moves) {
    if (r.color !== color) continue;
    if (!['mistake', 'blunder', 'miss'].includes(r.cls) || !r.bestMove) continue;
    out.push({ fen: fens[r.ply], best: r.bestMove, bestSan: r.bestSan, pv: r.bestPv, played: r.san, cls: r.cls, ...meta });
  }
  return out;
}
