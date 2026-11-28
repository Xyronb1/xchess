// Node tarafında Stockfish'i ayrı bir süreç olarak çalıştırıp UCI ile konuşan küçük sarmalayıcı.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

/** Skoru tek bir sayıya çevirir: mat skorları çok büyük değer alır. */
export function scoreValue(s) {
  if (s.mate !== null && s.mate !== undefined) return s.mate > 0 ? 100000 - s.mate : -100000 - s.mate;
  return s.cp;
}

/** Lichess formülü: santipiyonu -1..1 arası kazanma şansına çevirir. */
export function winChance(s) {
  if (s.mate !== null && s.mate !== undefined) return s.mate > 0 ? 1 : -1;
  const cp = Math.max(-1500, Math.min(1500, s.cp));
  return 2 / (1 + Math.exp(-0.00368208 * cp)) - 1;
}

export class NodeEngine {
  constructor(flavor = 'lite-single') {
    const enginePath = require('stockfish').findEngine(flavor);
    this.proc = spawn(process.execPath, [enginePath], { stdio: 'pipe' });
    this.buffer = '';
    this.waiter = null;
    this.lines = [];
    this.proc.stdout.setEncoding('utf8');
    this.proc.stdout.on('data', (chunk) => this.onData(chunk));
    this.proc.on('error', (err) => { console.error('Motor başlatılamadı:', err.message); process.exit(2); });
  }

  onData(chunk) {
    this.buffer += chunk;
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      this.lines.push(line);
      if (this.waiter && this.waiter.test(line)) {
        const w = this.waiter;
        this.waiter = null;
        const collected = this.lines;
        this.lines = [];
        w.resolve(collected);
      }
    }
  }

  send(cmd) { this.proc.stdin.write(cmd + '\n'); }

  waitFor(regex, timeoutMs = 60000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.waiter = null; reject(new Error('Motor zaman aşımı')); }, timeoutMs);
      this.waiter = { test: (l) => regex.test(l), resolve: (v) => { clearTimeout(timer); resolve(v); } };
    });
  }

  async init(options = {}) {
    this.send('uci');
    await this.waitFor(/^uciok/);
    for (const [k, v] of Object.entries(options)) this.send(`setoption name ${k} value ${v}`);
    this.send('isready');
    await this.waitFor(/^readyok/);
  }

  async newGame() {
    this.send('ucinewgame');
    this.send('isready');
    await this.waitFor(/^readyok/);
  }

  /**
   * Pozisyonu analiz eder. Dönen dizi: [{move, cp, mate, pv}] sırayla (en iyi önce),
   * skorlar hamle sırası gelen taraf açısından.
   */
  async analyse(fen, { depth = 14, multipv = 1, movetime = 0 } = {}) {
    this.lines = [];
    this.send(`setoption name MultiPV value ${multipv}`);
    this.send(`position fen ${fen}`);
    this.send(movetime ? `go depth ${depth} movetime ${movetime}` : `go depth ${depth}`);
    const lines = await this.waitFor(/^bestmove/);
    const byPv = new Map();
    for (const line of lines) {
      if (!line.startsWith('info') || !line.includes(' pv ') || line.includes('lowerbound') || line.includes('upperbound')) continue;
      const d = Number((line.match(/ depth (\d+)/) || [])[1]);
      const mpv = Number((line.match(/ multipv (\d+)/) || [0, 1])[1]);
      const cp = line.match(/ score cp (-?\d+)/);
      const mate = line.match(/ score mate (-?\d+)/);
      const pv = line.split(' pv ')[1].trim().split(' ');
      const prev = byPv.get(mpv);
      if (!prev || d >= prev.depth) {
        byPv.set(mpv, { depth: d, move: pv[0], cp: cp ? Number(cp[1]) : null, mate: mate ? Number(mate[1]) : null, pv });
      }
    }
    const best = lines.find((l) => l.startsWith('bestmove'));
    const bestMove = best ? best.split(' ')[1] : null;
    const result = [...byPv.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    if (result.length && bestMove && bestMove !== '(none)' && result[0].move !== bestMove) {
      const found = result.findIndex((r) => r.move === bestMove);
      if (found > 0) result.unshift(result.splice(found, 1)[0]);
    }
    return result;
  }

  quit() { try { this.send('quit'); } catch { /* süreç zaten kapalı */ } setTimeout(() => this.proc.kill(), 200); }
}
