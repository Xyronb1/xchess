// Lichess bulmaca veritabanından (CC0, https://database.lichess.org/#puzzles) Xchess bulmaca verisini üretir.
// Çıktı: public/data/puzzles.json (300 bölüm), puzzles-extra.json (karışık havuz), puzzles/<tema>.json (tema antrenmanı).
// Kullanım: node tools/import-lichess-puzzles.mjs --src ../lichess-db/lichess_db_puzzle.csv.zst
import { readFileSync, existsSync, mkdirSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { Readable } from 'node:stream';
import { createInterface } from 'node:readline';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Chess } from 'chess.js';
import { TRAINING_THEMES, THEMES } from '../public/js/data/puzzle-data.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, '..', 'public', 'data');
const themeDir = path.join(dataDir, 'puzzles');

const { values: args } = parseArgs({
  options: {
    src: { type: 'string', default: path.join(here, '..', '..', 'lichess-db', 'lichess_db_puzzle.csv.zst') },
    'per-band': { type: 'string', default: '8' },
    main: { type: 'string', default: '300' },
    extra: { type: 'string', default: '3000' },
    help: { type: 'boolean', short: 'h' },
  },
});
if (args.help) {
  console.log('node tools/import-lichess-puzzles.mjs [--src dosya.csv.zst] [--per-band 8] [--main 300] [--extra 3000]');
  process.exit(0);
}
if (!existsSync(args.src)) {
  console.error(`Kaynak yok: ${args.src}\nİndir: https://database.lichess.org/lichess_db_puzzle.csv.zst`);
  process.exit(2);
}
if (typeof zlib.createZstdDecompress !== 'function') {
  console.error('Bu Node sürümünde zstd yok (Node 23.8+ gerekli).');
  process.exit(2);
}

const PER_BAND = Number(args['per-band']);
const MIN_R = 400; const MAX_R = 2900;
const KNOWN = new Set(Object.keys(THEMES));

/** Sabit boyutlu "en iyi K" kovası. */
function pushTop(list, item, k) {
  if (list.length < k) { list.push(item); return; }
  let minI = 0;
  for (let i = 1; i < list.length; i++) if (list[i].score < list[minI].score) minI = i;
  if (item.score > list[minI].score) list[minI] = item;
}

// Aynı popülerlikteki bulmacalar arasında kimliğe bağlı sabit bir karıştırma (tekrar üretilebilir)
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

const themeBuckets = new Map(TRAINING_THEMES.map((t) => [t, new Map()]));
const poolBuckets = new Map(); // 25 puanlık dilim -> en iyiler
let total = 0; let kept = 0;

/**
 * Lichess dosyası "seekable zstd": normal çerçevelerin arasında atlanabilir (skippable) çerçeveler var ve
 * Node'un çözücüsü bunlarda duruyor. Burada çerçeve sınırları başlıklardan okunur, yalnızca normal çerçeveler verilir.
 */
function* zstdDataFrames(buf) {
  let p = 0;
  while (p + 8 <= buf.length) {
    const magic = buf.readUInt32LE(p);
    if ((magic & 0xfffffff0) === 0x184d2a50) { p += 8 + buf.readUInt32LE(p + 4); continue; }
    if (magic !== 0xfd2fb528) throw new Error(`Bozuk zstd çerçevesi (${p}. bayt)`);
    const start = p;
    const fhd = buf[p + 4];
    const fcsFlag = fhd >> 6; const single = (fhd >> 5) & 1; const checksum = (fhd >> 2) & 1; const dict = fhd & 3;
    p += 5 + (single ? 0 : 1) + [0, 1, 2, 4][dict] + [single ? 1 : 0, 2, 4, 8][fcsFlag];
    for (;;) {
      const hdr = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16);
      const last = hdr & 1; const type = (hdr >> 1) & 3; const size = hdr >>> 3;
      p += 3 + (type === 1 ? 1 : size);
      if (last) break;
    }
    if (checksum) p += 4;
    yield buf.subarray(start, p);
  }
}
const raw = readFileSync(args.src);
const rl = createInterface({ input: Readable.from(zstdDataFrames(raw)).pipe(zlib.createZstdDecompress()), crlfDelay: Infinity });
const t0 = Date.now();
for await (const line of rl) {
  if (!total++) continue; // başlık
  const cols = line.split(',');
  if (cols.length < 8) continue;
  const rating = Number(cols[3]); const rd = Number(cols[4]); const pop = Number(cols[5]); const plays = Number(cols[6]);
  // Kalite: puanı oturmuş, çok oynanmış ve beğenilmiş bulmacalar
  if (rd > 90 || pop < 80 || plays < 300 || rating < MIN_R || rating > MAX_R) continue;
  kept++;
  const themes = cols[7].split(' ').filter((t) => KNOWN.has(t));
  const item = { id: cols[0], fen: cols[1], moves: cols[2].split(' '), rating, themes, score: pop + Math.min(plays, 20000) / 2000 + hash(cols[0]) * 6 };
  const band = Math.floor(rating / 100);
  for (const th of themes) {
    const b = themeBuckets.get(th);
    if (!b) continue;
    if (!b.has(band)) b.set(band, []);
    pushTop(b.get(band), item, PER_BAND);
  }
  const pb = Math.floor(rating / 25);
  if (!poolBuckets.has(pb)) poolBuckets.set(pb, []);
  pushTop(poolBuckets.get(pb), item, 45);
  if (total % 1000000 === 0) console.log(`${(total / 1e6).toFixed(0)}M satır, ${((Date.now() - t0) / 1000).toFixed(0)} sn`);
}
console.log(`Toplam ${total - 1} bulmaca, kaliteli ${kept}`);

/** Bulmacanın lichess biçimine uygunluğu (ilk hamle rakibin, hepsi yasal). */
function valid(p) {
  try {
    const c = new Chess(p.fen);
    for (const u of p.moves) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    return p.moves.length >= 2 && p.moves.length % 2 === 0;
  } catch { return false; }
}
const clean = (p, id) => ({ id, lid: p.id, fen: p.fen, moves: p.moves, rating: p.rating, themes: p.themes });

// ---- Tema dosyaları
mkdirSync(themeDir, { recursive: true });
for (const f of readdirSync(themeDir)) if (f.endsWith('.json')) rmSync(path.join(themeDir, f));
const themeCounts = {};
for (const [th, bands] of themeBuckets) {
  const list = [...bands.values()].flat().filter(valid).sort((a, b) => a.rating - b.rating);
  themeCounts[th] = list.length;
  writeFileSync(path.join(themeDir, `${th}.json`), JSON.stringify(list.map((p) => clean(p, p.id))));
}
writeFileSync(path.join(themeDir, 'index.json'), JSON.stringify(themeCounts));

// ---- 300 bölüm: 400'den 2700'e doğrusal zorluk, ardışık bölümlerde tema çeşitliliği
const pool = [...poolBuckets.values()].flat().filter(valid).sort((a, b) => a.rating - b.rating);
const PRIMARY = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'deflection', 'attraction', 'sacrifice', 'trappedPiece', 'promotion', 'hangingPiece'];
const primaryOf = (p) => PRIMARY.find((t) => p.themes.includes(t)) || 'other';
const MAIN = Number(args.main);
const used = new Set();
const main = [];
const recent = [];
const count = {};
for (let n = 0; n < MAIN; n++) {
  const target = 400 + (n / (MAIN - 1)) * 2300;
  let best = null; let bestScore = Infinity;
  for (const p of pool) {
    if (used.has(p.id) || Math.abs(p.rating - target) > 120) continue;
    const th = primaryOf(p);
    const s = Math.abs(p.rating - target) + (recent.includes(th) ? 150 : 0) + (count[th] || 0) * 4 - (p.score - 80);
    if (s < bestScore) { bestScore = s; best = p; }
  }
  if (!best) throw new Error(`${Math.round(target)} civarında bulmaca yok`);
  used.add(best.id);
  const th = primaryOf(best);
  count[th] = (count[th] || 0) + 1;
  recent.push(th); if (recent.length > 3) recent.shift();
  main.push(best);
}
main.sort((a, b) => a.rating - b.rating);

// ---- Ek havuz: kalanlardan puan aralığına eşit dağılmış seçim
const rest = pool.filter((p) => !used.has(p.id));
const EXTRA = Math.min(Number(args.extra), rest.length);
const extra = [];
for (let i = 0; i < EXTRA; i++) extra.push(rest[Math.floor((i * rest.length) / EXTRA)]);

writeFileSync(path.join(dataDir, 'puzzles.json'), JSON.stringify(main.map((p, i) => clean(p, i + 1))));
writeFileSync(path.join(dataDir, 'puzzles-extra.json'), JSON.stringify(extra.map((p, i) => clean(p, `x${i + 1}`))));
console.log(`Ana: ${main.length} (${main[0].rating}-${main[main.length - 1].rating}), ek: ${extra.length}`);
console.log('Ana liste temaları:', JSON.stringify(count));
console.log('Tema dosyaları:', JSON.stringify(themeCounts));
const thin = Object.entries(themeCounts).filter(([, n]) => n < 40);
if (thin.length) console.warn('UYARI: az bulmacalı temalar:', thin.map(([t, n]) => `${t}=${n}`).join(', '));
