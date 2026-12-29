// Çekirdek mantık testleri. Çalıştırma: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { Chess } from '../public/vendor/chess.js';
import { classify, accuracyFromWin, estimateElo, renderComment, lichessAccuracy } from '../public/js/review.js';
import { STRINGS } from '../public/js/i18n-strings.js';
import { readdirSync } from 'node:fs';
import { setLang } from '../public/js/i18n.js';
import { expectedPoints, scoreValue, negate, formatScore } from '../public/js/engine.js';
import { openingName, OPENINGS, bookPrefixes } from '../public/js/data/openings.js';
import { BOTS, botParams } from '../public/js/data/bots.js';
import { parsePlacement } from '../public/js/board.js';
import { eloUpdate } from '../public/js/store.js';
import { PuzzleRunner } from '../public/js/puzzle-runner.js';
import { formatClock } from '../public/js/util.js';
import { parseCommand, ELO_MIN, ELO_MAX } from '../public/js/devconsole.js';

const START = new Chess().fen();

/** Sahte motor değerlendirmesi ile bir oyunu sınıflandırır. */
function classifyLine(sans, evalList) {
  const c = new Chess();
  const fens = [c.fen()];
  const played = [];
  for (const s of sans) { played.push(c.move(s)); fens.push(c.fen()); }
  return classify({ startFen: START, fens, played, evals: evalList });
}

test('kazanma olasılığı ve skor yardımcıları', () => {
  assert.equal(expectedPoints({ cp: 0, mate: null }), 0.5);
  assert.ok(expectedPoints({ cp: 300, mate: null }) > 0.7);
  assert.equal(expectedPoints({ cp: null, mate: 3 }), 1);
  assert.equal(expectedPoints({ cp: null, mate: -2 }), 0);
  assert.ok(scoreValue({ mate: 1 }) > scoreValue({ mate: 5 }));
  assert.ok(scoreValue({ mate: -5 }) > scoreValue({ mate: -1 }));
  assert.deepEqual(negate({ cp: 50, mate: null }), { cp: -50, mate: null });
  assert.equal(formatScore({ cp: 123, mate: null }), '+1.2');
  assert.equal(formatScore({ cp: null, mate: -3 }), '-M3');
});

test('isabet formülü sınırlar içinde', () => {
  assert.equal(accuracyFromWin(50, 60), 100);
  assert.ok(accuracyFromWin(50, 49) > 90);
  assert.ok(accuracyFromWin(80, 10) < 10);
  assert.ok(accuracyFromWin(100, 0) >= 0);
  assert.ok(estimateElo(95) > estimateElo(70));
  assert.equal(estimateElo(null), null);
});

test('Çoban matı: Nf6 büyük hata, Qxf7# en iyi, ilk hamleler kitap', () => {
  const sans = ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'Nf6', 'Qxf7#'];
  const ev = (cp, best, second = null, secondMove = null) => ({ best: { cp, mate: null }, second, bestMove: best, pv: [best], secondMove });
  const evals = [
    ev(30, 'e2e4'), ev(-30, 'e7e5'), ev(30, 'g1f3'), ev(-10, 'b8c6'), ev(60, 'f1c4'),
    { best: { cp: -80, mate: null }, second: { cp: -90, mate: null }, bestMove: 'd8e7', pv: ['d8e7'] },
    { best: { cp: null, mate: 1 }, second: null, bestMove: 'h5f7', pv: ['h5f7'] },
    { best: { cp: null, mate: 0 }, second: null, bestMove: null, pv: [] },
  ];
  const r = classifyLine(sans, evals);
  assert.equal(r.moves[0].cls, 'book');
  assert.equal(r.moves[5].cls, 'blunder');
  assert.equal(r.moves[6].cls, 'best');
  assert.match(renderComment(r.moves[5].comment), /mat/i);
  assert.match(renderComment(r.moves[6].comment), /mat/i);
  setLang('en');
  assert.match(renderComment(r.moves[6].comment), /Checkmate/);
  setLang('ru');
  assert.match(renderComment(r.moves[5].comment), /мат/i);
  setLang('tr');
  assert.equal(r.counts.b.blunder, 1);
});

test('fedalı en iyi hamle Brilliant olarak sınıflanır', () => {
  // 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 4.Nxe5 Qg5 -> 5.Nxf7 (at fedası değil); kurgu: beyaz vezir h7'ye feda
  const fen = 'r1b2rk1/pp3ppp/2n5/8/3q4/2NB4/PPP2PPP/R2Q1RK1 w - - 0 1';
  const c = new Chess(fen);
  const m = c.move('Bxh7+'); // fil fedası: şah alabilir
  const fens = [fen, c.fen()];
  const evals = [
    { best: { cp: 150, mate: null }, second: { cp: 20, mate: null }, bestMove: 'd3h7', pv: ['d3h7'] },
    { best: { cp: -160, mate: null }, second: null, bestMove: 'g8h7', pv: ['g8h7'] },
  ];
  const r = classify({ startFen: fen, fens, played: [m], evals });
  assert.equal(r.moves[0].cls, 'brilliant');
});

test('açılış isimleri ve kitap ön ekleri', () => {
  assert.equal(openingName(['e4', 'c5']).tr, 'Sicilya Savunması');
  assert.equal(openingName(['e4', 'c5']).ru, 'Сицилианская защита');
  assert.equal(openingName(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']).en, 'Ruy Lopez');
  assert.ok(bookPrefixes().has('d4 Nf6 c4 g6'));
  assert.ok(OPENINGS.length >= 80);
  for (const o of OPENINGS) {
    const c = new Chess();
    for (const s of o.moves.split(' ')) assert.doesNotThrow(() => c.move(s), `${o.id}: ${s}`);
  }
});

test('botlar: 30+ bot, benzersiz kimlik, ASCII isim, artan güç', () => {
  assert.ok(BOTS.length >= 30);
  assert.equal(new Set(BOTS.map((b) => b.id)).size, BOTS.length);
  for (const b of BOTS) assert.match(b.name, /^[\x20-\x7E]+$/, `ASCII olmayan isim: ${b.name}`);
  assert.ok(new Set(BOTS.map((b) => b.country)).size >= 25);
  const low = botParams(BOTS[0]); const mid = botParams(BOTS.find((b) => b.elo === 1500));
  assert.ok(low.temperature > mid.temperature);
  assert.ok(low.blunder > mid.blunder);
  assert.equal(botParams(BOTS[BOTS.length - 1]).mode, 'limit');
});

test('Elo güncellemesi', () => {
  assert.ok(eloUpdate(800, 1400, 1) > 800 + 25);
  assert.ok(eloUpdate(800, 1400, 0) < 800 && eloUpdate(800, 1400, 0) > 795);
  assert.equal(eloUpdate(1000, 1000, 0.5), 1000);
  assert.equal(eloUpdate(105, 400, 0, 40), 100); // taban 100
  assert.equal(eloUpdate(2000, 400, 1, 24), 2000); // çok zayıf rakibi yenmek puan vermez ama düşürmez
});

test('FEN yerleşim ayrıştırma', () => {
  const m = parsePlacement(START);
  assert.equal(m.size, 32);
  assert.equal(m.get('e1'), 'wK');
  assert.equal(m.get('d8'), 'bQ');
});

test('saat biçimi', () => {
  assert.equal(formatClock(65000), '1:05');
  assert.equal(formatClock(9500), '0:09.5');
  assert.equal(formatClock(3725000), '1:02:05');
});

test('PuzzleRunner: doğru hamle çözer, yanlış hamle hata sayar', async () => {
  const calls = { solved: 0, wrong: 0 };
  const fakeBoard = { opts: {}, set(o) { Object.assign(this.opts, o); }, setArrows() {}, setSquareClass() {}, setBadge() {}, setOrientation() {}, setPosition() {}, showMate() {}, celebrate() {} };
  const puzzle = { fen: '1q3k2/p2R1pp1/p3p2r/7p/N3n2P/1P6/P2P1PP1/2r1Q1K1 w - - 0 27', moves: ['a4b6', 'c1e1'] };
  const runner = new PuzzleRunner({ board: fakeBoard, puzzle, onSolved: () => calls.solved++, onWrong: () => calls.wrong++ });
  await runner.start();
  assert.equal(runner.playerColor, 'b');
  const wrong = fakeBoard.opts.onMove('c1', 'c2');
  await wrong;
  assert.equal(calls.wrong, 1);
  await new Promise((r) => setTimeout(r, 800));
  await fakeBoard.opts.onMove('c1', 'e1');
  assert.equal(calls.solved, 1);
});

test('derlenmiş veri dosyaları: 300 bulmaca ve 230+ ders', { skip: !existsSync(new URL('../public/data/lessons.json', import.meta.url)) }, () => {
  const puzzles = JSON.parse(readFileSync(new URL('../public/data/puzzles.json', import.meta.url), 'utf8'));
  assert.equal(puzzles.length, 300);
  assert.equal(new Set(puzzles.map((p) => p.fen + p.moves[0])).size, 300);
  for (const p of puzzles) {
    const c = new Chess(p.fen);
    for (const u of p.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  }
  const lessons = JSON.parse(readFileSync(new URL('../public/data/lessons.json', import.meta.url), 'utf8'));
  const count = lessons.categories.reduce((a, c) => a + c.lessons.length, 0);
  assert.ok(count >= 230, `ders sayısı ${count}`);
  const titles = lessons.categories.flatMap((c) => c.lessons.map((l) => l.title.tr || l.title));
  assert.equal(new Set(titles).size, titles.length, 'ders başlıkları benzersiz olmalı');
});

test('Lichess isabet algoritması: kusursuz oyun 100, hatalı taraf düşük', () => {
  const perfect = lichessAccuracy([50, 50, 50, 50, 50, 50], 'w');
  assert.equal(perfect.w, 100);
  assert.equal(perfect.b, 100);
  // Siyah 2. hamlesinde büyük hata yapıyor (beyazın kazanma yüzdesi 50 -> 90)
  const r = lichessAccuracy([50, 50, 50, 50, 90, 90, 92, 92], 'w');
  assert.ok(r.b < r.w, `siyah ${r.b} beyaz ${r.w}`);
});

test('çeviri anahtarları: koddaki her anahtar 3 dilde var', () => {
  const dir = new URL('../public/js/', import.meta.url);
  const files = [];
  const walk = (u) => { for (const e of readdirSync(u, { withFileTypes: true })) { if (e.isDirectory()) walk(new URL(`${e.name}/`, u)); else if (e.name.endsWith('.js')) files.push(new URL(e.name, u)); } };
  walk(dir);
  const keys = new Set();
  for (const f of files) {
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) keys.add(m[1]);
    for (const m of src.matchAll(/'((?:coach|nav|play\.f|tc)\.[a-zA-Z0-9_.]+)'/g)) keys.add(m[1]);
  }
  const dyn = {
    goal: ['mate', 'promote', 'win', 'draw'], opt: ['coach', 'hints', 'takebacks', 'evalBar', 'threats', 'blind'],
    piece: ['p', 'n', 'b', 'r', 'q', 'k'], 'piece.acc': ['p', 'n', 'b', 'r', 'q', 'k'],
    reason: ['checkmate', 'resign', 'timeout', 'stalemate', 'repetition', 'fifty', 'insufficient', 'agreement', 'timeoutDraw'],
    reasonShort: ['checkmate', 'resign', 'timeout', 'stalemate', 'repetition', 'fifty', 'insufficient', 'agreement', 'timeoutDraw'],
    rush: ['m3', 'm5', 'survival', 'm3.d', 'm5.d', 'survival.d'],
    tile: ['bots', 'puzzles', 'rush', 'lessons', 'analysis', 'mistakes', 'vision', 'local', 'stats'].flatMap((x) => [x, `${x}.d`]),
  };
  for (const [p, list] of Object.entries(dyn)) for (const x of list) keys.add(`${p}.${x}`);
  const missing = [...keys].filter((k) => !STRINGS[k] || !STRINGS[k].tr || !STRINGS[k].en || !STRINGS[k].ru);
  assert.deepEqual(missing, []);
});
test('gizli konsol: komut çözümleme ve puan sınırları', () => {
  assert.equal(parseCommand('ph 7').cmd, 'admin-on');
  assert.equal(parseCommand('  PH   7 ').cmd, 'admin-on');
  assert.deepEqual(parseCommand('my elo 1500'), { cmd: 'set-elo', value: 1500 });
  assert.deepEqual(parseCommand('My Puzzle 2100'), { cmd: 'set-puzzle', value: 2100 });
  assert.equal(parseCommand('my elo').cmd, 'show-elo');
  assert.equal(parseCommand(`my elo ${ELO_MAX + 1}`).cmd, 'out-of-range');
  assert.equal(parseCommand(`my elo ${ELO_MIN - 1}`).cmd, 'out-of-range');
  assert.equal(parseCommand(`my elo ${ELO_MAX}`).cmd, 'set-elo');
  assert.equal(parseCommand('my elo 15x').cmd, 'unknown');
  assert.equal(parseCommand('').cmd, 'empty');
});

test('her taş takımının 12 taşı ve her dokulu temanın görseli var', async () => {
  const { PIECE_SETS, BOARD_THEMES } = await import('../public/js/themes.js');
  const codes = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];
  assert.equal(new Set(PIECE_SETS.map((p) => p.id)).size, PIECE_SETS.length, 'taş takımı kimlikleri benzersiz');
  assert.equal(new Set(BOARD_THEMES.map((b) => b.id)).size, BOARD_THEMES.length, 'tema kimlikleri benzersiz');
  for (const p of PIECE_SETS) {
    for (const c of codes) assert.ok(existsSync(new URL(`../public/vendor/pieces/${p.id}/${c}.svg`, import.meta.url)), `${p.id}/${c}.svg eksik (npm run setup)`);
    for (const lang of ['tr', 'en', 'ru']) assert.ok(p.name[lang], `${p.id} adı (${lang})`);
  }
  for (const b of BOARD_THEMES) {
    if (b.img) assert.ok(existsSync(new URL(`../public${b.img}`, import.meta.url)), `${b.img} eksik`);
    for (const lang of ['tr', 'en', 'ru']) assert.ok(b.name[lang], `${b.id} adı (${lang})`);
  }
});

test('zincirleme ön hamle: sırayla uygulanır, taşı alınan ön hamlede zincir kesilir', async () => {
  const { parsePlacement, applyPremoves, premoveDests } = await import('../public/js/board.js');
  const base = parsePlacement('r3k2r/pP6/8/8/8/8/4P3/R3K2R b KQkq - 0 1');
  const chain = [{ from: 'e1', to: 'g1', code: 'wK' }, { from: 'b7', to: 'b8', code: 'wP' }, { from: 'f1', to: 'f7', code: 'wR' }];
  const { position, valid } = applyPremoves(base, chain);
  assert.equal(valid, 3);
  assert.equal(position.get('g1'), 'wK', 'rokta şah');
  assert.equal(position.get('f7'), 'wR', 'roktan çıkan kale sonraki ön hamlede oynar');
  assert.equal(position.has('h1'), false);
  assert.equal(position.get('b8'), 'wQ', 'son sıraya varan piyon vezir görünür');
  assert.equal(base.get('e1'), 'wK', 'gerçek pozisyon değişmez');
  const captured = new Map(base);
  captured.set('b7', 'bR');
  assert.equal(applyPremoves(captured, chain).valid, 1, 'piyon alındı: yalnızca ilk ön hamle kalır');
  assert.ok(premoveDests('wK', 'e1', base).includes('c1'));
  base.delete('a1');
  assert.equal(premoveDests('wK', 'e1', base).includes('c1'), false, 'kale yoksa rok ön hamlesi yok');
});

test('hazır kombinler var olan tahta, taş ve ses paketine bağlı', async () => {
  const { COMBOS, BOARD_THEMES, PIECE_SETS } = await import('../public/js/themes.js');
  const { SOUND_PACKS } = await import('../public/js/sound.js');
  for (const c of COMBOS) {
    assert.ok(BOARD_THEMES.some((b) => b.id === c.board), `${c.id}: tahta ${c.board}`);
    assert.ok(PIECE_SETS.some((p) => p.id === c.pieces), `${c.id}: taş ${c.pieces}`);
    assert.ok(SOUND_PACKS.includes(c.sound), `${c.id}: ses ${c.sound}`);
  }
});

test('her botun karikatürü var: çizim, liste resmi ve canlı katmanlar', async () => {
  const { botPortrait, botLayer, hasLook } = await import('../tools/bot-art.mjs');
  const { LAYERS } = await import('../public/js/avatar-layout.js');
  const dir = new URL('../public/img/bots/', import.meta.url);
  assert.ok(statSync(new URL('all.webp', dir)).size > 0);
  for (const b of BOTS) {
    assert.ok(hasLook(b.id), `${b.id}: görünüm tanımı yok`);
    assert.ok(statSync(new URL(`${b.id}.webp`, dir)).size > 0, `${b.id}: gen-bots çalıştırılmalı`);
    for (const svg of [botPortrait(b), ...LAYERS.map((l) => botLayer(b, l))]) assert.doesNotMatch(svg, /undefined|NaN/, b.id);
  }
});

test('readHit: hamle türünü pozisyonlardan çıkarır, geri gitmeyi hamle saymaz', async () => {
  const { readHit } = await import('../public/js/board.js');
  const hit = (fen, mv) => {
    const c = new Chess(fen); const before = parsePlacement(c.fen()); const m = c.move(mv);
    const after = parsePlacement(c.fen());
    return { fwd: readHit(before, after, [m.from, m.to]), back: readHit(after, before, [m.from, m.to]) };
  };
  const queen = hit('q3k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'Rxa8+');
  assert.deepEqual([queen.fwd.captured, queen.fwd.capSq, queen.back], ['bQ', 'a8', null]);
  const ep = hit('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6').fwd;
  assert.deepEqual([ep.captured, ep.capSq], ['bP', 'd5']);
  assert.equal(hit('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'O-O-O').fwd.castle, 'd1');
  assert.equal(hit('8/3P1k2/8/8/8/8/8/6K1 w - - 0 1', 'd8=Q').fwd.promo, true);
});

test('çatlaklar tahtadan taşmaz ve sayısı sınırlıdır', async () => {
  const { crackLines } = await import('../public/js/battle.js');
  for (let i = 0; i < 40; i++) {
    const segs = crackLines(4, 4, { rays: 13, reach: 5.6, web: true });
    assert.ok(segs.length > 20 && segs.length < 700, String(segs.length));
    assert.ok(segs.every((s, k) => s.d >= 0 && s.d <= 1 && (!k || s.d >= segs[k - 1].d)));
  }
});

test('ana sayfadaki ünlü oyunlar yasal ve matla biter', async () => {
  const { SHOWCASE } = await import('../public/js/data/showcase.js');
  for (const g of SHOWCASE) {
    const c = new Chess();
    for (const m of g.moves.split(' ')) c.move(m);
    assert.ok(c.isCheckmate(), g.en);
    assert.ok(g.skip < g.moves.split(' ').length - 6, g.en);
  }
});

test('görevler: gün içinde sabit, üçü de farklı olaydan; seviye XP ile artar', async () => {
  const { missionsFor, levelOf } = await import('../public/js/missions.js');
  const seen = new Set();
  for (let d = 1; d <= 28; d++) {
    const day = `2027-01-${String(d).padStart(2, '0')}`;
    const list = missionsFor(day);
    assert.deepEqual(list.map((m) => m.id), missionsFor(day).map((m) => m.id));
    assert.equal(new Set(list.map((m) => m.event)).size, 3);
    list.forEach((m) => seen.add(m.id));
  }
  assert.ok(seen.size >= 7, `çeşit az: ${[...seen]}`);
  assert.deepEqual([levelOf(0).level, levelOf(99).level, levelOf(100).level, levelOf(250).level], [1, 1, 2, 3]);
  assert.equal(levelOf(undefined).level, 1);
});

test('mat atlası: her kalıp yasal ve gerçekten mat; üç dilde metin', async () => {
  const { PATTERNS, BOSSES } = await import('../public/js/data/patterns.js');
  const { THEMES } = await import('../public/js/data/puzzle-data.js');
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, PATTERNS.length);
  for (const p of PATTERNS) {
    const c = new Chess(p.fen);
    c.move({ from: p.move.slice(0, 2), to: p.move.slice(2, 4), promotion: p.move[4] });
    assert.ok(c.isCheckmate(), p.id);
    if (p.theme) assert.ok(THEMES[p.theme], p.id);
    for (const l of ['tr', 'en', 'ru']) assert.ok(p.name[l] && p.text[l], `${p.id} ${l}`);
  }
  for (const b of BOSSES) {
    const c = new Chess(b.fen);
    assert.ok(c.turn() === 'w' && !c.isGameOver() && b.par < b.limit && b.limit <= 50, b.id);
  }
});

test('motorun ülkesi global, bayrağı yerel dosya', async () => {
  const { BOT_FLAGS, flagUrl } = await import('../public/js/data/bots.js');
  assert.equal(BOTS.find((b) => b.id === 'xyrox').country, 'global');
  assert.ok(!BOT_FLAGS.includes('global'));
  assert.ok(existsSync(new URL(`../public/${flagUrl('global')}`, import.meta.url)));
});
