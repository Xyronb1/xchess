// Aynı Wi-Fi'da oyna: masa kur, yakındaki masaları gör, gerekirse adresle katıl.
import { h, storage, toast, IS_APP } from '../util.js';
import { userAvatarEl } from '../avatar.js';
import { ICONS } from '../icons.js';
import { TIME_CONTROLS } from './play.js';
import { openLan, lanState, watchLan, openTable, findTables, joinTable, leaveLan } from '../lan.js';
import { cleanName, parseAddress } from '../lan-sync.js';
import { getSettings, setSettings } from '../store.js';
import { refreshNav } from '../app.js';
import { t } from '../i18n.js';

const COLORS = [['w', '♔', 'common.white'], ['r', '🎲', 'play.random'], ['b', '♚', 'common.black']];

export async function render(main) {
  const page = h('div', { class: 'page' }, h('h1', {}, t('lan.title')));
  main.append(page);
  const card = (...kids) => h('div', { class: 'card' }, kids);
  if (!(await openLan())) {
    page.append(card(h('p', {}, t('lan.unsupported'))));
    return null;
  }
  const playing = storage.get('current', null);
  if (playing?.mode === 'lan' && !playing.result) {
    page.append(card(h('p', {}, t('lan.ongoing', { name: playing.oppName })), h('a', { class: 'btn primary big', href: '#/game' }, t('home.continue'))));
    return null;
  }

  const saved = storage.get('lanTable', {});
  const setup = { color: COLORS.some((c) => c[0] === saved.color) ? saved.color : 'r', tc: saved.tc?.label || 'none', takebacks: saved.takebacks !== false };
  const left = h('div', { class: 'card' });
  const right = h('div', { class: 'card' });
  const nameInput = h('input', { type: 'text', id: 'lan-name', maxlength: 24, value: getSettings().username, onchange: (e) => { setSettings({ username: e.target.value.trim().slice(0, 24) || getSettings().username }); e.target.value = getSettings().username; refreshNav(); } });
  page.append(h('p', { class: 'muted' }, t('lan.intro')), h('div', { class: 'row lan-name' }, h('label', { for: 'lan-name' }, t('lan.name')), nameInput), h('div', { class: 'lan-layout' }, left, right));

  // ---------- Masa kur ----------
  const seg = (items, value, onPick) => h('div', { class: 'seg' }, items.map(([id, text]) => h('button', { class: value === id ? 'active' : '', onclick: () => { onPick(id); drawSetup(); } }, text)));
  function drawSetup() {
    left.replaceChildren(
      h('h2', {}, t('lan.create')),
      h('div', { class: 'opt-group' }, h('label', {}, t('play.color')), seg(COLORS.map(([id, icon, key]) => [id, `${icon} ${t(key)}`]), setup.color, (v) => { setup.color = v; })),
      h('div', { class: 'opt-group' }, h('label', {}, t('play.time')), seg(TIME_CONTROLS.map((x) => [x.label || 'none', x.label || t('tc.none')]), setup.tc, (v) => { setup.tc = v; })),
      h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: setup.takebacks, onchange: (e) => { setup.takebacks = e.target.checked; } }), t('lan.takebacks')),
      h('button', { class: 'btn primary big', style: { marginTop: '14px' }, onclick: create }, t('lan.open')));
  }
  function create() {
    const tc = TIME_CONTROLS.find((x) => x.label === setup.tc);
    openTable({ color: setup.color, takebacks: setup.takebacks, tc: tc ? { base: tc.base * 1000, inc: tc.inc * 1000, label: tc.label } : null }).catch(failed);
  }
  function failed(err) { console.error(err); toast(t('lan.err_port')); }

  // ---------- Bekleme ----------
  function drawWaiting(s) {
    const address = (ip) => (s.port === 37321 ? ip : `${ip}:${s.port}`);
    left.replaceChildren(
      h('h2', {}, t('lan.waiting')),
      h('div', { class: 'row' }, h('div', { class: 'spinner' }), h('p', { class: 'muted', style: { margin: 0 } }, t('lan.waitingText'))),
      s.ips.length ? h('div', { class: 'lan-address' }, h('span', { class: 'muted small' }, t('lan.address')), s.ips.map((ip) => h('b', {}, address(ip)))) : h('p', { class: 'lan-problem' }, t('lan.noWifi')),
      IS_APP ? null : h('p', { class: 'muted small' }, t('lan.firewall')),
      h('button', { class: 'btn', onclick: () => { leaveLan(); setTimeout(() => findTables().catch(failed), 50); } }, t('lan.closeTable')));
  }

  // ---------- Yakındaki masalar ----------
  const list = h('div', { class: 'lan-list' });
  const problem = h('p', { class: 'lan-problem', role: 'alert' });
  const input = h('input', { type: 'text', inputmode: 'decimal', placeholder: '192.168.1.20', 'aria-label': t('lan.byAddress'), onkeydown: (e) => { if (e.key === 'Enter') byAddress(); } });
  right.append(h('h2', {}, t('lan.nearby')), list, problem,
    h('div', { class: 'opt-group lan-manual' }, h('label', {}, t('lan.byAddress')), h('div', { class: 'row' }, input, h('button', { class: 'btn', onclick: byAddress }, t('lan.join')))));

  function byAddress() {
    const to = parseAddress(input.value);
    if (!to) { problem.textContent = t('lan.badAddress'); return; }
    sit(to);
  }
  function sit(to) { problem.textContent = ''; joinTable(to).catch(failed); }

  function drawList(s) {
    const busy = s.mode === 'joining' || s.mode === 'guest';
    if (busy) { list.replaceChildren(h('div', { class: 'row' }, h('div', { class: 'spinner' }), h('span', {}, t('lan.joining')))); return; }
    const color = (c) => (c === 'w' ? t('lan.hostWhite') : c === 'b' ? t('lan.hostBlack') : t('lan.hostRandom'));
    list.replaceChildren(...(s.tables.length ? s.tables.map((x) => {
      const name = cleanName(x.info?.name);
      const tc = TIME_CONTROLS.find((c) => c.label && c.label === x.info?.tc);
      return h('button', { class: 'lan-table', disabled: x.full, onclick: () => sit(x) }, userAvatarEl(name, 44),
        h('div', {}, h('b', {}, name), h('div', { class: 'muted small' }, x.full ? t('lan.full') : `${tc ? tc.label : t('tc.none')} · ${color(x.info?.color)}`)),
        x.full ? null : h('span', { html: ICONS.next, class: 'lan-go' }));
    }) : [h('div', { class: 'row lan-empty' }, h('div', { class: 'spinner' }), h('span', { class: 'muted' }, t('lan.searching')))]));
  }

  // ---------- Durum ----------
  let shown = '';
  let scanning = false; // iki kez arama başlatılmasın
  function refresh(s) {
    if (s.error) problem.textContent = t(`lan.err_${s.error}`);
    if (s.mode !== 'idle') scanning = false;
    else if (!scanning) { scanning = true; findTables().catch(failed); }
    const key = JSON.stringify([s.mode, s.port, s.ips, s.tables]);
    if (key === shown) return;
    const wasHost = shown.startsWith('["host"');
    shown = key;
    if (s.mode === 'host') drawWaiting(s); else if (wasHost || !left.children.length) drawSetup();
    right.hidden = s.mode === 'host';
    drawList(s);
  }
  drawSetup();
  const unwatch = watchLan(refresh);
  refresh(lanState());
  return () => {
    unwatch();
    // Masa kuruluysa beklemeye devam eder: rakip oturunca oyun kendiliğinden açılır
    if (lanState().mode === 'scan') leaveLan();
  };
}
