// README ekran görüntüleri: yerel sunucuyu açar, başsız Chrome'u DevTools protokolüyle (CDP) sürer,
// örnek veri yükler ve docs/screenshots/*.png dosyalarını üretir. Ek paket yok (Node 22+ WebSocket).
// Kullanım: node tools/capture-screenshots.mjs [--only game,review] [--port 3477]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { findChrome } from './render-icon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', 'screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(msg, code = 1) {
  console.error(`HATA: ${msg}`);
  process.exit(code);
}

function parseCli() {
  try {
    const { values } = parseArgs({
      options: {
        only: { type: 'string' },
        port: { type: 'string', default: '3477' },
        help: { type: 'boolean', short: 'h' },
      },
    });
    return values;
  } catch (err) {
    fail(`${err.message}\nYardım: node tools/capture-screenshots.mjs --help`, 2);
  }
}

// ---------- CDP ----------
class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`)); else resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) || []) fn(msg.params);
      }
    });
  }

  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', () => reject(new Error('CDP bağlantısı kurulamadı')), { once: true });
    });
    return new Cdp(ws);
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }

  once(method, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error(`${method} zaman aşımı`)), timeoutMs);
      const fn = (p) => {
        clearTimeout(t);
        this.listeners.set(method, (this.listeners.get(method) || []).filter((x) => x !== fn));
        resolve(p);
      };
      this.listeners.set(method, [...(this.listeners.get(method) || []), fn]);
    });
  }

  /** Sayfada JS çalıştırır (await destekli) ve sonucu döndürür. */
  async eval(expression, timeoutMs = 120000) {
    const r = await Promise.race([
      this.send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true }),
      sleep(timeoutMs).then(() => { throw new Error('eval zaman aşımı'); }),
    ]);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
}

async function startChrome(chrome, profileDir) {
  const proc = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, '--hide-scrollbars',
    '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  if (!fs.existsSync(portFile)) { proc.kill(); throw new Error('Chrome başlatılamadı'); }
  const port = fs.readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
  let page = null;
  for (let i = 0; i < 50 && !page; i++) {
    const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).catch(() => []);
    page = list.find((t) => t.type === 'page');
    if (!page) await sleep(100);
  }
  if (!page) { proc.kill(); throw new Error('Chrome sayfası bulunamadı'); }
  return { proc, cdp: await Cdp.connect(page.webSocketDebuggerUrl) };
}

async function startServer(port) {
  const proc = spawn(process.execPath, [path.join(ROOT, 'server.js'), '--port', String(port)], { stdio: 'ignore', windowsHide: true });
  for (let i = 0; i < 50; i++) {
    const ok = await fetch(`http://127.0.0.1:${port}/`).then((r) => r.ok).catch(() => false);
    if (ok) return proc;
    await sleep(150);
  }
  proc.kill();
  throw new Error(`Sunucu ${port} portunda açılmadı (port dolu olabilir: --port ile değiştir)`);
}

// ---------- Örnek veri ----------
// Morphy - Duke of Brunswick & Count Isouard, Paris 1858 ("Opera Game"), kamu malı.
const OPERA = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'd2d4', 'c8g4', 'd4e5', 'g4f3', 'd1f3', 'd6e5', 'f1c4', 'g8f6', 'f3b3', 'd8e7',
  'b1c3', 'c7c6', 'c1g5', 'b7b5', 'c3b5', 'c6b5', 'c4b5', 'b8d7', 'e1c1', 'a8d8', 'd1d7', 'd8d7', 'h1d1', 'e7e6', 'b5d7', 'f6d7',
  'b3b8', 'd7b8', 'd1d8'];
const RUY = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5a4', 'g8f6', 'e1g1', 'f8e7', 'f1e1', 'b7b5', 'a4b3', 'd7d6', 'c2c3', 'e8g8', 'h2h3', 'c6a5'];
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const SEED = `
  localStorage.clear();
  localStorage.setItem('xchess:lang', 'en');
  localStorage.setItem('xchess:migrated', '1');
  const settings = { username: 'You', boardTheme: 'wood', pieceSet: 'cburnett', analysisEngine: 'lite', sound: false };
  localStorage.setItem('xchess:settings', JSON.stringify(settings));
  const now = Date.now(); const day = 86400000;
  const hist = []; let r = 800;
  for (let i = 0; i < 46; i++) { r += Math.round(Math.sin(i / 3) * 18 + 14); hist.push({ t: now - (46 - i) * day / 2, r }); }
  const puzzles = {}; for (let i = 1; i <= 41; i++) puzzles[i] = { solved: true, passed: true, stars: i % 7 === 0 ? 2 : 3, attempts: 1, shown: false };
  const lessons = {}; ['basics-1','basics-2','basics-3','basics-4','basics-5','basics-6','basics-7','basics-8'].forEach((id, i) => { lessons[id] = now - i * day; });
  const ach = {}; ['first_win','beat_1000','brilliant','accuracy_90','puzzles_10','lessons_10','streak_7'].forEach((id) => { ach[id] = now - day; });
  const profile = { rating: r, ratingHistory: hist, puzzleRating: 1386, puzzleHistory: hist.map((h) => ({ t: h.t, r: h.r - 40 })), puzzles, lessons,
    rush: { m3: 17, m5: 23, survival: 21 }, vision: { best: 19 }, achievements: ach, streak: { last: new Date().toISOString().slice(0, 10), count: 9 },
    daily: { date: null, solved: false }, stats: { wins: 31, losses: 17, draws: 4, brilliants: 6, mistakesSolved: 12, bestAccuracy: 93.4 },
    beatenBots: { emre: { elo: 250, country: 'TR', t: now }, priya: { elo: 800, country: 'IN', t: now }, mateo: { elo: 1000, country: 'AR', t: now }, ali: { elo: 1300, country: 'AE', t: now } } };
  localStorage.setItem('xchess:profile', JSON.stringify(profile));
  localStorage.setItem('xchess:games', JSON.stringify([{ id: 'opera', date: now - day, mode: 'local', userColor: 'w', startFen: '${START}', moves: ${JSON.stringify(OPERA)},
    result: { winner: 'w', reason: 'checkmate' }, ratingBefore: r, ratingAfter: r, pgn: '', tc: null }]));
  return true;`;

// ---------- Sahneler ----------
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1.25, mobile: false };
const PHONE = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true };

async function go(cdp, base, hash, waitMs = 1500) {
  await cdp.eval(`location.hash = ${JSON.stringify(hash)}; return true;`);
  await sleep(waitMs);
}

async function waitFor(cdp, cond, timeoutMs = 120000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (await cdp.eval(`return !!(${cond});`).catch(() => false)) return true;
    await sleep(400);
  }
  throw new Error(`Bekleme zaman aşımı: ${cond}`);
}

async function shot(cdp, name) {
  await cdp.eval('document.activeElement?.blur?.(); return true;');
  await sleep(250);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const file = path.join(OUT, `${name}.png`);
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
  console.log(`  ${name}.png (${Math.round(fs.statSync(file).size / 1024)} KB)`);
}

const CLICK_SQ = `(sq) => {
  const b = document.querySelector('.board'); const r = b.getBoundingClientRect(); const s = r.width / 8;
  const flipped = document.querySelector('.board .coord.file')?.textContent === 'h';
  const f = sq.charCodeAt(0) - 97, rk = +sq[1]; const col = flipped ? 7 - f : f, row = flipped ? rk - 1 : 8 - rk;
  const x = r.x + (col + .5) * s, y = r.y + (row + .5) * s;
  const pe = (type, t) => t.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, bubbles: true, cancelable: true }));
  pe('pointerdown', b); pe('pointerup', window);
}`;

function currentGame(botId, moves, extra = {}) {
  return JSON.stringify({ id: `g${Math.random().toString(36).slice(2, 8)}`, mode: 'bot', botId, userColor: 'w', startFen: START, moves, result: null,
    startedAt: Date.now(), options: { coach: true, evalBar: true, hints: true, takebacks: true }, tc: { id: 'r10', base: 600000, inc: 0, label: '10+0' },
    clocks: { w: 452000, b: 498000 }, ...extra });
}

const DESKTOP_SCENES = {
  async home(cdp, base) { await go(cdp, base, '#/', 1800); await shot(cdp, 'home'); },
  async bots(cdp, base) {
    await go(cdp, base, '#/play', 1500);
    await cdp.eval(`[...document.querySelectorAll('.bot-cell')].find((b) => b.title.startsWith('Kemal'))?.click(); return true;`);
    await sleep(600);
    await shot(cdp, 'bots');
  },
  async game(cdp, base) {
    await cdp.eval(`localStorage.setItem('xchess:current', ${JSON.stringify(currentGame('oksana', RUY))}); return true;`);
    await go(cdp, base, '#/stats', 300);
    await go(cdp, base, '#/game', 1500);
    await waitFor(cdp, "document.querySelector('.coach-box .bubble b.cls') && document.querySelectorAll('.moves .mv svg').length >= 10", 90000);
    await sleep(800);
    await shot(cdp, 'game');
  },
  async gameover(cdp, base) {
    const moves = ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6'];
    await cdp.eval(`localStorage.setItem('xchess:current', ${JSON.stringify(currentGame('priya', moves))}); return true;`);
    await go(cdp, base, '#/stats', 300);
    await go(cdp, base, '#/game', 3000);
    // Tahta henüz hazır değilse tıklama boşa gidebilir: mat olana kadar birkaç kez dene
    for (let i = 0; i < 6; i++) {
      const done = await cdp.eval("return !localStorage.getItem('xchess:current') || !!document.querySelector('.modal .result-title');");
      if (done) break;
      await cdp.eval("document.querySelector('.modal .icon-btn.x')?.click(); return true;");
      await cdp.eval(`const click = ${CLICK_SQ}; click('h5'); click('f7'); return true;`);
      await sleep(1500);
    }
    await waitFor(cdp, "document.querySelector('.quick-review') && !document.querySelector('.quick-review .spinner') && /\\d/.test(document.querySelector('.quick-review').innerText)", 90000);
    await sleep(900);
    await shot(cdp, 'game-over');
    await cdp.eval("document.querySelector('.modal .icon-btn.x')?.click(); return true;");
  },
  async review(cdp, base) {
    await go(cdp, base, '#/review/opera', 1500);
    await waitFor(cdp, "document.querySelector('.review-summary')", 240000);
    await sleep(1200);
    await shot(cdp, 'review-summary');
    // 16.Qb8+!! anına git (yarım hamle 31)
    await cdp.eval(`[...document.querySelectorAll('.side-head .chip')][1].click(); await new Promise((r) => setTimeout(r, 300));
      for (let i = 0; i < 31; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      return true;`);
    await sleep(1200);
    await shot(cdp, 'review-brilliant');
  },
  async analysis(cdp, base) {
    await go(cdp, base, '#/analysis?game=opera', 1500);
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
      for (let i = 0; i < 18; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return true;`);
    await waitFor(cdp, "document.querySelectorAll('.engine-lines .ln').length >= 3", 60000);
    await sleep(2500);
    await shot(cdp, 'analysis');
  },
  async puzzles(cdp, base) { await go(cdp, base, '#/puzzles', 1500); await shot(cdp, 'puzzles'); },
  async puzzle(cdp, base) { await go(cdp, base, '#/puzzle/42', 2600); await shot(cdp, 'puzzle'); },
  async lessons(cdp, base) { await go(cdp, base, '#/lessons', 1500); await shot(cdp, 'lessons'); },
  async stats(cdp, base) { await go(cdp, base, '#/stats', 1500); await shot(cdp, 'stats'); },
  async themes(cdp, base) {
    await go(cdp, base, '#/settings', 1500);
    await cdp.eval("const el = [...document.querySelectorAll('#main .card')].find((c) => c.querySelector('.piece-sets')); el?.querySelector('.piece-sets')?.scrollIntoView({ block: 'center' }); return true;");
    await sleep(700);
    await shot(cdp, 'themes');
  },
};

const PHONE_SCENES = {
  async 'android-game'(cdp, base) {
    await cdp.eval(`localStorage.setItem('xchess:current', ${JSON.stringify(currentGame('oksana', RUY))}); return true;`);
    await go(cdp, base, '#/stats', 300);
    await go(cdp, base, '#/game', 1500);
    await waitFor(cdp, "document.querySelector('.moves .mv.cur svg')", 90000);
    await sleep(800);
    await shot(cdp, 'android-game');
  },
  async 'android-review'(cdp, base) {
    await go(cdp, base, '#/review/opera', 1500);
    await waitFor(cdp, "document.querySelector('.review-summary')", 240000);
    await cdp.eval(`[...document.querySelectorAll('.side-head .chip')][1].click(); await new Promise((r) => setTimeout(r, 300));
      for (let i = 0; i < 31; i++) window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' })); return true;`);
    await sleep(1200);
    await shot(cdp, 'android-review');
  },
  async 'android-puzzle'(cdp, base) { await go(cdp, base, '#/puzzle/42', 2600); await shot(cdp, 'android-puzzle'); },
  async 'android-more'(cdp, base) {
    await go(cdp, base, '#/', 1500);
    await cdp.eval("document.querySelector('#nav button.more')?.click(); return true;");
    await sleep(700);
    await shot(cdp, 'android-more');
  },
};

async function runSet(chrome, base, scenes, metrics, only, appMode) {
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'xchess-shots-'));
  const { proc, cdp } = await startChrome(chrome, profileDir);
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    // Sadece yerelde duran özel doku görüntülere girmesin (repodaki doku kullanılır)
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', { urls: ['*wood-custom*'] });
    await cdp.send('Emulation.setDeviceMetricsOverride', metrics);
    if (appMode) {
      // Android uygulamasındaki yerel köprünün yerine geçer: html.app görünümü açılır
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.XchessAndroid = { saveFile() {} };' });
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    await cdp.send('Page.navigate', { url: `${base}/` });
    await sleep(1500);
    await cdp.eval(SEED);
    await cdp.send('Page.reload', {});
    await sleep(2000);
    for (const [name, fn] of Object.entries(scenes)) {
      if (only && !only.includes(name)) continue;
      try { await fn(cdp, base); } catch (err) { console.error(`  ${name}: ${err.message}`); }
    }
  } finally {
    proc.kill();
    await sleep(500);
    // Chrome dosyaları bir süre kilitli tutabilir: silinemezse geçici klasörde kalır
    try { fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 400 }); } catch { /* yok say */ }
  }
}

async function main() {
  const args = parseCli();
  if (args.help) {
    console.log('Kullanım: node tools/capture-screenshots.mjs [--only home,game,android-game] [--port 3477]');
    return;
  }
  if (typeof WebSocket !== 'function') fail('Node 22+ gerekli (yerleşik WebSocket).');
  const chrome = findChrome();
  if (!chrome) fail('Chrome veya Edge bulunamadı.');
  const port = Number(args.port);
  const only = args.only ? args.only.split(',').map((s) => s.trim()) : null;
  fs.mkdirSync(OUT, { recursive: true });
  const server = await startServer(port);
  const base = `http://localhost:${port}`;
  try {
    console.log('Masaüstü ekranları:');
    await runSet(chrome, base, DESKTOP_SCENES, DESKTOP, only, false);
    console.log('Android uygulama ekranları:');
    await runSet(chrome, base, PHONE_SCENES, PHONE, only, true);
  } finally {
    server.kill();
  }
}

main().catch((err) => fail(err.message));
