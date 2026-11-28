// Botların hamle seçimi: açılış repertuvarı + Stockfish + Elo'ya göre insansı hata payı.
import { Chess } from '../vendor/chess.js';
import { botParams } from './data/bots.js';
import { getBotEngine, getFullBotEngine, scoreValue } from './engine.js';

const stripSan = (s) => s.replace(/[+#!?]/g, '');

/** Botun repertuvarında bu pozisyon için kitap hamlesi var mı? */
function bookMove(bot, chess) {
  const color = chess.turn() === 'w' ? 'white' : 'black';
  const lines = (bot.book && bot.book[color]) || [];
  const hist = chess.history().map(stripSan);
  const options = [];
  for (const line of lines) {
    const tokens = line.split(/\s+/).filter(Boolean);
    if (tokens.length <= hist.length) continue;
    if (hist.every((m, i) => stripSan(tokens[i]) === m)) options.push(tokens[hist.length]);
  }
  if (!options.length) return null;
  const san = options[Math.floor(Math.random() * options.length)];
  const legal = chess.moves({ verbose: true }).find((m) => stripSan(m.san) === stripSan(san));
  return legal ? legal.lan : null;
}

function styleBonus(bot, chess, uci) {
  const temp = new Chess(chess.fen());
  let m;
  try { m = temp.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' }); } catch { return 0; }
  const check = temp.inCheck();
  const cap = !!m.captured;
  const castle = m.flags.includes('k') || m.flags.includes('q');
  const pieces = chess.board().flat().filter(Boolean).length;
  switch (bot.style) {
    case 'aggressive': return (check ? 35 : 0) + (cap ? 20 : 0) + (m.piece === 'p' && ['4', '5'].includes(m.to[1]) ? 8 : 0);
    case 'gambit': return (check ? 25 : 0) + (m.piece === 'p' && pieces > 26 ? 15 : 0);
    case 'tactical': return (check ? 15 : 0) + (cap ? 15 : 0);
    case 'defensive': return (castle ? 30 : 0) + (cap ? -10 : 0) + (m.piece === 'k' && pieces > 20 && !castle ? -20 : 0);
    case 'solid': return (castle ? 25 : 0) + (m.piece === 'q' && pieces > 28 ? -25 : 0);
    case 'positional': return (castle ? 20 : 0) + (['d4', 'e4', 'd5', 'e5', 'c4', 'c5', 'f4', 'f5'].includes(m.to) ? 10 : 0);
    case 'endgame': return pieces <= 14 && m.piece === 'k' ? 15 : 0;
    default: return 0;
  }
}

function pickSoftmax(cands, temperature) {
  const best = cands[0].value;
  const weights = cands.map((c) => Math.exp(-Math.min(4000, best - c.value) / temperature));
  const total = weights.reduce((a, b) => a + b, 0);
  let x = Math.random() * total;
  for (let i = 0; i < cands.length; i++) { x -= weights[i]; if (x <= 0) return cands[i]; }
  return cands[0];
}

/**
 * Bot için hamle seçer. UCI hamle döndürür (ör. 'e2e4').
 * @param {object} bot
 * @param {Chess} chess oyunun mevcut hali (değiştirilmez)
 */
export async function chooseBotMove(bot, chess, { maxTime = Infinity, engines = { bot: getBotEngine, full: getFullBotEngine } } = {}) {
  const legal = chess.moves({ verbose: true });
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0].lan;

  const book = bookMove(bot, chess);
  if (book) return book;

  const p = botParams(bot);
  const fen = chess.fen();

  if (p.mode === 'limit') {
    const engine = p.full ? engines.full() : engines.bot();
    const options = p.full ? { UCI_LimitStrength: 'false' } : { UCI_LimitStrength: 'true', UCI_Elo: p.uciElo };
    const res = await engine.analyse(fen, { movetime: Math.max(100, Math.min(p.movetime, maxTime)), multipv: 1, options });
    return res.bestmove || legal[0].lan;
  }

  // İnsansı mod
  if (p.randomMove > 0 && Math.random() < p.randomMove) {
    const pool = bot.style === 'aggressive' ? legal.filter((m) => m.captured || m.san.includes('+')) : [];
    const from = pool.length ? pool : legal;
    return from[Math.floor(Math.random() * from.length)].lan;
  }
  const engine = engines.bot();
  const cap = Math.min(p.movetime || Infinity, maxTime);
  const res = await engine.analyse(fen, { depth: p.depth, multipv: p.multipv, movetime: Number.isFinite(cap) ? Math.max(150, cap) : undefined, options: { UCI_LimitStrength: 'false' } });
  if (!res.lines.length) return res.bestmove || legal[0].lan;

  let temperature = p.temperature;
  if (bot.style === 'tactical') temperature *= 0.8;
  if (bot.style === 'positional') temperature *= 0.9;
  if (bot.style === 'random') temperature *= 1.4;
  if (bot.style === 'endgame' && chess.board().flat().filter(Boolean).length <= 14) temperature *= 0.6;

  // Stil bonusu sadece en iyiye yakın (80 cp) adaylarda eşitlik bozucu olarak kullanılır; aksi halde bot taş feda eder
  const topVal = scoreValue(res.lines[0]);
  const cands = res.lines.filter((l) => l.move).map((l) => {
    const v = scoreValue(l);
    return { move: l.move, value: v + (topVal - v <= 80 ? styleBonus(bot, chess, l.move) : 0) };
  });
  cands.sort((a, b) => b.value - a.value);
  // Mat varsa güçlü botlar kaçırmaz; zayıflar bazen kaçırır
  const mateLine = res.lines.find((l) => l.mate !== null && l.mate > 0);
  // Mat 1 çok nadir kaçırılır, uzun matlar daha sık
  if (mateLine && Math.random() > p.blunder * (mateLine.mate === 1 ? 0.5 : 2)) return mateLine.move;

  if (Math.random() < p.blunder) {
    // Gaf: ilk tercih dışından rastgele
    if (cands.length > 1) return cands[1 + Math.floor(Math.random() * (cands.length - 1))].move;
    return legal[Math.floor(Math.random() * legal.length)].lan;
  }
  return pickSoftmax(cands, temperature).move;
}
