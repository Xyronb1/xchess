// Xchess masaüstü girişi (Xchess.exe). Node SEA ile tek dosyaya paketlenir:
// public/ klasörünün tamamı exe'nin içine gömülür, yerel sunucu açılır ve oyun
// Chrome/Edge uygulama penceresinde (adres çubuğu olmadan) başlatılır.
// Pencere kapanınca (bağlı sayfa kalmayınca) program kendini kapatır.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { Updater } = require('./updater.cjs'); // exe derlenirken tek dosyada birleştirilir
const { Lan } = require('./lan.cjs');

const APP_PORT = 37311; // sabit port: tarayıcı verileri (localStorage) port'a bağlıdır
const PORT_TRIES = 10;
const PING_PATH = '/__xchess_ping';
const ALIVE_PATH = '/__xchess_alive';
const PING_REPLY = 'xchess-app';
const UPDATE_PATH = '/__xchess_update'; // GET: durum, POST .../check | install | quit
const LAN_PATH = '/__xchess_lan'; // GET ?rev=&since=: durum (değişene kadar bekler), POST .../host | scan | join | send | stop
const LAN_BODY_MAX = 64 * 1024;
const SUPPORT_PATH = '/__xchess_support'; // POST: geliştiricinin sayfasını kullanıcının kendi tarayıcısında açar
const SUPPORT_URL = 'https://github.com/Xyronb1';
const AFTER_UPDATE = '--after-update'; // ardından eski sürecin numarası gelir
const IDLE_EXIT_MS = 15000; // son pencere kapandıktan sonra bekleme
const STARTUP_GRACE_MS = 90000; // ilk pencerenin bağlanması için süre

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

// Sayfa açıkken sunucuya bağlı kalan küçük betik (pencere kapanınca bağlantı kopar)
const ALIVE_SNIPPET = `<script>(function(){try{new EventSource('${ALIVE_PATH}');}catch(e){}})();</script>`;

// tools/build-*.mjs LOCAL_ONLY ile aynı liste
const PERSONAL = ['img/wood-custom.jpg'];

const dataDir = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Xchess');
const logFile = path.join(dataDir, 'xchess.log');

function log(msg) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${msg}\n`);
  } catch { /* günlük yazılamazsa sessiz geç */ }
}

/** Konsolsuz (GUI) exe'de hatayı kullanıcıya pencereyle gösterir. */
function showError(message) {
  log(`HATA: ${message}`);
  const safe = String(message).replace(/'/g, "''");
  try {
    spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command',
      `Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('${safe}', 'XR Chess') | Out-Null`],
    { windowsHide: true, detached: true, stdio: 'ignore' }).unref();
  } catch { /* pencere de açılamazsa günlük dosyası kalır */ }
}

// ---------- Dosya kaynağı: exe içindeki gömülü dosyalar ya da diskteki public/ ----------
function createSource() {
  let sea = null;
  try { sea = require('node:sea'); } catch { sea = null; }
  if (sea && sea.isSea()) {
    const manifest = JSON.parse(Buffer.from(sea.getAsset('manifest.json')).toString('utf8'));
    const files = new Set(manifest.files);
    const cache = new Map();
    return {
      kind: 'embedded',
      version: manifest.version,
      has: (rel) => files.has(rel),
      read: (rel) => {
        if (!cache.has(rel)) {
          const raw = typeof sea.getRawAsset === 'function' ? sea.getRawAsset(rel) : sea.getAsset(rel);
          cache.set(rel, Buffer.from(raw));
        }
        return cache.get(rel);
      },
    };
  }
  // Geliştirme: node desktop/xchess-app.cjs
  const root = path.join(__dirname, '..', 'public');
  return {
    kind: 'disk',
    version: null,
    has: (rel) => {
      const full = path.join(root, rel);
      return full.startsWith(root + path.sep) && fs.existsSync(full) && fs.statSync(full).isFile();
    },
    read: (rel) => fs.readFileSync(path.join(root, rel)),
  };
}

/**
 * Kişiye özel dosyalar yalnızca kendi derlemesinde gömülüdür; güncelleme dağıtım sürümünü getirir.
 * İlk açılışta veri klasörüne kopyalanır, sonraki sürümler oradan sunar.
 */
function keepPersonalFiles(source, dir) {
  const kept = new Map(PERSONAL.map((rel) => [rel, path.join(dir, 'kisisel', path.basename(rel))]));
  for (const [rel, file] of kept) {
    if (source.kind !== 'embedded' || !source.has(rel)) continue;
    try {
      const data = source.read(rel);
      if (fs.existsSync(file) && fs.readFileSync(file).equals(data)) continue;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
    } catch (err) { log(`Kişisel dosya saklanamadı (${rel}): ${err.message}`); }
  }
  return {
    ...source,
    has: (rel) => source.has(rel) || (kept.has(rel) && fs.existsSync(kept.get(rel))),
    read: (rel) => (source.has(rel) ? source.read(rel) : fs.readFileSync(kept.get(rel))),
  };
}

/**
 * İstek gerçekten kendi sayfamızdan mı? Başka bir site localhost'a istek atıp güncelleme/kapatma başlatamasın:
 * Host yerel olmalı, POST'ta özel başlık olmalı (siteler arası istekte tarayıcı bunu izinsiz göndermez).
 */
function fromOwnPage(req) {
  const host = req.headers.host || '';
  if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host)) return false;
  const origin = req.headers.origin;
  if (origin && origin !== `http://${host}`) return false;
  return req.method === 'GET' || req.headers['x-xchess'] === '1';
}

function readJson(req) {
  return new Promise((resolve) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (d) => { body += d; if (body.length > LAN_BODY_MAX) { req.destroy(); resolve(null); } });
    req.on('error', () => resolve(null));
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { resolve(null); } });
  });
}

/** Sayfanın yerel ağ istekleri (public/js/lan.js). */
async function serveLan(lan, req, res) {
  if (!fromOwnPage(req)) { res.writeHead(403); res.end(); return; }
  const url = new URL(req.url, 'http://localhost');
  const since = Number(url.searchParams.get('since')) || 0;
  if (req.method === 'POST') {
    const body = await readJson(req);
    if (!body) { res.writeHead(400); res.end(); return; }
    const action = url.pathname.slice(LAN_PATH.length + 1);
    if (action === 'host') await lan.host(body);
    else if (action === 'scan') lan.scan();
    else if (action === 'join') lan.join(body);
    else if (action === 'send') lan.send(body.text);
    else if (action === 'stop') lan.stop();
  } else if (url.searchParams.has('rev')) {
    await lan.wait(Number(url.searchParams.get('rev')), (done) => req.on('close', done));
  }
  if (res.destroyed) return;
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(lan.snapshot(since)));
}

/** URL yolunu güvenli göreli dosya yoluna çevirir ('/js/app.js' -> 'js/app.js'). null: geçersiz. */
function toRelPath(urlPath) {
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const norm = path.posix.normalize(urlPath).replace(/^\/+/, '');
  if (!norm || norm.startsWith('..') || norm.includes('\0') || norm.includes('\\')) return null;
  return norm;
}

// ---------- Sunucu ----------
function createAppServer(source, onClientsChange, { updater = null, lan = null, quit = () => {} } = {}) {
  let clients = 0;
  const server = http.createServer((req, res) => {
    if (req.url === SUPPORT_PATH && req.method === 'POST') {
      const ok = fromOwnPage(req);
      if (ok) openExternal(SUPPORT_URL);
      res.writeHead(ok ? 204 : 403);
      res.end();
      return;
    }
    if (lan && req.url.startsWith(LAN_PATH)) {
      serveLan(lan, req, res).catch((err) => { log(`Yerel ağ isteği: ${err.message}`); if (!res.headersSent) res.writeHead(500); res.end(); });
      return;
    }
    if (updater && req.url.startsWith(UPDATE_PATH)) {
      if (!fromOwnPage(req)) { res.writeHead(403); res.end(); return; }
      const action = req.method === 'POST' ? req.url.slice(UPDATE_PATH.length + 1) : '';
      if (action === 'check') updater.check();
      else if (action === 'install') updater.install();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(updater.snapshot()));
      if (action === 'quit') quit();
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return;
    }
    let urlPath;
    try {
      urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch {
      res.writeHead(400);
      res.end('Bad request');
      return;
    }
    if (urlPath === PING_PATH) {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' });
      res.end(PING_REPLY);
      return;
    }
    if (urlPath === ALIVE_PATH) {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
      res.write('retry: 1000\n\n');
      clients++;
      onClientsChange(clients);
      const keep = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => {
        clearInterval(keep);
        clients--;
        onClientsChange(clients);
      });
      return;
    }
    const rel = toRelPath(urlPath);
    if (rel === null) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    if (!source.has(rel)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bulunamadı');
      return;
    }
    let body = source.read(rel);
    if (rel === 'index.html') body = Buffer.from(body.toString('utf8').replace('</body>', `${ALIVE_SNIPPET}</body>`), 'utf8');
    const type = MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream';
    const big = body.length > 5 * 1024 * 1024;
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': body.length,
      'Cache-Control': big ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  return server;
}

/** Port'ta zaten bir Xchess çalışıyor mu? */
function pingXchess(port) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: PING_PATH, timeout: 1500 }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => resolve(data === PING_REPLY));
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

function listen(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => { server.off('listening', onListen); reject(err); };
    const onListen = () => { server.off('error', onError); resolve(); };
    server.once('error', onError);
    server.once('listening', onListen);
    server.listen(port, '127.0.0.1');
  });
}

// ---------- Tarayıcı ----------
function findAppBrowser() {
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const local = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(local, 'Chromium', 'Application', 'chrome.exe'),
    path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
  ];
  return candidates.find((p) => p && fs.existsSync(p)) || null;
}

/** Adresi varsayılan tarayıcıda açar: oyun penceresinin profili ayrıdır, kullanıcı orada GitHub'a girmiş değildir. */
function openExternal(url) {
  const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', url], { detached: true, stdio: 'ignore', windowsHide: true });
  child.on('error', (err) => log(`Tarayıcı açılamadı: ${err.message}`));
  child.unref();
}

let browserProc = null; // bu sürecin açtığı pencere (ayrı profilli, yalnızca Xchess'e ait)

function openWindow(url) {
  // Test için: XCHESS_NO_WINDOW=1 ise sadece sunucu açılır
  if (process.env.XCHESS_NO_WINDOW === '1') { log(`Pencere açılmadı (XCHESS_NO_WINDOW): ${url}`); return; }
  const browser = findAppBrowser();
  if (browser) {
    // Ayrı profil: Xchess verileri normal tarayıcıdan bağımsız ve kalıcı durur
    const profile = path.join(dataDir, 'browser-profile');
    const args = [
      `--app=${url}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
      '--disable-features=Translate', '--window-size=1400,900', '--autoplay-policy=no-user-gesture-required',
    ];
    log(`Pencere: ${browser}`);
    browserProc = spawn(browser, args, { detached: true, stdio: 'ignore', windowsHide: false });
    browserProc.on('error', (err) => log(`Pencere açılamadı: ${err.message}`));
    browserProc.unref();
    return;
  }
  // Chromium tabanlı tarayıcı yoksa varsayılan tarayıcıda açılır
  log('Chrome/Edge bulunamadı, varsayılan tarayıcı açılıyor');
  spawn('cmd.exe', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

// ---------- Başlangıç ----------
/** Eski sürüm kapanana kadar bekler: port ve dosya serbest kalsın. */
async function waitForExit(pid) {
  for (let i = 0; i < 80; i++) {
    try { process.kill(pid, 0); } catch { return; }
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Yeni sürümü başlatır ve bu süreci bırakır; açık pencere yeni sürüme kendisi bağlanır. */
function relaunch(exe) {
  spawn(exe, [AFTER_UPDATE, String(process.pid)], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => process.exit(0), 900); // sayfa son durumu alabilsin
}

async function main() {
  const source = keepPersonalFiles(createSource(), dataDir);
  const flag = process.argv.indexOf(AFTER_UPDATE);
  const updated = flag > 0;
  if (updated) await waitForExit(Number(process.argv[flag + 1]) || 0);
  log(`Başlıyor (${source.kind}), Node ${process.version}`);
  if (!source.has('index.html') || !source.has('vendor/chess.js')) throw new Error('Oyun dosyaları eksik (index.html / vendor). Exe bozuk olabilir.');

  // Güncelleme yalnızca exe'de: geliştirmede (disk) kapalı. XCHESS_UPDATE_URL deneme sunucusudur; imza yine aranır.
  const updater = source.version ? new Updater({ version: source.version, dir: dataDir, exe: process.execPath, relaunch, log, base: process.env.XCHESS_UPDATE_URL || undefined }) : null;
  if (updated) updater?.cleanUp().then(() => updater.check());
  else updater?.check();

  let idleTimer = null;
  const armIdle = (ms) => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { log('Açık pencere kalmadı, kapanıyor'); process.exit(0); }, ms);
  };
  let connected = false;
  const server = createAppServer(source, (clients) => {
    if (clients > 0) connected = true;
    if (clients > 0) clearTimeout(idleTimer);
    else armIdle(IDLE_EXIT_MS);
  }, {
    updater,
    lan: new Lan({ log }),
    quit: () => {
      log('Güncellenmeden kapatıldı');
      setTimeout(() => { try { browserProc?.kill(); } catch { /* pencere zaten kapalı */ } process.exit(0); }, 250);
    },
  });

  for (let i = 0; i < PORT_TRIES; i++) {
    const port = APP_PORT + i;
    if (await pingXchess(port)) {
      // Xchess zaten açık: yeni pencere aç ve çık
      log(`Port ${port} üzerinde Xchess zaten çalışıyor, yeni pencere açılıyor`);
      openWindow(`http://localhost:${port}/`);
      setTimeout(() => process.exit(0), 500);
      return;
    }
    try {
      await listen(server, port);
      const url = `http://localhost:${port}/`;
      log(`Hazır: ${url}`);
      armIdle(STARTUP_GRACE_MS);
      // Güncellemeden sonra pencere zaten açık: birkaç saniye içinde bağlanmazsa yenisi açılır
      if (updated) setTimeout(() => { if (!connected) openWindow(url); }, 8000);
      else openWindow(url);
      return;
    } catch (err) {
      if (err.code !== 'EADDRINUSE' && err.code !== 'EACCES') throw err;
      log(`Port ${port} dolu (${err.code}), sıradaki deneniyor`);
    }
  }
  throw new Error(`Uygun port bulunamadı (${APP_PORT}-${APP_PORT + PORT_TRIES - 1}).`);
}

process.on('uncaughtException', (err) => { showError(`Beklenmeyen hata: ${err.message}`); setTimeout(() => process.exit(1), 1500); });

const runningAsExe = (() => { try { return require('node:sea').isSea(); } catch { return false; } })();
if (require.main === module || runningAsExe) {
  main().catch((err) => {
    showError(err.message || String(err));
    setTimeout(() => process.exit(1), 1500);
  });
}

module.exports = { toRelPath, createAppServer, keepPersonalFiles, fromOwnPage, PING_REPLY, ALIVE_PATH, UPDATE_PATH, LAN_PATH };
