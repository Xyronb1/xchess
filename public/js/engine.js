// Tarayıcıda Stockfish 19'u Web Worker olarak çalıştırır; işleri sıraya koyar.
import { t } from './i18n.js';

const FLAVORS = {
  lite: 'vendor/stockfish/stockfish-19-lite-single.js',
  full: 'vendor/stockfish/stockfish-19-single.js',
};

/** Skoru tek sayıya çevirir (mat çok büyük değer). Sıra gelen taraf açısından. */
export function scoreValue(s) {
  if (!s) return 0;
  if (s.mate !== null && s.mate !== undefined) return s.mate > 0 ? 100000 - s.mate : -100000 - s.mate;
  return s.cp ?? 0;
}

/** Beklenen puan (0..1), lichess kazanma olasılığı formülü. */
export function expectedPoints(s) {
  if (!s) return 0.5;
  if (s.mate !== null && s.mate !== undefined) {
    if (s.mate === 0) return 0;
    return s.mate > 0 ? 1 : 0;
  }
  const cp = Math.max(-1500, Math.min(1500, s.cp ?? 0));
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}

export function negate(s) {
  if (!s) return s;
  return { cp: s.cp === null || s.cp === undefined ? null : -s.cp, mate: s.mate === null || s.mate === undefined ? null : -s.mate };
}

export function formatScore(s, whitePov = true) {
  if (!s) return '0.0';
  if (s.mate !== null && s.mate !== undefined) {
    if (s.mate === 0) return '#';
    const m = whitePov ? s.mate : -s.mate;
    return (m > 0 ? '' : '-') + 'M' + Math.abs(m);
  }
  const v = (s.cp ?? 0) / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}

export class Engine {
  constructor(flavor = 'lite', { hash = 32 } = {}) {
    this.flavor = flavor;
    this.hash = hash;
    this.queue = [];
    this.current = null;
    this.listeners = [];
    this.failed = false;
    this.ready = this.start(flavor).catch(async (err) => {
      if (flavor === 'full') {
        console.warn('Tam motor yüklenemedi, Lite motora geçiliyor:', err);
        try { this.worker?.terminate(); } catch { /* yok say */ }
        this.flavor = 'lite';
        return this.start('lite');
      }
      this.failed = true;
      throw err;
    });
  }

  start(flavor) {
    return new Promise((resolve, reject) => {
      let worker;
      try {
        worker = new Worker(FLAVORS[flavor]);
      } catch (err) {
        reject(err);
        return;
      }
      this.worker = worker;
      const timer = setTimeout(() => reject(new Error(t('err.engineTimeout'))), 60000);
      let stage = 0;
      worker.onerror = (e) => { clearTimeout(timer); reject(new Error(e.message || t('err.engine'))); };
      worker.onmessage = (e) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data);
        if (stage === 0 && line.startsWith('uciok')) {
          stage = 1;
          worker.postMessage(`setoption name Hash value ${this.hash}`);
          worker.postMessage('isready');
        } else if (stage === 1 && line.startsWith('readyok')) {
          stage = 2;
          clearTimeout(timer);
          worker.onmessage = (ev) => this.onLine(typeof ev.data === 'string' ? ev.data : String(ev.data));
          // Çalışırken çökerse bekleyen işler hata ile biter (yoksa onları bekleyen kod asılı kalır)
          worker.onerror = (ev) => this.crash(new Error(ev.message || t('err.engine')));
          resolve();
        }
      };
      worker.postMessage('uci');
    });
  }

  crash(err) {
    this.failed = true;
    try { this.worker?.terminate(); } catch { /* yok say */ }
    this.worker = null;
    const jobs = [this.current, ...this.queue.splice(0)].filter(Boolean);
    this.current = null;
    for (const j of jobs) j.reject(err);
  }

  onLine(line) {
    const job = this.current;
    if (!job) return;
    if (line.startsWith('info')) {
      const n = line.match(/ nodes (\d+)/);
      if (n) job.nodes = Number(n[1]);
    }
    if (line.startsWith('info') && line.includes(' pv ')) {
      if (line.includes('lowerbound') || line.includes('upperbound')) return;
      const depth = Number((line.match(/ depth (\d+)/) || [])[1] || 0);
      const mpv = Number((line.match(/ multipv (\d+)/) || [0, 1])[1]);
      const cp = line.match(/ score cp (-?\d+)/);
      const mate = line.match(/ score mate (-?\d+)/);
      const pv = line.split(' pv ')[1].trim().split(' ');
      const info = { depth, multipv: mpv, move: pv[0], pv, cp: cp ? Number(cp[1]) : null, mate: mate ? Number(mate[1]) : null };
      const prev = job.lines.get(mpv);
      if (!prev || depth >= prev.depth) job.lines.set(mpv, info);
      job.onInfo?.(info, this.sortedLines(job));
    } else if (line.startsWith('bestmove')) {
      const best = line.split(' ')[1];
      this.current = null;
      const lines = this.sortedLines(job);
      if (lines.length && best && best !== '(none)' && lines[0].move !== best) {
        const i = lines.findIndex((l) => l.move === best);
        if (i > 0) lines.unshift(lines.splice(i, 1)[0]);
      }
      job.resolve({ bestmove: best === '(none)' ? null : best, lines, nodes: job.nodes || 0 });
      this.next();
    }
  }

  sortedLines(job) {
    return [...job.lines.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]);
  }

  /**
   * Analiz işi. Ayarlar: depth, movetime, multipv, options {UCI_Elo...}, onInfo, infinite,
   * fresh (hash temizlenir), searchmoves (yalnızca bu hamleler aranır)
   * Sonuç: {bestmove, lines:[{move, cp, mate, pv, depth}], nodes}
   */
  analyse(fen, { depth, movetime, multipv = 1, options = {}, onInfo, infinite = false, moves = [], fresh = false, searchmoves = [] } = {}) {
    return new Promise((resolve, reject) => {
      if (this.failed && !this.worker) { reject(new Error(t('err.engine'))); return; }
      this.queue.push({ fen, depth, movetime, multipv, options, onInfo, infinite, moves, fresh, searchmoves, resolve, reject, lines: new Map() });
      this.ready.then(() => this.next(), reject);
    });
  }

  next() {
    if (this.current || !this.queue.length || !this.worker) return;
    const job = this.queue.shift();
    if (job.cancelled) { job.resolve({ bestmove: null, lines: [] }); this.next(); return; }
    this.current = job;
    const w = this.worker;
    const opts = { UCI_LimitStrength: 'false', ...job.options, MultiPV: job.multipv };
    for (const [k, v] of Object.entries(opts)) w.postMessage(`setoption name ${k} value ${v}`);
    // fresh: hash temizlenir, sonuç önceki aramalardan bağımsız olur (inceleme her cihazda aynı çıkar)
    if (job.fresh) w.postMessage('ucinewgame');
    w.postMessage(`position fen ${job.fen}${job.moves.length ? ' moves ' + job.moves.join(' ') : ''}`);
    const only = job.searchmoves.length ? ` searchmoves ${job.searchmoves.join(' ')}` : '';
    if (job.infinite) w.postMessage('go infinite');
    else if (job.movetime && job.depth) w.postMessage(`go depth ${job.depth} movetime ${job.movetime}${only}`);
    else if (job.movetime) w.postMessage(`go movetime ${job.movetime}${only}`);
    else w.postMessage(`go depth ${job.depth || 12}${only}`);
  }

  /** Bekleyen tüm işleri iptal eder, çalışanı durdurur. */
  stop() {
    for (const j of this.queue) j.cancelled = true;
    if (this.current) this.worker?.postMessage('stop');
  }

  newGame() {
    this.ready.then(() => { if (!this.current) this.worker.postMessage('ucinewgame'); }).catch(() => {});
  }

  terminate() {
    this.stop();
    try { this.worker?.terminate(); } catch { /* yok say */ }
    this.worker = null;
    if (this.current) { this.current.resolve({ bestmove: null, lines: [] }); this.current = null; }
    // Sırada bekleyen işler de boş sonuçla biter (yoksa onları bekleyen kod asılı kalır)
    for (const j of this.queue.splice(0)) j.resolve({ bestmove: null, lines: [] });
  }
}

// Paylaşılan motorlar: bot motoru (lite) ve analiz motoru (ayara göre lite/full)
let botEngine = null;
const analysisEngines = {};

export function getBotEngine() {
  if (!botEngine || botEngine.failed) botEngine = new Engine('lite');
  return botEngine;
}

/** Analiz motoru: 'lite' (hızlı, canlı koç) veya 'full' (en güçlü, inceleme). */
export function getAnalysisEngine(flavor = 'lite') {
  const e = analysisEngines[flavor];
  if (!e || e.failed) analysisEngines[flavor] = new Engine(flavor);
  return analysisEngines[flavor];
}

/**
 * İnceleme için kaç Stockfish işçisi: çekirdek sayısına göre. Tam NNUE'de bellek yüzünden en fazla 2;
 * Lite'ta PC'de 8, telefonda 6 (küçük çekirdekler de iş görür, bellek sınırlı).
 */
export function reviewWorkerCount(flavor = 'lite') {
  const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 2;
  const app = typeof window !== 'undefined' && !!window.XchessAndroid;
  const max = flavor === 'full' ? 2 : app ? 6 : 8;
  return Math.max(1, Math.min(max, cores - 1));
}

/**
 * Oyun incelemesi için paralel motor havuzu. Tek iş parçacıklı Stockfish'te asıl hızlanma,
 * pozisyonları birden çok işçiye paylaştırmaktan gelir. Tüm işçiler aynı ayarla (16 MB hash)
 * açılır: hangi parça hangi işçiye düşerse düşsün sonuç aynı olur. İş bitince release() kapatır.
 */
export function createReviewPool(flavor = 'lite') {
  const engines = [];
  for (let i = 0; i < reviewWorkerCount(flavor); i++) engines.push(new Engine(flavor, { hash: 16 }));
  return {
    engines,
    release: () => { for (const e of engines) e.terminate(); },
  };
}

let fullBotEngine = null;
/** XYROX Engine gibi tam güç botlar için ayrı tam motor. */
export function getFullBotEngine() {
  if (!fullBotEngine || fullBotEngine.failed) fullBotEngine = new Engine('full');
  return fullBotEngine;
}
