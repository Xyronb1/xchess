// Wi-Fi oyununun kuralları (ağdan ve ekrandan bağımsız, tests/lan.test.mjs denetler).
// Karşıdan gelen her şey burada süzülür: metinler kısaltılır, sayılar sınırlanır, hamleler chess.js ile denenir.
import { Chess } from '../vendor/chess.js';

export const PROTO = 1;
const START_FEN = new Chess().fen();
const MAX_MS = 24 * 3600000;

const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n) : '');
const ms = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(MAX_MS, Math.round(v))) : null);
export const cleanName = (v) => str(v, 24) || '?';

export function cleanTc(tc) {
  const base = ms(tc?.base);
  return base ? { base, inc: ms(tc.inc) || 0, label: str(tc.label, 12) } : null;
}

export function cleanClocks(c) {
  const w = ms(c?.w); const b = ms(c?.b);
  return w === null || b === null ? null : { w, b };
}

/** Hamle listesi baştan sona yasalsa aynen döner, değilse null. */
export function legalLine(moves) {
  if (!Array.isArray(moves) || moves.length > 1000) return null;
  const c = new Chess();
  try {
    for (const m of moves) {
      if (typeof m !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)) return null;
      c.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    }
  } catch { return null; }
  return moves.slice();
}

const REASONS = ['resign', 'timeout', 'timeoutDraw', 'agreement', 'abandon', 'checkmate', 'stalemate', 'insufficient', 'repetition', 'fifty'];
export function cleanResult(r) {
  if (!r || !REASONS.includes(r.reason) || !['w', 'b', null].includes(r.winner)) return null;
  return { winner: r.winner, reason: r.reason };
}

/**
 * İki tarafın oyunu farklıysa kim kimi izler?
 * rev: kabul edilen geri almalarda artar; büyük olan kazanır. Eşitse biri ötekinin devamıysa uzun olan geçerlidir
 * (sırayla oynandığı için iki taraf aynı anda ileri gidemez).
 * Dönen: 'same' | 'take' (onunki geçerli) | 'give' (benimki geçerli, gönder) | 'broken' (uyuşmuyor)
 */
export function compareLines(mine, theirs) {
  if (theirs.rev !== mine.rev) return theirs.rev > mine.rev ? 'take' : 'give';
  const n = Math.min(mine.moves.length, theirs.moves.length);
  for (let i = 0; i < n; i++) if (mine.moves[i] !== theirs.moves[i]) return 'broken';
  if (mine.moves.length === theirs.moves.length) return 'same';
  return theirs.moves.length > n ? 'take' : 'give';
}

/** Masa sahibinin kurduğu yeni oyun. table: {color: 'w'|'b'|'r', tc, takebacks} */
export function newGame({ table, name, opponent, seat, color }) {
  const mine = color || (table.color === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : table.color);
  return {
    id: `l${Date.now()}${Math.random().toString(36).slice(2, 7)}`, mode: 'lan', role: 'host', seat, botId: null, userColor: mine, myName: cleanName(name), oppName: cleanName(opponent),
    startFen: START_FEN, moves: [], rev: 0, tc: table.tc, clocks: table.tc ? { w: table.tc.base, b: table.tc.base } : null,
    options: { takebacks: !!table.takebacks }, result: null, startedAt: Date.now(),
  };
}

/** Konuğa gönderilen başlangıç mesajı. */
export const startMessage = (g) => ({ t: 'start', v: PROTO, id: g.id, color: g.userColor === 'w' ? 'b' : 'w', name: g.myName, tc: g.tc, takebacks: g.options.takebacks, ...lineOf(g) });

/** Oyunun eşitlenen kısmı. */
export const lineOf = (g) => ({ rev: g.rev, moves: g.moves, clocks: g.clocks, result: g.result });

/** Eşitleme mesajının içini süzer; oyun başka ya da hamleler yasa dışıysa null. */
export function readLine(m, id) {
  const moves = m.id === id ? legalLine(m.moves) : null;
  return moves && Number.isInteger(m.rev) && m.rev >= 0 ? { rev: m.rev, moves, clocks: cleanClocks(m.clocks), result: cleanResult(m.result) } : null;
}

/** Başlangıç mesajından konuğun oyunu; bozuksa null. */
export function guestGame(m, { name, seat }) {
  const id = str(m.id, 40);
  const line = id && readLine(m, id);
  if (!line || !['w', 'b'].includes(m.color)) return null;
  const tc = cleanTc(m.tc);
  return {
    id, mode: 'lan', role: 'guest', seat, botId: null, userColor: m.color, myName: cleanName(name), oppName: cleanName(m.name),
    startFen: START_FEN, moves: line.moves, rev: line.rev, tc, clocks: tc ? line.clocks || { w: tc.base, b: tc.base } : null,
    options: { takebacks: m.takebacks === true }, result: line.result, startedAt: Date.now(),
  };
}

/** Kullanıcının yazdığı adres: "192.168.1.20" veya "192.168.1.20:37322". */
export function parseAddress(text) {
  const m = /^\s*(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?\s*$/.exec(text);
  if (!m || m[1].split('.').some((n) => Number(n) > 255)) return null;
  const port = m[2] ? Number(m[2]) : 37321;
  return port >= 1 && port <= 65535 ? { ip: m[1], port } : null;
}
