// Aynı Wi-Fi'da oyun (Windows). Dış sunucu yok: masayı kuran cihaz dinler, öteki ona doğrudan bağlanır.
// Android'deki eşi Lan.java; ikisi aynı dili konuşur, biri değişirse öteki de değişmeli.
//
//  Bulma : UDP 37320. Arayan yayın yapar ("kim var?"), masa sahibi yalnızca sorana cevap verir.
//          Cevabı soran beklediği için arayan bilgisayarda güvenlik duvarı izni gerekmez.
//  Oyun  : TCP 37321. Satır satır JSON; ilk satır tanışma, boş satır "buradayım" demektir.
//  Güven : yalnızca masa açıkken dinler, yalnızca yerel ağ adreslerini kabul eder. İlk oturanın anahtarı masayı
//          kilitler: bağlantı koparsa ancak o geri dönebilir. Mesajların içini sayfa doğrular (public/js/lan.js).
'use strict';

const dgram = require('node:dgram');
const net = require('node:net');
const os = require('node:os');

const UDP_PORT = 37320;
const TCP_PORT = 37321;
const TCP_TRIES = 8;
const APP = 'xr-chess';
const SCAN_MS = 1500;
const SWEEP_EVERY = 4;
const TABLE_MS = 5000; // bu kadar süre cevap vermeyen masa listeden düşer
const BEAT_MS = 3000;
const DEAD_MS = 12000;
const HELLO_MS = 5000;
const CONNECT_MS = 6000;
const MAX_LINE = 32 * 1024;
const MAX_WAITING = 4; // tanışmayı bekleyen en fazla bağlantı
const KEEP = 200;
const POLL_MS = 20000;

const clean = (ip) => String(ip || '').replace(/^::ffff:/, '');

/** Yerel ağ adresi mi? İnternetten gelen veya internete giden bağlantı kabul edilmez. */
function isLocal(ip) {
  const p = clean(ip).split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return p[0] === 10 || p[0] === 127 || (p[0] === 192 && p[1] === 168) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 169 && p[1] === 254);
}

/** Bu cihazın yerel ağ adresleri ve yayın adresleri. */
function interfaces() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family !== 'IPv4' || a.internal || !isLocal(a.address)) continue;
      const ip = a.address.split('.').map(Number);
      const mask = a.netmask.split('.').map(Number);
      out.push({ ip: a.address, broadcast: ip.map((n, i) => (n & mask[i]) | (~mask[i] & 255)).join('.') });
    }
  }
  return out;
}

/** Gelen baytları satırlara böler; aşırı uzun satırda bağlantı kesilir. */
function readLines(socket, onLine) {
  let rest = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => {
    rest += chunk;
    for (let i = rest.indexOf('\n'); i >= 0; i = rest.indexOf('\n')) {
      const line = rest.slice(0, i);
      rest = rest.slice(i + 1);
      if (line.length > MAX_LINE) { socket.destroy(); return; }
      onLine(line);
      if (socket.destroyed) return;
    }
    if (rest.length > MAX_LINE) socket.destroy();
  });
}

function parse(line) {
  try { const v = JSON.parse(line); return v && typeof v === 'object' ? v : null; } catch { return null; }
}

class Lan {
  /** bind: dinlenecek adres; testler 127.0.0.1 verir, ağa çıkılmaz. */
  constructor({ log = () => {}, udpPort = UDP_PORT, tcpPort = TCP_PORT, bind = '0.0.0.0' } = {}) {
    Object.assign(this, { log, udpPort, tcpPort, bind });
    this.waiters = new Set();
    this.messages = [];
    this.seq = 0;
    this.rev = 1;
    this.reset();
  }

  reset() {
    this.mode = 'idle'; // idle | scan | host | joining | guest
    this.id = null;
    this.info = null;
    this.key = null;
    this.port = 0;
    this.link = null;
    this.error = null;
    this.tables = new Map();
    this.waiting = new Set();
    this.server = null;
    this.udp = null;
    this.timers = [];
  }

  /** Değişikliği duyurur: bekleyen sayfa istekleri cevaplanır. */
  changed() {
    this.rev++;
    for (const w of [...this.waiters]) w();
  }

  snapshot(since = 0) {
    const now = Date.now();
    return {
      supported: true, mode: this.mode, id: this.id, port: this.port, linked: !!this.link, error: this.error, rev: this.rev, seq: this.seq,
      ips: this.mode === 'host' ? interfaces().map((i) => i.ip) : [],
      tables: [...this.tables.values()].filter((x) => now - x.seen < TABLE_MS).map(({ id, ip, port, info, full }) => ({ id, ip, port, info, full })),
      messages: since < 0 ? [] : this.messages.filter((m) => m.n > since),
    };
  }

  /** Sayfanın bildiğinden yeni bir durum olana kadar bekler (en fazla 20 sn). */
  wait(rev, signal) {
    if (rev !== this.rev) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => { clearTimeout(timer); this.waiters.delete(done); resolve(); };
      const timer = setTimeout(done, POLL_MS);
      this.waiters.add(done);
      signal?.(done);
    });
  }

  stop() {
    const { server, udp, waiting, timers, link } = this;
    this.reset();
    timers.forEach(clearInterval);
    try { udp?.close(); } catch { /* zaten kapalı */ }
    waiting.forEach((s) => s.destroy());
    link?.end(); // son mesaj (ör. "kalktım") gitsin
    if (link) setTimeout(() => link.destroy(), 500).unref();
    server?.close();
    this.changed();
  }

  /** Yayın soketi: port 0 ise yalnızca soran taraf. */
  openUdp(port, onMessage) {
    const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    udp.on('error', (err) => this.log(`Yerel ağ (UDP): ${err.message}`));
    udp.on('message', (buf, from) => { if (this.udp === udp && buf.length < 2048 && isLocal(from.address)) onMessage(parse(buf.toString('utf8')), from); });
    udp.bind(port, this.bind, () => { try { udp.setBroadcast(true); } catch { /* kapanmış */ } });
    this.udp = udp;
    return udp;
  }

  /** Masa kurar. o: {id, info, key} - key varsa masa o konuğa ayrılmıştır (yarım kalan oyun). */
  async host({ id, info, key }) {
    this.stop();
    this.mode = 'host';
    this.id = String(id).slice(0, 40);
    this.info = info;
    this.key = key ? String(key) : null;
    const server = net.createServer((s) => this.welcome(s));
    this.server = server;
    for (let i = 0; ; i++) {
      try {
        await new Promise((resolve, reject) => { server.once('error', reject); server.listen(this.tcpPort + i, this.bind, () => { server.off('error', reject); resolve(); }); });
        break;
      } catch (err) {
        if (this.server !== server) return;
        if (err.code === 'EADDRINUSE' && i < TCP_TRIES) continue;
        this.log(`Masa kurulamadı: ${err.message}`);
        this.stop();
        this.error = 'port';
        this.changed();
        return;
      }
    }
    if (this.server !== server) { server.close(); return; }
    server.on('error', (err) => this.log(`Yerel ağ (TCP): ${err.message}`));
    this.port = server.address().port;
    const udp = this.openUdp(this.udpPort, (m, from) => {
      if (m?.a !== APP || m.q !== 1) return;
      const reply = JSON.stringify({ a: APP, v: 1, id: this.id, port: this.port, info: this.info, full: !!this.key });
      udp.send(reply, from.port, from.address, () => {});
    });
    this.beat();
    this.log(`Masa açık: ${this.port}`);
    this.changed();
  }

  /** Masaya gelen bağlantı: tanışma satırı doğruysa ve masa boşsa (ya da aynı konuksa) oturur. */
  welcome(socket) {
    socket.on('error', () => {});
    if (!isLocal(socket.remoteAddress) || this.waiting.size >= MAX_WAITING) { socket.destroy(); return; }
    this.waiting.add(socket);
    const timer = setTimeout(() => socket.destroy(), HELLO_MS);
    socket.on('close', () => { clearTimeout(timer); this.waiting.delete(socket); });
    let seated = false;
    readLines(socket, (line) => {
      if (seated) { this.receive(socket, line); return; }
      const m = parse(line);
      const ok = m?.a === APP && typeof m.key === 'string' && m.key.length >= 8 && m.key.length <= 64;
      if (!ok) { socket.destroy(); return; }
      if (this.key && this.key !== m.key) { socket.end('{"busy":1}\n'); return; }
      seated = true;
      clearTimeout(timer);
      this.waiting.delete(socket);
      this.key = m.key;
      socket.write('{"ok":1}\n');
      this.connected(socket);
    });
  }

  /** Yakındaki masaları aramaya başlar. */
  scan() {
    if (this.mode === 'scan') return;
    this.stop();
    this.mode = 'scan';
    const udp = this.openUdp(0, (m, from) => {
      if (m?.a !== APP || typeof m.id !== 'string' || !Number.isInteger(m.port) || m.port < 1 || m.port > 65535) return;
      const old = this.tables.get(m.id);
      const table = { id: m.id.slice(0, 40), ip: from.address, port: m.port, info: m.info, full: !!m.full, seen: Date.now() };
      if (this.tables.size >= 30 && !old) return;
      this.tables.set(table.id, table);
      if (!old || old.full !== table.full || JSON.stringify(old.info) !== JSON.stringify(table.info)) this.changed();
    });
    let round = 0;
    const ask = () => {
      const q = JSON.stringify({ a: APP, q: 1 });
      const nets = this.bind === '0.0.0.0' ? interfaces() : [];
      const targets = new Set([this.bind === '0.0.0.0' ? '255.255.255.255' : this.bind, ...nets.map((i) => i.broadcast), ...[...this.tables.values()].map((x) => x.ip)]);
      // Bazı modemler ve VPN'ler yayını geçirmez: masa bulunamadıysa ağdaki adreslere arada bir tek tek sorulur
      if (!this.tables.size && round++ % SWEEP_EVERY === 1) for (const { ip } of nets) for (let i = 1; i < 255; i++) targets.add(ip.replace(/\d+$/, i));
      for (const to of targets) udp.send(q, this.udpPort, to, () => {});
      for (const [id, x] of this.tables) if (Date.now() - x.seen >= TABLE_MS) { this.tables.delete(id); this.changed(); }
    };
    udp.once('listening', () => { if (this.udp === udp) ask(); });
    this.timers.push(setInterval(ask, SCAN_MS));
    this.changed();
  }

  /** Masaya oturur. Aynı anahtarla yeniden çağrılırsa kopan oyuna döner. */
  join({ ip, port, key }) {
    this.stop();
    if (!isLocal(ip)) { this.error = 'unreachable'; this.changed(); return; }
    this.mode = 'joining';
    const socket = net.connect({ host: ip, port: Number(port) || TCP_PORT });
    this.waiting.add(socket);
    const fail = (error) => {
      if (this.mode !== 'joining' || !this.waiting.has(socket)) return;
      socket.destroy();
      this.stop();
      this.error = error;
      this.changed();
    };
    const timer = setTimeout(() => fail('unreachable'), CONNECT_MS);
    socket.on('error', () => fail('unreachable'));
    socket.on('close', () => { clearTimeout(timer); fail('unreachable'); });
    socket.on('connect', () => socket.write(`${JSON.stringify({ a: APP, v: 1, key: String(key) })}\n`));
    let seated = false;
    readLines(socket, (line) => {
      if (seated) { this.receive(socket, line); return; }
      const m = parse(line);
      if (!m?.ok) { fail(m?.busy ? 'busy' : 'unreachable'); return; }
      if (!this.waiting.delete(socket)) return;
      seated = true;
      clearTimeout(timer);
      this.mode = 'guest';
      this.beat();
      this.connected(socket);
    });
    this.changed();
  }

  connected(socket) {
    const old = this.link;
    this.link = socket;
    old?.destroy();
    this.heard = Date.now();
    socket.setNoDelay(true);
    socket.on('close', () => this.lost(socket));
    this.changed();
  }

  lost(socket) {
    if (this.link !== socket) return;
    this.link = null;
    if (this.mode === 'guest') { this.stop(); return; }
    this.changed();
  }

  /** İki yönlü nabız: sessiz kalan bağlantı kopmuş sayılır (telefon uyudu, Wi-Fi gitti). */
  beat() {
    this.timers.push(setInterval(() => {
      if (!this.link) return;
      if (Date.now() - this.heard > DEAD_MS) this.link.destroy(); else this.link.write('\n');
    }, BEAT_MS));
  }

  receive(socket, line) {
    if (this.link !== socket) return;
    this.heard = Date.now();
    if (!line) return;
    this.messages.push({ n: ++this.seq, text: line });
    if (this.messages.length > KEEP) this.messages.shift();
    this.changed();
  }

  send(text) {
    if (!this.link || typeof text !== 'string' || text.length > MAX_LINE || /[\r\n]/.test(text)) return false;
    this.link.write(`${text}\n`);
    return true;
  }
}

module.exports = { Lan, isLocal };
