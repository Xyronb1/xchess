// Dersleri doğrular (chess.js + Stockfish) ve public/data/lessons.json dosyasını üretir.
// Ayrıca bot açılış repertuvarlarını ve açılış kütüphanesini yasallık açısından kontrol eder.
import { Chess, validateFen } from 'chess.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORIES } from './course-src.mjs';
import { readdirSync } from 'node:fs';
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
      case 'double': return m.flags.includes('b');
      default: return accept.startsWith('capture:') ? m.captured === accept.slice(8) : false;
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
  // Lichess bulmacaları: tema dosyaları + karışık havuz (tools/import-lichess-puzzles.mjs)
  const themeDir = path.join(dataDir, 'puzzles');
  if (!existsSync(themeDir)) fail('bulmacalar', 'public/data/puzzles yok; önce import-lichess-puzzles.mjs');
  const allPuzzles = new Map();
  for (const f of existsSync(themeDir) ? readdirSync(themeDir) : []) {
    if (!f.endsWith('.json') || f === 'index.json') continue;
    for (const p of loadJson(path.join('puzzles', f))) allPuzzles.set(p.lid || p.id, p);
  }
  for (const p of loadJson('puzzles-extra.json')) allPuzzles.set(p.lid || p.id, p);
  // Ana 300 bölüm derslerde tekrar kullanılmasın
  const usedPuzzles = new Set(loadJson('puzzles.json').map((p) => p.lid || p.id));
  const pool = [...allPuzzles.values()].sort((a, b) => a.rating - b.rating);
  const pickPuzzles = (themes, band, count) => {
    const fits = (p) => themes.some((t) => p.themes.includes(t));
    const cands = pool.filter((p) => fits(p) && p.rating >= band[0] && p.rating < band[1] && !usedPuzzles.has(p.lid || p.id));
    // Aralığa eşit yayılmış seçim: kolaydan zora sıralı
    const out = [];
    for (let i = 0; i < count && cands.length; i++) {
      const p = cands[Math.floor(((i + 0.5) * cands.length) / count)] || cands[cands.length - 1];
      if (out.includes(p)) continue;
      usedPuzzles.add(p.lid || p.id);
      out.push({ fen: p.fen, moves: p.moves, rating: p.rating, themes: p.themes });
    }
    return out;
  };

  /** Pozisyonun motor değerlendirmesi (sıra gelen taraf açısından, mat büyük sayı). */
  const val = (e) => (e.mate !== null ? (e.mate > 0 ? 100000 - e.mate * 100 : -100000 - e.mate * 100) : e.cp);
  /**
   * Çözüm doğrulama: her oyuncu hamlesi motorun en iyi hamlesi ve ikinci en iyiden belirgin üstün olmalı
   * (son hamle matsa her mat kabul edilir). Rakip hamlesi '*' ise motorun en iyi cevabı yazılır.
   */
  async function verifySolution(startFen, solution, w) {
    const c = new Chess(startFen);
    const out = [];
    for (let k = 0; k < solution.length; k++) {
      const fenNow = c.fen();
      const r = await engine.analyse(fenNow, { depth: 18, multipv: 2 });
      let u = solution[k];
      if (u === '*') {
        if (k % 2 === 0) { fail(w, 'oyuncu hamlesi * olamaz'); return null; }
        if (!r[0]) { fail(w, 'rakip cevabı bulunamadı'); return null; }
        u = r[0].move;
      }
      let m;
      try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { fail(w, `çözüm hamlesi yasadışı: ${u}`); return null; }
      out.push(m.lan);
      if (k % 2 === 1) continue;
      const last = k === solution.length - 1;
      if (last && c.isCheckmate()) continue;
      if (!r[0] || r[0].move !== m.lan) { fail(w, `${m.san} motorun en iyisi değil (motor: ${r[0]?.move} ${r[0]?.mate !== null ? 'M' + r[0]?.mate : r[0]?.cp})`); return null; }
      if (r[1]) {
        const b = val(r[0]); const s2 = val(r[1]);
        const mateBest = r[0].mate !== null && r[0].mate > 0;
        const unique = mateBest ? !(r[1].mate !== null && r[1].mate > 0 && r[1].mate <= r[0].mate + 1) : b - s2 >= 150 || (b >= 250 && s2 < 100);
        if (!unique) { fail(w, `${m.san} tek çözüm değil (alternatif ${r[1].move}: ${r[1].mate !== null ? 'M' + r[1].mate : r[1].cp})`); return null; }
      }
    }
    return out;
  }

  const output = { generated: new Date().toISOString(), categories: [] };
  let total = 0;
  for (const cat of CATEGORIES) {
    const lessons = [];
    for (let i = 0; i < cat.lessons.length; i++) {
      const src = cat.lessons[i];
      const id = `${cat.id}-${i + 1}`;
      const where = `${id} "${src.title.tr || src.title}"`;
      const steps = [];
      for (let s = 0; s < src.steps.length; s++) {
        const step = src.steps[s];
        const w = `${where} adım ${s + 1} (${step.type})`;
        switch (step.type) {
          case 'text': {
            const out = { type: 'text', text: tx(step.text) };
            if (step.fen || step.startMoves) { const f = resolvePosition(step, w); if (f) out.fen = f; }
            const sq = /^[a-h][1-8]$/;
            if (step.arrows) {
              out.arrows = step.arrows.map((a) => { const [mvs, color = 'green'] = a.split(':'); return { from: mvs.slice(0, 2), to: mvs.slice(2, 4), color }; });
              if (out.arrows.some((a) => !sq.test(a.from) || !sq.test(a.to))) fail(w, 'geçersiz ok');
            }
            if (step.marks) { out.marks = step.marks; if (step.marks.some((m) => !sq.test(m))) fail(w, 'geçersiz kare işareti'); }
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
              if (step.solution.length % 2 === 0) { fail(w, 'çözüm oyuncu hamlesiyle bitmeli (tek sayıda hamle)'); break; }
              const sol = await verifySolution(f, step.solution, w);
              if (!sol) break;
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
    output.categories.push({ id: cat.id, name: cat.name, icon: cat.icon, level: cat.level, lessons });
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
