// Bot zorluk kontrolü: komşu güçteki botları birbirine karşı oynatır, skorları raporlar.
// Kullanım: node tools/bot-arena.mjs [--games 6] [--pairs emre:ana,ana:chloe]
import { Chess } from 'chess.js';
import { parseArgs } from 'node:util';
import { NodeEngine, scoreValue } from './engine-node.mjs';
import { BOTS, botById } from '../public/js/data/bots.js';
import { chooseBotMove } from '../public/js/botplayer.js';

const { values: args } = parseArgs({
  options: {
    games: { type: 'string', default: '6' },
    pairs: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
  },
});
if (args.help) {
  console.log('node tools/bot-arena.mjs [--games N] [--pairs idA:idB,idC:idD]');
  process.exit(0);
}

/** NodeEngine'i tarayıcı Engine arayüzüne (bestmove + lines) uyarlar. */
class EngineAdapter {
  constructor(flavor) { this.e = new NodeEngine(flavor); this.ready = this.e.init({ Hash: 32 }); }
  async analyse(fen, { depth = 12, multipv = 1, movetime = 0, options = {} } = {}) {
    await this.ready;
    const opts = { UCI_LimitStrength: 'false', ...options };
    for (const [k, v] of Object.entries(opts)) this.e.send(`setoption name ${k} value ${v}`);
    const lines = await this.e.analyse(fen, { depth, multipv, movetime: movetime || 0 });
    return { bestmove: lines[0]?.move || null, lines };
  }
  quit() { this.e.quit(); }
}

async function playGame(white, black, engines) {
  const chess = new Chess();
  for (let ply = 0; ply < 160 && !chess.isGameOver(); ply++) {
    const bot = chess.turn() === 'w' ? white : black;
    const uci = await chooseBotMove(bot, chess, { engines, maxTime: 3000 });
    if (!uci) break;
    chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  }
  if (chess.isCheckmate()) return chess.turn() === 'w' ? 0 : 1;
  if (chess.isGameOver()) return 0.5;
  // Hamle sınırı: motor değerlendirmesiyle hakem kararı
  const r = await engines.bot().analyse(chess.fen(), { depth: 14 });
  const v = r.lines[0] ? scoreValue(r.lines[0]) * (chess.turn() === 'w' ? 1 : -1) : 0;
  return v > 300 ? 1 : v < -300 ? 0 : 0.5;
}

async function main() {
  const sorted = BOTS.slice().sort((a, b) => a.elo - b.elo);
  const pairs = args.pairs
    ? args.pairs.split(',').map((p) => p.split(':').map((id) => botById(id)))
    : [[0, 3], [3, 7], [7, 11], [11, 15], [15, 19], [19, 23], [23, 27], [27, 31], [31, 34]].map(([a, b]) => [sorted[a], sorted[b]]);
  const lite = new EngineAdapter('lite-single');
  let full = null;
  const engines = { bot: () => lite, full: () => { full ??= new EngineAdapter('single'); return full; } };
  const n = Number(args.games);
  for (const [a, b] of pairs) {
    if (!a || !b) { console.error('Bilinmeyen bot çifti'); continue; }
    let scoreB = 0;
    for (let g = 0; g < n; g++) {
      const bWhite = g % 2 === 0;
      const res = await playGame(bWhite ? b : a, bWhite ? a : b, engines);
      scoreB += bWhite ? res : 1 - res;
    }
    const pct = Math.round((scoreB / n) * 100);
    console.log(`${b.name} (${b.elo}) vs ${a.name} (${a.elo}): ${scoreB}/${n} (%${pct}) ${pct >= 60 ? 'OK' : 'KONTROL'}`);
  }
  lite.quit();
  full?.quit();
}

main().catch((err) => { console.error('Hata:', err.message); process.exit(1); });
