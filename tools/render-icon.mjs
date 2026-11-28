// public/img/logo.svg'yi başsız Chrome/Edge ile istenen boyutlarda şeffaf PNG'ye çevirir.
// build-exe.mjs (Windows ikonu) ve build-apk.mjs (Android başlatıcı ikonu) kullanır.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

export function findChrome() {
  const c = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ];
  return c.find((p) => fs.existsSync(p)) || null;
}

/**
 * @param {string} svgPath logo dosyası
 * @param {number[]} sizes piksel boyutları
 * @returns {{size:number,data:Buffer}[] | null} Chrome yoksa null
 */
export function renderLogoPngs(svgPath, sizes) {
  const chrome = findChrome();
  if (!chrome) return null;
  const svg = fs.readFileSync(svgPath, 'utf8');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xchess-icon-'));
  const out = [];
  try {
    for (const size of sizes) {
      const html = path.join(tmp, `i${size}.html`);
      fs.writeFileSync(html, `<!doctype html><html><body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div></body></html>`);
      const png = path.join(tmp, `i${size}.png`);
      spawnSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--user-data-dir=${path.join(tmp, 'profile')}`,
        '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${png}`, `file:///${html.replace(/\\/g, '/')}`],
      { stdio: 'ignore', windowsHide: true, timeout: 60000 });
      if (!fs.existsSync(png) || fs.statSync(png).size === 0) throw new Error(`${size}px ikon üretilemedi`);
      out.push({ size, data: fs.readFileSync(png) });
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}
