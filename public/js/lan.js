// Aynı Wi-Fi'da oyun: kabukla konuşma (Windows desktop/lan.cjs, Android Lan.java) ve masa oturumu.
// Tarayıcı sürümünde (server.js) kapalıdır. Oyunun kendisi pages/game.js'te; kurallar lan-sync.js'te.
import { storage, toast, sleep, confirmModal } from './util.js';
import { getSettings } from './store.js';
import { PROTO, newGame, startMessage, guestGame, readLine, cleanName, cleanTc } from './lan-sync.js';
import { t } from './i18n.js';

const native = typeof window !== 'undefined' && window.XchessAndroid?.lanState ? window.XchessAndroid : null;
const PATH = '/__xchess_lan';
const REJOIN_MS = 3000;
const secret = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');

let state = { supported: false, mode: 'idle', linked: false, tables: [], ips: [], error: null, rev: 0 };
let seen = 0; // okunan son mesaj
let running = false;
let game = null; // oyun ekranının bağlayıcısı: {id, onMessage(m), onLink(linked)}
let pending = []; // oyun ekranı kapalıyken gelen mesajlar
let final = null; // biten son oyunun eşitleme mesajı (karşı taraf sonucu kaçırdıysa)
let rejoinAt = 0;
let asked = false; // rövanş teklif ettim
const watchers = new Set();

const current = () => { const g = storage.get('current', null); return g?.mode === 'lan' && !g.result ? g : null; };
const myName = () => getSettings().username || t('common.you');

export const lanState = () => state;
export const isLinked = () => state.linked;
export function watchLan(fn) { watchers.add(fn); return () => watchers.delete(fn); }

// ---------- Kabukla konuşma ----------
async function act(what, body = {}) {
  if (native) { native.lanAction(what, JSON.stringify(body)); return; }
  await fetch(`${PATH}/${what}`, { method: 'POST', headers: { 'X-Xchess': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
}
const quietly = (p) => p.catch((err) => console.warn('Yerel ağ isteği:', err.message));

export function sendLan(message) { if (state.linked) quietly(act('send', { text: JSON.stringify(message) })); }

function take(next) {
  const was = state;
  state = next;
  if (next.linked !== was.linked) linkChanged();
  for (const { n, text } of next.messages || []) {
    if (n <= seen) continue;
    seen = n;
    let m = null;
    try { m = JSON.parse(text); } catch { /* bozuk satır */ }
    if (m && typeof m.t === 'string') receive(m);
  }
  for (const fn of [...watchers]) fn(state);
}

/** Durumu izlemeye başlar. Desteklenmiyorsa false. Sayfa yenilendiyse eski mesajlar atlanır, oyun yeniden eşitlenir. */
export async function openLan() {
  if (running) return true;
  const read = async (query) => {
    if (native) return JSON.parse(native.lanState(query.since));
    const res = await fetch(`${PATH}?since=${query.since}${query.rev ? `&rev=${query.rev}` : ''}`, { cache: 'no-store' });
    return res.ok ? res.json() : { supported: false };
  };
  const first = await read({ since: -1 }).catch(() => null);
  if (!first?.supported) return false;
  if (running) return true;
  running = true;
  seen = first.seq;
  take(first);
  if (native) {
    const pull = () => { read({ since: seen }).then(take); };
    window.xchessLanChanged = pull;
    setInterval(pull, 1000); // haber kaçarsa
  } else {
    (async () => {
      for (;;) {
        try { take(await read({ since: seen, rev: state.rev })); } catch { await sleep(1000); } // güncelleme sırasında kabuk yeniden açılır
      }
    })();
  }
  setInterval(keepSeat, 1000);
  return true;
}

// ---------- Masa ----------
/** Masa kurar ve rakip bekler. table: {color, tc, takebacks} */
export async function openTable(table) {
  final = null; asked = false; pending = [];
  storage.set('lanTable', table);
  await act('host', { id: secret().slice(0, 12), key: null, info: { name: cleanName(myName()), color: table.color, tc: table.tc?.label || '', takebacks: !!table.takebacks } });
}
export const findTables = () => act('scan');
export async function joinTable({ ip, port }) {
  final = null; asked = false; pending = [];
  storage.set('lanJoin', { ip, port, key: secret() });
  await act('join', storage.get('lanJoin'));
}

/** Masadan kalkar: karşı tarafa haber verir, dinlemeyi kapatır. */
export function leaveLan() {
  if (state.mode === 'idle' && !state.linked) return;
  sendLan({ t: 'bye' });
  asked = false; final = null; pending = [];
  quietly(act('stop'));
}

/** Yarım kalan oyunun masasını ayakta tutar: masa sahibi yeniden açar, konuk yeniden bağlanmayı dener. */
function keepSeat() {
  const g = current();
  if (!g || state.linked || state.mode === 'joining' || performance.now() < rejoinAt) return;
  if (g.role === 'host' && state.mode === 'host') return;
  rejoinAt = performance.now() + REJOIN_MS;
  if (g.role === 'host') quietly(act('host', { id: g.id, key: g.seat.key, info: { name: g.myName } }));
  else quietly(act('join', g.seat));
}

function linkChanged() {
  if (state.linked && state.mode === 'guest') sendLan({ t: 'hi', v: PROTO, name: cleanName(myName()), id: current()?.id || final?.id || null, seat: storage.get('lanJoin', {}).key || current()?.seat?.key });
  game?.onLink(state.linked);
}

// ---------- Gelen mesajlar ----------
function open(g) {
  final = null; asked = false; pending = [];
  storage.set('current', g);
  if (location.hash === '#/game') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/game';
}

/** Masa sahibi yeni oyun kurar ve iki tarafta açar. */
function deal(opponent, seat, color) {
  const table = storage.get('lanTable', {});
  const g = newGame({ table: { color: ['w', 'b', 'r'].includes(table.color) ? table.color : 'r', tc: cleanTc(table.tc), takebacks: table.takebacks }, name: myName(), opponent, seat, color });
  sendLan(startMessage(g));
  open(g);
}

function rematch() {
  if (!final || !asked) return;
  if (state.mode === 'host') deal(final.opp, final.seat, final.color === 'w' ? 'b' : 'w');
}

async function askRematch() {
  if (asked) { sendLan({ t: 'rematchOk' }); rematch(); return; } // ikisi de istemiş
  const id = final?.id;
  const yes = await confirmModal(t('lan.rematchAsk', { name: final?.opp || '' }), t('lan.accept'));
  if (!final || final.id !== id) return;
  if (!yes) { sendLan({ t: 'rematchNo' }); return; }
  asked = true;
  sendLan({ t: 'rematchOk' });
  rematch();
}

/** Rövanş teklifi (sonuç penceresi). */
export function offerRematch() {
  if (!state.linked || !final) { toast(t('lan.gone')); return; }
  asked = true;
  sendLan({ t: 'rematch' });
  toast(t('lan.rematchSent'));
}

function receive(m) {
  const g = current();
  switch (m.t) {
    case 'hi': // konuk oturdu (veya geri geldi)
      if (state.mode !== 'host') return;
      if (m.v !== PROTO) { sendLan({ t: 'old' }); toast(t('lan.old'), '', 5000); return; }
      if (g?.role === 'host') sendLan(startMessage(g));
      else if (final) sendLan(final.message);
      else {
        if (!location.hash.startsWith('#/lan')) toast(t('lan.sat', { name: cleanName(m.name) }), '', 4000);
        deal(m.name, { key: /^[0-9a-f]{24}$/.test(m.seat) ? m.seat : null }); // kopan oyuna yalnızca aynı konuk dönebilsin
      }
      return;
    case 'old': toast(t('lan.old'), '', 5000); leaveLan(); return;
    case 'start': {
      if (state.mode !== 'guest') return;
      if (g?.id === m.id || final?.id === m.id) break; // sürmekte olan oyun: eşitleme gibi işlenir
      const mine = guestGame(m, { name: myName(), seat: storage.get('lanJoin', null) });
      if (!mine) { console.warn('Geçersiz oyun bilgisi'); return; }
      open(mine);
      return;
    }
    case 'rematch': if (final) askRematch(); return;
    case 'rematchOk': rematch(); return;
    case 'rematchNo': asked = false; toast(t('lan.rematchNo')); return;
    case 'bye':
      if (!g) { toast(t('lan.left', { name: final?.opp || '' })); final = null; quietly(act('stop')); return; }
      break;
    default:
  }
  if (game) { game.onMessage(m); return; }
  if (g) { // oyun ekranı kapalı: açılınca işlenir
    pending.push(m);
    if (pending.length > 50) pending.shift();
    if (m.t === 'move') toast(t('lan.yourTurn', { name: g.oppName }), '', 4000);
  } else if (final && ['sync', 'start'].includes(m.t) && readLine(m, final.id) && !m.result) sendLan(final.message);
}

/** Oyun ekranı bağlanır; dönen fonksiyon ayırır. */
export function attachGame(handler) {
  game = handler;
  openLan().then((ok) => {
    if (game !== handler) return;
    handler.onLink(ok && state.linked);
    pending.splice(0).forEach((m) => handler.onMessage(m));
  });
  return () => { if (game === handler) game = null; };
}

/** Oyun bitti: karşı taraf sonucu kaçırırsa yeniden gönderilir, rövanş için bilgiler saklanır. */
export function closeGame(g, message) {
  final = { id: g.id, opp: g.oppName, seat: g.seat, color: g.userColor, message };
}
