// Tahta temaları ve taş takımları.

export const BOARD_THEMES = [
  { id: 'wood', name: { tr: 'Doğal Ahşap', en: 'Natural Wood', ru: 'Натуральное дерево' }, img: '/img/wood.jpg', imgCustom: '/img/wood-custom.jpg', light: 'rgba(255, 244, 222, 0.10)', dark: 'rgba(122, 72, 28, 0.62)', coordL: '#7a4b1f', coordD: '#f7e3c0' },
  { id: 'walnut', name: { tr: 'Ceviz', en: 'Walnut', ru: 'Орех' }, img: '/img/wood.jpg', imgCustom: '/img/wood-custom.jpg', light: 'rgba(255, 228, 186, 0.22)', dark: 'rgba(58, 30, 8, 0.74)', coordL: '#4a2a0e', coordD: '#f2d6a6' },
  { id: 'gold', name: { tr: 'Altın', en: 'Gold', ru: 'Золото' }, light: '#efdcae', dark: '#a8803f', coordL: '#8a6428', coordD: '#f7e7c2' },
  { id: 'green', name: { tr: 'Yeşil', en: 'Green', ru: 'Зелёная' }, light: '#ebecd0', dark: '#779556' },
  { id: 'brown', name: { tr: 'Kahve', en: 'Brown', ru: 'Коричневая' }, light: '#f0d9b5', dark: '#b58863' },
  { id: 'sand', name: { tr: 'Kum', en: 'Sand', ru: 'Песок' }, light: '#f5e9cc', dark: '#c9a46a' },
  { id: 'blue', name: { tr: 'Mavi', en: 'Blue', ru: 'Синяя' }, light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'ice', name: { tr: 'Buz', en: 'Ice', ru: 'Лёд' }, light: '#d9e7f2', dark: '#5b88b3' },
  { id: 'purple', name: { tr: 'Mor', en: 'Purple', ru: 'Фиолетовая' }, light: '#e8e3f3', dark: '#8877b7' },
  { id: 'coral', name: { tr: 'Mercan', en: 'Coral', ru: 'Коралл' }, light: '#f1e4d4', dark: '#d27f6a' },
  { id: 'night', name: { tr: 'Gece', en: 'Night', ru: 'Ночь' }, light: '#a8b2c2', dark: '#4f5d74', coordL: '#3d4a5f', coordD: '#d3dae6' },
  { id: 'gray', name: { tr: 'Gri', en: 'Gray', ru: 'Серая' }, light: '#c4c4c4', dark: '#7f7f7f' },
  { id: 'tournament', name: { tr: 'Turnuva', en: 'Tournament', ru: 'Турнирная' }, light: '#ecebe4', dark: '#4e8a5f' },
];

export const PIECE_SETS = [
  { id: 'cburnett', name: { tr: 'Klasik', en: 'Classic', ru: 'Классика' }, shadow: true },
  { id: 'staunty', name: { tr: 'Staunty', en: 'Staunty', ru: 'Staunty' }, shadow: true },
  { id: 'gold', name: { tr: 'Altın', en: 'Gold', ru: 'Золото' }, shadow: true },
  { id: 'wood', name: { tr: 'Ahşap', en: 'Wood', ru: 'Дерево' }, shadow: true },
  { id: 'shadow', name: { tr: 'Gölgeli', en: 'Shaded', ru: 'Объёмные' }, shadow: false },
];

let currentSet = 'cburnett';

export function pieceSetId() { return currentSet; }

export function pieceUrl(code, set = currentSet) {
  return `vendor/pieces/${set}/${code}.svg`;
}

/** Temayı ve taş takımını sayfaya uygular (CSS değişkenleri). */
export function applyBoardTheme(themeId, setId) {
  const theme = BOARD_THEMES.find((x) => x.id === themeId) || BOARD_THEMES[0];
  currentSet = PIECE_SETS.some((p) => p.id === setId) ? setId : 'cburnett';
  if (typeof document === 'undefined') return;
  const st = document.documentElement.style;
  st.setProperty('--light', theme.light);
  st.setProperty('--dark', theme.dark);
  st.setProperty('--board-img', themeImage(theme));
  st.setProperty('--coord-l', theme.coordL || theme.dark);
  st.setProperty('--coord-d', theme.coordD || theme.light);
}

/**
 * Tahta dokusu: varsa yerel özel doku (imgCustom, repoda yok) üstte, yoksa varsayılan doku görünür.
 * CSS çoklu arka planda yüklenemeyen katman saydam kalır.
 */
export function themeImage(theme) {
  if (!theme.img) return 'none';
  return theme.imgCustom ? `url(${theme.imgCustom}), url(${theme.img})` : `url(${theme.img})`;
}

/** Tema önizleme kutusu için arka plan stili. */
export function swatchStyle(theme) {
  if (theme.img) return { backgroundImage: themeImage(theme) };
  return {};
}
