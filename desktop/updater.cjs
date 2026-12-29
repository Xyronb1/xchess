// Otomatik güncelleme (Windows): GitHub'daki yeni sürümü bulur, sorulunca indirir, doğrular ve exe'nin yerine koyar.
//
// Yayın bilgisi (update.json) RSA-SHA256 ile imzalıdır; imzası veya özeti tutmayan hiçbir dosya çalıştırılmaz.
// Yayınlanan ilk üç güncelleme ertelenebilir, dördüncüsü çıktığı an zorunludur: kurulmadan oyun açılmaz.
// GitHub'a ulaşılamıyorsa oyun normal açılır (indirme de olamayacağı için kilitlemenin anlamı yok).
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const BASE_URL = 'https://github.com/Xyronb1/xchess/releases/';
// Gizli anahtar repoda değil (tools/release.mjs). Burada yalnızca doğrulamaya yarayan açık anahtar durur.
const PUBLIC_KEY =
  'MIIBojANBgkqhkiG9w0BAQEFAAOCAY8AMIIBigKCAYEAwW7DPW7/74YqNgmV9p+r0va9kBzZvDgn7HLo6rso+/wurVoKf7g0sw4VSB1NyXFe0O'
  + 'YuwbA2VUIgwXcr+ZlIcMD+Th7rE8O1G2IQ8KJqRTBxwQ77K6KpFN7/OzyaTVZQakoN5z0pbeq74Z6IeFLBUtUc4BuNntHZWper0M1tgHdHkIO6'
  + 'DuduaasAjzmOcJApNouhPxiscG6C7vllUm/FWja8APzenCSX4NFSa8Q5cmy1TnXEeNuWf0TB5E+9GOnLbtJ5JyqljMpeusXy6Ms1pCsiV4H08Z'
  + 'P0yD7mEdCZozYDsjQKWiLniDtrC2bbToXDPC4L5eBWyOOg5o/AvYUsoCjUx7qXGNKhrT3RCJ9UApliVR2A/fKlzxOw8mwlhPVsQlPsms+Aa8zI'
  + 'SHl1AwWIoZT1G/sUupinp352EUjCHswtQxlfUDzRtR0EG+Y8uJ2LLzGJrbaX3dTZXKo6NkZCM+AFofBsli6dluh1NKP0f8GI4/EAF5NzBiI4ax'
  + 'SgJRs5AgMBAAE=';
const MAX_LATER = 3;
const CHECK_MS = 8000;
const STALL_MS = 30000; // bu kadar süre veri gelmezse bağlantı kopmuş sayılır
const TRIES = 4;
const MAX_SIZE = 600 * 1024 * 1024;

class UpdateError extends Error {}

function parseVersion(text) {
  if (typeof text !== 'string' || !/^\d+\.\d+\.\d+$/.test(text)) throw new UpdateError('sürüm numarası geçersiz');
  return text.split('.').map(Number);
}

function compare(a, b) {
  const [x, y] = [parseVersion(a), parseVersion(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

/** İmzayı doğrular ve platformun yayın bilgisini döndürür. */
function readManifest(raw, signature, platform, publicKey = PUBLIC_KEY) {
  const key = crypto.createPublicKey({ key: Buffer.from(publicKey, 'base64'), format: 'der', type: 'spki' });
  if (!crypto.verify('sha256', raw, key, Buffer.from(String(signature).trim(), 'base64'))) throw new UpdateError('güncelleme bilgisinin imzası tutmuyor');
  const root = JSON.parse(raw.toString('utf8'));
  const p = root.platforms?.[platform];
  if (root.format !== 1 || !p) throw new UpdateError('güncelleme bilgisi bu sürümün tanımadığı biçimde');
  const info = { tag: root.tag, version: p.version, file: p.file, size: p.size, sha256: String(p.sha256).toLowerCase(), notes: p.notes || {}, history: p.history };
  parseVersion(info.version);
  if (!/^v\d+\.\d+\.\d+$/.test(info.tag) || !/^[A-Za-z0-9._-]+$/.test(info.file) || !/^[0-9a-f]{64}$/.test(info.sha256)
    || !Number.isSafeInteger(info.size) || info.size <= 0 || info.size > MAX_SIZE || !Array.isArray(info.history)) throw new UpdateError('güncelleme bilgisi geçersiz');
  return info;
}

/** Yüklü sürüm kaç güncelleme geride (yeni sürüm yoksa 0). */
function behind(info, current) {
  if (compare(info.version, current) <= 0) return 0;
  const missed = new Set(info.history.filter((v) => compare(v, current) > 0 && compare(v, info.version) <= 0));
  return Math.max(1, missed.size);
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file, { highWaterMark: 1 << 20 }).on('data', (d) => hash.update(d)).on('error', reject).on('end', () => resolve(hash.digest('hex')));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class Updater {
  /**
   * @param {object} o  version: yüklü sürüm, dir: veri klasörü, exe: değiştirilecek dosya,
   *  relaunch(exe) => void: yeni sürümü başlatıp bu süreci kapatır, log(msg), base/publicKey: deneme için
   */
  constructor({ version, dir, exe, relaunch, log = () => {}, base = BASE_URL, publicKey = PUBLIC_KEY }) {
    Object.assign(this, { version, exe, relaunch, log, base, publicKey });
    this.folder = path.join(dir, 'update');
    this.lockFile = path.join(dir, 'update-required.txt');
    this.step = 'checking'; // checking | none | available | downloading | installing | failed
    this.info = null;
    this.progress = 0;
    this.error = null;
    // Son kontrolde bu sürüm için güncelleme zorunluydu: cevap gelene kadar oyun bekletilir
    this.pending = this.readLock() === version;
    this.checking = null;
  }

  readLock() { try { return fs.readFileSync(this.lockFile, 'utf8').trim(); } catch { return null; } }

  writeLock(on) {
    try {
      if (on) { fs.mkdirSync(path.dirname(this.lockFile), { recursive: true }); fs.writeFileSync(this.lockFile, this.version); } else fs.rmSync(this.lockFile, { force: true });
    } catch (err) { this.log(`Güncelleme notu yazılamadı: ${err.message}`); }
  }

  snapshot() {
    const { info } = this;
    const late = info ? behind(info, this.version) : 0;
    return {
      supported: true, current: this.version, step: this.step, pending: this.pending && this.step === 'checking', progress: this.progress, error: this.error,
      found: late > 0 ? { version: info.version, notes: info.notes, size: info.size, left: Math.max(0, MAX_LATER - late), locked: late > MAX_LATER } : null,
      whatsNew: info && info.version === this.version ? info.notes : null,
    };
  }

  /** GitHub'a bakar; ulaşılamazsa sessizce "güncelleme yok" sayılır. */
  check() {
    if (['downloading', 'installing'].includes(this.step)) return Promise.resolve();
    this.checking ??= this.lookUp().finally(() => { this.checking = null; });
    return this.checking;
  }

  async lookUp() {
    this.step = 'checking';
    this.error = null;
    try {
      const signal = AbortSignal.timeout(CHECK_MS);
      const [raw, sig] = await Promise.all(['update.json', 'update.json.sig'].map((f) => this.small(`latest/download/${f}`, signal)));
      this.info = readManifest(raw, sig.toString('ascii'), 'windows', this.publicKey);
      const late = behind(this.info, this.version);
      this.step = late ? 'available' : 'none';
      this.writeLock(late > MAX_LATER);
      if (late) this.log(`Yeni sürüm var: ${this.info.version} (${late} güncelleme geride)`);
      else fs.rmSync(this.folder, { recursive: true, force: true });
    } catch (err) {
      this.log(`Güncelleme kontrolü yapılamadı: ${err.message}`);
      this.step = 'none';
      this.error = 'offline';
    }
    this.pending = false;
  }

  async small(rel, signal) {
    const res = await fetch(this.base + rel, { signal, headers: { 'User-Agent': 'XR-Chess' } });
    if (!res.ok) throw new UpdateError(`HTTP ${res.status}`);
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > 1 << 20) throw new UpdateError('güncelleme bilgisi beklenenden büyük');
    return body;
  }

  /** İndirir, doğrular, kurar. Hata olursa eski sürüm yerinde kalır. */
  async install() {
    if (!['available', 'failed'].includes(this.step) || !this.info) return;
    this.step = 'downloading'; this.progress = 0; this.error = null;
    try {
      const file = await this.download(this.info);
      this.step = 'installing';
      await this.swap(file, this.info);
      this.log(`${this.info.version} kuruldu, yeniden başlıyor`);
      this.writeLock(false);
      this.relaunch(this.exe);
    } catch (err) {
      this.log(`Güncellenemedi: ${err.stack || err.message}`);
      this.step = 'failed';
      this.error = err instanceof UpdateError ? err.code || 'broken' : ['EACCES', 'EPERM', 'EROFS', 'EBUSY'].includes(err.code) ? 'readonly' : err.code === 'ENOSPC' ? 'space' : 'network';
    }
  }

  async download(info) {
    const file = path.join(this.folder, `XR-Chess-${info.version}.exe`);
    const part = `${file}.part`;
    fs.mkdirSync(this.folder, { recursive: true });
    if (fs.existsSync(file) && fs.statSync(file).size === info.size && await sha256File(file) === info.sha256) return file;
    // Başka sürümden kalan yarım dosyalar yer kaplamasın
    for (const f of fs.readdirSync(this.folder)) if (path.join(this.folder, f) !== part) fs.rmSync(path.join(this.folder, f), { force: true });
    for (let attempt = 1; ; attempt++) {
      try { await this.fetchPart(info, part); break; } catch (err) {
        if (attempt >= TRIES || err instanceof UpdateError || err.code === 'ENOSPC') throw err;
        this.log(`İndirme yarıda kaldı (${err.message}), kaldığı yerden sürüyor`);
        await sleep(1200 * attempt);
      }
    }
    if (await sha256File(part) !== info.sha256) {
      fs.rmSync(part, { force: true });
      throw new UpdateError('inen dosya yayınlananla aynı değil');
    }
    fs.renameSync(part, file);
    return file;
  }

  /** Dosyayı indirir; önceki denemeden kalan kısım varsa devamını ister. */
  async fetchPart(info, part) {
    let have = fs.existsSync(part) ? fs.statSync(part).size : 0;
    if (have > info.size) { fs.rmSync(part); have = 0; }
    if (have === info.size) return;
    const abort = new AbortController();
    let stall = setTimeout(() => abort.abort(), STALL_MS);
    let fd = null;
    try {
      const res = await fetch(`${this.base}download/${info.tag}/${info.file}`, { signal: abort.signal, headers: { 'User-Agent': 'XR-Chess', ...(have ? { Range: `bytes=${have}-` } : {}) } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (res.status !== 206) have = 0;
      fd = fs.openSync(part, have ? 'a' : 'w');
      for await (const chunk of res.body) {
        clearTimeout(stall);
        stall = setTimeout(() => abort.abort(), STALL_MS);
        have += chunk.length;
        if (have > info.size) throw new UpdateError('gelen dosya beklenenden büyük');
        fs.writeSync(fd, chunk);
        this.progress = have / info.size;
      }
      if (have !== info.size) throw new Error('dosya eksik geldi');
    } finally {
      clearTimeout(stall);
      if (fd !== null) fs.closeSync(fd);
    }
  }

  /** Windows çalışan exe'yi sildirmez ama taşıtır: eskisi kenara alınır, yenisi yerine konur; olmazsa geri alınır. */
  async swap(file, info) {
    const fresh = `${this.exe}.yeni`;
    let aside = path.join(this.folder, `eski-${Date.now()}.exe`);
    fs.copyFileSync(file, fresh);
    try {
      if (await sha256File(fresh) !== info.sha256) throw new UpdateError('kopya bozuk çıktı');
      try { fs.renameSync(this.exe, aside); } catch (err) {
        if (err.code !== 'EXDEV') throw err;
        aside = `${this.exe}.eski`; // veri klasörü başka diskte
        fs.renameSync(this.exe, aside);
      }
      try { fs.renameSync(fresh, this.exe); } catch (err) { fs.renameSync(aside, this.exe); throw err; }
    } catch (err) {
      fs.rmSync(fresh, { force: true });
      throw err;
    }
  }

  /** Yeni sürümün ilk açılışı: eski sürüm kapanınca ondan kalanları siler. */
  async cleanUp() {
    for (let i = 0; i < 20; i++) {
      try {
        fs.rmSync(this.folder, { recursive: true, force: true });
        fs.rmSync(`${this.exe}.eski`, { force: true });
        return;
      } catch { await sleep(500); }
    }
    this.log('Eski sürümün dosyası silinemedi, sonraki açılışta silinecek');
  }
}

module.exports = { Updater, readManifest, behind, compare };
