// Hamle incelemesindeki koç yorumları için pozisyon tespitleri: hamle ne yaptı, en iyi hamle ne yapıyordu,
// hangi taş feda edildi. Sonuç dil bağımsız [anahtar, parametreler] çiftleridir; renderComment çevirir.
import { Chess } from '../vendor/chess.js';

export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const opp = (c) => (c === 'w' ? 'b' : 'w');
const fileIdx = (sq) => sq.charCodeAt(0) - 97;
const rankIdx = (sq) => Number(sq[1]) - 1;
const sqName = (f, r) => String.fromCharCode(97 + f) + (r + 1);

function minAttackerValue(chess, sq, color) {
  let min = Infinity;
  for (const a of chess.attackers(sq, color)) {
    const p = chess.get(a);
    const v = p.type === 'k' ? 100 : VALUES[p.type];
    if (v < min) min = v;
  }
  return min;
}

/** Taş rakibe kazançlı alım sunuyor mu? (korumasız veya kendisinden ucuz taşla saldırı altında) */
function enPrise(chess, sq) {
  const p = chess.get(sq);
  if (!p || p.type === 'k') return false;
  const attackers = chess.attackers(sq, opp(p.color));
  if (!attackers.length) return false;
  if (!chess.attackers(sq, p.color).length) return true;
  return minAttackerValue(chess, sq, opp(p.color)) < VALUES[p.type];
}

function eachPiece(chess, color, fn) {
  for (const row of chess.board()) for (const p of row) if (p && p.color === color) fn(p);
}

/**
 * Sırası gelen rakibin, color tarafının taşlarını yasal olarak alarak kazanabileceği en büyük malzeme.
 * Korunan taşta kazanç = taşın değeri - alan taşın değeri. Şah çekilmişken yapılamayan alımlar sayılmaz.
 * @returns {Map<string, {value:number, type:string}>} kare -> kazanç
 */
function capturableLosses(chess, color) {
  const out = new Map();
  if (chess.turn() === color) return out;
  for (const m of chess.moves({ verbose: true })) {
    if (!m.captured || m.captured === 'p') continue;
    const sq = m.flags.includes('e') ? m.to[0] + m.from[1] : m.to;
    const t = new Chess(chess.fen());
    t.move(m);
    const defended = t.attackers(sq, color).length > 0;
    const value = defended ? VALUES[m.captured] - (m.piece === 'k' ? 100 : VALUES[m.piece]) : VALUES[m.captured];
    if (value > 0 && value > (out.get(sq)?.value || 0)) out.set(sq, { value, type: m.captured });
  }
  return out;
}

/** Hamle yapanın rakibe bıraktığı en büyük kazançlı alım (malzeme puanı). */
export function hangingLoss(chess, color) {
  let best = { value: 0, sq: null, type: null };
  for (const [sq, l] of capturableLosses(chess, color)) if (l.value > best.value) best = { value: l.value, sq, type: l.type };
  return best;
}

const RAYS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
RAYS.q = [...RAYS.b, ...RAYS.r];

/** Kayan taşın (fil/kale/vezir) bir taşı daha değerli bir taşa karşı açmaza alıp almadığı. */
function findPin(chess, sq) {
  const me = chess.get(sq);
  if (!me || !RAYS[me.type]) return null;
  for (const [df, dr] of RAYS[me.type]) {
    let f = fileIdx(sq) + df; let r = rankIdx(sq) + dr;
    let first = null;
    while (f >= 0 && f < 8 && r >= 0 && r < 8) {
      const p = chess.get(sqName(f, r));
      if (p) {
        if (p.color === me.color) break;
        if (!first) first = p;
        else {
          const behindWorth = p.type === 'k' ? 100 : VALUES[p.type];
          if (first.type !== 'k' && behindWorth > VALUES[first.type] && VALUES[first.type] >= 3) {
            return { target: first.type, targetSq: first.square, behind: p.type };
          }
          break;
        }
      }
      f += df; r += dr;
    }
  }
  return null;
}

/** Hamle sonrası pozisyonda oynayan taşın saldırdığı değerli hedefler. */
function valuableTargets(after, to, mover) {
  const piece = after.get(to);
  if (!piece) return [];
  const myValue = piece.type === 'k' ? 100 : VALUES[piece.type];
  const out = [];
  eachPiece(after, opp(mover), (p) => {
    if (!after.attackers(p.square, mover).includes(to)) return;
    if (p.type === 'k') { out.push({ type: 'k', sq: p.square, worth: 100 }); return; }
    if (p.type === 'p') return;
    const undefended = after.attackers(p.square, opp(mover)).length === 0;
    if (VALUES[p.type] > myValue || undefended) out.push({ type: p.type, sq: p.square, worth: VALUES[p.type] });
  });
  return out.sort((a, b) => b.worth - a.worth);
}

function isPassed(chess, sq, color) {
  const f = fileIdx(sq); const r = rankIdx(sq);
  const dir = color === 'w' ? 1 : -1;
  for (let rr = r + dir; rr >= 0 && rr < 8; rr += dir) {
    for (const ff of [f - 1, f, f + 1]) {
      if (ff < 0 || ff > 7) continue;
      const p = chess.get(sqName(ff, rr));
      if (p && p.type === 'p' && p.color !== color) return false;
    }
  }
  return true;
}

/**
 * Bir hamlenin yaptığı şeyleri öncelik sırasıyla listeler.
 * @param {string} fenBefore hamleden önceki FEN
 * @param {object} move chess.js hamle nesnesi
 * @param {{ply:number, prevMove?:object}} ctx
 * @returns {Array<{kind:string, [k:string]:any}>}
 */
export function moveFacts(fenBefore, move, { ply = 99, prevMove = null } = {}) {
  const before = new Chess(fenBefore);
  const after = new Chess(fenBefore);
  after.move(move);
  const mover = move.color;
  const facts = [];
  if (after.isCheckmate()) return [{ kind: 'mate' }];

  const movedSafe = !enPrise(after, move.to);
  const targets = valuableTargets(after, move.to, mover);
  if (targets.length >= 2 && (movedSafe || targets[0].type === 'k')) {
    facts.push({ kind: targets[0].type === 'k' ? 'forkKing' : 'fork', piece: move.promotion || move.piece, sq: move.to, t1: targets[0].type === 'k' ? targets[1].type : targets[0].type, t2: targets[1].type });
  }
  const pin = findPin(after, move.to);
  if (pin && movedSafe) facts.push({ kind: 'pin', piece: move.piece, target: pin.target, behind: pin.behind });

  if (move.captured) {
    const capSq = move.flags.includes('e') ? move.to[0] + move.from[1] : move.to;
    const free = before.attackers(capSq, opp(mover)).length === 0;
    const recapture = prevMove && prevMove.captured && prevMove.to === move.to;
    if (recapture) facts.push({ kind: 'recapture', captured: move.captured });
    else if (free && move.captured !== 'p') facts.push({ kind: 'captureFree', captured: move.captured, sq: move.to });
    else if (VALUES[move.captured] > VALUES[move.piece] && move.piece !== 'k') facts.push({ kind: 'captureUp', captured: move.captured, piece: move.piece, sq: move.to });
    else facts.push({ kind: 'trade', captured: move.captured, sq: move.to });
  }
  if (move.piece !== 'k' && move.piece !== 'p' && enPrise(before, move.from) && movedSafe && !facts.some((f) => f.kind === 'recapture')) facts.push({ kind: 'saved', piece: move.piece });
  if (move.promotion) facts.push({ kind: 'promote', piece: move.promotion });
  if (move.flags.includes('k') || move.flags.includes('q')) facts.push({ kind: 'castle' });
  if (!facts.some((f) => f.kind === 'fork' || f.kind === 'forkKing') && movedSafe) {
    const t = targets.find((x) => x.type !== 'k');
    if (t) facts.push({ kind: 'threat', piece: move.promotion || move.piece, target: t.type, sq: t.sq });
  }
  if (after.inCheck() && !facts.some((f) => f.kind === 'forkKing')) facts.push({ kind: 'check' });
  if (move.piece === 'p' && !move.promotion && isPassed(after, move.to, mover) && (mover === 'w' ? rankIdx(move.to) >= 4 : rankIdx(move.to) <= 3)) facts.push({ kind: 'passed', sq: move.to });
  if (ply < 24 && (move.piece === 'n' || move.piece === 'b') && move.from[1] === (mover === 'w' ? '1' : '8')) facts.push({ kind: 'develop', piece: move.piece, sq: move.to });
  if (ply < 20 && move.piece === 'p' && ['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(move.to)) facts.push({ kind: 'center', sq: move.to });
  return facts;
}

/**
 * Hamle ile bırakılan malzeme (fedakârlık). İki ölçüm: motorun ana varyantı (rakip alırsa ne kaybedilir)
 * ve statik olarak rakibe bırakılan en büyük kazançlı alım. Alınan taş düşülür.
 * @returns {{value:number, type:string|null, sq:string|null}}
 */
export function sacrificeInfo(fenBefore, move, pvAfter) {
  const c = new Chess(fenBefore);
  const base = materialOf(c, move.color);
  c.move(move);
  const gained = move.captured ? VALUES[move.captured] : 0;
  // Statik: rakibe yeni ne bırakıldı? Hamleden önce de alınabilen taşlar fedakârlık sayılmaz
  // (hamleden önceki tehdit, sırayı rakibe verip ölçülür).
  const prevSide = new Chess(fenBefore);
  const flipped = fenBefore.split(' '); flipped[1] = move.color === 'w' ? 'b' : 'w'; flipped[3] = '-';
  let before = new Map();
  try { if (!prevSide.inCheck()) before = capturableLosses(new Chess(flipped.join(' ')), move.color); } catch { /* geçersiz çevrilmiş FEN */ }
  let hang = { value: 0, sq: null, type: null };
  for (const [sq, l] of capturableLosses(c, move.color)) {
    const old = sq === move.to ? null : before.get(sq);
    if (old && old.value >= l.value) continue;
    if (l.value > hang.value) hang = { value: l.value, sq, type: l.type };
  }
  let staticSac = hang.value - gained;
  // Hamle zaten bir değişimin ilk adımıysa (rakip taşı geri alacak, biz de alacağız) feda sayma
  if (move.captured && hang.sq === move.to && VALUES[move.captured] >= VALUES[move.piece]) staticSac = 0;
  // Ana varyant: rakibin ilk cevabı bizim taşımızı alıyorsa 2 yarım hamle sonraki malzeme farkı
  let pvSac = 0; let pvType = null; let pvSq = null;
  const pv = pvAfter || [];
  if (pv.length) {
    const victim = c.get(pv[0].slice(2, 4));
    if (victim && victim.color === move.color && victim.type !== 'p') {
      const t = new Chess(c.fen());
      for (const uci of pv.slice(0, 2)) {
        try { t.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
      }
      pvSac = base - materialOf(t, move.color);
      pvType = victim.type; pvSq = pv[0].slice(2, 4);
    }
  }
  if (pvSac >= staticSac) return { value: pvSac, type: pvType, sq: pvSq };
  return { value: staticSac, type: hang.type, sq: hang.sq };
}

export function materialOf(chess, color) {
  let sum = 0;
  for (const row of chess.board()) for (const p of row) if (p) sum += (p.color === color ? 1 : -1) * VALUES[p.type];
  return sum;
}

/** Ana varyant boyunca (en fazla n yarım hamle) hamle yapanın malzeme kazancı. */
export function pvMaterialGain(fen, pv, color, n = 6) {
  const c = new Chess(fen);
  const base = materialOf(c, color);
  let best = 0;
  for (const uci of (pv || []).slice(0, n)) {
    try { c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { break; }
    // Malzemeyi rakibin cevabından sonra ölç (yarım kalmış değişimi sayma)
    if (c.turn() === color) best = materialOf(c, color) - base;
  }
  return best;
}

/** Hamle sessiz mi (alma, şah, terfi değil)? Parlak "tek hamle" ödülü için. */
export function isQuiet(fenBefore, move) {
  if (move.promotion) return move.promotion !== 'q';
  if (move.captured) return false;
  const c = new Chess(fenBefore);
  c.move(move);
  return !c.inCheck();
}

// ---------------------------------------------------------------- metne çevirme
const PRIORITY = ['mate', 'forkKing', 'fork', 'pin', 'captureFree', 'captureUp', 'saved', 'promote', 'castle', 'recapture', 'threat', 'trade', 'check', 'passed', 'develop', 'center'];
const sortFacts = (facts) => facts.slice().sort((a, b) => PRIORITY.indexOf(a.kind) - PRIORITY.indexOf(b.kind));

/** Oynanan hamlenin yaptıklarını yorum parçalarına çevirir (en fazla max cümle). */
export function factLines(facts, max = 2) {
  const out = [];
  for (const f of sortFacts(facts)) {
    if (out.length >= max) break;
    switch (f.kind) {
      case 'mate': break;
      case 'forkKing': out.push(['coach.f.forkKing', { piece: f.piece, sq: f.sq, pieceAcc: f.t2 }]); break;
      case 'fork': out.push(['coach.f.fork', { piece: f.piece, sq: f.sq, aAcc: f.t1, bAcc: f.t2 }]); break;
      case 'pin': out.push(['coach.f.pin', { piece: f.piece, pieceAcc: f.target, behindDat: f.behind }]); break;
      case 'captureFree': out.push(['coach.f.captureFree', { sq: f.sq, pieceAcc: f.captured }]); break;
      case 'captureUp': out.push(['coach.f.captureUp', { piece: f.piece, pieceAcc: f.captured }]); break;
      case 'saved': out.push(['coach.f.saved', { pieceAcc: f.piece }]); break;
      case 'promote': out.push(['coach.f.promote', { piece: f.piece }]); break;
      case 'castle': out.push(['coach.f.castle']); break;
      case 'recapture': out.push(['coach.f.recapture']); break;
      case 'threat': out.push(['coach.f.threat', { piece: f.piece, sq: f.sq, pieceAcc: f.target }]); break;
      case 'trade': out.push(['coach.f.trade', { pieceAcc: f.captured }]); break;
      case 'check': out.push(['coach.f.check']); break;
      case 'passed': out.push(['coach.f.passed', { sq: f.sq }]); break;
      case 'develop': out.push(['coach.f.develop', { piece: f.piece, sq: f.sq }]); break;
      case 'center': out.push(['coach.f.center', { sq: f.sq }]); break;
      default: break;
    }
  }
  return out;
}

/**
 * En iyi hamlenin neden iyi olduğunu tek cümleyle anlatır.
 * @param {object} o {fen, bestUci, bestSan, pv (uci dizisi), pvSan, mateIn, mover}
 */
export function bestLine({ fen, bestUci, bestSan, pv, pvSan, mateIn, mover }) {
  if (!bestUci) return null;
  if (mateIn && mateIn > 0) return mateIn === 1 ? ['coach.b.mate1', { best: bestSan }] : ['coach.b.mateN', { best: bestSan, n: mateIn, pv: pvSan }];
  let move;
  try { move = new Chess(fen).move({ from: bestUci.slice(0, 2), to: bestUci.slice(2, 4), promotion: bestUci[4] }); } catch { return null; }
  const facts = sortFacts(moveFacts(fen, move));
  const gain = pvMaterialGain(fen, pv, mover);
  const top = facts[0];
  if (top) {
    switch (top.kind) {
      case 'forkKing': return ['coach.b.forkKing', { best: bestSan, piece: top.t2 }];
      case 'fork': return ['coach.b.fork', { best: bestSan, aPiece: top.t1, bPiece: top.t2 }];
      case 'pin': return ['coach.b.pin', { best: bestSan, pieceAcc: top.target, behindDat: top.behind }];
      case 'captureFree': return ['coach.b.captureFree', { best: bestSan, sq: top.sq, pieceAcc: top.captured }];
      case 'saved': return ['coach.b.saved', { best: bestSan, pieceAcc: top.piece }];
      case 'promote': return ['coach.b.promote', { best: bestSan }];
      default: break;
    }
  }
  if (gain >= 2) return ['coach.b.material', { best: bestSan, n: gain, pv: pvSan }];
  if (top && top.kind === 'castle') return ['coach.b.castle', { best: bestSan }];
  if (top && top.kind === 'threat') return ['coach.b.threat', { best: bestSan, pieceAcc: top.target, sq: top.sq }];
  return ['coach.bestWas', { best: bestSan, pv: pvSan }];
}
