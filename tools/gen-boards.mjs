// Dokulu tahta temalarını sıfırdan üretir (mermer, ahşap kakma, granit, metal, deri, çuha, gravür...).
// Başsız Chrome'da canvas ile prosedürel gürültüden 8x8 tahta çizer, public/img/boards/<id>.jpg yazar.
// Görseller tamamen bu betikle üretilir; dış kaynak yok, lisans projeninkiyle aynı.
// Kullanım: node tools/gen-boards.mjs [--only marble,maple] [--size 1024] [--quality 0.86]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { findChrome } from './render-icon.mjs';
import { startChrome } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'img', 'boards');

/**
 * Her tema: açık ve koyu kare malzemesi. type: wood | marble | granite | metal | leather | felt | paper | hatch | slate | sand
 * Renkler [r, g, b]. tiles: kareler ayrı parça gibi (her karede farklı desen + ince derz).
 */
export const BOARD_SPECS = {
  maple: { light: { type: 'wood', base: [234, 208, 160], ring: [206, 168, 112], freq: 7 }, dark: { type: 'wood', base: [132, 86, 48], ring: [88, 52, 26], freq: 6 } },
  mahogany: { light: { type: 'wood', base: [224, 172, 110], ring: [194, 136, 78], freq: 8 }, dark: { type: 'wood', base: [112, 44, 28], ring: [70, 22, 12], freq: 7 } },
  ebony: { light: { type: 'wood', base: [238, 228, 206], ring: [218, 202, 172], freq: 5, contrast: 0.6 }, dark: { type: 'wood', base: [56, 43, 36], ring: [26, 19, 15], freq: 9 } },
  marble: { light: { type: 'marble', base: [238, 236, 232], vein: [146, 146, 152], cloud: [214, 212, 208] }, dark: { type: 'marble', base: [118, 120, 128], vein: [206, 206, 212], cloud: [92, 94, 102] } },
  verde: { light: { type: 'marble', base: [238, 236, 230], vein: [150, 160, 150], cloud: [216, 218, 210] }, dark: { type: 'marble', base: [28, 86, 66], vein: [160, 210, 180], cloud: [18, 62, 48] } },
  nero: { light: { type: 'marble', base: [236, 226, 206], vein: [184, 160, 118], cloud: [222, 208, 184] }, dark: { type: 'marble', base: [30, 30, 34], vein: [206, 168, 96], cloud: [14, 14, 18] } },
  rosa: { light: { type: 'marble', base: [242, 236, 232], vein: [190, 160, 160], cloud: [226, 214, 210] }, dark: { type: 'marble', base: [184, 112, 112], vein: [244, 214, 208], cloud: [150, 84, 86] } },
  granite: { light: { type: 'granite', base: [200, 198, 194], spot: [92, 92, 96], spot2: [240, 238, 234] }, dark: { type: 'granite', base: [72, 72, 78], spot: [24, 24, 28], spot2: [150, 150, 156] } },
  slate: { light: { type: 'slate', base: [176, 184, 188], line: [150, 160, 166] }, dark: { type: 'slate', base: [60, 68, 78], line: [44, 50, 60] } },
  sandstone: { light: { type: 'sand', base: [230, 204, 162], spot: [204, 172, 126] }, dark: { type: 'sand', base: [178, 118, 76], spot: [140, 84, 50] } },
  metal: { light: { type: 'metal', base: [204, 208, 214] }, dark: { type: 'metal', base: [92, 98, 108] } },
  leather: { light: { type: 'leather', base: [208, 162, 110] }, dark: { type: 'leather', base: [108, 60, 34] } },
  felt: { light: { type: 'felt', base: [228, 220, 192] }, dark: { type: 'felt', base: [36, 104, 70] } },
  book: { light: { type: 'paper', base: [243, 235, 214] }, dark: { type: 'hatch', base: [243, 235, 214], ink: [58, 48, 38] } },
  oak: { light: { type: 'wood', base: [228, 196, 142], ring: [200, 160, 102], freq: 10 }, dark: { type: 'wood', base: [160, 112, 62], ring: [118, 76, 38], freq: 9 } },
  cherrywood: { light: { type: 'wood', base: [236, 190, 150], ring: [210, 150, 110], freq: 6 }, dark: { type: 'wood', base: [150, 62, 44], ring: [104, 34, 24], freq: 6 } },
  bamboo: { light: { type: 'wood', base: [236, 222, 164], ring: [214, 196, 128], freq: 3, contrast: 0.7 }, dark: { type: 'wood', base: [150, 136, 70], ring: [112, 100, 44], freq: 3 } },
  driftwood: { light: { type: 'wood', base: [214, 210, 200], ring: [186, 180, 168], freq: 8, contrast: 0.7 }, dark: { type: 'wood', base: [118, 112, 104], ring: [86, 80, 74], freq: 8 } },
  onyx: { light: { type: 'marble', base: [232, 228, 214], vein: [170, 160, 132], cloud: [214, 208, 190] }, dark: { type: 'marble', base: [30, 46, 40], vein: [120, 160, 130], cloud: [16, 28, 24] } },
  lapis: { light: { type: 'marble', base: [236, 234, 240], vein: [170, 176, 200], cloud: [218, 218, 228] }, dark: { type: 'marble', base: [30, 52, 120], vein: [214, 182, 96], cloud: [18, 34, 90] } },
  jade: { light: { type: 'marble', base: [226, 238, 224], vein: [170, 200, 170], cloud: [206, 226, 204] }, dark: { type: 'marble', base: [58, 130, 94], vein: [180, 226, 196], cloud: [36, 98, 68] } },
  travertine: { light: { type: 'sand', base: [238, 226, 204], spot: [214, 198, 170] }, dark: { type: 'sand', base: [176, 150, 116], spot: [146, 120, 88] } },
  basalt: { light: { type: 'granite', base: [168, 168, 170], spot: [110, 110, 114], spot2: [210, 210, 212] }, dark: { type: 'granite', base: [44, 44, 48], spot: [16, 16, 18], spot2: [96, 96, 100] } },
  copper: { light: { type: 'metal', base: [226, 196, 170] }, dark: { type: 'metal', base: [150, 84, 50] } },
  denim: { light: { type: 'felt', base: [214, 222, 232] }, dark: { type: 'felt', base: [46, 70, 110] } },
  blueprint: { light: { type: 'paper', base: [226, 234, 244] }, dark: { type: 'hatch', base: [226, 234, 244], ink: [34, 70, 130] } },
};

/** Sayfa içinde çalışır: bir temayı canvas'a çizip JPEG data URL döndürür. */
function paintBoard(spec, size, quality, seed0) {
  const mulberry = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const makeNoise = (seed) => {
    const r = mulberry(seed);
    const perm = new Uint8Array(512); const vals = new Float32Array(256);
    for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = r(); }
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
    for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
    const sm = (t) => t * t * (3 - 2 * t);
    const n2 = (x, y) => {
      const xi = Math.floor(x); const yi = Math.floor(y); const xf = x - xi; const yf = y - yi;
      const X = xi & 255; const Y = yi & 255;
      const a = vals[perm[perm[X] + Y]]; const b = vals[perm[perm[X + 1] + Y]];
      const c = vals[perm[perm[X] + Y + 1]]; const d = vals[perm[perm[X + 1] + Y + 1]];
      const u = sm(xf); const v = sm(yf);
      return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
    };
    const fbm = (x, y, oct = 5) => { let s = 0; let amp = 0.5; let f = 1; let norm = 0; for (let o = 0; o < oct; o++) { s += amp * n2(x * f, y * f); norm += amp; amp *= 0.5; f *= 2.03; } return s / norm; };
    return { n2, fbm };
  };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

  const T = size / 8;
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const px = img.data;

  // Her malzeme: (x, y yerel; gx, gy tahta geneli; N gürültü; m malzeme; tile bilgisi) -> renk
  const MATERIALS = {
    wood(x, y, N, m, t) {
      const along = t.dir ? y : x; const across = t.dir ? x : y;
      const warp = N.fbm(along * 0.006 + t.ox, across * 0.02 + t.oy, 4) * 2.2;
      const ring = 0.5 + 0.5 * Math.sin((across / T) * m.freq * Math.PI * 2 * 0.5 + warp * 3.2 + t.ox * 7);
      const fine = N.fbm(along * 0.004 + t.oy, across * 0.45 + t.ox, 3);
      const contrast = m.contrast ?? 1;
      let c = mix(m.base, m.ring, clamp((Math.pow(ring, 2.2) * 0.62 + (fine - 0.5) * 0.7 + 0.12) * contrast));
      c = shade(c, 0.94 + 0.12 * N.fbm(x * 0.01 + t.ox, y * 0.01 + t.oy, 2));
      return c;
    },
    marble(x, y, N, m, t) {
      const gx = x + t.ox * 300; const gy = y + t.oy * 300;
      // Yumuşak akışlı damarlar: düşük frekanslı bükülme + ince ikincil damar
      const turb = N.fbm(gx * 0.0028, gy * 0.0028, 4);
      const fine = N.fbm(gx * 0.012 + 5, gy * 0.012, 3);
      const v1 = Math.abs(Math.sin((gx * 0.0045 + gy * 0.0028) * 2.0 + turb * 6.5 + fine * 0.6));
      const v2 = Math.abs(Math.sin((gx * 0.0016 - gy * 0.005) * 2.0 + turb * 5 + 1.3));
      const vein = Math.pow(1 - v1, 16) * 0.9 + Math.pow(1 - v1, 4) * 0.12 + Math.pow(1 - v2, 22) * 0.45;
      const cloud = N.fbm(gx * 0.004 + 9, gy * 0.004 + 3, 5);
      let c = mix(m.base, m.cloud, clamp((cloud - 0.35) * 1.6));
      c = mix(c, m.vein, clamp(vein));
      return c;
    },
    granite(x, y, N, m, t) {
      const r = t.rand();
      const n = N.fbm(x * 0.09 + t.ox * 50, y * 0.09 + t.oy * 50, 3);
      let c = shade(m.base, 0.9 + 0.2 * N.fbm(x * 0.012 + t.ox, y * 0.012, 3));
      if (n > 0.66) c = mix(c, m.spot, clamp((n - 0.66) * 5));
      else if (n < 0.3) c = mix(c, m.spot2, clamp((0.3 - n) * 3));
      return shade(c, 0.96 + r * 0.08);
    },
    slate(x, y, N, m, t) {
      const layer = N.fbm(x * 0.004 + t.ox * 20, y * 0.05 + t.oy * 20, 5);
      const cleft = Math.pow(Math.abs(Math.sin(y * 0.06 + layer * 8)), 30);
      let c = mix(m.base, m.line, clamp(layer * 0.9 - 0.15));
      c = mix(c, shade(m.base, 1.15), cleft * 0.35);
      return shade(c, 0.95 + 0.06 * t.rand());
    },
    sand(x, y, N, m, t) {
      const strata = N.fbm(x * 0.003 + t.ox * 20, y * 0.03 + t.oy * 20, 4);
      let c = mix(m.base, m.spot, clamp(strata * 1.2 - 0.25));
      const grain = t.rand();
      return shade(c, 0.9 + grain * 0.16);
    },
    metal(x, y, N, m, t) {
      const streak = N.fbm(x * 0.002 + t.ox * 10, y * 0.8 + t.oy * 10, 3);
      const sheen = 0.96 + 0.07 * Math.sin((x + y * 0.4) / T * 1.6 + t.ox * 3);
      return shade(m.base, (0.9 + streak * 0.2) * sheen);
    },
    leather(x, y, N, m, t) {
      const rid = 1 - Math.abs(N.fbm(x * 0.05 + t.ox * 40, y * 0.05 + t.oy * 40, 4) * 2 - 1);
      const pores = t.rand() > 0.985 ? 0.75 : 1;
      const tone = N.fbm(x * 0.008 + t.ox, y * 0.008 + t.oy, 3);
      return shade(m.base, (0.86 + Math.pow(rid, 4) * 0.16 + tone * 0.1) * pores);
    },
    felt(x, y, N, m, t) {
      const fuzz = t.rand();
      const tone = N.fbm(x * 0.01 + t.ox * 5, y * 0.01 + t.oy * 5, 4);
      return shade(m.base, 0.88 + fuzz * 0.1 + tone * 0.12);
    },
    paper(x, y, N, m, t) {
      const stain = N.fbm(x * 0.004 + t.ox * 3, y * 0.004 + t.oy * 3, 5);
      const fiber = t.rand();
      return shade(m.base, 0.93 + stain * 0.08 + fiber * 0.03);
    },
    hatch(x, y, N, m, t) {
      const paper = MATERIALS.paper(x, y, N, m, t);
      const wobble = N.fbm(x * 0.03 + t.ox, y * 0.03 + t.oy, 2) * 2.2;
      const period = T / 11;
      const d = ((x + y + wobble) % period + period) % period;
      const line = clamp(1.6 - Math.abs(d - period / 2) / (period * 0.22));
      const inkFade = 0.85 + 0.15 * N.fbm(x * 0.02 + 4, y * 0.02, 2);
      return mix(paper, m.ink, line * inkFade);
    },
  };

  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const light = (tx + ty) % 2 === 0; // a8 (sol üst) açık kare
      const m = light ? spec.light : spec.dark;
      const seed = seed0 + ty * 8 + tx + (light ? 0 : 1000);
      const N = makeNoise(seed);
      const rand = mulberry(seed * 7919);
      const t = { ox: rand() * 10, oy: rand() * 10, dir: (tx + ty) % 4 < 2 ? 0 : 1, rand };
      const fn = MATERIALS[m.type];
      for (let y = 0; y < T; y++) {
        for (let x = 0; x < T; x++) {
          let c = fn(x, y, N, m, t);
          // İnce derz: karenin kenarında hafif koyulaşma (kakma/fayans hissi)
          const edge = Math.min(x, y, T - 1 - x, T - 1 - y);
          if (edge < 2) c = shade(c, 0.88 + edge * 0.05);
          const i = ((ty * T + y) * size + tx * T + x) * 4;
          px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
        }
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL('image/jpeg', quality);
}

function parseCli() {
  try {
    return parseArgs({ options: { only: { type: 'string' }, size: { type: 'string', default: '1024' }, quality: { type: 'string', default: '0.86' }, help: { type: 'boolean', short: 'h' } } }).values;
  } catch (err) {
    console.error(`HATA: ${err.message}`);
    process.exit(2);
  }
}

async function main() {
  const args = parseCli();
  if (args.help) { console.log('Kullanım: node tools/gen-boards.mjs [--only marble,maple] [--size 1024] [--quality 0.86]'); return; }
  const size = Number(args.size);
  const quality = Number(args.quality);
  if (!(size >= 256 && size % 8 === 0) || !(quality > 0 && quality <= 1)) { console.error('HATA: --size 8\'in katı ve >= 256, --quality 0-1 olmalı'); process.exit(2); }
  const ids = args.only ? args.only.split(',').map((s) => s.trim()) : Object.keys(BOARD_SPECS);
  const unknown = ids.filter((id) => !BOARD_SPECS[id]);
  if (unknown.length) { console.error(`HATA: bilinmeyen tema: ${unknown.join(', ')}`); process.exit(2); }
  const chrome = findChrome();
  if (!chrome) { console.error('HATA: Chrome veya Edge bulunamadı'); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xchess-boards-'));
  const { proc, cdp } = await startChrome(chrome, profile);
  try {
    for (const id of ids) {
      // Tohum tema adından: aynı tema her çalıştırmada aynı görüntüyü verir
      const seed = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 100000, 7);
      const expr = `return (${paintBoard.toString()})(${JSON.stringify(BOARD_SPECS[id])}, ${size}, ${quality}, ${seed});`;
      const dataUrl = await cdp.eval(expr, 180000);
      const file = path.join(OUT, `${id}.jpg`);
      fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
      console.log(`  ${id}.jpg (${Math.round(fs.statSync(file).size / 1024)} KB)`);
    }
  } finally {
    proc.kill();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome dosyayı tutuyor olabilir */ }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(`HATA: ${err.message}`); process.exit(1); });
}
