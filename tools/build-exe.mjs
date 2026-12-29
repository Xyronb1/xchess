// XR-Chess.exe derleyici: public/ klasörünün tamamını Node SEA (tek dosya uygulama) içine gömer.
// Kullanım: node tools/build-exe.mjs [--out dist/XR-Chess.exe] [--skip-icon] [--public]
// --public: dağıtım derlemesi; sadece yerelde duran dosyalar (LOCAL_ONLY, ör. özel tahta dokusu) dahil edilmez
// Adımlar: varlık listesi -> SEA blob -> node.exe kopyası -> imza kaldır + ikon/sürüm
//          -> postject ile blob enjekte -> konsol penceresini gizle (GUI alt sistemi)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { renderLogoPngs } from './render-icon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build');
const SEA_FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';
const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256];
const LOCAL_ONLY = new Set(['img/wood-custom.jpg']);

function fail(msg, code = 1) {
  console.error(`HATA: ${msg}`);
  process.exit(code);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', windowsHide: true, ...opts });
  if (r.error) fail(`${path.basename(cmd)} çalıştırılamadı: ${r.error.message}`);
  if (r.status !== 0) fail(`${path.basename(cmd)} hata kodu ${r.status} ile bitti`);
}

function parseCli() {
  try {
    const { values } = parseArgs({
      options: {
        out: { type: 'string', default: path.join('dist', 'XR-Chess.exe') },
        'skip-icon': { type: 'boolean', default: false },
        public: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h' },
      },
    });
    return values;
  } catch (err) {
    fail(`${err.message}\nYardım: node tools/build-exe.mjs --help`, 2);
  }
}

/** public/ altındaki tüm dosyalar (posix göreli yol). */
function listFiles(dir, base = dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...listFiles(full, base));
    else if (ent.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

/** logo.svg'yi başsız Chrome ile PNG'lere çevirip PNG içeren bir .ico dosyası üretir. */
function buildIcon(icoPath) {
  const pngs = renderLogoPngs(path.join(ROOT, 'public', 'img', 'logo.svg'), ICON_SIZES);
  if (!pngs) { console.warn('Uyarı: Chrome/Edge yok, ikon atlanıyor (Node ikonu kalır).'); return false; }
  // ICO: ICONDIR + girişler + PNG verileri
  const header = Buffer.alloc(6 + 16 * pngs.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = header.length;
  pngs.forEach((p, i) => {
    const e = 6 + i * 16;
    header.writeUInt8(p.size >= 256 ? 0 : p.size, e);
    header.writeUInt8(p.size >= 256 ? 0 : p.size, e + 1);
    header.writeUInt8(0, e + 2);
    header.writeUInt8(0, e + 3);
    header.writeUInt16LE(1, e + 4);
    header.writeUInt16LE(32, e + 6);
    header.writeUInt32LE(p.data.length, e + 8);
    header.writeUInt32LE(offset, e + 12);
    offset += p.data.length;
  });
  fs.writeFileSync(icoPath, Buffer.concat([header, ...pngs.map((p) => p.data)]));
  return true;
}

/** PE başlığındaki alt sistemi CONSOLE(3) -> GUI(2) yapar: konsol penceresi açılmaz. */
function setGuiSubsystem(exe) {
  const fd = fs.openSync(exe, 'r+');
  try {
    const buf = Buffer.alloc(4);
    fs.readSync(fd, buf, 0, 4, 0x3c);
    const pe = buf.readUInt32LE(0);
    fs.readSync(fd, buf, 0, 4, pe);
    if (buf.readUInt32LE(0) !== 0x00004550) throw new Error('PE imzası bulunamadı');
    const subsystemAt = pe + 24 + 68;
    const sub = Buffer.alloc(2);
    fs.readSync(fd, sub, 0, 2, subsystemAt);
    if (sub.readUInt16LE(0) !== 3 && sub.readUInt16LE(0) !== 2) throw new Error(`Beklenmeyen alt sistem: ${sub.readUInt16LE(0)}`);
    sub.writeUInt16LE(2, 0);
    fs.writeSync(fd, sub, 0, 2, subsystemAt);
  } finally {
    fs.closeSync(fd);
  }
}

/** SEA tek dosya ister: yardımcı dosyalar, giriş dosyasındaki require çağrılarının yerine gömülür. */
function bundleMain() {
  const read = (f) => fs.readFileSync(path.join(ROOT, 'desktop', f), 'utf8');
  let entry = read('xchess-app.cjs');
  for (const file of ['updater.cjs', 'lan.cjs']) {
    const call = `require('./${file}')`;
    if (entry.split(call).length !== 2) fail(`desktop/xchess-app.cjs içinde ${call} bir kez geçmeli`);
    entry = entry.replace(call, () => `(() => { const module = { exports: {} };\n${read(file)}\nreturn module.exports; })()`);
  }
  const out = path.join(BUILD, 'main.cjs');
  fs.writeFileSync(out, entry);
  return out;
}

function main() {
  const args = parseCli();
  if (args.help) {
    console.log('Kullanım: node tools/build-exe.mjs [--out dist/XR-Chess.exe] [--skip-icon] [--public]');
    return;
  }
  if (process.platform !== 'win32') fail('Bu derleyici Windows içindir.');
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 21 || (major === 21 && minor < 7)) fail(`Node 21.7+ gerekli (şu an ${process.version}).`);
  const publicDir = path.join(ROOT, 'public');
  if (!fs.existsSync(path.join(publicDir, 'vendor', 'stockfish', 'stockfish-19-single.wasm'))) fail('public/vendor eksik. Önce: npm install');
  const postject = path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js');
  if (!fs.existsSync(postject)) fail('postject yok. Önce: npm install');

  fs.mkdirSync(BUILD, { recursive: true });
  const outExe = path.resolve(ROOT, args.out);
  fs.mkdirSync(path.dirname(outExe), { recursive: true });

  // 1) Varlıklar
  const files = listFiles(publicDir).filter((f) => !(args.public && LOCAL_ONLY.has(f)));
  const manifestPath = path.join(BUILD, 'manifest.json');
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  fs.writeFileSync(manifestPath, JSON.stringify({ version, files, builtAt: new Date().toISOString() }));
  const assets = { 'manifest.json': manifestPath };
  for (const f of files) assets[f] = path.join(publicDir, ...f.split('/'));
  const totalMb = files.reduce((s, f) => s + fs.statSync(assets[f]).size, 0) / 1048576;
  console.log(`1/5 ${files.length} dosya gömülecek (${totalMb.toFixed(1)} MB)`);

  // 2) SEA blob
  const blob = path.join(BUILD, 'sea-prep.blob');
  const seaConfig = path.join(BUILD, 'sea-config.json');
  fs.writeFileSync(seaConfig, JSON.stringify({
    main: bundleMain(),
    output: blob,
    disableExperimentalSEAWarning: true,
    useSnapshot: false,
    useCodeCache: false,
    assets,
  }, null, 2));
  console.log('2/5 SEA blob hazırlanıyor');
  run(process.execPath, ['--experimental-sea-config', seaConfig], { cwd: ROOT });

  // 3) node.exe kopyası + ikon/sürüm
  console.log('3/5 node.exe kopyalanıyor, ikon ve sürüm yazılıyor');
  if (fs.existsSync(outExe)) fs.rmSync(outExe);
  fs.copyFileSync(process.execPath, outExe);
  if (!args['skip-icon']) {
    const ico = path.join(BUILD, 'xchess.ico');
    if (buildIcon(ico)) {
      run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'tools', 'set-exe-resources.ps1'),
        '-Exe', outExe, '-Ico', ico, '-Version', version]);
    }
  }

  // 4) Blob enjekte
  console.log('4/5 blob exe içine enjekte ediliyor (birkaç dakika sürebilir)');
  run(process.execPath, [postject, outExe, 'NODE_SEA_BLOB', blob, '--sentinel-fuse', SEA_FUSE, '--overwrite']);

  // 5) Konsolsuz
  console.log('5/5 konsol penceresi kapatılıyor');
  setGuiSubsystem(outExe);
  fs.rmSync(blob, { force: true });
  const mb = fs.statSync(outExe).size / 1048576;
  console.log(`Tamam: ${outExe} (${mb.toFixed(1)} MB)`);
}

main();
