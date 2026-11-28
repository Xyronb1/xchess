// Stockfish ile kendi kendine oyunlar oynatÄ±p tek Ã§Ã¶zÃ¼mlÃ¼ taktik pozisyonlarÄ± bulan bulmaca Ã¼reticisi.
// KullanÄ±m: node tools/gen-puzzles.mjs --workers 14 --target 1100 --minutes 30
import { Chess } from 'chess.js';
import { fork } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { NodeEngine, scoreValue, winChance } from './engine-node.mjs';
import { detectThemes, material } from './themes.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'out');

const { values: args } = parseArgs({
  options: {
    workers: { type: 'string', default: '12' },
    target: { type: 'string', default: '1000' },
    minutes: { type: 'string', default: '30' },
    worker: { type: 'string' },
    seed: { type: 'string', default: '1' },
    depth: { type: 'string', default: '16' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (args.help) {
  console.log('node tools/gen-puzzles.mjs [--workers N] [--target N] [--minutes M] [--depth D]');
  process.exit(0);
}

// Basit tekrar edilebilir rastgele sayÄ± Ã¼reteci
function makeRng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const CONT_THRESHOLD = Number(process.env.CONT_THRESHOLD || 0.3);
const SKIP_TRIVIAL = Number(process.env.SKIP_TRIVIAL || 0.85);
const toUci = (m) => m.from + m.to + (m.promotion || '');

function pickWeighted(cands, temp, rng) {
  const best = scoreValue(cands[0]);
  const weights = cands.map((c) => Math.exp(-Math.min(3000, best - scoreValue(c)) / temp));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = rng() * total;
  for (let i = 0; i < cands.length; i++) { x -= weights[i]; if (x <= 0) return cands[i]; }
  return cands[cands.length - 1];
}

const neg = (s) => ({ cp: s.cp === null ? null : -s.cp, mate: s.mate === null ? null : -s.mate });

/** Ä°ki aday arasÄ±nda "tek doÄŸru hamle" farkÄ± var mÄ±? */
function isUnique(best, second, isMateLine, threshold = 0.45) {
  if (!second) return true;
  if (best.mate !== null && best.mate > 0) {
    // Mat-1'de arayÃ¼z her mat hamlesini doÄŸru sayar; birden fazla mat sorun deÄŸil
    if (best.mate === 1) return true;
    if (second.mate !== null && second.mate > 0) return second.mate > best.mate + 1;
    return isMateLine ? winChance(second) < 0.95 : winChance(second) < 0.85;
  }
  return winChance(best) - winChance(second) >= threshold;
}

async function buildPuzzle(engine, fenBefore, blunderUci, depth) {
  const chess = new Chess(fenBefore);
  const matBefore = material(chess, chess.turn() === 'w' ? 'b' : 'w');
  chess.move({ from: blunderUci.slice(0, 2), to: blunderUci.slice(2, 4), promotion: blunderUci[4] });
  const player = chess.turn();
  const moves = [blunderUci];
  let first = await engine.analyse(chess.fen(), { depth, multipv: 2 });
  if (!first.length) return null;
  const isMate = first[0].mate !== null && first[0].mate > 0;
  if (!isMate && (first[0].cp === null || first[0].cp < 220)) return null;
  if (!isUnique(first[0], first[1], isMate)) return null;
  if (isMate && first[0].mate > 5) return null;

  let analysis = first;
  let lastEval = first[0];
  for (let step = 0; step < (isMate ? 5 : 4); step++) {
    const best = analysis[0];
    const m = chess.move({ from: best.move.slice(0, 2), to: best.move.slice(2, 4), promotion: best.move[4] });
    moves.push(toUci(m));
    lastEval = best;
    if (chess.isGameOver()) break;
    if (!isMate && step >= 2) break;
    // Rakibin en iyi cevabÄ±
    const reply = await engine.analyse(chess.fen(), { depth, multipv: 1 });
    if (!reply.length) break;
    const r = chess.move({ from: reply[0].move.slice(0, 2), to: reply[0].move.slice(2, 4), promotion: reply[0].move[4] });
    moves.push(toUci(r));
    if (chess.isGameOver()) { moves.pop(); chess.undo(); break; }
    analysis = await engine.analyse(chess.fen(), { depth, multipv: 2 });
    if (!analysis.length) { moves.pop(); chess.undo(); break; }
    const ok = isMate ? (analysis[0].mate !== null && analysis[0].mate > 0 && isUnique(analysis[0], analysis[1], true))
      : isUnique(analysis[0], analysis[1], false, CONT_THRESHOLD) && (analysis[0].cp !== null ? analysis[0].cp >= 200 : analysis[0].mate > 0);
    if (!ok) {
      // Tek Ã§Ã¶zÃ¼m bitti: rakibin cevabÄ±nÄ± geri al, bulmaca oyuncunun hamlesiyle bitsin
      moves.pop(); chess.undo();
      break;
    }
  }
  if (isMate && !chess.isCheckmate()) return null;
  if (moves.length % 2 !== 0) return null; // [rakip, oyuncu, ...] -> Ã§ift uzunluk
  if (!isMate) {
    const gain = material(chess, player) - matBefore;
    const promoted = moves.some((u, i) => i % 2 === 1 && u.length === 5);
    if (gain < 2 && !promoted) return null;
    if (lastEval.cp !== null && lastEval.cp < 200) return null;
  }
  return { fen: fenBefore, moves };
}

function estimateRating(p, rng) {
  const playerMoves = p.moves.length / 2;
  let r = 650 + (playerMoves - 1) * 330;
  const t = new Set(p.themes);
  if (t.has('mateIn1')) r -= 120;
  if (t.has('hangingPiece')) r -= 150;
  if (t.has('quietMove')) r += 280;
  if (t.has('sacrifice')) r += 200;
  if (t.has('underPromotion')) r += 250;
  if (t.has('discoveredAttack')) r += 80;
  if (t.has('doubleCheck')) r += 60;
  if (t.has('skewer') || t.has('pin')) r += 60;
  if (t.has('endgame')) r += 40;
  r += Math.round((rng() - 0.5) * 160);
  return Math.max(400, Math.min(2800, Math.round(r / 10) * 10));
}

async function runWorker(index, seed, deadline, depth) {
  const rng = makeRng(seed * 7919 + index * 104729);
  const engine = new NodeEngine('lite-single');
  await engine.init({ Hash: 32 });
  const file = path.join(outDir, `s${seed}-w${index}.jsonl`);
  let found = 0;
  while (Date.now() < deadline) {
    await engine.newGame();
    const chess = new Chess();
    const temp = 25 + rng() * 110;
    const randomRate = rng() * 0.012;
    for (let plyCount = 0; plyCount < 140 && !chess.isGameOver() && Date.now() < deadline; plyCount++) {
      const fen = chess.fen();
      const opening = plyCount < 8;
      const cands = await engine.analyse(fen, { depth: opening ? 6 : 9, multipv: opening ? 6 : 5 });
      if (!cands.length) break;
      let chosen;
      if (!opening && rng() < randomRate) {
        const legal = chess.moves({ verbose: true });
        const m = legal[Math.floor(rng() * legal.length)];
        chosen = cands.find((c) => c.move === toUci(m)) || { move: toUci(m), cp: null, mate: null, unknown: true };
      } else {
        chosen = pickWeighted(cands, opening ? 60 : temp, rng);
      }
      const bestVal = scoreValue(cands[0]);
      const chosenVal = chosen.unknown ? -99999 : scoreValue(chosen);
      // Hata bÃ¼yÃ¼kse ve hamle yapan taraf zaten kaybetmiyorsa bulmaca adayÄ±
      if (!opening && bestVal > -180 && bestVal < 400 && bestVal - chosenVal >= 220) {
        try {
          const puzzle = await buildPuzzle(engine, fen, chosen.move, depth);
          if (puzzle) {
            puzzle.themes = detectThemes(puzzle.fen, puzzle.moves);
            puzzle.rating = estimateRating(puzzle, rng);
            const trivial = puzzle.moves.length === 2 && !puzzle.themes.includes('mate');
            if (!trivial || rng() > SKIP_TRIVIAL) {
              appendFileSync(file, JSON.stringify(puzzle) + '\n');
              found++;
            }
          }
        } catch (err) {
          console.error(`[w${index}] aday atlandÄ±: ${err.message}`);
        }
      }
      const m = chess.move({ from: chosen.move.slice(0, 2), to: chosen.move.slice(2, 4), promotion: chosen.move[4] });
      if (!m) break;
    }
  }
  engine.quit();
  process.send?.({ done: true, found });
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const minutes = Number(args.minutes);
  const deadline = Date.now() + minutes * 60000;
  const depth = Number(args.depth);
  if (args.worker !== undefined) {
    await runWorker(Number(args.worker), Number(args.seed), deadline, depth);
    return;
  }
  const workers = Number(args.workers);
  const target = Number(args.target);
  const children = [];
  for (let i = 0; i < workers; i++) {
    children.push(fork(fileURLToPath(import.meta.url), ['--worker', String(i), '--seed', args.seed, '--minutes', String(minutes), '--depth', String(depth)]));
  }
  const count = () => readdirSync(outDir).filter((f) => f.endsWith('.jsonl'))
    .reduce((n, f) => n + readFileSync(path.join(outDir, f), 'utf8').split('\n').filter(Boolean).length, 0);
  const timer = setInterval(() => {
    const n = count();
    console.log(`[${new Date().toLocaleTimeString()}] bulunan aday: ${n}`);
    if (n >= target) { for (const c of children) c.kill(); }
  }, 30000);
  await Promise.all(children.map((c) => new Promise((res) => c.on('exit', res))));
  clearInterval(timer);
  console.log('Bitti. Toplam aday:', count());
  if (existsSync(outDir)) writeFileSync(path.join(outDir, 'DONE'), String(Date.now()));
}

main().catch((err) => { console.error('Hata:', err.message); process.exit(1); });
