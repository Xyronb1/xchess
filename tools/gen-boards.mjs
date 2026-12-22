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
 * Her tema: açık ve koyu kare malzemesi. type: aşağıdaki MATERIALS anahtarlarından biri (wood, marble, tile, kilim, cracks...).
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
  // Desenli temalar: motif taşların okunmasını bozmasın diye düşük karşıtlıkta tutulur
  iznik: { light: { type: 'tile', base: [240, 241, 236], ink: [74, 128, 186], leaf: [70, 160, 160], accent: [204, 92, 72], k: 0.42 }, dark: { type: 'tile', base: [36, 84, 150], ink: [132, 178, 220], leaf: [64, 164, 176], accent: [226, 130, 100], k: 0.5 } },
  kilim: { light: { type: 'kilim', base: [234, 214, 178], bands: [[214, 176, 126], [222, 192, 148], [204, 150, 112]] }, dark: { type: 'kilim', base: [142, 44, 40], bands: [[112, 30, 34], [162, 66, 46], [84, 34, 48]] } },
  mosaic: { light: { type: 'mosaic', base: [230, 218, 194], alt: [212, 192, 160], grout: [186, 174, 152] }, dark: { type: 'mosaic', base: [58, 112, 122], alt: [38, 82, 100], grout: [34, 58, 66] } },
  terrazzo: { light: { type: 'terrazzo', base: [240, 236, 228], chips: [[214, 170, 150], [176, 190, 180], [222, 200, 150], [196, 190, 190]] }, dark: { type: 'terrazzo', base: [98, 116, 112], chips: [[214, 170, 150], [62, 80, 78], [150, 168, 158], [200, 176, 128]] } },
  topo: { light: { type: 'topo', base: [240, 230, 204], line: [190, 164, 118] }, dark: { type: 'topo', base: [122, 132, 86], line: [84, 96, 56] } },
  lava: { light: { type: 'cracks', base: [196, 180, 166], alt: [168, 150, 138], crack: [214, 120, 60], width: 0.05, k: 0.55 }, dark: { type: 'cracks', base: [48, 38, 38], alt: [28, 22, 24], crack: [255, 128, 34], width: 0.07, k: 1 } },
  glacier: { light: { type: 'cracks', base: [232, 243, 249], alt: [208, 228, 240], crack: [255, 255, 255], width: 0.06, k: 0.9 }, dark: { type: 'cracks', base: [84, 144, 184], alt: [52, 108, 154], crack: [196, 230, 244], width: 0.05, k: 0.7 } },
  ocean: { light: { type: 'water', base: [186, 226, 226], deep: [150, 206, 212], glint: [240, 253, 250] }, dark: { type: 'water', base: [26, 104, 138], deep: [12, 66, 104], glint: [110, 198, 210] } },
  nightsky: { light: { type: 'sky', base: [170, 182, 210], cloud: [204, 210, 228], star: 0.0012 }, dark: { type: 'sky', base: [28, 34, 74], cloud: [70, 66, 124], star: 0.004 } },
  honeycomb: { light: { type: 'hex', base: [252, 228, 158], wall: [226, 182, 88] }, dark: { type: 'hex', base: [206, 132, 36], wall: [152, 86, 18] } },
  carbon: { light: { type: 'weave', base: [186, 190, 196], alt: [160, 164, 172] }, dark: { type: 'weave', base: [62, 64, 70], alt: [34, 35, 40] } },
  sakura: { light: { type: 'petal', base: [251, 240, 240], petal: [244, 200, 212] }, dark: { type: 'petal', base: [178, 104, 128], petal: [214, 146, 166] } },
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
    /** En yakın iki hücre merkezine uzaklık (Voronoi): [f1, f2, hücre rastgelesi, dx, dy] */
    const cell = (x, y, jitter = 1) => {
      const xi = Math.floor(x); const yi = Math.floor(y);
      let f1 = 9; let f2 = 9; let id = 0; let dx = 0; let dy = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const h = perm[(perm[(xi + i) & 255] + yi + j) & 255];
        const cx = xi + i + 0.5 + (vals[h] - 0.5) * jitter; const cy = yi + j + 0.5 + (vals[perm[h + 1]] - 0.5) * jitter;
        const d = Math.hypot(x - cx, y - cy);
        if (d < f1) { f2 = f1; f1 = d; id = vals[perm[h + 7]]; dx = x - cx; dy = y - cy; } else if (d < f2) f2 = d;
      }
      return [f1, f2, id, dx, dy];
    };
    return { n2, fbm, cell };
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
    /** Çini: sırlı karo, sekiz yapraklı orta motif ve köşelerde çeyrek çiçekler */
    tile(x, y, N, m, t) {
      const u = (x + 0.5) / T * 2 - 1; const v = (y + 0.5) / T * 2 - 1;
      const soft = (d, w) => clamp(0.5 - d / w);
      const flower = (px0, py0, R, turn) => {
        const r = Math.hypot(px0, py0); const a = Math.atan2(py0, px0);
        const edge = R * (0.8 + 0.2 * Math.cos(8 * a + turn));
        return [r - edge, r, a];
      };
      let c = shade(m.base, 0.96 + 0.07 * N.fbm(x * 0.012 + t.ox, y * 0.012 + t.oy, 3));
      const put = (col, amt) => { c = mix(c, col, clamp(amt) * m.k); };
      const [d1, r1] = flower(u, v, 0.66, 0);
      put(m.ink, soft(Math.abs(d1) - 0.012, 0.03));
      const [d2] = flower(u, v, 0.5, Math.PI);
      put(m.leaf, soft(d2, 0.03) * 0.55);
      const [d3] = flower(u, v, 0.27, 0);
      put(m.ink, soft(d3, 0.03));
      put(m.accent, soft(r1 - 0.1, 0.03));
      const [d4, r4] = flower(1 - Math.abs(u), 1 - Math.abs(v), 0.44, 0);
      put(m.ink, soft(Math.abs(d4) - 0.012, 0.03));
      put(m.leaf, soft(r4 - 0.26, 0.03) * 0.8);
      put(m.accent, soft(r4 - 0.09, 0.03));
      return c;
    },
    /** Kilim: basamaklı baklava deseni + dokuma sıraları */
    kilim(x, y, N, m, t) {
      const step = T / 16;
      const cx = Math.floor(x / step); const cy = Math.floor(y / step);
      const d = Math.floor(Math.abs(cx - 7.5) + Math.abs(cy - 7.5) + 0.01);
      let c = m.base;
      if (d <= 1) c = m.bands[2]; else if (d <= 3) c = m.base; else if (d <= 5) c = m.bands[0]; else if (d <= 6) c = m.bands[1]; else if (d >= 13) c = m.bands[2]; else if (d >= 11) c = m.bands[1];
      const weft = 0.94 + 0.08 * Math.abs(Math.sin((y / T) * Math.PI * 32 + (Math.floor(x / 4) % 2) * 1.2));
      return shade(c, weft * (0.95 + 0.07 * t.rand()) * (0.95 + 0.1 * N.n2(x * 0.02, y * 0.2)));
    },
    mosaic(x, y, N, m, t) {
      const [f1, f2, id] = N.cell(x / T * 9 + 20, y / T * 9 + 20, 0.42);
      const c = shade(mix(m.base, m.alt, id), 0.94 + 0.1 * N.n2(x * 0.08 + id * 50, y * 0.08) - f1 * 0.06);
      return mix(m.grout, c, clamp((f2 - f1 - 0.05) * 9));
    },
    terrazzo(x, y, N, m, t) {
      const c = shade(m.base, 0.97 + 0.05 * t.rand());
      const wx = x / T * 7 + N.n2(x * 0.05, y * 0.05) * 0.5; const wy = y / T * 7 + N.n2(x * 0.05 + 9, y * 0.05) * 0.5;
      const [f1, f2, id] = N.cell(wx + 20, wy + 20, 1);
      if (id < 0.3) return c;
      const chip = m.chips[Math.floor(id * 97) % m.chips.length];
      return mix(c, chip, clamp((f2 - f1 - 0.16) * 14) * clamp((0.2 + id * 0.3 - f1) * 14) * 0.85);
    },
    /** Eş yükselti eğrileri: tahta genelinde kesintisiz arazi */
    topo(x, y, N, m, t) {
      const h = t.G.fbm(t.gx * 0.0042, t.gy * 0.0042, 3) * 16;
      const d = Math.abs(h - Math.round(h));
      const bold = Math.round(h) % 4 === 0 ? 1 : 0.6;
      return mix(shade(m.base, 0.96 + 0.05 * t.rand()), m.line, clamp(1.25 - d * (bold === 1 ? 9 : 14)) * bold);
    },
    /** Çatlaklar kareler arasında sürer (lav, buzul) */
    cracks(x, y, N, m, t) {
      const warp = t.G.fbm(t.gx * 0.012, t.gy * 0.012, 3) * 1.4;
      const [f1, f2, id] = t.G.cell(t.gx / T * 1.7 + warp + 20, t.gy / T * 1.7 - warp + 20, 1);
      const [g1, g2] = t.G.cell(t.gx / T * 4.3 + warp + 60, t.gy / T * 4.3 + 60, 1);
      let c = mix(m.base, m.alt, clamp(id * 0.7 + N.fbm(x * 0.03, y * 0.03, 4) * 0.6 - 0.2));
      const main = clamp(1 - (f2 - f1) / m.width); const glow = clamp(1 - (f2 - f1) / (m.width * 5));
      const fine = clamp(1 - (g2 - g1) / (m.width * 1.1));
      c = mix(c, m.crack, clamp(main + glow * glow * 0.35 + fine * 0.3) * m.k);
      return shade(c, 0.97 + 0.05 * t.rand());
    },
    /** Sığ su: iç içe ışık ağları */
    water(x, y, N, m, t) {
      const w = t.G.fbm(t.gx * 0.008, t.gy * 0.008, 3) * 1.8;
      const [a1, a2] = t.G.cell(t.gx / T * 2.6 + w + 20, t.gy / T * 2.6 + w * 0.6 + 20, 1);
      const [b1, b2] = t.G.cell(t.gx / T * 4.1 - w + 90, t.gy / T * 4.1 + 90, 1);
      const net = Math.pow(clamp(1 - (a2 - a1) * 2.2), 4) * 0.75 + Math.pow(clamp(1 - (b2 - b1) * 2.4), 4) * 0.3;
      return mix(mix(m.base, m.deep, t.G.fbm(t.gx * 0.005 + 40, t.gy * 0.005, 3)), m.glint, clamp(net) * 0.62);
    },
    sky(x, y, N, m, t) {
      const c = mix(m.base, m.cloud, clamp((t.G.fbm(t.gx * 0.0045, t.gy * 0.0065, 6) - 0.4) * 2.4));
      const s = t.rand();
      if (s < m.star) return mix(c, [255, 250, 232], 0.55 + 0.45 * t.rand());
      return c;
    },
    /** Bal peteği: altıgen ızgarada duvara uzaklık */
    hex(x, y, N, m, t) {
      const k = 5 / T; const px0 = t.gx * k; const py0 = t.gy * k; const h = Math.sqrt(3);
      const wrap = (v0, p) => ((v0 % p) + p) % p - p / 2;
      const a = [wrap(px0, 1), wrap(py0, h)]; const b = [wrap(px0 - 0.5, 1), wrap(py0 - h / 2, h)];
      const q = a[0] ** 2 + a[1] ** 2 < b[0] ** 2 + b[1] ** 2 ? a : b;
      const wall = 0.5 - Math.max(Math.abs(q[0]), Math.abs(q[0]) * 0.5 + Math.abs(q[1]) * (h / 2));
      const c = mix(m.wall, m.base, clamp((wall - 0.02) * 12));
      return shade(c, 0.95 + 0.1 * clamp(0.5 - q[1]) + 0.04 * N.n2(x * 0.03, y * 0.03));
    },
    /** Karbon fiber: ikiye iki çapraz dokuma */
    weave(x, y, N, m, t) {
      const s = T / 16; const i = Math.floor(x / s); const j = Math.floor(y / s);
      const over = (((i + j) % 4) + 4) % 4 < 2;
      const along = over ? (x % s) / s : (y % s) / s;
      const fibre = 0.95 + 0.08 * Math.abs(Math.sin((over ? y : x) / s * Math.PI * 4));
      return shade(over ? m.base : m.alt, (0.86 + 0.24 * Math.sin(along * Math.PI)) * fibre);
    },
    petal(x, y, N, m, t) {
      const c = shade(m.base, 0.98 + 0.03 * N.fbm(x * 0.02 + t.ox, y * 0.02, 3));
      const [, , id, dx, dy] = N.cell(x / T * 3.2 + 20, y / T * 3.2 + 20, 0.9);
      if (id < 0.42) return c;
      const a = id * 40; const px0 = dx * Math.cos(a) + dy * Math.sin(a); const py0 = -dx * Math.sin(a) + dy * Math.cos(a);
      const size = 0.17 + id * 0.1; const v = py0 / size;
      if (Math.abs(v) > 1) return c;
      // Uçta küçük çentikli yaprak
      const half = size * 0.62 * Math.sqrt(1 - v * v) * (1 - v * 0.25) ; const notch = v < -0.72 ? clamp(1 - Math.abs(px0) / 0.03) : 0;
      return mix(c, m.petal, clamp((half - Math.abs(px0)) * 40) * (1 - notch) * (0.75 + 0.25 * v));
    },
  };

  const G = makeNoise(seed0 + 5000); // tahta genelinde ortak gürültü (kareler arası kesintisiz desenler)
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      const light = (tx + ty) % 2 === 0; // a8 (sol üst) açık kare
      const m = light ? spec.light : spec.dark;
      const seed = seed0 + ty * 8 + tx + (light ? 0 : 1000);
      const N = makeNoise(seed);
      const rand = mulberry(seed * 7919);
      const t = { ox: rand() * 10, oy: rand() * 10, dir: (tx + ty) % 4 < 2 ? 0 : 1, rand, G, gx: 0, gy: 0 };
      const fn = MATERIALS[m.type];
      for (let y = 0; y < T; y++) {
        for (let x = 0; x < T; x++) {
          t.gx = tx * T + x; t.gy = ty * T + y;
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
