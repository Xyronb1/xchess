// Dil desteği: Türkçe, English, Русский. t(key, params) ve L({tr, en, ru}) yardımcıları.
import { STRINGS } from './i18n-strings.js';

export const LANGS = [
  { id: 'tr', label: 'Türkçe', short: 'TR' },
  { id: 'en', label: 'English', short: 'EN' },
  { id: 'ru', label: 'Русский', short: 'RU' },
];

const KEY = 'xchess:lang';

function detect() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && LANGS.some((l) => l.id === saved)) return saved;
  } catch { /* depolama kapalı olabilir */ }
  const nav = (typeof navigator !== 'undefined' && navigator.language || 'tr').toLowerCase();
  if (nav.startsWith('ru')) return 'ru';
  if (nav.startsWith('en')) return 'en';
  return 'tr';
}

let lang = detect();

export function getLang() { return lang; }

export function setLang(id) {
  if (!LANGS.some((l) => l.id === id)) return;
  lang = id;
  try { localStorage.setItem(KEY, id); } catch { /* yok say */ }
  if (typeof document !== 'undefined') document.documentElement.lang = id;
}

/** Arayüz metni. Eksik çeviride Türkçeye, o da yoksa anahtarın kendisine düşer. */
export function t(key, params) {
  const entry = STRINGS[key];
  let s = entry ? (entry[lang] ?? entry.tr ?? key) : key;
  if (params) for (const [k, v] of Object.entries(params)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Veri metni: {tr, en, ru} nesnesi veya düz string. */
export function L(value) {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value[lang] ?? value.tr ?? value.en ?? '';
  return value ?? '';
}

/** Ülke adı: tarayıcının yerleşik çevirisi (Intl.DisplayNames). */
export function countryName(cc) {
  if (!cc) return '';
  if (cc === 'global') return t('common.global');
  try {
    return new Intl.DisplayNames([lang], { type: 'region' }).of(cc.toUpperCase()) || cc;
  } catch {
    return cc.toUpperCase();
  }
}

/** Sayı/tarih biçimi için yerel ayar kodu. */
export function locale() {
  return { tr: 'tr-TR', en: 'en-US', ru: 'ru-RU' }[lang] || 'tr-TR';
}
