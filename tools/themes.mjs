// Bulmaca temalarını (çatal, açmaz, şiş, mat kalıpları...) chess.js ile otomatik tespit eder.
import { Chess } from 'chess.js';

export const VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const FILES = 'abcdefgh';

const sq = (f, r) => FILES[f] + (r + 1);
const coords = (s) => [FILES.indexOf(s[0]), Number(s[1]) - 1];

/** Verilen karedeki taşın saldırdığı kareleri döndürür (piyon için çapraz saldırı). */
export function attacksFrom(chess, square) {
  const piece = chess.get(square);
  if (!piece) return [];
  const [f, r] = coords(square);
  const out = [];
  const add = (nf, nr) => { if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) out.push(sq(nf, nr)); };
  const ray = (df, dr) => {
    let nf = f + df; let nr = r + dr;
    while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
      const s = sq(nf, nr);
      out.push(s);
      if (chess.get(s)) break;
      nf += df; nr += dr;
    }
  };
  switch (piece.type) {
    case 'p': { const d = piece.color === 'w' ? 1 : -1; add(f - 1, r + d); add(f + 1, r + d); break; }
    case 'n': for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(f + a, r + b); break;
    case 'k': for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) add(f + a, r + b); break;
    case 'b': ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1); break;
    case 'r': ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1); break;
    case 'q': ray(1, 1); ray(1, -1); ray(-1, 1); ray(-1, -1); ray(1, 0); ray(-1, 0); ray(0, 1); ray(0, -1); break;
    default: break;
  }
  return out;
}

/** Bir taşın bir yöndeki ışını üzerinde sırasıyla karşılaştığı ilk iki taşı bulur. */
function rayPieces(chess, from, df, dr) {
  const [f, r] = coords(from);
  const found = [];
  let nf = f + df; let nr = r + dr;
  while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && found.length < 2) {
    const s = sq(nf, nr);
    const p = chess.get(s);
    if (p) found.push({ square: s, piece: p });
    nf += df; nr += dr;
  }
  return found;
}

function sliderDirs(type) {
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ortho = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  if (type === 'b') return diag;
  if (type === 'r') return ortho;
  if (type === 'q') return diag.concat(ortho);
  return [];
}

export function material(chess, color) {
  let sum = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.type !== 'k') sum += (p.color === color ? 1 : -1) * VALUES[p.type];
  return sum;
}

function nonPawnMaterial(chess) {
  let sum = 0;
  for (const row of chess.board()) for (const p of row) if (p && p.type !== 'k' && p.type !== 'p') sum += VALUES[p.type];
  return sum;
}

function kingSquare(chess, color) {
  return chess.findPiece({ type: 'k', color })[0];
}

/**
 * Tema tespiti.
 * @param {string} fen   Rakibin son hamlesinden ÖNCEKİ pozisyon
 * @param {string[]} moves UCI hamleleri: [rakip hamlesi, oyuncu, rakip, oyuncu, ...]
 */
export function detectThemes(fen, moves) {
  const chess = new Chess(fen);
  const themes = new Set();
  const opp = chess.turn();
  const player = opp === 'w' ? 'b' : 'w';
  const startMaterial = material(chess, player);
  const ply = (Number(fen.split(' ')[5]) - 1) * 2 + (opp === 'b' ? 1 : 0);

  const history = [];
  for (const uci of moves) {
    const before = new Chess(chess.fen());
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    history.push({ move: m, before, after: new Chess(chess.fen()) });
  }

  const playerSteps = history.filter((_, i) => i % 2 === 1);
  const playerMoves = playerSteps.length;
  const final = history[history.length - 1].after;

  // Mat temaları
  if (final.isCheckmate()) {
    themes.add('mate');
    themes.add(`mateIn${Math.min(playerMoves, 5)}`);
    const last = history[history.length - 1].move;
    const kSq = kingSquare(final, opp);
    const [kf, kr] = coords(kSq);
    const backRank = opp === 'w' ? 0 : 7;
    if (kr === backRank && (last.piece === 'r' || last.piece === 'q') && coords(last.to)[1] === backRank) {
      // Şahın önü kendi taşlarıyla kapalı mı?
      const front = opp === 'w' ? 1 : 6;
      let blocked = 0; let total = 0;
      for (let df = -1; df <= 1; df++) {
        const nf = kf + df;
        if (nf < 0 || nf > 7) continue;
        total++;
        const p = final.get(sq(nf, front));
        if (p && p.color === opp) blocked++;
      }
      if (blocked >= total - 1 && blocked >= 2) themes.add('backRankMate');
    }
    if (last.piece === 'n') {
      let allOwn = true;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const nf = kf + a; const nr = kr + b;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const p = final.get(sq(nf, nr));
        if (!p || p.color !== opp) allOwn = false;
      }
      if (allOwn) themes.add('smotheredMate');
    }
  }

  playerSteps.forEach((step, idx) => {
    const { move, before, after } = step;
    if (move.promotion) { themes.add('promotion'); if (move.promotion !== 'q') themes.add('underPromotion'); }
    const enemyKing = kingSquare(after, opp);
    const checkers = after.attackers(enemyKing, player);
    if (checkers.length >= 2) themes.add('doubleCheck');
    if (checkers.length >= 1 && !checkers.includes(move.to)) themes.add('discoveredAttack');

    const laterCaptures = playerSteps.slice(idx + 1).filter((s) => s.move.captured).map((s) => s.move.to);
    const mover = after.get(move.to);

    // Çatal
    const targets = attacksFrom(after, move.to).filter((s) => {
      const p = after.get(s);
      if (!p || p.color !== opp) return false;
      if (p.type === 'k') return true;
      const defended = after.attackers(s, opp).length > 0;
      return VALUES[p.type] > VALUES[mover.type] || !defended;
    });
    if (targets.length >= 2 && (laterCaptures.some((s) => targets.includes(s)) || final.isCheckmate())) themes.add('fork');

    // Açmaz ve şiş: hareket eden uzun menzilli taş
    for (const [df, dr] of sliderDirs(mover.type)) {
      const [first, second] = rayPieces(after, move.to, df, dr);
      if (!first || !second || first.piece.color !== opp || second.piece.color !== opp) continue;
      const v1 = VALUES[first.piece.type]; const v2 = VALUES[second.piece.type];
      if (v2 > v1 && (second.piece.type === 'k' || second.piece.type === 'q' || second.piece.type === 'r')) {
        if (laterCaptures.includes(first.square) || final.isCheckmate()) themes.add('pin');
      } else if (v1 > v2 && (first.piece.type === 'k' || first.piece.type === 'q')) {
        if (laterCaptures.includes(second.square)) themes.add('skewer');
      }
    }

    // Açarak saldırı: başka bir taşın hattı açılıyor
    if (!themes.has('discoveredAttack')) {
      for (const row of after.board()) for (const p of row) {
        if (!p || p.color !== player || p.square === move.to || !'brq'.includes(p.type)) continue;
        const nowAtt = attacksFrom(after, p.square);
        const prevAtt = new Set(attacksFrom(before, p.square));
        for (const s of nowAtt) {
          const t = after.get(s);
          if (t && t.color === opp && !prevAtt.has(s) && VALUES[t.type] >= 3 && laterCaptures.includes(s)) themes.add('discoveredAttack');
        }
      }
    }
  });

  // Asılı taş: tek hamlelik, korumasız taşı alma
  const firstStep = playerSteps[0];
  if (firstStep.move.captured) {
    const defenders = firstStep.before.attackers(firstStep.move.to, opp);
    if (defenders.length === 0 && playerMoves === 1) themes.add('hangingPiece');
  }
  if (!firstStep.move.captured && !firstStep.move.san.includes('+') && !firstStep.move.san.includes('#') && !firstStep.move.promotion) themes.add('quietMove');

  // Fedalar: oyuncu bir ara malzeme kaybediyor ama sonunda kazançlı çıkıyor
  // Rakibin cevabından sonraki duruma bak: oyuncu ara yerde 2+ puan geride kalıyorsa fedadır
  history.forEach((h, i) => {
    if (i % 2 === 0 && i > 0) {
      const mat = material(h.after, player);
      if (mat <= startMaterial - 2) themes.add('sacrifice');
    }
  });
  if (material(final, player) - startMaterial >= 7 && !final.isCheckmate()) themes.add('crushing');

  // Oyun evresi
  const npm = nonPawnMaterial(new Chess(fen));
  if (npm <= 14) themes.add('endgame');
  else if (ply < 24) themes.add('opening');
  else themes.add('middlegame');

  if (playerMoves === 1) themes.add('oneMove');
  else if (playerMoves === 2) themes.add('short');
  else if (playerMoves === 3) themes.add('long');
  else themes.add('veryLong');
  return [...themes];
}
