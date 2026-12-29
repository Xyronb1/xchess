// Otomatik güncelleme (Windows): imza, erteleme hakkı, yarıda kalan indirme, dosya değişimi.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const { Updater, readManifest, behind } = createRequire(import.meta.url)('../desktop/updater.cjs');
const { privateKey, publicKey: pub } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicKey = pub.export({ type: 'spki', format: 'der' }).toString('base64');
const NEW = crypto.randomBytes(300_000);

function manifest(version, history, extra = {}) {
  const raw = Buffer.from(JSON.stringify({ format: 1, tag: `v${version}`, platforms: { windows: { version, file: 'Xchess.exe', size: NEW.length, sha256: crypto.createHash('sha256').update(NEW).digest('hex'), notes: { tr: ['x'] }, history, ...extra } } }));
  return { raw, sig: crypto.sign('sha256', raw, privateKey).toString('base64') };
}

/** Sahte GitHub. drop: ilk indirmede bu kadar bayttan sonra bağlantıyı koparır. */
async function setup(t, m, { drop = 0, body = NEW, version = '1.1.0' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xchess-upd-'));
  const exe = path.join(dir, 'Xchess.exe');
  fs.writeFileSync(exe, 'eski');
  const ranges = [];
  const server = http.createServer((req, res) => {
    if (req.url.endsWith('update.json')) return res.end(m.raw);
    if (req.url.endsWith('.sig')) return res.end(m.sig);
    ranges.push(req.headers.range || null);
    const from = Number(/bytes=(\d+)-/.exec(req.headers.range || '')?.[1] || 0);
    res.writeHead(from ? 206 : 200, { 'Content-Length': body.length - from });
    if (drop && ranges.length === 1) { res.write(body.subarray(0, drop)); setTimeout(() => res.destroy(), 60); return undefined; }
    return res.end(body.subarray(from));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  let relaunched = 0;
  const make = () => new Updater({ version, dir: path.join(dir, 'veri'), exe, relaunch: () => { relaunched++; }, base: `http://127.0.0.1:${server.address().port}/`, publicKey });
  return { make, exe, ranges, dir, relaunched: () => relaunched };
}

test('güncelleme: sahte imza ve değiştirilmiş bilgi reddedilir', () => {
  const m = manifest('1.2.0', ['1.2.0']);
  assert.equal(readManifest(m.raw, m.sig, 'windows', publicKey).version, '1.2.0');
  assert.throws(() => readManifest(Buffer.from(m.raw.toString().replace('v1.2.0', 'v9.9.9')), m.sig, 'windows', publicKey), /imza/);
  const evil = manifest('1.2.0', ['1.2.0'], { file: '..\\kotu.exe' });
  assert.throws(() => readManifest(evil.raw, evil.sig, 'windows', publicKey), /geçersiz/);
});

test('güncelleme: ilk üçü ertelenebilir, dördüncüsü zorunlu', async (t) => {
  const history = ['1.1.0', '1.1.1', '1.1.2', '1.2.0', '1.3.0'];
  const at = (n) => ({ version: history[n], history: history.slice(0, n + 1) });
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => behind(at(n), '1.1.0')), [0, 1, 2, 3, 4]);
  const third = (await setup(t, manifest('1.2.0', history.slice(0, 4)))).make();
  await third.check();
  assert.deepEqual([third.snapshot().found.left, third.snapshot().found.locked], [0, false]);
  const s = await setup(t, manifest('1.3.0', history));
  const fourth = s.make();
  await fourth.check();
  assert.equal(fourth.snapshot().found.locked, true);
  // Sonraki açılışta cevap gelene kadar oyun bekletilir
  assert.equal(s.make().snapshot().pending, true);
});

test('güncelleme: GitHub yoksa oyun açılır', async (t) => {
  const { dir, exe } = await setup(t, manifest('1.2.0', ['1.2.0']));
  const u = new Updater({ version: '1.1.0', dir, exe, relaunch() {}, base: 'http://127.0.0.1:9/', publicKey });
  await u.check();
  const s = u.snapshot();
  assert.deepEqual([s.step, s.found, s.pending, s.error], ['none', null, false, 'offline']);
});

test('güncelleme: kopan indirme kaldığı yerden sürer, exe değişir', async (t) => {
  const s = await setup(t, manifest('1.2.0', ['1.1.0', '1.2.0']), { drop: 100_000 });
  const u = s.make();
  await u.check();
  await u.install();
  assert.equal(u.snapshot().error, null);
  assert.ok(fs.readFileSync(s.exe).equals(NEW));
  assert.equal(s.relaunched(), 1);
  assert.match(s.ranges[1], /^bytes=\d+-$/);
  await u.cleanUp();
  assert.deepEqual(fs.readdirSync(s.dir).filter((f) => /eski|yeni|update$/.test(f)), []);
});

test('güncelleme: bozuk dosya kurulmaz, eski exe yerinde kalır', async (t) => {
  const s = await setup(t, manifest('1.2.0', ['1.2.0']), { body: crypto.randomBytes(NEW.length) });
  const u = s.make();
  await u.check();
  await u.install();
  assert.deepEqual([u.snapshot().step, u.snapshot().error, s.relaunched()], ['failed', 'broken', 0]);
  assert.equal(fs.readFileSync(s.exe, 'utf8'), 'eski');
});
