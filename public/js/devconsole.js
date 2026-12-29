// Gizli test konsolu: sol üstteki logoya art arda 7 kez basınca açılır.
// "ph 7" yönetici modunu açar; "my elo 1500" gibi komutlarla puan ayarlanır.
import { h, storage } from './util.js';
import { getProfile, updateProfile } from './store.js';
import { t } from './i18n.js';

const TAPS_NEEDED = 7;
const TAP_GAP_MS = 1200; // iki tıklama arası bundan uzunsa sayaç sıfırlanır
export const ELO_MIN = 100;
export const ELO_MAX = 3500;

let panel = null;
let onChange = () => {};
const history = [];
let historyPos = 0;

const isAdmin = () => storage.get('admin', false) === true;

/** Logoya tıklama sayacını bağlar. onProfileChange: puan değişince arayüzü yeniler. */
export function initDevConsole({ trigger, onProfileChange }) {
  if (!trigger) return;
  onChange = onProfileChange || onChange;
  let taps = 0;
  let last = 0;
  trigger.addEventListener('click', (e) => {
    const now = performance.now();
    taps = now - last > TAP_GAP_MS ? 1 : taps + 1;
    last = now;
    if (taps >= TAPS_NEEDED) {
      taps = 0;
      e.preventDefault();
      openConsole();
    }
  });
}

/** Komut satırını çözer. Saf fonksiyon: test edilebilir, yan etkisi yok. */
export function parseCommand(input) {
  const text = String(input || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!text) return { cmd: 'empty' };
  if (text === 'ph 7') return { cmd: 'admin-on' };
  if (text === 'admin off') return { cmd: 'admin-off' };
  if (text === 'help' || text === '?') return { cmd: 'help' };
  if (text === 'clear' || text === 'cls') return { cmd: 'clear' };
  if (text === 'exit' || text === 'close') return { cmd: 'exit' };
  if (text === 'my elo') return { cmd: 'show-elo' };
  const m = text.match(/^my (elo|puzzle) (-?\d+)$/);
  if (m) {
    const value = Number(m[2]);
    if (value < ELO_MIN || value > ELO_MAX) return { cmd: 'out-of-range', value };
    return { cmd: m[1] === 'elo' ? 'set-elo' : 'set-puzzle', value };
  }
  return { cmd: 'unknown', text };
}

function print(text, kind = '') {
  const out = panel?.querySelector('.dev-out');
  if (!out) return;
  out.append(h('div', { class: `dev-line ${kind}` }, text));
  out.scrollTop = out.scrollHeight;
}

function run(input) {
  print(`> ${input}`, 'cmd');
  const p = parseCommand(input);
  const needAdmin = ['set-elo', 'set-puzzle', 'show-elo'];
  if (needAdmin.includes(p.cmd) && !isAdmin()) { print(t('dev.needAdmin'), 'err'); return; }
  switch (p.cmd) {
    case 'empty': return;
    case 'help': print(t('dev.help')); return;
    case 'clear': panel.querySelector('.dev-out').innerHTML = ''; return;
    case 'exit': closeConsole(); return;
    case 'admin-on':
      storage.set('admin', true);
      print(t('dev.adminOn'), 'ok');
      refreshBadge();
      return;
    case 'admin-off':
      storage.remove('admin');
      print(t('dev.adminOff'), 'ok');
      refreshBadge();
      return;
    case 'show-elo': {
      const pr = getProfile();
      print(t('dev.current', { elo: pr.rating, puzzle: pr.puzzleRating }));
      return;
    }
    case 'set-elo':
      updateProfile((pr) => {
        pr.rating = p.value;
        pr.ratingHistory.push({ t: Date.now(), r: p.value });
        if (pr.ratingHistory.length > 500) pr.ratingHistory.shift();
      });
      print(t('dev.eloSet', { n: p.value }), 'ok');
      onChange();
      return;
    case 'set-puzzle':
      updateProfile((pr) => { pr.puzzleRating = p.value; });
      print(t('dev.puzzleSet', { n: p.value }), 'ok');
      onChange();
      return;
    case 'out-of-range': print(t('dev.range', { min: ELO_MIN, max: ELO_MAX }), 'err'); return;
    default: print(t('dev.unknown'), 'err');
  }
}

function refreshBadge() {
  panel?.querySelector('.dev-mode')?.replaceChildren(isAdmin() ? 'ADMIN' : 'USER');
  panel?.classList.toggle('admin', isAdmin());
}

function onKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closeConsole(); }
}

export function openConsole() {
  if (panel) { panel.querySelector('input')?.focus(); return; }
  const input = h('input', { class: 'dev-in', type: 'text', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'console' });
  panel = h('div', { class: 'dev-console', role: 'dialog', 'aria-label': 'XR Chess console' },
    h('div', { class: 'dev-head' }, h('span', {}, 'xchess://console'), h('span', { class: 'dev-mode' }),
      h('button', { class: 'dev-x', 'aria-label': t('common.close'), onclick: closeConsole }, '×')),
    h('div', { class: 'dev-out' }),
    h('div', { class: 'dev-row' }, h('span', { class: 'dev-prompt' }, '>'), input));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeConsole(); } else if (e.key === 'Enter') {
      const v = input.value;
      input.value = '';
      if (v.trim()) { history.push(v); historyPos = history.length; }
      run(v);
    } else if (e.key === 'ArrowUp' && history.length) {
      e.preventDefault();
      historyPos = Math.max(0, historyPos - 1);
      input.value = history[historyPos];
    } else if (e.key === 'ArrowDown' && history.length) {
      e.preventDefault();
      historyPos = Math.min(history.length, historyPos + 1);
      input.value = history[historyPos] ?? '';
    }
    // Konsoldayken sayfa kısayolları (ok tuşları, F, Space) tetiklenmesin
    e.stopPropagation();
  });
  document.body.append(panel);
  document.addEventListener('keydown', onKey);
  refreshBadge();
  print(t('dev.welcome'));
  input.focus();
}

export function closeConsole() {
  if (!panel) return;
  panel.remove();
  panel = null;
  document.removeEventListener('keydown', onKey);
}
