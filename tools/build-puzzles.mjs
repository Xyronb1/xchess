// Üretilen bulmaca adaylarını temizler, tekrarları atar ve 300 bölümlük listeyi + ek havuzu oluşturur.
import { Chess } from 'chess.js';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'out');
const dataDir = path.join(here, '..', 'public', 'data');
const MAIN_COUNT = 300;

function loadCandidates() {
  if (!existsSync(outDir)) throw new Error('tools/out yok. Önce gen-puzzles.mjs çalıştır.');
  const list = [];
  for (const f of readdirSync(outDir).filter((x) => x.endsWith('.jsonl'))) {
    for (const line of readFileSync(path.join(outDir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { list.push(JSON.parse(line)); } catch { /* bozuk satırı atla */ }
    }
  }
  return list;
}

/** Hamlelerin yasal olduğunu ve son pozisyonun mantıklı olduğunu doğrular. */
function isValid(p) {
  try {
    const c = new Chess(p.fen);
    for (const uci of p.moves) c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return p.moves.length >= 2 && p.moves.length % 2 === 0;
  } catch {
    return false;
  }
}

function positionKey(p) {
  const c = new Chess(p.fen);
  c.move({ from: p.moves[0].slice(0, 2), to: p.moves[0].slice(2, 4), promotion: p.moves[0][4] });
  return c.fen().split(' ').slice(0, 4).join(' ');
}

function primaryTheme(p) {
  const order = ['smotheredMate', 'backRankMate', 'doubleCheck', 'underPromotion', 'skewer', 'pin', 'fork', 'discoveredAttack', 'sacrifice', 'promotion', 'quietMove', 'mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'hangingPiece'];
  return order.find((t) => p.themes.includes(t)) || 'other';
}

function main() {
  const raw = loadCandidates();
  const seen = new Set();
  const clean = [];
  for (const p of raw) {
    if (!isValid(p)) continue;
    const key = positionKey(p);
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(p);
  }
  if (clean.length < MAIN_COUNT) throw new Error(`Yeterli bulmaca yok: ${clean.length}/${MAIN_COUNT}`);

  // Basit ama çok sayıda olan "asılı taş" bulmacalarını sınırla
  const pool = clean.slice().sort((a, b) => a.rating - b.rating);
  const used = new Set();
  const picked = [];
  const recent = [];
  const themeCount = {};
  for (let n = 0; n < MAIN_COUNT; n++) {
    const target = 450 + (n / (MAIN_COUNT - 1)) * 1950;
    let best = -1; let bestScore = Infinity;
    for (let i = 0; i < pool.length; i++) {
      if (used.has(i)) continue;
      const p = pool[i];
      const th = primaryTheme(p);
      let score = Math.abs(p.rating - target);
      if (recent.includes(th)) score += 140;
      score += (themeCount[th] || 0) * (th === 'hangingPiece' ? 25 : 6);
      if (score < bestScore) { bestScore = score; best = i; }
    }
    used.add(best);
    const p = pool[best];
    const th = primaryTheme(p);
    themeCount[th] = (themeCount[th] || 0) + 1;
    recent.push(th);
    if (recent.length > 3) recent.shift();
    picked.push(p);
  }
  picked.sort((a, b) => a.rating - b.rating);
  const mainList = picked.map((p, i) => ({ id: i + 1, fen: p.fen, moves: p.moves, rating: p.rating, themes: p.themes }));
  const extra = pool.filter((_, i) => !used.has(i)).map((p, i) => ({ id: `x${i + 1}`, fen: p.fen, moves: p.moves, rating: p.rating, themes: p.themes }));

  mkdirSync(dataDir, { recursive: true });
  writeFileSync(path.join(dataDir, 'puzzles.json'), JSON.stringify(mainList));
  writeFileSync(path.join(dataDir, 'puzzles-extra.json'), JSON.stringify(extra));
  const stats = {};
  for (const p of clean) for (const t of p.themes) stats[t] = (stats[t] || 0) + 1;
  console.log(`Aday: ${raw.length}, temiz: ${clean.length}, ana: ${mainList.length}, ek: ${extra.length}`);
  console.log('Ana liste puan aralığı:', mainList[0].rating, '-', mainList[mainList.length - 1].rating);
  console.log('Ana liste temaları:', JSON.stringify(themeCount));
  console.log('Tüm temalar:', JSON.stringify(stats));
}

try {
  main();
} catch (err) {
  console.error('Hata:', err.message);
  process.exit(1);
}
