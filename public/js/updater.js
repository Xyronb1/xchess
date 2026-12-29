// Güncelleme ekranı: açılışta yeni sürüm varsa izin ister, "Yükle" denince indirip kurdurur.
// İşin kendisi kabuktadır: Windows'ta desktop/updater.cjs, Android'de Updater.java. Tarayıcıda (server.js) kapalıdır.
import { h, storage, sleep, toast, openModal } from './util.js';
import { t, getLang } from './i18n.js';

const native = typeof window !== 'undefined' ? window.XchessAndroid : null;
const URL_PATH = '/__xchess_update';
const POLL_MS = 350;

const shell = native?.updateState
  ? {
    state: async () => JSON.parse(native.updateState()),
    act: async (what) => { native.updateAction(what); },
  }
  : {
    state: async () => {
      const res = await fetch(URL_PATH, { cache: 'no-store' });
      return res.ok ? res.json() : { supported: false };
    },
    act: async (what) => { await fetch(`${URL_PATH}/${what}`, { method: 'POST', headers: { 'X-Xchess': '1' } }); },
  };

const read = () => shell.state().catch(() => null);
const megabytes = (n) => `${Math.round(n / 1048576)} MB`;
const notesFor = (notes) => notes?.[getLang()] || notes?.en || [];

let gate = null;

/** Tam ekran kapı: sayfa değişse de kapanmaz (openModal sayfa geçişinde kapanır). */
function openGate() {
  if (gate) return gate;
  const box = h('div', { class: 'modal update-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('upd.title') });
  const back = h('div', { class: 'modal-back update-gate' }, box);
  document.body.append(back);
  document.getElementById('app')?.setAttribute('inert', '');
  gate = {
    show: (...children) => box.replaceChildren(h('div', { class: 'modal-body' }, children)),
    close: () => { back.remove(); document.getElementById('app')?.removeAttribute('inert'); gate = null; },
  };
  return gate;
}

const notesList = (notes) => (notes.length ? h('ul', { class: 'update-notes' }, notes.map((n) => h('li', {}, n))) : null);

/** İndirme ve kurulum boyunca durumu gösterir; bitince sayfayı yeni sürümle yeniler. */
async function runInstall(found, from) {
  const g = openGate();
  const bar = h('div', { style: { width: '0%' } });
  const line = h('p', { class: 'muted' }, t('upd.starting'));
  g.show(h('div', { class: 'result-title' }, t('upd.installing', { v: found.version })), h('div', { class: 'progress' }, bar), line);
  await shell.act('install').catch(() => {});
  for (let lost = 0; ;) {
    await sleep(POLL_MS);
    const s = await read();
    if (!s) { // Windows: eski sürüm kapandı, yenisi açılıyor
      line.textContent = t('upd.restarting');
      if (++lost > 120) { line.textContent = t('upd.reopen'); return; }
      continue;
    }
    lost = 0;
    if (s.current !== from) { location.reload(); return; }
    if (s.step === 'downloading') {
      bar.style.width = `${(s.progress * 100).toFixed(1)}%`;
      line.textContent = t('upd.progress', { p: Math.floor(s.progress * 100), a: megabytes(s.progress * found.size), b: megabytes(found.size) });
    } else if (s.step === 'permission') {
      line.textContent = t('upd.permission');
    } else if (s.step === 'installing' || s.step === 'confirm') {
      bar.style.width = '100%';
      line.textContent = t(native ? 'upd.installingPhone' : 'upd.restarting');
    } else if (s.step === 'failed' || s.step === 'available') { // available: telefonda kurulum onaylanmadı
      ask(s, s.step === 'failed' ? t(`upd.err_${s.error || 'network'}`) : t('upd.declined'));
      return;
    }
  }
}

/** Yeni sürüm sorusu. Dördüncü güncellemede "Daha sonra" yoktur: kurulmazsa oyun kapanır. */
function ask(s, problem = '') {
  const { found } = s;
  const g = openGate();
  g.show(
    h('div', { class: 'result-title' }, t('upd.title')),
    h('p', { class: 'update-ver' }, h('span', { class: 'muted' }, s.current), ' → ', h('b', {}, found.version), h('span', { class: 'muted' }, ` · ${megabytes(found.size)}`)),
    notesList(notesFor(found.notes)),
    problem ? h('p', { class: 'update-problem', role: 'alert' }, problem) : null,
    h('p', { class: found.locked ? 'update-problem' : 'muted small' }, found.locked ? t('upd.locked') : found.left ? t('upd.left', { n: found.left }) : t('upd.lastLater')),
    h('div', { class: 'grid', style: { gap: '10px', marginTop: '14px' } },
      h('button', { class: 'btn primary big', onclick: () => runInstall(found, s.current) }, t(problem ? 'upd.retry' : 'upd.install')),
      found.locked
        ? h('button', { class: 'btn', onclick: async () => { await shell.act('quit').catch(() => {}); window.close(); } }, t('upd.quit'))
        : h('button', { class: 'btn', onclick: () => g.close() }, t('upd.later'))));
}

async function settled() {
  let s = await read();
  for (let i = 0; s?.supported && s.step === 'checking' && i < 60; i++) {
    // Son kontrolde güncelleme zorunluydu: cevap gelmeden oyun açılmaz (internet yoksa birkaç saniyede bırakılır)
    if (s.pending) openGate().show(h('div', { class: 'spinner', style: { margin: '0 auto 12px' } }), h('p', { class: 'muted', style: { textAlign: 'center' } }, t('upd.checking')));
    await sleep(POLL_MS);
    s = await read();
  }
  return s;
}

/** Açılışta çağrılır. */
export async function startUpdates() {
  const s = await settled();
  if (!s?.supported) { gate?.close(); return; }
  if (storage.get('seenVersion', null) === null) storage.set('seenVersion', s.current); // ilk kurulumda gösterilmez
  if (s.found) { ask(s); return; }
  gate?.close();
  // Güncellemeden sonraki ilk açılış: nelerin değiştiğini bir kez göster
  const seen = storage.get('seenVersion', null);
  if (seen === s.current) return;
  storage.set('seenVersion', s.current);
  const notes = notesFor(s.whatsNew);
  if (notes.length) openModal({ title: t('upd.done', { v: s.current }), body: notesList(notes), actions: [{ label: t('common.continue'), primary: true }] });
}

/** Ayarlar satırı: sürüm ve elle denetleme. Tarayıcıda null döner. */
export async function updateRow() {
  const s = await read();
  if (!s?.supported) return null;
  const btn = h('button', { class: 'btn', onclick: async () => {
    btn.disabled = true;
    await shell.act('check').catch(() => {});
    const now = await settled();
    btn.disabled = false;
    if (now?.found) ask(now); else toast(t(now?.error === 'offline' ? 'upd.offline' : 'upd.latest'));
  } }, t('upd.check'));
  return h('div', { class: 'row wrap' }, h('b', {}, s.current), btn);
}
