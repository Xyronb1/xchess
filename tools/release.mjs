// Yayın dosyalarını hazırlar: update.json (hangi platformda hangi sürüm var) ve imzası.
// Programlar update.json'a bakıp güncelleme önerir; imzası tutmazsa hiçbir şey indirmez.
// Gizli anahtar repoda DEĞİL: XCHESS_UPDATE_KEY veya %USERPROFILE%\Android-Build\keys\xchess-update-private.pem
// Kullanım: node tools/release.mjs --notes tools/release-notes.json [--first] [--publish --text aciklama.md]
//   --first: yayında henüz update.json yoksa (yalnızca bir kez). Geçmiş kaybolursa atlanan güncelleme yanlış sayılır.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';

const { readManifest, compare } = createRequire(import.meta.url)('../desktop/updater.cjs');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = 'Xyronb1/xchess';
const FILES = { windows: 'XR-Chess.exe', android: 'XR-Chess.apk' };
const LANGS = ['tr', 'en', 'ru'];
const KEEP = 20;

function fail(msg, code = 1) { console.error(`HATA: ${msg}`); process.exit(code); }

function parseCli() {
  try {
    return parseArgs({ options: {
      dir: { type: 'string', default: path.join('dist', 'release') }, notes: { type: 'string', default: path.join('tools', 'release-notes.json') },
      text: { type: 'string' }, first: { type: 'boolean', default: false }, publish: { type: 'boolean', default: false }, help: { type: 'boolean', short: 'h' },
    } }).values;
  } catch (err) { return fail(err.message, 2); }
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) fail(`${cmd} ${args.slice(0, 3).join(' ')}: ${r.error?.message || r.stderr.trim()}`);
  return r.stdout.trim();
}

/** Derlenmiş dosyanın içindeki sürüm package.json ile aynı mı? Eski derleme yanlışlıkla yayınlanmasın. */
function checkBuilt(files, version) {
  if (!fs.readFileSync(files.windows).includes(`{"version":"${version}","files":[`)) fail(`${files.windows} ${version} sürümü değil, yeniden derle`);
  const tools = path.join(process.env.XCHESS_ANDROID_HOME || path.join(os.homedir(), 'Android-Build'), 'sdk', 'build-tools');
  const newest = fs.readdirSync(tools).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop();
  if (!run(path.join(tools, newest, 'aapt2.exe'), ['dump', 'badging', files.android]).includes(`versionName='${version}'`)) fail(`${files.android} ${version} sürümü değil, yeniden derle`);
}

/** Yayındaki update.json: güncelleme geçmişi oradan sürer, imzası tutmayan dosyaya güvenilmez. */
async function published(first) {
  const tag = run('gh', ['api', `repos/${REPO}/releases/latest`, '--jq', '.tag_name']);
  const url = `https://github.com/${REPO}/releases/download/${tag}/update.json`;
  const [json, sig] = await Promise.all([url, `${url}.sig`].map((u) => fetch(u)));
  if (json.status === 404) {
    if (first) return null;
    fail(`Yayında update.json yok (${tag}). Bu ilk güncellemeli sürümse --first ver.`);
  }
  if (!json.ok || !sig.ok) fail(`Yayındaki update.json okunamadı (HTTP ${json.status}/${sig.status}); geçmiş bilinmeden devam edilmez`);
  if (first) fail('Yayında update.json var, --first verme: geçmiş sıfırlanırdı');
  const raw = Buffer.from(await json.arrayBuffer());
  const text = await sig.text();
  return Object.fromEntries(Object.keys(FILES).map((p) => [p, readManifest(raw, text, p).history]));
}

async function main() {
  const args = parseCli();
  if (args.help) { console.log('Kullanım: node tools/release.mjs --notes tools/release-notes.json [--first] [--publish --text aciklama.md]'); return; }
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const dir = path.resolve(ROOT, args.dir);
  const files = Object.fromEntries(Object.entries(FILES).map(([p, f]) => [p, path.join(dir, f)]));
  for (const f of Object.values(files)) if (!fs.existsSync(f)) fail(`Eksik: ${f}`);
  const keyFile = process.env.XCHESS_UPDATE_KEY || path.join(os.homedir(), 'Android-Build', 'keys', 'xchess-update-private.pem');
  if (!fs.existsSync(keyFile)) fail(`İmza anahtarı yok: ${keyFile}`);
  const notes = JSON.parse(fs.readFileSync(path.resolve(ROOT, args.notes), 'utf8'));
  if (notes.version !== version) fail(`Sürüm notları ${notes.version} için yazılmış, paket ${version}`);
  for (const l of LANGS) if (!notes[l]?.length) fail(`Sürüm notlarında '${l}' eksik`);
  if (args.publish) {
    if (!args.text || !fs.existsSync(path.resolve(ROOT, args.text))) fail('--publish için --text (GitHub açıklaması, .md) ver');
    if (run('git', ['status', '--porcelain', '--untracked-files=no']) || run('git', ['rev-parse', 'HEAD']) !== run('git', ['rev-parse', 'origin/main'])) fail('Önce commit + push: yayın GitHub\'daki kodla aynı olmalı');
  }
  checkBuilt(files, version);
  const live = await published(args.first);
  const platforms = {};
  for (const [p, file] of Object.entries(files)) {
    const old = (live?.[p] || []).filter((v) => v !== version);
    if (old.length && compare(version, old[old.length - 1]) <= 0) fail(`${version} yayındaki ${old[old.length - 1]} sürümünden yeni değil`);
    platforms[p] = {
      version, file: path.basename(file), size: fs.statSync(file).size, sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),
      notes: Object.fromEntries(LANGS.map((l) => [l, notes[l]])), history: [...old, version].slice(-KEEP),
    };
  }
  const raw = Buffer.from(JSON.stringify({ format: 1, tag: `v${version}`, platforms }, null, 1));
  const sig = `${crypto.sign('sha256', raw, fs.readFileSync(keyFile)).toString('base64')}\n`;
  // Programların içindeki açık anahtar bu anahtarın eşi olmalı, yoksa kimse güncellemeyi kabul etmez
  for (const p of Object.keys(FILES)) readManifest(raw, sig, p);
  const pub = crypto.createPublicKey(fs.readFileSync(keyFile)).export({ type: 'spki', format: 'der' }).toString('base64');
  const java = fs.readFileSync(path.join(ROOT, 'android', 'src', 'com', 'xchess', 'app', 'Updater.java'), 'utf8').replace(/[\s"+]/g, '');
  if (!java.includes(pub.replace(/\+/g, ''))) fail('Updater.java içindeki açık anahtar imza anahtarıyla eşleşmiyor');
  fs.writeFileSync(path.join(dir, 'update.json'), raw);
  fs.writeFileSync(path.join(dir, 'update.json.sig'), sig);
  for (const [p, e] of Object.entries(platforms)) console.log(`${p.padEnd(8)} ${e.version}  ${(e.size / 1048576).toFixed(1)} MB  geçmiş: ${e.history.join(' ')}`);
  if (!args.publish) { console.log(`Hazır: ${dir}`); return; }
  // Önce taslak: dosyaların hepsi yüklenmeden "latest" olursa programlar yarım sürümü görürdü
  const assets = [...Object.values(files), path.join(dir, 'update.json'), path.join(dir, 'update.json.sig')];
  run('gh', ['release', 'create', `v${version}`, ...assets, '--draft', '--target', run('git', ['rev-parse', 'HEAD']), '--title', `XR Chess ${version}`, '--notes-file', path.resolve(ROOT, args.text)]);
  run('gh', ['release', 'edit', `v${version}`, '--draft=false', '--latest']);
  console.log(`Yayında: https://github.com/${REPO}/releases/tag/v${version}`);
}

main().catch((err) => fail(err.message));
