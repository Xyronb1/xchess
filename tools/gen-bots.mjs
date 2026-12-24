// Bot karikatürlerini (tools/bot-art.mjs) hazır WebP'ye çevirir; uygulama çizim yapmaz, sadece resim gösterir.
//   public/img/bots/all.webp   bütün portreler tek resimde (liste tek dosya, tek doku)
//   public/img/bots/<id>.webp  canlı portre katmanları yan yana: LAYERS sırasıyla
// Kullanım: node tools/gen-bots.mjs [--only emre,sofia] [--quality 0.9]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { findChrome } from './render-icon.mjs';
import { startChrome } from './cdp.mjs';
import { botPortrait, botLayer, hasLook } from './bot-art.mjs';
import { BOTS } from '../public/js/data/bots.js';
import { ATLAS_COLS, LAYERS } from '../public/js/avatar-layout.js';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'img', 'bots');
const PORTRAIT = 192; // listede en çok 64 CSS px x3
const LIVE = 288; // seçili bot 96 CSS px x3

/** Tarayıcıda çalışır: SVG'leri ızgaraya çizip WebP verisi döndürür. */
async function paintGrid(svgs, cols, cell, quality) {
  const canvas = document.createElement('canvas');
  canvas.width = cols * cell;
  canvas.height = Math.ceil(svgs.length / cols) * cell;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  // Hepsi birlikte çözülür: decode() sırayla beklenirse her resim bir ekran karesi kaybettirir
  const images = await Promise.all(svgs.map(async (svg) => {
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(svg.replace('width="240" height="240"', `width="${cell}" height="${cell}"`))}`;
    await img.decode();
    return img;
  }));
  images.forEach((img, i) => {
    const x = (i % cols) * cell;
    const y = Math.floor(i / cols) * cell;
    // Kareden taşan çizim komşu hücreye sızmasın
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, cell, cell);
    ctx.clip();
    ctx.drawImage(img, x, y, cell, cell);
    ctx.restore();
  });
  return canvas.toDataURL('image/webp', quality);
}

function fail(msg, code) {
  console.error(`HATA: ${msg}`);
  process.exit(code);
}

function parseCli() {
  try {
    return parseArgs({ options: { only: { type: 'string' }, quality: { type: 'string', default: '0.9' }, help: { type: 'boolean', short: 'h' } } }).values;
  } catch (err) { return fail(err.message, 2); }
}

async function main() {
  const args = parseCli();
  if (args.help) { console.log('Kullanım: node tools/gen-bots.mjs [--only emre,sofia] [--quality 0.9]'); return; }
  const quality = Number(args.quality);
  if (!(quality > 0 && quality <= 1)) fail('--quality 0-1 olmalı', 2);
  const ids = args.only ? args.only.split(',').map((s) => s.trim()) : BOTS.map((b) => b.id);
  const unknown = ids.filter((id) => !BOTS.some((b) => b.id === id));
  if (unknown.length) fail(`bilinmeyen bot: ${unknown.join(', ')}`, 2);
  const missing = BOTS.filter((b) => !hasLook(b.id)).map((b) => b.id);
  if (missing.length) fail(`bot-art.mjs içinde görünümü yok: ${missing.join(', ')}`, 1);
  const chrome = findChrome();
  if (!chrome) fail('Chrome veya Edge bulunamadı', 1);
  fs.mkdirSync(OUT, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'xchess-bots-'));
  const { proc, cdp } = await startChrome(chrome, profile);
  let total = 0;
  const render = async (name, svgs, cols, cell) => {
    const url = await cdp.eval(`return await (${paintGrid.toString()})(${JSON.stringify(svgs)}, ${cols}, ${cell}, ${quality});`, 60000);
    if (!url.startsWith('data:image/webp')) throw new Error('bu tarayıcı WebP yazamıyor');
    const data = Buffer.from(url.split(',')[1], 'base64');
    fs.writeFileSync(path.join(OUT, `${name}.webp`), data);
    total += data.length;
  };
  try {
    await render('all', BOTS.map((b) => botPortrait(b)), ATLAS_COLS, PORTRAIT);
    await Promise.all(ids.map((id) => render(id, LAYERS.map((l) => botLayer(BOTS.find((b) => b.id === id), l)), LAYERS.length, LIVE)));
    console.log(`${ids.length + 1} dosya, ${Math.round(total / 1024)} KB: ${OUT}`);
  } finally {
    proc.kill();
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome dosyayı tutuyor olabilir */ }
  }
}

main().catch((err) => fail(err.message, 1));
