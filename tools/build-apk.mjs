// XR-Chess.apk derleyici (Gradle'sız): javac -> d8 -> aapt2 -> aapt add -> zipalign -> apksigner.
// public/ klasörünün tamamı APK'nın assets/public klasörüne konur; Android kabuğu android/ altında.
// Kullanım: node tools/build-apk.mjs [--out dist/XR-Chess.apk] [--tools C:\Users\<ad>\Android-Build] [--public]
// --public: dağıtım derlemesi; sadece yerelde duran dosyalar (LOCAL_ONLY, ör. özel tahta dokusu) APK'ya girmez
// Araç klasörü: --tools > XCHESS_ANDROID_HOME > %USERPROFILE%\Android-Build (jdk\, sdk\, keys\)
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { renderLogoPngs } from './render-icon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIN_SDK = 24; // Android 7.0
const LOCAL_ONLY = new Set(['img/wood-custom.jpg']);
const MIPMAPS = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

function fail(msg, code = 1) {
  console.error(`HATA: ${msg}`);
  process.exit(code);
}

function parseCli() {
  try {
    const { values } = parseArgs({
      options: {
        out: { type: 'string', default: path.join('dist', 'XR-Chess.apk') },
        tools: { type: 'string' },
        public: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h' },
      },
    });
    return values;
  } catch (err) {
    fail(`${err.message}\nYardım: node tools/build-apk.mjs --help`, 2);
  }
}

/** Komutu çalıştırır; hata olursa çıktısıyla birlikte durur. */
function run(cmd, args, opts = {}) {
  const isBat = /\.bat$/i.test(cmd);
  const r = isBat
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', `"${[cmd, ...args].map((a) => `"${a}"`).join(' ')}"`], { encoding: 'utf8', windowsHide: true, windowsVerbatimArguments: true, ...opts })
    : spawnSync(cmd, args, { encoding: 'utf8', windowsHide: true, ...opts });
  if (r.error) fail(`${path.basename(cmd)} çalıştırılamadı: ${r.error.message}`);
  if (r.status !== 0) fail(`${path.basename(cmd)} hata kodu ${r.status}\n${(r.stdout || '').slice(-3000)}\n${(r.stderr || '').slice(-3000)}`);
  return r.stdout || '';
}

/** Klasördeki en yüksek sürümlü alt klasör (36.1.0 > 36.0.0, android-36 > android-35). */
function latestDir(dir, filter = () => true) {
  if (!fs.existsSync(dir)) return null;
  const nums = (s) => (s.match(/\d+/g) || []).map(Number);
  const list = fs.readdirSync(dir).filter((n) => fs.statSync(path.join(dir, n)).isDirectory() && filter(n))
    .sort((a, b) => {
      const x = nums(a); const y = nums(b);
      for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
      return 0;
    });
  return list.length ? path.join(dir, list[list.length - 1]) : null;
}

function listFiles(dir, base = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listFiles(full, base));
    else if (ent.isFile()) out.push(path.relative(base, full));
  }
  return out;
}

/** ZIP merkez dizininden giriş adlarını ve sıkıştırma yöntemini okur (0 = sıkıştırmasız). */
function zipEntries(file) {
  const buf = fs.readFileSync(file);
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP sonu bulunamadı');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bozuk merkez dizini');
    const method = buf.readUInt16LE(p + 10);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    out.set(buf.toString('utf8', p + 46, p + 46 + nameLen), method);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

/** APK'nın Android'de açılabilir olduğunu yapısal olarak doğrular. */
function verifyApkLayout(apk, expectedAssets) {
  const entries = zipEntries(apk);
  const problems = [];
  for (const name of entries.keys()) if (name.includes('\\')) problems.push(`ters eğik çizgili yol: ${name}`);
  for (const must of ['AndroidManifest.xml', 'classes.dex', 'resources.arsc', 'assets/public/index.html', 'assets/public/js/app.js']) {
    if (!entries.has(must)) problems.push(`eksik: ${must}`);
  }
  for (const a of expectedAssets) if (!entries.has(a)) problems.push(`eksik varlık: ${a}`);
  if (entries.get('resources.arsc') !== 0) problems.push('resources.arsc sıkıştırılmış (Android 11+ kurulumu reddeder)');
  for (const [name, method] of entries) if (name.endsWith('.wasm') && method !== 0) problems.push(`wasm sıkıştırılmış: ${name}`);
  if (problems.length) fail(`APK yapısı hatalı:\n  ${problems.slice(0, 20).join('\n  ')}`);
  return entries.size;
}

/** İmza anahtarı: yoksa bir kez üretilir. Aynı anahtar güncellemeler için şart. */
function ensureKeystore(keysDir, keytool) {
  fs.mkdirSync(keysDir, { recursive: true });
  const jks = path.join(keysDir, 'xchess-release.jks');
  const pass = path.join(keysDir, 'xchess-keystore-password.txt');
  if (fs.existsSync(jks) && fs.existsSync(pass)) return { jks, pass };
  if (fs.existsSync(jks) !== fs.existsSync(pass)) fail(`Anahtar dosyası eksik: ${keysDir} içinde .jks ve şifre dosyası birlikte olmalı`);
  fs.writeFileSync(pass, crypto.randomBytes(24).toString('base64url'));
  run(keytool, ['-genkeypair', '-keystore', jks, '-storetype', 'PKCS12', '-alias', 'xchess', '-keyalg', 'RSA', '-keysize', '2048',
    '-validity', '10000', '-dname', 'CN=Xchess, O=Xchess', '-storepass:file', pass, '-keypass:file', pass]);
  console.log(`  yeni imza anahtarı üretildi: ${jks}`);
  return { jks, pass };
}

function main() {
  const args = parseCli();
  if (args.help) {
    console.log('Kullanım: node tools/build-apk.mjs [--out dist/XR-Chess.apk] [--tools <Android-Build klasörü>] [--public]');
    return;
  }
  const toolsDir = path.resolve(args.tools || process.env.XCHESS_ANDROID_HOME || path.join(os.homedir(), 'Android-Build'));
  const jdk = path.join(toolsDir, 'jdk');
  const sdk = path.join(toolsDir, 'sdk');
  const javac = path.join(jdk, 'bin', 'javac.exe');
  const keytool = path.join(jdk, 'bin', 'keytool.exe');
  if (!fs.existsSync(javac)) fail(`JDK bulunamadı: ${jdk}`);
  const bt = latestDir(path.join(sdk, 'build-tools'), (n) => !/rc/i.test(n));
  const platform = latestDir(path.join(sdk, 'platforms'), (n) => /^android-\d+$/.test(n));
  if (!bt || !platform) fail(`Android SDK eksik (build-tools / platforms): ${sdk}`);
  const androidJar = path.join(platform, 'android.jar');
  const targetSdk = Number(path.basename(platform).replace('android-', ''));
  const tool = (n) => path.join(bt, n);
  const env = { ...process.env, JAVA_HOME: jdk, PATH: `${path.join(jdk, 'bin')};${process.env.PATH}` };

  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const versionName = pkg.version || '1.0.0';
  const [ma, mi, pa] = versionName.split('.').map((n) => Number(n) || 0);
  const versionCode = ma * 10000 + mi * 100 + pa;

  const work = path.join(ROOT, 'build', 'apk');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const outApk = path.resolve(ROOT, args.out);
  fs.mkdirSync(path.dirname(outApk), { recursive: true });
  console.log(`Araçlar: ${path.basename(bt)} build-tools, ${path.basename(platform)} (target ${targetSdk}), min ${MIN_SDK}`);

  // 1) Kaynaklar + ikon
  console.log('1/7 kaynaklar ve ikon hazırlanıyor');
  const res = path.join(work, 'res');
  fs.cpSync(path.join(ROOT, 'android', 'res'), res, { recursive: true });
  const pngs = renderLogoPngs(path.join(ROOT, 'public', 'img', 'logo.svg'), Object.values(MIPMAPS));
  if (!pngs) fail('İkon için Chrome/Edge gerekli.');
  for (const [dpi, size] of Object.entries(MIPMAPS)) {
    const dir = path.join(res, `mipmap-${dpi}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), pngs.find((p) => p.size === size).data);
  }
  const compiled = path.join(work, 'compiled.zip');
  run(tool('aapt2.exe'), ['compile', '--dir', res, '-o', compiled]);

  // 2) Oyun dosyaları -> assets/public
  console.log('2/7 oyun dosyaları kopyalanıyor');
  const assets = path.join(work, 'assets');
  const publicRoot = path.join(ROOT, 'public');
  fs.cpSync(publicRoot, path.join(assets, 'public'), {
    recursive: true,
    filter: (src) => !(args.public && LOCAL_ONLY.has(path.relative(publicRoot, src).split(path.sep).join('/'))),
  });
  const fileCount = listFiles(path.join(assets, 'public')).length;

  // 3) Paket iskeleti (wasm sıkıştırılmadan, akış halinde okunabilsin)
  console.log(`3/7 aapt2 link (${fileCount} oyun dosyası)`);
  const baseApk = path.join(work, 'base.apk');
  run(tool('aapt2.exe'), ['link', '-o', baseApk, '-I', androidJar, '--manifest', path.join(ROOT, 'android', 'AndroidManifest.xml'),
    '--min-sdk-version', String(MIN_SDK), '--target-sdk-version', String(targetSdk),
    '--version-code', String(versionCode), '--version-name', versionName,
    '--auto-add-overlay', compiled]);
  // Not: aapt2 -A Windows'ta yolları ters eğik çizgiyle yazar (assets/public\js\app.js) ve Android
  // dosyaları bulamaz. Bu yüzden oyun dosyaları aapt add ile düz eğik çizgili adlarla eklenir.
  const assetEntries = listFiles(assets).map((f) => `assets/${f.split(path.sep).join('/')}`);
  // wasm dosyaları sıkıştırmasız (-0 "") eklenir: motor doğrudan akıştan okunur, açılış hızlı olur
  const wasmEntries = assetEntries.filter((a) => a.endsWith('.wasm'));
  const otherEntries = assetEntries.filter((a) => !a.endsWith('.wasm'));
  for (let i = 0; i < otherEntries.length; i += 40) {
    run(tool('aapt.exe'), ['add', baseApk, ...otherEntries.slice(i, i + 40)], { cwd: work });
  }
  if (wasmEntries.length) run(tool('aapt.exe'), ['add', '-0', '', baseApk, ...wasmEntries], { cwd: work });

  // 4) Java -> class -> dex
  console.log('4/7 javac + d8');
  const classes = path.join(work, 'classes');
  const dexDir = path.join(work, 'dex');
  fs.mkdirSync(classes, { recursive: true });
  fs.mkdirSync(dexDir, { recursive: true });
  const srcRoot = path.join(ROOT, 'android', 'src');
  const javaFiles = listFiles(srcRoot).filter((f) => f.endsWith('.java')).map((f) => path.join(srcRoot, f));
  run(javac, ['-encoding', 'UTF-8', '-source', '8', '-target', '8', '-bootclasspath', androidJar, '-Xlint:-options', '-d', classes, ...javaFiles], { env });
  const classFiles = listFiles(classes).filter((f) => f.endsWith('.class')).map((f) => path.join(classes, f));
  run(tool('d8.bat'), ['--release', '--min-api', String(MIN_SDK), '--lib', androidJar, '--output', dexDir, ...classFiles], { env });
  if (!fs.existsSync(path.join(dexDir, 'classes.dex'))) fail('classes.dex üretilmedi');

  // 5) dex'i pakete ekle
  console.log('5/7 classes.dex ekleniyor');
  run(tool('aapt.exe'), ['add', baseApk, 'classes.dex'], { cwd: dexDir });

  // 6) Hizalama
  console.log('6/7 zipalign');
  const aligned = path.join(work, 'aligned.apk');
  run(tool('zipalign.exe'), ['-f', '-p', '4', baseApk, aligned]);

  // 7) İmza
  console.log('7/7 imzalanıyor');
  const { jks, pass } = ensureKeystore(path.join(toolsDir, 'keys'), keytool);
  if (fs.existsSync(outApk)) fs.rmSync(outApk);
  run(tool('apksigner.bat'), ['sign', '--ks', jks, '--ks-key-alias', 'xchess', '--ks-pass', `file:${pass}`, // PKCS12: anahtar şifresi depo şifresiyle aynı

    '--out', outApk, aligned], { env });
  const verify = run(tool('apksigner.bat'), ['verify', '--verbose', outApk], { env });
  if (!/Verifies/.test(verify)) fail(`İmza doğrulanamadı:\n${verify}`);
  const total = verifyApkLayout(outApk, assetEntries);
  console.log(`Yapı kontrolü: ${total} giriş, ${assetEntries.length} oyun dosyası, yollar ve sıkıştırma doğru`);
  const mb = fs.statSync(outApk).size / 1048576;
  console.log(`Tamam: ${outApk} (${mb.toFixed(1)} MB, sürüm ${versionName} / ${versionCode})`);
  console.log(verify.split(/\r?\n/).filter((l) => /Verifies|v2 scheme|v3 scheme/.test(l)).join('\n'));
}

main();
