// Menü ikonları ve hamle sınıflandırma logoları (hepsi XR Chess'e özel çizim).
import { L } from './i18n.js';

const s = (body, vb = '0 0 24 24') => `<svg viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const ICONS = {
  home: s('<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>'),
  play: s('<path d="M8 20h9l-1-3c2-2 2.5-5 2-8-.6-3-3-5-6-5l-1 2-2 1c-1.5 1-2.5 2.5-3 4l1.5 1.5L9 12l1.5.5C9 14 8 16 8 20z" fill="currentColor" stroke="none"/>'),
  puzzle: s('<path d="M10 3h4v3a2 2 0 104 0V5h3v6h-2a2 2 0 100 4h2v6h-6v-2a2 2 0 10-4 0v2H5v-6h2a2 2 0 100-4H5V5h3v1a2 2 0 104 0z" transform="translate(-1 0)"/>'),
  rush: s('<path d="M13 2L4 14h7l-1 8 9-12h-7z" fill="currentColor" stroke="none"/>'),
  mates: s('<path d="M12 2v5M9.5 4.500h5"/><path d="M12 7c-2.500 0-3 2-3 3-3-1.500-6 0-6 3 0 2.500 2 4 3 5h12c1-1 3-2.500 3-5 0-3-3-4.500-6-3 0-1-.500-3-3-3z"/><path d="M6 21h12"/>'),
  github: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
  wifi: s('<path d="M2.500 9.500a14 14 0 0119 0M5.800 13a9.300 9.300 0 0112.400 0M9 16.400a4.600 4.600 0 016 0"/><circle cx="12" cy="19.500" r="1.300" fill="currentColor" stroke="none"/>'),
  learn: s('<path d="M2 8l10-5 10 5-10 5z"/><path d="M6 10v5c3 3 9 3 12 0v-5"/><path d="M22 8v6"/>'),
  analysis: s('<circle cx="11" cy="11" r="7"/><path d="M21 21l-5-5"/><path d="M8 12l2-2 2 2 2-3"/>'),
  mistakes: s('<path d="M4 4v6h6"/><path d="M5 10a8 8 0 111.5 5"/><path d="M12 8v4l3 2"/>'),
  vision: s('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  stats: s('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'),
  settings: s('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/>'),
  friends: s('<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6"/><circle cx="17" cy="7" r="2.5"/><path d="M17 12c3 0 5 2 5 5"/>'),
  flip: s('<path d="M7 4v16M7 20l-3-3M7 20l3-3"/><path d="M17 20V4M17 4l-3 3M17 4l3 3"/>'),
  first: s('<path d="M6 5v14M18 6l-8 6 8 6z"/>'),
  prev: s('<path d="M15 6l-6 6 6 6"/>'),
  next: s('<path d="M9 6l6 6-6 6"/>'),
  last: s('<path d="M18 5v14M6 6l8 6-8 6z"/>'),
  autoplay: s('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none"/>'),
  pause: s('<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none"/>'),
  hint: s('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0012 3z"/>'),
  undo: s('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
  flag: s('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
  handshake: s('<path d="M11 17l2 2a1.4 1.4 0 002-2"/><path d="M14 14l2.5 2.5a1.4 1.4 0 002-2L15 11"/><path d="M3 11l4-4 5 1 4-2 5 5-3 3"/><path d="M7 7l-4 4 6 6 2-1"/>'),
  eye: s('<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: s('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0112 5c6 0 10 7 10 7a17 17 0 01-3.2 3.9M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 004.4-1"/>'),
  radar: s('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><path d="M12 12l6-6"/>'),
  download: s('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'),
  upload: s('<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>'),
  star: s('<path d="M12 3l2.7 5.6 6.1.8-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.8z" fill="currentColor" stroke="none"/>'),
  trophy: s('<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0z"/><path d="M17 5h3v2a4 4 0 01-4 4M7 5H4v2a4 4 0 004 4"/>'),
  retry: s('<path d="M3 12a9 9 0 0115.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 01-15.5 6.3L3 16"/><path d="M3 21v-5h5"/>'),
  check: s('<path d="M5 12l5 5 9-10"/>'),
  x: s('<path d="M6 6l12 12M18 6L6 18"/>'),
  copy: s('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>'),
  fire: s('<path d="M12 22c4 0 7-3 7-7 0-5-5-7-4-12-3 1-5 4-5 7-1-1-2-2-2-4-2 2-3 5-3 8 0 4 3 8 7 8z" fill="currentColor" stroke="none"/>'),
  bot: s('<rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/>'),
};

// Hamle sınıfları: renk, sembol ve üç dilde ad
export const CLASSES = {
  brilliant: { color: '#26c2a3', sym: '!!', name: { tr: 'Brilliant', en: 'Brilliant', ru: 'Блестящий' }, long: { tr: 'Parlak hamle', en: 'Brilliant move', ru: 'Блестящий ход' } },
  great: { color: '#749bbf', sym: '!', name: { tr: 'Harika', en: 'Great', ru: 'Отличный' }, long: { tr: 'Harika hamle', en: 'Great move', ru: 'Отличный ход' } },
  best: { color: '#81b64c', sym: 'star', name: { tr: 'En İyi', en: 'Best', ru: 'Лучший' }, long: { tr: 'En iyi hamle', en: 'Best move', ru: 'Лучший ход' } },
  excellent: { color: '#96bc4b', sym: 'thumb', name: { tr: 'Mükemmel', en: 'Excellent', ru: 'Превосходный' }, long: { tr: 'Mükemmel hamle', en: 'Excellent move', ru: 'Превосходный ход' } },
  good: { color: '#95b776', sym: 'check', name: { tr: 'İyi', en: 'Good', ru: 'Хороший' }, long: { tr: 'İyi hamle', en: 'Good move', ru: 'Хороший ход' } },
  book: { color: '#a88865', sym: 'book', name: { tr: 'Kitap', en: 'Book', ru: 'Теория' }, long: { tr: 'Kitap hamlesi', en: 'Book move', ru: 'Теоретический ход' } },
  forced: { color: '#97a0a8', sym: 'arrow', name: { tr: 'Zorunlu', en: 'Forced', ru: 'Вынужденный' }, long: { tr: 'Zorunlu hamle', en: 'Forced move', ru: 'Вынужденный ход' } },
  inaccuracy: { color: '#f7c631', sym: '?!', name: { tr: 'Kusurlu', en: 'Inaccuracy', ru: 'Неточность' }, long: { tr: 'Kusurlu hamle', en: 'Inaccuracy', ru: 'Неточность' } },
  mistake: { color: '#ffa459', sym: '?', name: { tr: 'Hata', en: 'Mistake', ru: 'Ошибка' }, long: { tr: 'Hata', en: 'Mistake', ru: 'Ошибка' } },
  miss: { color: '#ff7769', sym: 'x', name: { tr: 'Kaçırma', en: 'Miss', ru: 'Упущение' }, long: { tr: 'Fırsat kaçtı', en: 'Missed win', ru: 'Упущенный шанс' } },
  blunder: { color: '#fa412d', sym: '??', name: { tr: 'Büyük Hata', en: 'Blunder', ru: 'Зевок' }, long: { tr: 'Büyük hata (gaf)', en: 'Blunder', ru: 'Грубый зевок' } },
};

export const clsName = (cls) => L(CLASSES[cls]?.name);
export const clsLong = (cls) => L(CLASSES[cls]?.long);
export const CLASS_ORDER = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder'];

function symbolMarkup(sym) {
  const white = '#fff';
  switch (sym) {
    case 'star':
      return `<path d="M50 20l8.8 18 19.8 2.9-14.3 14 3.4 19.7L50 65.3 32.3 74.6l3.4-19.7-14.3-14 19.8-2.9z" fill="${white}"/>`;
    case 'thumb':
      return `<path d="M30 48h10v26H30zM44 48l10-20c5 0 8 3 7 8l-2 9h14c4 0 7 4 6 8l-4 15c-1 4-4 6-8 6H44z" fill="${white}"/>`;
    case 'check':
      return `<path d="M28 51l14 14 30-31" stroke="${white}" stroke-width="11" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'book':
      return `<path d="M24 32c9-3 18-2 24 3v38c-6-5-15-6-24-3zM76 32c-9-3-18-2-24 3v38c6-5 15-6 24-3z" fill="${white}"/>`;
    case 'arrow':
      return `<path d="M28 50h36M52 36l14 14-14 14" stroke="${white}" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case 'x':
      return `<path d="M34 34l32 32M66 34L34 66" stroke="${white}" stroke-width="11" stroke-linecap="round"/>`;
    default: {
      const size = sym.length >= 2 ? 44 : 58;
      return `<text x="50" y="${sym.length >= 2 ? 66 : 70}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="900" font-size="${size}" fill="${white}" letter-spacing="-3">${sym}</text>`;
    }
  }
}

/** Sınıflandırma logosu: renkli daire içinde sembol. */
export function classIcon(cls, size = 20) {
  const c = CLASSES[cls];
  if (!c) return '';
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-label="${L(c.name)}"><circle cx="50" cy="50" r="47" fill="${c.color}"/><circle cx="50" cy="50" r="47" fill="none" stroke="#00000033" stroke-width="3"/>${symbolMarkup(c.sym)}</svg>`;
}
