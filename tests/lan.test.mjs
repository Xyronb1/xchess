// Aynı Wi-Fi'da oyun: bağlantı katmanı (desktop/lan.cjs) ve eşitleme kuralları (public/js/lan-sync.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createRequire } from 'node:module';
import { compareLines, guestGame, legalLine, newGame, parseAddress, readLine, startMessage, cleanName, cleanResult } from '../public/js/lan-sync.js';

const { Lan, isLocal } = createRequire(import.meta.url)('../desktop/lan.cjs');
const KEY = 'a'.repeat(24);
let nextPort = 38400;

function pair(t) {
  const udpPort = nextPort++; const tcpPort = nextPort += 10;
  const make = () => { const l = new Lan({ udpPort, tcpPort, bind: '127.0.0.1' }); t.after(() => l.stop()); return l; };
  return { make, tcpPort };
}
async function until(fn, what, ms = 5000) {
  const end = Date.now() + ms;
  for (;;) { const v = fn(); if (v) return v; if (Date.now() > end) throw new Error(`beklenen olmadı: ${what}`); await new Promise((r) => setTimeout(r, 15)); }
}

test('masa bulunur, oturulur, mesajlar iki yöne gider', async (t) => {
  const { make } = pair(t);
  const host = make(); const guest = make();
  await host.host({ id: 'masa', info: { name: 'Ayşe' }, key: null });
  guest.scan();
  const [table] = await until(() => { const x = guest.snapshot().tables; return x.length && x; }, 'masa');
  assert.deepEqual([table.id, table.info.name, table.full], ['masa', 'Ayşe', false]);
  guest.join({ ...table, key: KEY });
  await until(() => host.snapshot().linked && guest.snapshot().linked, 'bağlantı');
  assert.ok(guest.send('{"t":"hi","ad":"Çağrı"}') && host.send('{"t":"start"}'));
  await until(() => host.snapshot().messages.length && guest.snapshot().messages.length, 'mesaj');
  assert.equal(JSON.parse(host.snapshot().messages[0].text).ad, 'Çağrı');
  assert.equal(guest.send('iki\nsatır'), false);
  assert.equal(host.snapshot(host.seq).messages.length, 0);
});

test('masa ilk oturana ayrılır: yabancı giremez, aynı konuk geri dönebilir', async (t) => {
  const { make, tcpPort } = pair(t);
  const host = make(); const guest = make(); const stranger = make();
  await host.host({ id: 'm', info: {}, key: null });
  guest.join({ ip: '127.0.0.1', port: tcpPort, key: KEY });
  await until(() => guest.snapshot().linked, 'bağlantı');
  stranger.join({ ip: '127.0.0.1', port: tcpPort, key: 'b'.repeat(24) });
  await until(() => stranger.snapshot().error === 'busy', 'dolu');
  guest.link.destroy();
  await until(() => !host.snapshot().linked && guest.snapshot().mode === 'idle', 'kopma');
  guest.join({ ip: '127.0.0.1', port: tcpPort, key: KEY });
  await until(() => host.snapshot().linked && guest.snapshot().linked, 'dönüş');
});

test('kapanan ve olmayan masa: hata bildirilir', async (t) => {
  const { make, tcpPort } = pair(t);
  const host = make(); const guest = make();
  guest.join({ ip: '127.0.0.1', port: tcpPort, key: KEY });
  await until(() => guest.snapshot().error === 'unreachable', 'ulaşılamadı');
  guest.join({ ip: '8.8.8.8', port: 80, key: KEY });
  assert.equal(guest.snapshot().error, 'unreachable');
  await host.host({ id: 'm', info: {}, key: null });
  guest.join({ ip: '127.0.0.1', port: tcpPort, key: KEY });
  await until(() => host.snapshot().linked, 'bağlantı');
  host.send('{"t":"bye"}');
  host.stop();
  await until(() => guest.snapshot().mode === 'idle', 'kapanış');
  assert.equal(JSON.parse(guest.snapshot().messages.at(-1).text).t, 'bye'); // son mesaj kaybolmaz
});

test('bozuk ve dev veri bağlantıyı keser, masa ayakta kalır', async (t) => {
  const { make, tcpPort } = pair(t);
  const host = make();
  await host.host({ id: 'm', info: {}, key: null });
  for (const data of ['GET / HTTP/1.1\r\n\r\n', 'null\n', 'x'.repeat(80_000), `{"a":"xr-chess","key":"kisa"}\n`]) {
    await new Promise((resolve) => { const s = net.connect(tcpPort, '127.0.0.1', () => s.write(data)); s.on('error', () => {}); s.on('close', resolve); s.resume(); });
  }
  assert.deepEqual([host.snapshot().mode, host.snapshot().linked, host.key], ['host', false, null]);
  assert.deepEqual(['192.168.1.5', '10.0.0.1', '172.20.1.1', '172.32.0.1', '8.8.8.8', '1.2.3', '::1'].map(isLocal), [true, true, true, false, false, false, false]);
});

test('eşitleme: kim öndeyse o geçerli, geri alma her şeyden önce', () => {
  const g = (rev, ...moves) => ({ rev, moves });
  assert.equal(compareLines(g(0, 'e2e4'), g(0, 'e2e4')), 'same');
  assert.equal(compareLines(g(0, 'e2e4'), g(0, 'e2e4', 'e7e5')), 'take');
  assert.equal(compareLines(g(0, 'e2e4', 'e7e5'), g(0, 'e2e4')), 'give');
  assert.equal(compareLines(g(0, 'e2e4', 'e7e5'), g(1, 'e2e4')), 'take');
  assert.equal(compareLines(g(0, 'e2e4'), g(0, 'd2d4')), 'broken');
});

test('karşıdan gelen oyun bilgisi süzülür', () => {
  const table = { color: 'w', takebacks: true, tc: { base: 180000, inc: 2000, label: '3 | 2' } };
  const host = newGame({ table, name: 'Ayşe', opponent: 'Can', seat: { key: KEY } });
  host.moves.push('e2e4');
  const m = JSON.parse(JSON.stringify(startMessage(host)));
  const guest = guestGame(m, { name: 'Can', seat: { ip: '192.168.1.2', port: 37321, key: KEY } });
  assert.deepEqual([guest.id, guest.userColor, guest.oppName, guest.tc.base, guest.moves, guest.options.takebacks], [host.id, 'b', 'Ayşe', 180000, ['e2e4'], true]);
  assert.ok(!JSON.stringify(m).includes(KEY)); // masa anahtarı oyun bilgisinde gezmez
  assert.equal(guestGame({ ...m, moves: ['e2e5'] }, { name: 'x' }), null);
  assert.equal(guestGame({ ...m, color: 'z' }, { name: 'x' }), null);
  assert.equal(readLine({ ...m, id: 'baska' }, host.id), null);
  assert.equal(legalLine(['e2e4', 'e7e5', 'g1f3']).length, 3);
  assert.equal(legalLine(['e2e4', '<img>']), null);
  assert.deepEqual([cleanName('  a\u0000b'.padEnd(80, 'c')).length, cleanName(5), cleanResult({ reason: 'hack', winner: 'w' })], [24, '?', null]);
  assert.deepEqual([parseAddress(' 192.168.1.20 '), parseAddress('10.0.0.2:37322'), parseAddress('evil.com'), parseAddress('300.1.1.1')],
    [{ ip: '192.168.1.20', port: 37321 }, { ip: '10.0.0.2', port: 37322 }, null, null]);
});
