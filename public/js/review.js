// Oyun incelemesi (koç): her hamleyi Stockfish ile analiz edip Brilliant'tan Büyük Hata'ya sınıflandırır.
import { Chess } from '../vendor/chess.js';
import { expectedPoints, negate, formatScore } from './engine.js';
import { bookPrefixes, openingName } from './data/openings.js';
import { t, L, getLang } from './i18n.js';
import { moveFacts, factLines, bestLine, sacrificeInfo, isQuiet } from './coach.js';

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

const CHUNK = 5; // art arda analiz edilen pozisyon sayısı (hash paylaşımı; küçük parça = iyi yük dengesi)
const DEPTH_COST = 1.85; // bir derinlik adımı node maliyetini yaklaşık bu kadar artırır (ölçüm)
const MIN_DEPTH = 9;

/**
 * Oyunu inceler.
 * @param {object} p { startFen, moves: uci[], engine | engines[], depth, budgetMs, onProgress(i, total), signal:{cancelled} }
 *
 * Hız için üç şey yapılır:
 *  - Pozisyonlar 5'lik parçalar halinde sırayla analiz edilir. Bir pozisyonun araması, sonraki
 *    pozisyonun ağacını da hash'e yazar; sonraki arama bunu kullanır (aynı derinlikte ~3 kat az iş).
 *    Her parça temiz hash ile başlar: sonuç işçi sayısından bağımsızdır (telefon ve PC aynı).
 *  - MultiPV 2 yerine tek varyant aranır. İkinci en iyi hamle yalnızca "Harika" olabilecek
 *    pozisyonlarda (oynanan hamle en iyi hamleyse), en iyi hamle dışlanarak sığ aramayla bulunur.
 *  - budgetMs verilirse yavaş cihazda derinlik, inceleme bu sürede bitecek şekilde düşürülür.
 * Parçalar işçiler arasında paylaştırılır. Yardımcı bir işçi bozulursa kalan pozisyonlarını
 * diğerleri alır; ilk motor hata verirse inceleme hata verir.
 */
export async function reviewGame({ startFen, moves, engine, engines, depth = 14, budgetMs = null, chunk = CHUNK, onProgress, signal }) {
  const chess = new Chess(startFen);
  const fens = [chess.fen()];
  const played = [];
  for (const uci of moves) {
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    played.push(m);
    fens.push(chess.fen());
  }
  const ucis = played.map((m) => m.from + m.to + (m.promotion || ''));
  const pool = engines?.length ? engines : [engine];
  // Süre ölçümü motorlar hazır olunca başlar (WASM derleme süresi bütçeye girmez)
  await Promise.all(pool.map((e) => e.ready?.catch(() => {})));
  const evals = new Array(fens.length);
  const units = [];
  for (let s = 0; s < fens.length; s += chunk) units.push({ start: s, end: Math.min(fens.length, s + chunk) });
  let done = 0;
  let nodesDone = 0;
  let normNodes = 0; // pozisyon başına node, `depth` derinliğine ölçeklenmiş
  let normCount = 0;
  const t0 = performance.now();

  /** Kalan süreye göre bu pozisyon için derinlik. Hızlı cihazda hep `depth`. */
  const pickDepth = () => {
    if (!budgetMs || normCount < pool.length) return depth;
    const elapsed = performance.now() - t0;
    const rate = nodesDone / Math.max(1, elapsed); // tüm işçiler, node/ms
    const perPos = normNodes / normCount;
    const left = Math.max(budgetMs - elapsed, budgetMs * 0.1);
    const remaining = fens.length - done;
    for (let d = depth; d > MIN_DEPTH; d--) {
      if ((remaining * perPos * DEPTH_COST ** (d - depth)) / rate <= left) return d;
    }
    return MIN_DEPTH;
  };

  const record = (res, d) => {
    nodesDone += res.nodes || 0;
    normNodes += (res.nodes || 0) * DEPTH_COST ** (depth - d);
    normCount++;
  };

  const evalAt = async (eng, i, fresh) => {
    const term = terminalEval(new Chess(fens[i]));
    if (term) return { best: term, second: null, bestMove: null, pv: [] };
    const d = pickDepth();
    const res = await eng.analyse(fens[i], { depth: d, multipv: 1, fresh });
    record(res, d);
    const l = res.lines;
    const out = {
      best: l[0] ? { cp: l[0].cp, mate: l[0].mate } : { cp: 0, mate: null },
      second: null,
      bestMove: res.bestmove || l[0]?.move || null,
      pv: l[0]?.pv || [],
      depth: d,
    };
    return out;
  };

  /** "Harika" kontrolü için ikinci en iyi hamlenin değeri (yalnızca gereken pozisyonlarda). */
  const secondAt = async (eng, i) => {
    const ev = evals[i];
    if (i >= ucis.length || !ev || ev.bestMove !== ucis[i]) return;
    const e = ep(ev.best);
    if (e <= 0.2 || e >= 0.97) return; // bu aralığın dışında "Harika" verilmez
    const others = new Chess(fens[i]).moves({ verbose: true }).map((m) => m.from + m.to + (m.promotion || '')).filter((m) => m !== ucis[i]);
    if (others.length < 2) return;
    const d = Math.max(MIN_DEPTH - 2, (ev.depth || depth) - 2);
    const res = await eng.analyse(fens[i], { depth: d, multipv: 1, searchmoves: others });
    nodesDone += res.nodes || 0;
    if (res.lines[0]) ev.second = { cp: res.lines[0].cp, mate: res.lines[0].mate };
  };

  let nextUnit = 0;
  const runUnit = async (eng, unit) => {
    for (let i = unit.start; i < unit.end; i++) {
      if (signal?.cancelled) return;
      if (!evals[i]) {
        evals[i] = await evalAt(eng, i, i === unit.start);
        done++;
        onProgress?.(done, fens.length);
      }
      unit.start = i + 1; // bozulursa kalan kısım buradan devam eder
    }
    for (let i = unit.first; i < unit.end; i++) {
      if (signal?.cancelled) return;
      await secondAt(eng, i);
    }
  };
  for (const u of units) u.first = u.start;
  const retry = [];
  const runWorker = async (eng, k) => {
    for (;;) {
      if (signal?.cancelled) return;
      const unit = retry.pop() || units[nextUnit++];
      if (!unit) return;
      try {
        await runUnit(eng, unit);
      } catch (err) {
        if (k === 0) throw err;
        retry.push(unit); // yardımcı işçi bozuldu: parçanın kalanını diğerleri alır
        return;
      }
    }
  };

  await Promise.all(pool.map((eng, k) => runWorker(eng, k)));
  // Yardımcılar bozulup ana işçi erken bittiyse kalanları ana işçi tamamlar
  if (!signal?.cancelled && (retry.length || evals.some((e) => !e))) {
    for (const u of units) if (evals.slice(u.first, u.end).some((e) => !e)) await runUnit(pool[0], u);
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
    const sac = sacrificeInfo(fens[i], move, after.pv);
    const forcedMate = after.best && after.best.mate !== null && after.best.mate < 0; // rakip mat ediliyor
    const epSecond = before.second ? ep(before.second) : null;
    const prev = results[i - 1];

    // Parlak: ya sağlam bir fedakârlık ya da bulunması zor, sessiz ve avantajı koruyan tek hamle
    let brilliantKind = null;
    if ((isBest || loss <= 0.02) && sac.value >= 2 && (epBefore < 0.97 || (forcedMate && sac.value >= 3)) && epAfter >= 0.5 && !afterChess.isCheckmate()) brilliantKind = 'sac';
    else if (isBest && legalCount >= 3 && epSecond !== null && epBefore - epSecond >= 0.25 && epBefore >= 0.6 && epBefore < 0.97 && epSecond <= 0.55 && isQuiet(fens[i], move)) brilliantKind = 'only';
    if (legalCount === 1 || inBook) brilliantKind = null;

    if (legalCount === 1) cls = 'forced';
    else if (inBook) cls = 'book';
    else if (brilliantKind) cls = 'brilliant';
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
    r.brilliantKind = cls === 'brilliant' ? brilliantKind : null;
    r.comment = explain(r, { move, fens, i, evals, played, afterChess, sac, book: inBook ? openingName(sanHist) : null });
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
function explain(r, { move, fens, i, evals, played, afterChess, sac, book }) {
  const seed = i * 7 + move.to.charCodeAt(1);
  const best = r.bestSan;
  if (afterChess.isCheckmate()) return [['coach.mate']];
  const before = evals[i];
  const replyUci = evals[i + 1]?.bestMove;
  const replySan = replyUci ? sanOf(fens[i + 1], replyUci) : null;
  const afterBest = evals[i + 1]?.best;
  const oppMate = afterBest && afterBest.mate !== null && afterBest.mate > 0 ? afterBest.mate : null;
  const myMate = afterBest && afterBest.mate !== null && afterBest.mate < 0 ? -afterBest.mate : null;
  let threat = null;
  if (replyUci) {
    const cap = afterChess.get(replyUci.slice(2, 4));
    if (oppMate) threat = oppMate === 1 ? ['coach.threatMate1', { reply: replySan }] : ['coach.threatMateN', { reply: replySan, n: oppMate }];
    else if (cap && cap.color === move.color && cap.type !== 'p') threat = ['coach.threatCapture', { reply: replySan, sq: replyUci.slice(2, 4), pieceAcc: cap.type }];
  }
  const hanging = afterChess.attackers(move.to, move.color === 'w' ? 'b' : 'w').length > 0 && afterChess.attackers(move.to, move.color).length === 0 && move.piece !== 'p' && move.piece !== 'k';
  const hang = hanging && !(threat && replyUci && replyUci.slice(2, 4) === move.to) ? ['coach.hanging', { sq: move.to, piece: move.piece }] : null;
  const facts = moveFacts(fens[i], move, { ply: i, prevMove: played[i - 1] });
  const did = (n) => factLines(facts, n);
  const mateLine = myMate ? ['coach.f.mateIn', { n: myMate }] : null;
  const why = () => bestLine({
    fen: fens[i], bestUci: r.bestMove, bestSan: best, pv: before?.pv, pvSan: r.bestPv,
    mateIn: before?.best?.mate > 0 ? before.best.mate : null, mover: move.color,
  });
  // Değerlendirme değişimi (beyaz açısından, değerlendirme çubuğuyla aynı)
  let swing = null;
  if (before?.best && afterBest && !afterChess.isGameOver()) {
    const wBefore = move.color === 'w' ? before.best : negate(before.best);
    const wAfter = move.color === 'w' ? negate(afterBest) : afterBest;
    swing = ['coach.swing', { a: formatScore(wBefore, true), b: formatScore(wAfter, true) }];
  }
  // Her parça ya tek satır ['anahtar', {..}] ya da satır listesidir
  const out = (...parts) => parts.flatMap((x) => (!x ? [] : typeof x[0] === 'string' ? [x] : x)).filter(Boolean);

  switch (r.cls) {
    case 'book': return book ? [['coach.book', { name: book }]] : [['coach.bookNoName']];
    case 'forced': return [['coach.forced']];
    case 'brilliant':
      return r.brilliantKind === 'sac' && sac.type
        ? out([['coach.brilliantSac', { pieceAcc: sac.type, sq: sac.sq }]], mateLine)
        : out([['coach.brilliantOnly']], did(1), mateLine);
    case 'great': return out([[pick(['coach.great1', 'coach.great2'], seed)]], did(2), mateLine);
    case 'best': return out([[pick(['coach.best1', 'coach.best2', 'coach.best3'], seed)]], mateLine || did(2));
    case 'excellent': return out([[pick(['coach.excellent1', 'coach.excellent2'], seed), { best }]], did(1));
    case 'good': return out([['coach.good', { best }]], did(1));
    case 'inaccuracy': return out([['coach.inaccuracy']], threat, why(), swing);
    case 'mistake': return out([['coach.mistake']], hang, threat, why(), swing);
    case 'miss': return out([['coach.missHead']], why(), swing);
    case 'blunder': return out([['coach.blunder']], hang, threat || ['coach.worse'], why(), swing);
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
    for (const [k, v] of Object.entries(params)) {
      let val = v && typeof v === 'object' ? L(v) : v;
      // Taş kodları çekimli taş adına dönüşür: xxxAcc -> belirtme, xxxDat -> yönelme, piece/xxxPiece -> yalın
      if (typeof val === 'string' && /^[pnbrqk]$/.test(val)) {
        if (k.endsWith('Acc')) val = t(`piece.acc.${val}`);
        else if (k.endsWith('Dat')) val = t(`piece.dat.${val}`);
        else if (k === 'piece' || k.endsWith('Piece')) val = t(`piece.${val}`);
      }
      p[k] = val;
    }
    const text = t(key, p);
    // Cümle taş adıyla başlıyorsa büyük harfle başlat (Türkçede i -> İ)
    return /^[a-h][1-8]/.test(text) ? text : text.charAt(0).toLocaleUpperCase(getLang()) + text.slice(1);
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
