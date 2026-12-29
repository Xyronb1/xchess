// Ortak yardımcılar: DOM üretimi, modal, bildirim, güvenli localStorage.
import { t } from './i18n.js';

/** Küçük DOM üreticisi: h('div', {class:'x', onclick}, 'metin', childEl) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  appendChildren(el, children);
  return el;
}

function appendChildren(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

/** SVG metnini DOM düğümüne çevirir. */
export function svgEl(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Android uygulaması (APK) içinde mi? Yerel köprü sayfa yüklenmeden önce eklenir. */
export const IS_APP = typeof window !== 'undefined' && !!window.XchessAndroid;

const PREFIX = 'xchess:';
const OLD_PREFIX = 'xyrox-chess:';

// Eski sürümden (XYROX Chess) kalan verileri bir kez yeni anahtarlara taşı
(function migrate() {
  try {
    if (typeof localStorage === 'undefined' || localStorage.getItem(PREFIX + 'migrated')) return;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(OLD_PREFIX) && localStorage.getItem(PREFIX + k.slice(OLD_PREFIX.length)) === null) {
        localStorage.setItem(PREFIX + k.slice(OLD_PREFIX.length), localStorage.getItem(k));
      }
    }
    localStorage.setItem(PREFIX + 'migrated', '1');
  } catch { /* depolama kapalı */ }
})();
export const storage = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn('Kayıt yapılamadı:', err);
      return false;
    }
  },
  remove(key) {
    try { localStorage.removeItem(PREFIX + key); } catch { /* yok say */ }
  },
};

export function toast(text, kind = '', ms = 2600) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = h('div', { class: `toast ${kind}` }, text);
  root.append(el);
  setTimeout(() => el.remove(), ms);
}

/** Modal açar; kapatma fonksiyonunu döndürür. */
/** Açık pencereler; sayfa değişince hepsi kapanır. */
const openModals = new Set();
export function closeAllModals() {
  for (const close of [...openModals]) close();
}

export function openModal({ title, body, actions = [], onClose, closable = true, wide = false }) {
  actions = actions.filter(Boolean);
  const root = document.getElementById('modal-root');
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    openModals.delete(close);
    back.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape' && closable) close(); };
  const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', style: wide ? { width: 'min(640px, 100%)' } : null },
    h('div', { class: 'modal-head' },
      title ? (typeof title === 'string' ? h('div', { class: 'result-title' }, title) : title) : null,
      closable ? h('button', { class: 'icon-btn x', 'aria-label': t('common.close'), onclick: close, html: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>' }) : null),
    h('div', { class: 'modal-body' }, body,
      actions.length ? h('div', { class: 'grid', style: { marginTop: '14px', gap: '10px' } },
        actions.map((a) => h('button', { class: `btn ${a.primary ? 'primary' : ''} ${a.big ? 'big' : ''}`, onclick: () => { a.onClick?.(); if (a.keepOpen !== true) close(); } }, a.label))) : null));
  const back = h('div', { class: 'modal-back', onclick: (e) => { if (e.target === back && closable) close(); } }, modal);
  root.append(back);
  openModals.add(close);
  document.addEventListener('keydown', onKey);
  return close;
}

export function confirmModal(text, okLabel = t('common.yes')) {
  return new Promise((resolve) => {
    let answered = false;
    openModal({
      title: h('h3', {}, text),
      body: null,
      actions: [
        { label: okLabel, primary: true, onClick: () => { answered = true; resolve(true); } },
        { label: t('common.cancel'), onClick: () => { answered = true; resolve(false); } },
      ],
      onClose: () => { if (!answered) resolve(false); },
    });
  });
}

export function formatClock(ms) {
  if (ms === null || ms === undefined) return '--:--';
  const t = Math.max(0, ms);
  const totalSec = Math.floor(t / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (t < 20000) {
    const tenths = Math.floor((t % 1000) / 100);
    return `${m}:${String(s).padStart(2, '0')}.${tenths}`;
  }
  if (m >= 60) return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function shuffle(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Tarihe göre tekrar edilebilir rastgele sayı üreteci. */
export function seededRng(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function uciToMove(uci) {
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined };
}

export function download(filename, text) {
  // Android uygulamasında WebView blob indirmesi yapamaz; dosyayı yerel köprü kaydeder
  if (window.XchessAndroid && typeof window.XchessAndroid.saveFile === 'function') {
    window.XchessAndroid.saveFile(String(filename), String(text));
    return;
  }
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
