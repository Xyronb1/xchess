// Xchess yerel sunucusu: public/ klasörünü http://localhost:3000 üzerinden sunar.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { parseArgs } = require('node:util');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
};

function parseCli() {
  try {
    const { values } = parseArgs({
      options: {
        port: { type: 'string', short: 'p' },
        host: { type: 'string', default: '127.0.0.1' },
        help: { type: 'boolean', short: 'h' },
      },
    });
    return values;
  } catch (err) {
    console.error(`Hatalı argüman: ${err.message}\nYardım için: node server.js --help`);
    process.exit(2);
  }
}

const args = parseCli();
if (args.help) {
  console.log('Kullanım: node server.js [--port 3000] [--host 127.0.0.1]\nOrtam değişkeni PORT da kullanılabilir.');
  process.exit(0);
}

const port = Number(args.port || process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`Geçersiz port: ${args.port || process.env.PORT}`);
  process.exit(2);
}

const root = path.join(__dirname, 'public');
if (!fs.existsSync(path.join(root, 'vendor', 'chess.js'))) {
  console.error('public/vendor eksik. Önce şunu çalıştır: npm install (veya npm run setup)');
  process.exit(1);
}

const server = http.createServer((req, res) => {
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
  // Otomatik güncelleme ve Wi-Fi oyunu yalnızca exe ve APK'da var (public/js/updater.js, lan.js)
  if (urlPath === '/__xchess_update' || urlPath === '/__xchess_lan') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"supported":false}');
    return;
  }
  if (urlPath.endsWith('/')) urlPath += 'index.html';
  const filePath = path.normalize(path.join(root, urlPath));
  // Klasör dışına çıkma (path traversal) engeli
  if (!filePath.startsWith(root + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Bulunamadı');
      return;
    }
    const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    const big = stat.size > 5 * 1024 * 1024;
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'Cache-Control': big ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') console.error(`Port ${port} kullanımda. Başka port dene: node server.js --port 3001`);
  else console.error(`Sunucu hatası: ${err.message}`);
  process.exit(1);
});

server.listen(port, args.host, () => {
  console.log(`Xchess hazır: http://localhost:${port}`);
});
