// Yardımcı: verilen FEN listesini Stockfish ile değerlendirir (sıra gelen taraf açısından).
// Kullanım: node tools/eval-fens.mjs dosya.txt   (her satır: etiket | FEN)
import { readFileSync } from 'node:fs';
import { Chess, validateFen } from 'chess.js';
import { NodeEngine } from './engine-node.mjs';

const file = process.argv[2];
if (!file) { console.error('Kullanım: node tools/eval-fens.mjs dosya.txt'); process.exit(2); }
const engine = new NodeEngine('lite-single');
await engine.init({ Hash: 64 });
for (const line of readFileSync(file, 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [label, fen] = line.split('|').map((s) => s.trim());
  const v = validateFen(fen);
  if (!v.ok) { console.log(`${label}: GEÇERSİZ ${v.error}`); continue; }
  const c = new Chess(fen);
  if (c.isGameOver()) { console.log(`${label}: OYUN BİTMİŞ`); continue; }
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  if (new Chess(parts.join(' '), { skipValidation: true }).inCheck()) { console.log(`${label}: YASADIŞI (sırası olmayan taraf şahta)`); continue; }
  const r = await engine.analyse(fen, { depth: Number(process.argv[3] || 18), multipv: 2, movetime: 4000 });
  const fmt = (x) => (x ? (x.mate !== null ? `M${x.mate}` : `${x.cp}`) : '-');
  const san = (u) => { try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return u; } };
  console.log(`${label}: ${fmt(r[0])} (${r[0] ? san(r[0].move) : ''}) | 2.: ${fmt(r[1])} (${r[1] ? san(r[1].move) : ''})`);
}
engine.quit();
