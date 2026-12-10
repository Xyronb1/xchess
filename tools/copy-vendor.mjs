// node_modules içinden tarayıcının ihtiyaç duyduğu dosyaları public/vendor altına kopyalar
// ve taş takımlarını hazırlar: Klasik, Staunty ve renkli türevleri üretilir, lichess setleri assets/pieces'ten kopyalanır.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOT_FLAGS } from '../public/js/data/bots.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const nm = path.join(root, 'node_modules');
const vendor = path.join(root, 'public', 'vendor');
const CODES = ['wK', 'wQ', 'wR', 'wB', 'wN', 'wP', 'bK', 'bQ', 'bR', 'bB', 'bN', 'bP'];

function copy(from, to) {
  if (!existsSync(from)) throw new Error(`Bulunamadı: ${path.relative(root, from)} (npm install yaptın mı?)`);
  mkdirSync(path.dirname(to), { recursive: true });
  copyFileSync(from, to);
}

function writeSet(name, pieces) {
  const dir = path.join(vendor, 'pieces', name);
  mkdirSync(dir, { recursive: true });
  for (const [code, svg] of Object.entries(pieces)) writeFileSync(path.join(dir, `${code}.svg`), svg);
}

/** cburnett taşları: chessground CSS'indeki base64 SVG'ler. */
function loadCburnett() {
  const css = readFileSync(path.join(nm, 'chessground', 'assets', 'chessground.cburnett.css'), 'utf8');
  const names = { pawn: 'P', knight: 'N', bishop: 'B', rook: 'R', queen: 'Q', king: 'K' };
  const re = /piece\.(\w+)\.(white|black)\s*\{\s*background-image:\s*url\('data:image\/svg\+xml;base64,([^']+)'\)/g;
  const out = {};
  let m;
  while ((m = re.exec(css))) out[(m[2] === 'white' ? 'w' : 'b') + names[m[1]]] = Buffer.from(m[3], 'base64').toString('utf8');
  if (Object.keys(out).length !== 12) throw new Error('cburnett taşları eksik');
  return out;
}

/** Staunty: cm-chessboard SVG sprite'ındaki <g id="wk"> gruplarını ayrı dosyalara böler. */
function loadStaunty() {
  const sprite = readFileSync(path.join(nm, 'cm-chessboard', 'assets', 'pieces', 'staunty.svg'), 'utf8');
  const out = {};
  for (const code of CODES) {
    const id = code.toLowerCase();
    const start = sprite.indexOf(`<g id="${id}"`);
    if (start < 0) throw new Error(`Staunty'de ${id} yok`);
    // Dengeli <g> ... </g> bloğunu bul
    let depth = 0; let end = -1;
    const tag = /<g[\s>]|<\/g>/g;
    tag.lastIndex = start;
    let t;
    while ((t = tag.exec(sprite))) {
      if (t[0] === '</g>') { depth--; if (depth === 0) { end = t.index + 4; break; } } else depth++;
    }
    if (end < 0) throw new Error(`Staunty ${id} kapanmıyor`);
    const group = sprite.slice(start, end).replace(` id="${id}"`, '');
    out[code] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="45" height="45">${group}</svg>`;
  }
  return out;
}

/** cburnett'i gradyanlı yeni renklere boyar. */
function recolor(base, { light, dark, detail, stroke, darkStroke, shadow }) {
  const out = {};
  for (const [code, svg] of Object.entries(base)) {
    const white = code[0] === 'w';
    const g = white ? light : dark;
    let s = svg;
    const defs = `<defs><linearGradient id="g" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${g[0]}"/><stop offset="1" stop-color="${g[1]}"/></linearGradient>${shadow ? '<filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.1" flood-color="#000" flood-opacity=".45"/></filter>' : ''}</defs>`;
    if (white) {
      s = s.replace(/fill="#fff"/g, 'fill="url(#g)"').replace(/stroke="#000"/g, `stroke="${stroke}"`).replace(/fill="#000"/g, `fill="${stroke}"`);
    } else {
      s = s.replace(/fill="#000"/g, 'fill="url(#g)"').replace(/stroke="#000"/g, `stroke="${darkStroke}"`)
        .replace(/#ececec/g, detail);
    }
    s = s.replace(/<svg([^>]*)>/, `<svg$1>${defs}${shadow ? '<g filter="url(#sh)">' : ''}`);
    if (shadow) s = s.replace(/<\/svg>$/, '</g></svg>');
    out[code] = s;
  }
  return out;
}

try {
  copy(path.join(nm, 'chess.js', 'dist', 'esm', 'chess.js'), path.join(vendor, 'chess.js'));
  copy(path.join(nm, 'chess.js', 'LICENSE'), path.join(vendor, 'LICENSE-chess.js.txt'));

  const sf = path.join(nm, 'stockfish', 'bin');
  for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm', 'stockfish-19-single.js', 'stockfish-19-single.wasm']) {
    copy(path.join(sf, f), path.join(vendor, 'stockfish', f));
  }
  copy(path.join(nm, 'stockfish', 'Copying.txt'), path.join(vendor, 'stockfish', 'LICENSE-GPL3.txt'));

  const cburnett = loadCburnett();
  writeSet('cburnett', cburnett);
  writeSet('staunty', loadStaunty());
  writeSet('gold', recolor(cburnett, { light: ['#fbe6b0', '#d4a14a'], dark: ['#3b3530', '#0c0b0a'], detail: '#e6b964', stroke: '#4a3210', darkStroke: '#000' }));
  writeSet('wood', recolor(cburnett, { light: ['#f6e3c0', '#d8b07a'], dark: ['#7a4e2a', '#3a2210'], detail: '#f2d9ad', stroke: '#4a2e12', darkStroke: '#1f1206' }));
  writeSet('shadow', recolor(cburnett, { light: ['#ffffff', '#cfcac2'], dark: ['#5a5752', '#141312'], detail: '#e9e4da', stroke: '#1b1a18', darkStroke: '#000', shadow: true }));
  // lichess setleri (repoda assets/pieces, lisansları LICENSES.md'de)
  const extra = path.join(root, 'assets', 'pieces');
  const extraSets = readdirSync(extra, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  for (const set of extraSets) {
    for (const code of CODES) copy(path.join(extra, set, `${code}.svg`), path.join(vendor, 'pieces', set, `${code}.svg`));
  }
  writeFileSync(path.join(vendor, 'pieces', 'LICENSES.txt'),
    'cburnett / gold / wood / shadow: Colin M.L. Burnett, GPLv2+ (chessground paketi üzerinden); renkli setler bunun türevidir.\n'
    + 'staunty: sadsnake1 (lichess), CC BY-NC-SA 4.0 - cm-chessboard paketi üzerinden. Ticari olmayan kullanım içindir.\n\n'
    + readFileSync(path.join(extra, 'LICENSES.md'), 'utf8'));

  for (const cc of BOT_FLAGS) copy(path.join(nm, 'flag-icons', 'flags', '4x3', `${cc}.svg`), path.join(vendor, 'flags', `${cc}.svg`));
  console.log(`Vendor hazır: chess.js, Stockfish 19, ${5 + extraSets.length} taş takımı, ${BOT_FLAGS.length} bayrak.`);
} catch (err) {
  console.error('Kopyalama hatası:', err.message);
  process.exit(1);
}
