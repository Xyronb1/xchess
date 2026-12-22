// Xchess'e özgü taş takımlarını SVG olarak üretir: torna (metal/taş), iki ton, origami ve madalyon modelleri.
// Çizimlerin tamamı bu dosyadadır; dış kaynak yok, lisans projeninkiyle aynı. Çıktı: assets/pieces/<id>/<kod>.svg
// Kullanım: node tools/gen-pieces.mjs   (ardından: npm run setup)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'pieces');
const TYPES = ['K', 'Q', 'R', 'B', 'N', 'P'];

const n = (v) => String(Math.round(v * 100) / 100);

// ---------- Torna silueti: her taş alttan üste parçalardan oluşur (100x100 kutu, eksen x = 50) ----------

const slab = (y1, y2, hw) => {
  const r = (y2 - y1) / 2;
  return { trim: true, d: `M${n(50 - hw + r)} ${y1}H${n(50 + hw - r)}A${n(r)} ${n(r)} 0 0 1 ${n(50 + hw - r)} ${y2}H${n(50 - hw + r)}A${n(r)} ${n(r)} 0 0 1 ${n(50 - hw + r)} ${y1}Z` };
};
const ball = (x, y, r, trim = false) => ({ trim, d: `M${n(x - r)} ${y}A${r} ${r} 0 1 1 ${n(x + r)} ${y}A${r} ${r} 0 1 1 ${n(x - r)} ${y}Z` });

/** Yarı genişlik profilinden [hw, y] (yukarıdan aşağı) yumuşak, simetrik gövde. */
function turned(points) {
  const right = points.map(([hw, y]) => [50 + hw, y]);
  const left = points.map(([hw, y]) => [50 - hw, y]).reverse();
  const smooth = (pts) => pts.slice(1).map((p, i) => {
    const p0 = pts[i - 1] || pts[i]; const p1 = pts[i]; const p3 = pts[i + 2] || p;
    const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6];
    const c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
    return `C${n(c1[0])} ${n(c1[1])} ${n(c2[0])} ${n(c2[1])} ${n(p[0])} ${n(p[1])}`;
  }).join('');
  return { d: `M${n(right[0][0])} ${n(right[0][1])}${smooth(right)}L${n(left[0][0])} ${n(left[0][1])}${smooth(left)}Z` };
}

const foot = (hw) => [slab(75, 82, hw - 6), slab(82, 92, hw)];
const KNIGHT_HEAD = 'M31 76C31 65 41 59 46 49C40 52 35 55 30 59C26 62 20 60 18 55C16 51 18 48 21 44C25 38 27 32 32 26C33 21 35 14 39 9C43 12 46 15 48 18C64 19 75 34 73 76Z';

const LATHE = {
  P: [turned([[7, 47], [8, 56], [12, 66], [19, 76]]), ...foot(27), slab(43, 49, 14), ball(50, 30, 14)],
  R: [turned([[15, 40], [13, 52], [15, 66], [20, 76]]), ...foot(29),
    { d: 'M27 17H37V25H45V17H55V25H63V17H73V34Q73 42 65 42H35Q27 42 27 34Z' }],
  B: [turned([[7, 49], [8, 58], [12, 67], [20, 76]]), ...foot(28), { d: 'M50 14C58 20 65 29 63 38C62 43 58 46 56 48H44C42 46 38 43 37 38C35 29 42 20 50 14Z' },
    slab(45, 51, 15), ball(50, 11, 4.6, true)],
  N: [{ d: KNIGHT_HEAD }, ...foot(29)],
  Q: [turned([[11, 49], [10, 58], [13, 67], [22, 76]]), ...foot(30), { d: 'M35 46L21 23L35 33L36 15L46 31L50 12L54 31L64 15L65 33L79 23L65 46Z' }, slab(45, 51, 18),
    ball(21, 21, 3.8, true), ball(36, 13.5, 3.8, true), ball(50, 10, 4.2, true), ball(64, 13.5, 3.8, true), ball(79, 21, 3.8, true)],
  K: [turned([[11, 49], [10, 58], [13, 67], [22, 76]]), ...foot(30), { d: 'M50 25C58 17 76 19 75 31C74 38 67 42 65 47H35C33 42 26 38 25 31C24 19 42 17 50 25Z' }, slab(45, 51, 18),
    { trim: true, d: 'M47 5H53V10H59V16H53V25H47V16H41V10H47Z' }],
};
/** Siluetin üstüne çizilen ince ayrıntılar (piskopos kesiği, at gözü ve yelesi, vezir/şah kıvrımı). */
const DETAIL = {
  P: '', R: 'M35 34H65',
  B: 'M54 22L47 34', N: 'M52 24C62 31 66 44 65 60M23 53L27 51', Q: 'M38 40H62', K: 'M50 26V40M37 40H63',
};
const NOSE = (fill) => `<circle cx="37" cy="31" r="2.6" fill="${fill}"/>`;

const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${defs ? `<defs>${defs}</defs>` : ''}${body}</svg>\n`;
const grad = (id, [a, b, c]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="80" y2="0"><stop offset="0" stop-color="${b}"/><stop offset=".32" stop-color="${a}"/><stop offset=".62" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;

/** Torna: silindirik ışık geçişi, bilezikler ayrı malzeme. c: { body: [parlak, orta, koyu], trim: [...], line } */
function lathe(type, c) {
  const parts = LATHE[type].map((p) => `<path d="${p.d}" fill="url(#${p.trim ? 't' : 'b'})"/>`).join('');
  return svg(`<g stroke="${c.line}" stroke-width="2.4" stroke-linejoin="round">${parts}</g><path d="${DETAIL[type]}" fill="none" stroke="${c.detail || c.line}" stroke-width="2.2" stroke-linecap="round"/>${type === 'N' ? NOSE(c.detail || c.line) : ''}`,
    grad('b', c.body) + grad('t', c.trim));
}

/** İki ton: düz renk, sağ yarı koyu; sade ve modern. c: { a, b, line, detail } */
function duotone(type, c) {
  const all = LATHE[type].map((p) => p.d).join('');
  // Dış çizgi önce kalın çizilir, dolgu üstüne gelir: parçalar arasında iç çizgi kalmaz
  return svg(`<path d="${all}" fill="${c.line}" stroke="${c.line}" stroke-width="5" stroke-linejoin="round"/><path d="${all}" fill="${c.a}"/><g clip-path="url(#h)"><path d="${all}" fill="${c.b}"/></g><path d="${DETAIL[type]}" fill="none" stroke="${c.detail}" stroke-width="2.6" stroke-linecap="round"/>${type === 'N' ? NOSE(c.detail) : ''}`,
    '<clipPath id="h"><path d="M50 0H100V100H50Z"/></clipPath>');
}

/** Madalyon: kabartma taş simgeli yuvarlak pul. c: { rim: [..], face: [..], line, icon } */
function medal(type, c) {
  const all = LATHE[type].map((p) => p.d).join('');
  return svg(`<circle cx="50" cy="50" r="45" fill="url(#b)" stroke="${c.line}" stroke-width="2.4"/><circle cx="50" cy="50" r="37" fill="url(#t)" stroke="${c.line}" stroke-width="1.4"/><circle cx="50" cy="50" r="41" fill="none" stroke="${c.line}" stroke-width="2" stroke-dasharray="1.6 4.84" opacity=".55"/><g transform="translate(18.5 17.5) scale(.63)"><path d="${all}" fill="${c.icon}"/><path d="${DETAIL[type]}" fill="none" stroke="${c.face[1]}" stroke-width="3.4" stroke-linecap="round"/>${type === 'N' ? NOSE(c.face[1]) : ''}</g>`,
    grad('b', c.rim) + grad('t', c.face));
}

// ---------- Origami: katlanmış kâğıt yüzeyleri. Her yüzey: [noktalar, ton 0 (koyu) - 1 (açık)] ----------

/** Sağ yarıdaki yüzeyleri sola yansıtır; ışık soldan geldiği için sol taraf daha açıktır. */
const mirror = (faces) => faces.flatMap(([pts, tone]) => [[pts, tone], [pts.map(([x, y]) => [100 - x, y]), Math.min(1, tone + 0.34)]]);
const BASE = [[[[50, 78], [71, 78], [80, 92]], 0.42], [[[50, 78], [80, 92], [50, 92]], 0.22]];
const TALL = [[[[50, 46], [66, 46], [58, 55]], 0.18], [[[50, 46], [58, 55], [50, 78]], 0.5], [[[58, 55], [71, 78], [50, 78]], 0.3]];
const ORIGAMI = {
  P: mirror([...BASE, [[[50, 44], [58, 52], [50, 78]], 0.5], [[[58, 52], [71, 78], [50, 78]], 0.3], [[[50, 20], [62, 25], [50, 33]], 0.6], [[[62, 25], [63, 39], [50, 33]], 0.36], [[[50, 33], [63, 39], [50, 47]], 0.2]]),
  R: mirror([...BASE, [[[50, 38], [66, 38], [61, 46]], 0.14], [[[50, 38], [61, 46], [50, 78]], 0.5], [[[61, 46], [71, 78], [50, 78]], 0.3],
    [[[50, 17], [55, 17], [55, 27], [50, 27]], 0.55], [[[62, 17], [73, 17], [73, 38]], 0.36], [[[62, 17], [73, 38], [62, 27]], 0.55], [[[50, 27], [62, 27], [73, 38], [50, 38]], 0.3]]),
  B: mirror([...BASE, [[[50, 46], [60, 54], [50, 78]], 0.5], [[[60, 54], [71, 78], [50, 78]], 0.3], [[[50, 14], [67, 35], [50, 29]], 0.36], [[[50, 29], [67, 35], [50, 50]], 0.58], [[[50, 5], [55, 10], [50, 15]], 0.3]]),
  Q: mirror([...BASE, ...TALL, [[[50, 11], [57, 32], [50, 46]], 0.55], [[[57, 32], [66, 46], [50, 46]], 0.36], [[[57, 32], [67, 15], [66, 46]], 0.5], [[[66.4, 33], [82, 21], [66, 46]], 0.24]]),
  K: mirror([...BASE, ...TALL, [[[50, 22], [74, 25], [50, 46]], 0.55], [[[74, 25], [66, 46], [50, 46]], 0.3], [[[50, 4], [54, 4], [54, 9.5], [60, 9.5], [60, 15.5], [54, 15.5], [54, 23], [50, 22]], 0.4]]),
  N: [...mirror(BASE),
    [[[45, 8], [35, 24], [61, 22]], 0.62], [[[35, 24], [16, 47], [40, 47]], 0.92], [[[16, 47], [23, 59], [40, 47]], 0.6], [[[35, 24], [61, 22], [40, 47]], 0.78],
    [[[61, 22], [74, 46], [40, 47]], 0.46], [[[40, 47], [74, 46], [50, 62]], 0.66], [[[40, 47], [50, 62], [29, 78]], 0.86], [[[74, 46], [71, 78], [50, 62]], 0.22], [[[50, 62], [71, 78], [29, 78]], 0.44]],
};

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const blend = (a, b, t) => `#${hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;

/** c: { dark, light, line, eye } */
function origami(type, c) {
  const faces = ORIGAMI[type].map(([pts, tone]) => { const col = blend(c.dark, c.light, tone); return `<path d="M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z" fill="${col}" stroke="${col}" stroke-width=".7"/>`; }).join('');
  const outline = ORIGAMI[type].map(([pts]) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`).join('');
  const extra = type === 'N' ? `<circle cx="37" cy="34" r="2.4" fill="${c.eye}"/>` : type === 'B' ? `<path d="M57 21L48 36" stroke="${c.eye}" stroke-width="3" stroke-linecap="round"/>` : '';
  return svg(`<path d="${outline}" fill="${c.line}" stroke="${c.line}" stroke-width="4" stroke-linejoin="round"/><g stroke-linejoin="round">${faces}</g>${extra}`);
}

// ---------- Takımlar: [beyaz, siyah] ----------
const GOLD = ['#ffe9ac', '#d9a441', '#8a5a17'];
const SILVER = ['#ffffff', '#c3c9d1', '#7d8590'];
export const OWN_SETS = {
  obsidian: [lathe,
    { body: ['#fffdf6', '#efe3cb', '#bfa980'], trim: GOLD, line: '#5a3c12' },
    { body: ['#5b5a62', '#24232a', '#0c0b10'], trim: GOLD, line: '#08070a', detail: '#e6b964' }],
  ruby: [lathe,
    { body: ['#ffffff', '#f3e6e4', '#c9aeae'], trim: ['#ffd9d4', '#d98c86', '#96443f'], line: '#5c1f22' },
    { body: ['#e8545c', '#9c1526', '#4d0611'], trim: GOLD, line: '#2a0308', detail: '#ffcf8f' }],
  sapphire: [lathe,
    { body: ['#ffffff', '#dfe7f1', '#a4b3c8'], trim: SILVER, line: '#2b3c57' },
    { body: ['#5d8ff0', '#1d439c', '#0a1c50'], trim: SILVER, line: '#060f2d', detail: '#dbe8ff' }],
  emerald: [lathe,
    { body: ['#fffef4', '#ece6cb', '#b8ab7c'], trim: ['#bfe8cf', '#5cae82', '#266746'], line: '#23452f' },
    { body: ['#45b883', '#0f6a48', '#053322'], trim: GOLD, line: '#021a11', detail: '#ffe2a0' }],
  coral: [duotone,
    { a: '#fff3e6', b: '#ffd9bf', line: '#8a3b2a', detail: '#c9614a' },
    { a: '#37497c', b: '#25335d', line: '#10182f', detail: '#ff9d7d' }],
  mint: [duotone,
    { a: '#f1fff8', b: '#c9efdc', line: '#1f5a48', detail: '#3c9b7d' },
    { a: '#a8324f', b: '#7d1e38', line: '#3a0916', detail: '#ffd3da' }],
  mustard: [duotone,
    { a: '#ffe08a', b: '#f3bf45', line: '#5c4008', detail: '#8a6210' },
    { a: '#4a4f57', b: '#30343b', line: '#131519', detail: '#f3bf45' }],
  origami: [origami,
    { dark: '#c4ab86', light: '#fffaf0', line: '#6b5334', eye: '#6b5334' },
    { dark: '#141d33', light: '#5b72a6', line: '#090e1b', eye: '#f1dfb8' }],
  'origami-ice': [origami,
    { dark: '#8fb9d6', light: '#f6fdff', line: '#2f5f80', eye: '#2f5f80' },
    { dark: '#0d3b46', light: '#3fa3a8', line: '#04191e', eye: '#d6fbf6' }],
  'origami-fire': [origami,
    { dark: '#e0a63f', light: '#fff6d2', line: '#74480c', eye: '#74480c' },
    { dark: '#5a0f12', light: '#e0523a', line: '#270405', eye: '#ffe2a8' }],
  medal: [medal,
    { rim: GOLD, face: ['#fff8e2', '#f3dfae', '#d9b870'], line: '#6b4710', icon: '#4a2f08' },
    { rim: ['#8b9099', '#4a4e57', '#23262c'], face: ['#474b54', '#2b2e35', '#17191e'], line: '#0b0c0f', icon: '#eceff4' }],
  'medal-copper': [medal,
    { rim: ['#ffffff', '#d5dad3', '#98a298'], face: ['#fbfdf8', '#e6ebe0', '#c3ccbc'], line: '#3f4c40', icon: '#2f5a4c' },
    { rim: ['#f0a878', '#b0602f', '#6a3212'], face: ['#8f4a22', '#6b3213', '#451d08'], line: '#260e03', icon: '#ffe3c8' }],
};

function main() {
  for (const [id, [draw, white, black]] of Object.entries(OWN_SETS)) {
    const dir = path.join(OUT, id);
    fs.mkdirSync(dir, { recursive: true });
    for (const type of TYPES) {
      fs.writeFileSync(path.join(dir, `w${type}.svg`), draw(type, white));
      fs.writeFileSync(path.join(dir, `b${type}.svg`), draw(type, black));
    }
  }
  console.log(`${Object.keys(OWN_SETS).length} taş takımı üretildi: ${path.relative(ROOT, OUT)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (err) { console.error(`HATA: ${err.message}`); process.exit(1); }
}
