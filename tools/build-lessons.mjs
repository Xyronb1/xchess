// Dersleri doğrular (chess.js + Stockfish) ve public/data/lessons.json dosyasını üretir.
// Ayrıca bot açılış repertuvarlarını ve açılış kütüphanesini yasallık açısından kontrol eder.
import { Chess, validateFen } from 'chess.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from './lessons-src.mjs';
import { BOTS } from '../public/js/data/bots.js';
import { OPENINGS } from '../public/js/data/openings.js';
import { NodeEngine } from './engine-node.mjs';
import { LESSON_I18N } from './lessons-i18n.mjs';

// Dil bağımsız metinler (sayılar, kare adları, SAN hamleleri) çevrilmez
const NEUTRAL = /^([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?[+#]?|\d+|O-O(-O)?)$/;
const missing = new Set();
/** Türkçe metni {tr, en, ru} nesnesine çevirir; nesneyse aynen döndürür. */
function tx(v) {
  if (v === undefined || v === null) return v;
  if (typeof v === 'object') return v;
  if (NEUTRAL.test(v.trim())) return v;
  const m = LESSON_I18N[v];
  if (!m) { missing.add(v); return v; }
  return { tr: m[2] || v, en: m[0], ru: m[1] };
}

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, '..', 'public', 'data');
const errors = [];
const lenient = process.argv.includes('--lenient');
const warnings = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const warn = (where, msg) => (lenient ? warnings : errors).push(`${where}: ${msg}`);

function checkFen(fen, where) {
  const v = validateFen(fen);
  if (!v.ok) { fail(where, `geçersiz FEN (${v.error})`); return false; }
  const parts = fen.split(' ');
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  parts[3] = '-';
  if (new Chess(parts.join(' '), { skipValidation: true }).inCheck()) { fail(where, 'sırası olmayan taraf şahta (yasadışı)'); return false; }
  return true;
}

function sanToUciLine(startFen, sanLine, where) {
  const c = new Chess(startFen);
  const uci = []; const san = [];
  for (const tok of sanLine.split(/\s+/).filter(Boolean)) {
    try {
      const m = c.move(tok);
      uci.push(m.lan); san.push(m.san);
    } catch {
      fail(where, `yasadışı hamle "${tok}" (${san.length + 1}. yarım hamle)`);
      return null;
    }
  }
  return { uci, san, finalFen: c.fen(), mate: c.isCheckmate() };
}

function resolvePosition(step, where) {
  if (step.startMoves) {
    const r = sanToUciLine(new Chess().fen(), step.startMoves, where);
    return r ? r.finalFen : null;
  }
  if (step.fen) return checkFen(step.fen, where) ? new Chess(step.fen).fen() : null;
  return null;
}

/** "accept" koşulunu sağlayan yasal hamle var mı? */
function acceptOk(fen, accept) {
  const c = new Chess(fen);
  const inCheck = c.inCheck();
  return c.moves({ verbose: true }).some((m) => {
    const t = new Chess(fen);
    t.move(m);
    switch (accept) {
      case 'check': return t.inCheck();
      case 'mate': return t.isCheckmate();
      case 'capture': return !!m.captured;
      case 'promote': return !!m.promotion;
      case 'castle': return m.flags.includes('k') || m.flags.includes('q');
      case 'enpassant': return m.flags.includes('e');
      case 'block': return inCheck && m.piece !== 'k' && !m.captured;
      default: return false;
    }
  });
}

function loadJson(name) {
  const p = path.join(dataDir, name);
  if (!existsSync(p)) return [];
  return JSON.parse(readFileSync(p, 'utf8'));
}

async function main() {
  const engine = new NodeEngine('lite-single');
  await engine.init({ Hash: 64 });
  const mainPuzzles = loadJson('puzzles.json');
  const extraPuzzles = loadJson('puzzles-extra.json');
  if (!mainPuzzles.length) fail('bulmacalar', 'puzzles.json yok; önce build-puzzles.mjs');
  const usedPuzzles = new Set();
  const pickPuzzles = (themes, band, count) => {
    const fits = (p) => themes.some((t) => p.themes.includes(t));
    const inBand = (p) => p.rating >= band[0] && p.rating < band[1];
    const pools = [extraPuzzles.filter((p) => fits(p) && inBand(p)), mainPuzzles.filter((p) => fits(p) && inBand(p)),
      extraPuzzles.filter(fits), mainPuzzles.filter(fits)];
    const out = [];
    for (const pool of pools) {
      for (const p of pool.slice().sort((a, b) => a.rating - b.rating)) {
        if (out.length >= count) break;
        const key = p.fen + p.moves[0];
        if (usedPuzzles.has(key) || out.some((x) => x.fen === p.fen)) continue;
        usedPuzzles.add(key);
        out.push({ fen: p.fen, moves: p.moves, rating: p.rating, themes: p.themes });
      }
      if (out.length >= count) break;
    }
    return out;
  };

  const output = { generated: new Date().toISOString(), categories: [] };
  let total = 0;
  for (const cat of CATEGORIES) {
    const lessons = [];
    for (let i = 0; i < cat.lessons.length; i++) {
      const src = cat.lessons[i];
      const id = `${cat.id}-${i + 1}`;
      const where = `${id} "${src.title}"`;
      const steps = [];
      for (let s = 0; s < src.steps.length; s++) {
        const step = src.steps[s];
        const w = `${where} adım ${s + 1} (${step.type})`;
        switch (step.type) {
          case 'text': {
            const out = { type: 'text', text: tx(step.text) };
            if (step.fen || step.startMoves) { const f = resolvePosition(step, w); if (f) out.fen = f; }
            if (step.ideas) out.ideas = step.ideas.map(tx);
            steps.push(out);
            break;
          }
          case 'quiz':
            if (!Array.isArray(step.options) || step.answer < 0 || step.answer >= step.options.length) fail(w, 'quiz cevabı geçersiz');
            steps.push({ type: 'quiz', q: tx(step.q), options: step.options.map(tx), answer: step.answer, explain: tx(step.explain) });
            break;
          case 'find': {
            const f = resolvePosition(step, w);
            if (!f) break;
            if (new Chess(f).isGameOver()) { fail(w, 'pozisyonda oyun bitmiş'); break; }
            const out = { type: 'find', fen: f, text: tx(step.text) };
            if (step.solution) {
              const c = new Chess(f);
              const sol = [];
              let ok = true;
              for (const u of step.solution) {
                try { sol.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).lan); } catch { fail(w, `çözüm hamlesi yasadışı: ${u}`); ok = false; break; }
              }
              if (!ok) break;
              if (sol.length % 2 === 0) fail(w, 'çözüm oyuncu hamlesiyle bitmeli (tek sayıda hamle)');
              out.solution = sol;
            } else if (step.accept) {
              if (!acceptOk(f, step.accept)) fail(w, `"${step.accept}" koşulunu sağlayan hamle yok`);
              out.accept = step.accept;
            } else fail(w, 'solution veya accept gerekli');
            steps.push(out);
            break;
          }
          case 'goal': {
            const f = resolvePosition(step, w);
            if (!f) break;
            const r = await engine.analyse(f, { depth: 20, multipv: 1, movetime: 5000 });
            const e = r[0];
            if (!e) { fail(w, 'motor değerlendiremedi'); break; }
            const score = e.mate !== null ? (e.mate > 0 ? 100000 : -100000) : e.cp;
            if (step.goal === 'mate') {
              if (step.maxMoves <= 3) { if (!(e.mate !== null && e.mate > 0 && e.mate <= step.maxMoves)) fail(w, `mat ${step.maxMoves} bulunamadı (motor: ${e.mate !== null ? 'M' + e.mate : e.cp})`); } else if (score < 150) fail(w, `kazanç yok (${score})`);
            } else if (step.goal === 'promote' || step.goal === 'win') {
              if (score < 300) fail(w, `kazanç yok (${score})`);
            } else if (step.goal === 'draw') {
              if (Math.abs(score) > 150) fail(w, `beraberlik değil (${score})`);
            } else fail(w, `bilinmeyen hedef ${step.goal}`);
            steps.push({ type: 'goal', fen: f, goal: step.goal, maxMoves: step.maxMoves, text: tx(step.text) });
            break;
          }
          case 'best': {
            const f = resolvePosition(step, w);
            if (!f) break;
            if (new Chess(f).isGameOver()) { fail(w, 'pozisyonda oyun bitmiş'); break; }
            steps.push({ type: 'best', fen: f, text: tx(step.text), tolerance: step.tolerance || 60 });
            break;
          }
          case 'line': {
            const r = sanToUciLine(new Chess().fen(), step.moves, w);
            if (!r) break;
            if (step.guess && /#$/.test(step.moves.trim()) && !r.mate) fail(w, 'satır # ile bitiyor ama mat değil');
            steps.push({ type: 'line', moves: r.uci, san: r.san, side: step.side, text: tx(step.text), guess: !!step.guess });
            break;
          }
          case 'puzzles': {
            const list = pickPuzzles(step.themes, step.band, step.count);
            if (list.length < Math.min(3, step.count)) warn(w, `yeterli bulmaca yok (${list.length})`);
            steps.push({ type: 'puzzleset', puzzles: list, text: tx(step.text) });
            break;
          }
          default: fail(w, `bilinmeyen adım türü ${step.type}`);
        }
      }
      lessons.push({ id, title: tx(src.title), desc: tx(src.desc), steps });
      total++;
    }
    output.categories.push({ id: cat.id, name: cat.name, icon: cat.icon, lessons });
  }

  // Bot repertuvarları ve açılışlar
  for (const bot of BOTS) for (const side of ['white', 'black']) for (const line of bot.book[side]) sanToUciLine(new Chess().fen(), line, `bot ${bot.id} ${side}`);
  for (const o of OPENINGS) sanToUciLine(new Chess().fen(), o.moves, `açılış ${o.id}`);
  engine.quit();

  if (missing.size) errors.push(`Çevirisi eksik ${missing.size} metin:\n  ${[...missing].slice(0, 30).join('\n  ')}`);
  console.log(`Toplam ders: ${total}`);
  for (const c of output.categories) console.log(`  ${c.name.tr || c.name}: ${c.lessons.length}`);
  if (warnings.length) console.warn(`\n${warnings.length} UYARI:\n- ${warnings.join('\n- ')}`);
  if (errors.length) {
    console.error(`\n${errors.length} HATA:\n- ${errors.join('\n- ')}`);
    process.exit(1);
  }
  writeFileSync(path.join(dataDir, 'lessons.json'), JSON.stringify(output));
  console.log('lessons.json yazıldı.');
}

main().catch((err) => { console.error('Hata:', err.message); process.exit(1); });
