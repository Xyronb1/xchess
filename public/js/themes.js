// Tahta temaları ve taş takımları.

// Dokulu temalar iki türlü: 'wood' gibi tek doku + kare renk katmanı (light/dark yarı saydam) ya da
// full: true olan, karelerin kendisi çizilmiş tam tahta görseli (tools/gen-boards.mjs ile üretilir).
const full = (id, name, coordL, coordD) => ({ id, name, img: `/img/boards/${id}.jpg`, full: true, light: 'transparent', dark: 'transparent', coordL, coordD });

export const BOARD_THEMES = [
  // Ahşap
  { id: 'wood', name: { tr: 'Doğal Ahşap', en: 'Natural Wood', ru: 'Натуральное дерево' }, img: '/img/wood.jpg', imgCustom: '/img/wood-custom.jpg', light: 'rgba(255, 244, 222, 0.10)', dark: 'rgba(122, 72, 28, 0.62)', coordL: '#7a4b1f', coordD: '#f7e3c0' },
  { id: 'walnut', name: { tr: 'Ceviz', en: 'Walnut', ru: 'Орех' }, img: '/img/wood.jpg', imgCustom: '/img/wood-custom.jpg', light: 'rgba(255, 228, 186, 0.22)', dark: 'rgba(58, 30, 8, 0.74)', coordL: '#4a2a0e', coordD: '#f2d6a6' },
  full('maple', { tr: 'Akçaağaç Kakma', en: 'Maple Inlay', ru: 'Клён' }, '#7a5228', '#f3dcae'),
  full('mahogany', { tr: 'Maun', en: 'Mahogany', ru: 'Красное дерево' }, '#6e2a1a', '#f0c48e'),
  full('ebony', { tr: 'Abanoz & Fildişi', en: 'Ebony & Ivory', ru: 'Эбен и слоновая кость' }, '#3a2c24', '#eee2c8'),
  full('oak', { tr: 'Meşe', en: 'Oak', ru: 'Дуб' }, '#7a4f22', '#f3dfb6'),
  full('cherrywood', { tr: 'Kiraz Ağacı', en: 'Cherry Wood', ru: 'Вишнёвое дерево' }, '#7a2c1e', '#f5d6bc'),
  full('bamboo', { tr: 'Bambu', en: 'Bamboo', ru: 'Бамбук' }, '#6e6430', '#f3ead0'),
  full('driftwood', { tr: 'Deniz Ahşabı', en: 'Driftwood', ru: 'Плавник' }, '#5a5650', '#ece9e2'),
  // Taş ve mermer
  full('marble', { tr: 'Beyaz Mermer', en: 'White Marble', ru: 'Белый мрамор' }, '#6e7078', '#f0efeb'),
  full('verde', { tr: 'Yeşil Mermer', en: 'Verde Marble', ru: 'Зелёный мрамор' }, '#1f5a45', '#eceae4'),
  full('nero', { tr: 'Siyah & Altın Mermer', en: 'Nero Gold Marble', ru: 'Чёрный мрамор с золотом' }, '#2a2a2e', '#e9dcbf'),
  full('rosa', { tr: 'Pembe Mermer', en: 'Rosa Marble', ru: 'Розовый мрамор' }, '#a85c5c', '#f6eeea'),
  full('granite', { tr: 'Granit', en: 'Granite', ru: 'Гранит' }, '#4a4a50', '#e2e0dc'),
  full('slate', { tr: 'Arduvaz', en: 'Slate', ru: 'Сланец' }, '#3c4450', '#c8d0d4'),
  full('sandstone', { tr: 'Kumtaşı', en: 'Sandstone', ru: 'Песчаник' }, '#8a5a36', '#f0dcb8'),
  full('onyx', { tr: 'Oniks', en: 'Onyx', ru: 'Оникс' }, '#2a3a34', '#ece8da'),
  full('lapis', { tr: 'Lacivert Taşı', en: 'Lapis Lazuli', ru: 'Лазурит' }, '#22386e', '#ecebf2'),
  full('jade', { tr: 'Yeşim', en: 'Jade', ru: 'Нефрит' }, '#2e6a4c', '#eaf2e8'),
  full('travertine', { tr: 'Traverten', en: 'Travertine', ru: 'Травертин' }, '#7a6650', '#f4ecdc'),
  full('basalt', { tr: 'Bazalt', en: 'Basalt', ru: 'Базальт' }, '#3a3a3e', '#d6d6d8'),
  // Diğer malzemeler
  full('metal', { tr: 'Fırçalanmış Metal', en: 'Brushed Metal', ru: 'Шлифованный металл' }, '#4c525a', '#e2e5ea'),
  full('copper', { tr: 'Bakır', en: 'Copper', ru: 'Медь' }, '#6a3a20', '#f4e2d2'),
  full('denim', { tr: 'Kot Kumaş', en: 'Denim', ru: 'Деним' }, '#28406a', '#e8edf4'),
  full('blueprint', { tr: 'Mimari Çizim', en: 'Blueprint', ru: 'Чертёж' }, '#22467e', '#eef3fa'),
  full('leather', { tr: 'Deri', en: 'Leather', ru: 'Кожа' }, '#5a3018', '#f2d2a8'),
  full('felt', { tr: 'Çuha', en: 'Felt', ru: 'Сукно' }, '#24603f', '#efe8d0'),
  full('book', { tr: 'Kitap Gravürü', en: 'Book Diagram', ru: 'Книжная диаграмма' }, '#3a3026', '#f6efdc'),
  // Desenli
  full('iznik', { tr: 'İznik Çinisi', en: 'Iznik Tile', ru: 'Изникская плитка' }, '#24549a', '#f2f4f2'),
  full('kilim', { tr: 'Kilim', en: 'Kilim', ru: 'Килим' }, '#8e2c28', '#f3dfb8'),
  full('mosaic', { tr: 'Roma Mozaiği', en: 'Roman Mosaic', ru: 'Римская мозаика' }, '#26525f', '#f0e6ce'),
  full('terrazzo', { tr: 'Terrazzo', en: 'Terrazzo', ru: 'Терраццо' }, '#4a5e5a', '#f4f0e8'),
  full('topo', { tr: 'Arazi Haritası', en: 'Topographic Map', ru: 'Топографическая карта' }, '#5c6838', '#f4ecd2'),
  full('lava', { tr: 'Lav', en: 'Lava', ru: 'Лава' }, '#4a2a1e', '#ffc089'),
  full('glacier', { tr: 'Buzul', en: 'Glacier', ru: 'Ледник' }, '#2f6a96', '#f2fafe'),
  full('ocean', { tr: 'Okyanus', en: 'Ocean', ru: 'Океан' }, '#0f5478', '#dff6f4'),
  full('nightsky', { tr: 'Yıldızlı Gece', en: 'Starry Night', ru: 'Звёздная ночь' }, '#262e62', '#e2e6f4'),
  full('honeycomb', { tr: 'Bal Peteği', en: 'Honeycomb', ru: 'Медовые соты' }, '#8a4c08', '#fff0c0'),
  full('carbon', { tr: 'Karbon Fiber', en: 'Carbon Fiber', ru: 'Карбон' }, '#2c2e34', '#e0e3e8'),
  full('sakura', { tr: 'Kiraz Çiçeği', en: 'Cherry Blossom', ru: 'Сакура' }, '#8e4664', '#fdf0f3'),
  // Düz renkler
  { id: 'gold', name: { tr: 'Altın', en: 'Gold', ru: 'Золото' }, light: '#efdcae', dark: '#a8803f', coordL: '#8a6428', coordD: '#f7e7c2' },
  { id: 'green', name: { tr: 'Yeşil', en: 'Green', ru: 'Зелёная' }, light: '#ebecd0', dark: '#779556' },
  { id: 'brown', name: { tr: 'Kahve', en: 'Brown', ru: 'Коричневая' }, light: '#f0d9b5', dark: '#b58863' },
  { id: 'sand', name: { tr: 'Kum', en: 'Sand', ru: 'Песок' }, light: '#f5e9cc', dark: '#c9a46a' },
  { id: 'chocolate', name: { tr: 'Çikolata', en: 'Chocolate', ru: 'Шоколад' }, light: '#efd9bf', dark: '#6b4a32', coordD: '#efd9bf' },
  { id: 'blue', name: { tr: 'Mavi', en: 'Blue', ru: 'Синяя' }, light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'ice', name: { tr: 'Buz', en: 'Ice', ru: 'Лёд' }, light: '#d9e7f2', dark: '#5b88b3' },
  { id: 'navy', name: { tr: 'Lacivert', en: 'Navy', ru: 'Тёмно-синяя' }, light: '#d3dbe8', dark: '#2f4a75' },
  { id: 'teal', name: { tr: 'Turkuaz', en: 'Teal', ru: 'Бирюза' }, light: '#d7efee', dark: '#2f9a9b' },
  { id: 'mint', name: { tr: 'Nane', en: 'Mint', ru: 'Мята' }, light: '#e6f5ec', dark: '#6fbf95' },
  { id: 'forest', name: { tr: 'Orman', en: 'Forest', ru: 'Лес' }, light: '#dfe8cf', dark: '#3f6b3a' },
  { id: 'olive', name: { tr: 'Zeytin', en: 'Olive', ru: 'Оливковая' }, light: '#ecebd4', dark: '#7f8a45' },
  { id: 'tournament', name: { tr: 'Turnuva', en: 'Tournament', ru: 'Турнирная' }, light: '#ecebe4', dark: '#4e8a5f' },
  { id: 'purple', name: { tr: 'Mor', en: 'Purple', ru: 'Фиолетовая' }, light: '#e8e3f3', dark: '#8877b7' },
  { id: 'lavender', name: { tr: 'Lavanta', en: 'Lavender', ru: 'Лаванда' }, light: '#f1ebf7', dark: '#a68bc9' },
  { id: 'candy', name: { tr: 'Şeker Pembe', en: 'Candy', ru: 'Конфета' }, light: '#fbe6ef', dark: '#e48aae' },
  { id: 'coral', name: { tr: 'Mercan', en: 'Coral', ru: 'Коралл' }, light: '#f1e4d4', dark: '#d27f6a' },
  { id: 'orange', name: { tr: 'Turuncu', en: 'Orange', ru: 'Оранжевая' }, light: '#fbe5c8', dark: '#e08a3a' },
  { id: 'cherry', name: { tr: 'Kiraz', en: 'Cherry', ru: 'Вишня' }, light: '#f3dcd4', dark: '#b5525c' },
  { id: 'burgundy', name: { tr: 'Bordo', en: 'Burgundy', ru: 'Бордовая' }, light: '#ecdccc', dark: '#7d2a35', coordD: '#ecdccc' },
  { id: 'cyber', name: { tr: 'Siber', en: 'Cyber', ru: 'Кибер' }, light: '#8fdcea', dark: '#7446b0', coordL: '#4b2a80', coordD: '#c6f3fb' },
  { id: 'night', name: { tr: 'Gece', en: 'Night', ru: 'Ночь' }, light: '#a8b2c2', dark: '#4f5d74', coordL: '#3d4a5f', coordD: '#d3dae6' },
  { id: 'gray', name: { tr: 'Gri', en: 'Gray', ru: 'Серая' }, light: '#c4c4c4', dark: '#7f7f7f' },
  { id: 'walnut-flat', name: { tr: 'Ceviz Düz', en: 'Flat Walnut', ru: 'Орех (плоская)' }, light: '#e3c9a0', dark: '#8a5a3a', coordD: '#f1e0c4' },
  { id: 'steel', name: { tr: 'Çelik Mavi', en: 'Steel Blue', ru: 'Стальная' }, light: '#cfd8e2', dark: '#5f7891' },
  { id: 'emerald', name: { tr: 'Zümrüt', en: 'Emerald', ru: 'Изумруд' }, light: '#e2f0e4', dark: '#2e8b57' },
  { id: 'wine', name: { tr: 'Şarap', en: 'Wine', ru: 'Вино' }, light: '#f0dfe0', dark: '#8c3a4e', coordD: '#f0dfe0' },
  { id: 'peach', name: { tr: 'Şeftali', en: 'Peach', ru: 'Персик' }, light: '#fdebdc', dark: '#eca27a' },
  { id: 'arctic', name: { tr: 'Kutup', en: 'Arctic', ru: 'Арктика' }, light: '#f1f6f9', dark: '#9fb7c8' },
  { id: 'midnight', name: { tr: 'Gece Yarısı', en: 'Midnight', ru: 'Полночь' }, light: '#6b7a99', dark: '#2c3550', coordL: '#2c3550', coordD: '#c4cce0' },
  { id: 'sepia', name: { tr: 'Sepya', en: 'Sepia', ru: 'Сепия' }, light: '#eadfc8', dark: '#9c8061' },
  { id: 'neon', name: { tr: 'Neon Yeşil', en: 'Neon Lime', ru: 'Неон' }, light: '#f1f7d6', dark: '#6aa121' },
  { id: 'rose-gold', name: { tr: 'Rose Gold', en: 'Rose Gold', ru: 'Розовое золото' }, light: '#f6e4dc', dark: '#b7786a' },
  { id: 'terracotta', name: { tr: 'Kiremit', en: 'Terracotta', ru: 'Терракота' }, light: '#f6e2d0', dark: '#b9603c', coordD: '#fdeee0' },
  { id: 'sage', name: { tr: 'Adaçayı', en: 'Sage', ru: 'Шалфей' }, light: '#eef0e4', dark: '#94a88c' },
  { id: 'lemon', name: { tr: 'Limon', en: 'Lemon', ru: 'Лимон' }, light: '#fdf6cf', dark: '#d9b93a', coordL: '#a3861a' },
  { id: 'graphite', name: { tr: 'Grafit', en: 'Graphite', ru: 'Графит' }, light: '#8b9098', dark: '#45494f', coordL: '#33363b', coordD: '#c9ced6' },
  { id: 'plum', name: { tr: 'Mürdüm', en: 'Plum', ru: 'Слива' }, light: '#eadfe6', dark: '#6b3a5b', coordD: '#eadfe6' },
  { id: 'lagoon', name: { tr: 'Lagün', en: 'Lagoon', ru: 'Лагуна' }, light: '#fbeed6', dark: '#3fa9a4' },
  { id: 'dusk', name: { tr: 'Alacakaranlık', en: 'Dusk', ru: 'Сумерки' }, light: '#f7cfb4', dark: '#5a5a92', coordD: '#fbe0cf' },
  { id: 'flamingo', name: { tr: 'Flamingo & Lacivert', en: 'Flamingo & Navy', ru: 'Фламинго и синий' }, light: '#ffd8d3', dark: '#33507e', coordD: '#ffe4e0' },
  { id: 'contrast', name: { tr: 'Siyah & Beyaz', en: 'Black & White', ru: 'Чёрно-белая' }, light: '#f2f2f2', dark: '#3a3a3a', coordL: '#3a3a3a', coordD: '#f2f2f2' },
];

const P = (id, tr, en = tr, ru = en) => ({ id, name: { tr, en, ru }, shadow: true });
/** XR Chess'in kendi takımları (tools/gen-pieces.mjs). chips: alınan taşın kırık parçalarının rengi [beyaz, siyah] */
const OWN = (id, tr, en, ru, chips) => ({ ...P(id, tr, en, ru), chips });

/** Taş takımları: farklı modeller önce, aynı modelin renk türevleri (Altın, Ahşap, Gölgeli) sonda. */
export const PIECE_SETS = [
  P('cburnett', 'Klasik', 'Classic', 'Классика'),
  P('merida', 'Merida'),
  P('california', 'California'),
  P('cardinal', 'Cardinal'),
  P('maestro', 'Maestro'),
  P('tatiana', 'Tatiana'),
  P('staunty', 'Staunty'),
  P('chessnut', 'Chessnut'),
  P('dubrovny', 'Dubrovny'),
  P('gioco', 'Gioco'),
  P('fresca', 'Fresca'),
  P('icpieces', 'IC Pieces'),
  P('cooke', 'Cooke'),
  P('caliente', 'Caliente'),
  P('chessboart', 'ChessboArt'),
  P('mpchess', 'MP Chess'),
  P('minimal-warmth', 'Sıcak Minimal', 'Minimal Warmth', 'Тёплый минимализм'),
  P('fantasy', 'Fantastik', 'Fantasy', 'Фэнтези'),
  P('celtic', 'Kelt', 'Celtic', 'Кельтские'),
  P('spatial', 'Uzaysal', 'Spatial', 'Пространственные'),
  P('papercut', 'Kâğıt Kesme', 'Papercut', 'Вырезанные из бумаги'),
  P('totoy', 'Totoy'),
  P('kiwen-suwi', 'Kiwen Suwi'),
  P('pirouetti', 'Pirouetti'),
  P('anarcandy', 'Anarcandy'),
  P('horsey', 'Horsey'),
  P('rhosgfx', 'RhosGFX'),
  P('pixel', 'Piksel', 'Pixel', 'Пиксели'),
  P('shapes', 'Şekiller', 'Shapes', 'Фигуры-формы'),
  P('letter', 'Harfler', 'Letters', 'Буквы'),
  P('firi', 'Firi'),
  P('leipzig', 'Leipzig'),
  P('alpha', 'Alpha'),
  P('companion', 'Companion'),
  P('chess7', 'Chess7'),
  P('shahi-ivory-brown', 'Şahî', 'Shahi', 'Шахи'),
  P('xkcd', 'xkcd'),
  OWN('obsidian', 'Obsidyen & Altın', 'Obsidian & Gold', 'Обсидиан и золото', ['#efe3cb', '#d9a441']),
  OWN('ruby', 'Yakut & İnci', 'Ruby & Pearl', 'Рубин и жемчуг', ['#f3e6e4', '#b51f31']),
  OWN('sapphire', 'Safir & Gümüş', 'Sapphire & Silver', 'Сапфир и серебро', ['#dfe7f1', '#2c58bd']),
  OWN('emerald', 'Zümrüt & Fildişi', 'Emerald & Ivory', 'Изумруд и слоновая кость', ['#ece6cb', '#178058']),
  OWN('coral', 'Mercan & Gece', 'Coral & Night', 'Коралл и ночь', ['#ffd9bf', '#37497c']),
  OWN('mint', 'Nane & Vişne', 'Mint & Cherry', 'Мята и вишня', ['#c9efdc', '#a8324f']),
  OWN('mustard', 'Hardal & Grafit', 'Mustard & Graphite', 'Горчица и графит', ['#f3bf45', '#4a4f57']),
  OWN('origami', 'Origami', 'Origami', 'Оригами', ['#fffaf0', '#3c4f7c']),
  OWN('origami-ice', 'Origami Buz', 'Origami Ice', 'Оригами: лёд', ['#d9eefa', '#2a7f86']),
  OWN('origami-fire', 'Origami Ateş', 'Origami Fire', 'Оригами: огонь', ['#f3cf7e', '#b8382a']),
  OWN('medal', 'Madalyon', 'Medallion', 'Медальон', ['#d9a441', '#4a4e57']),
  OWN('medal-copper', 'Bakır Madalyon', 'Copper Medallion', 'Медный медальон', ['#e6ebe0', '#b0602f']),
  P('gold', 'Altın', 'Gold', 'Золото'),
  P('wood', 'Ahşap', 'Wood', 'Дерево'),
  { id: 'shadow', name: { tr: 'Gölgeli', en: 'Shaded', ru: 'Объёмные' }, shadow: false },
];

/** Hazır kombinler: birlikte iyi duran tahta + taş + ses paketi. */
export const COMBOS = [
  { id: 'classic', name: { tr: 'Klasik', en: 'Classic', ru: 'Классика' }, board: 'wood', pieces: 'cburnett', sound: 'notes' },
  { id: 'palace', name: { tr: 'Mermer Saray', en: 'Marble Palace', ru: 'Мраморный дворец' }, board: 'marble', pieces: 'sapphire', sound: 'marble' },
  { id: 'iznik', name: { tr: 'Çini Ustası', en: 'Tile Master', ru: 'Мастер плитки' }, board: 'iznik', pieces: 'ruby', sound: 'marble' },
  { id: 'anatolia', name: { tr: 'Anadolu', en: 'Anatolia', ru: 'Анатолия' }, board: 'kilim', pieces: 'emerald', sound: 'wood' },
  { id: 'fireice', name: { tr: 'Ateş ve Buz', en: 'Fire and Ice', ru: 'Огонь и лёд' }, board: 'lava', pieces: 'origami-ice', sound: 'velvet' },
  { id: 'polar', name: { tr: 'Kutup Seferi', en: 'Polar Expedition', ru: 'Полярная экспедиция' }, board: 'glacier', pieces: 'origami-fire', sound: 'marble' },
  { id: 'deepsea', name: { tr: 'Batık Hazine', en: 'Sunken Treasure', ru: 'Затонувшее сокровище' }, board: 'ocean', pieces: 'mustard', sound: 'velvet' },
  { id: 'stars', name: { tr: 'Yıldız Tozu', en: 'Stardust', ru: 'Звёздная пыль' }, board: 'nightsky', pieces: 'medal', sound: 'notes' },
  { id: 'hive', name: { tr: 'Arı Kovanı', en: 'Beehive', ru: 'Улей' }, board: 'honeycomb', pieces: 'obsidian', sound: 'wood' },
  { id: 'spring', name: { tr: 'Bahar', en: 'Spring', ru: 'Весна' }, board: 'sakura', pieces: 'mint', sound: 'velvet' },
  { id: 'explorer', name: { tr: 'Kâşif', en: 'Explorer', ru: 'Исследователь' }, board: 'topo', pieces: 'origami', sound: 'wood' },
  { id: 'workshop', name: { tr: 'Atölye', en: 'Workshop', ru: 'Мастерская' }, board: 'carbon', pieces: 'medal-copper', sound: 'marble' },
  { id: 'aegean', name: { tr: 'Ege', en: 'Aegean', ru: 'Эгейское море' }, board: 'mosaic', pieces: 'coral', sound: 'wood' },
  { id: 'arcade', name: { tr: 'Atari Salonu', en: 'Arcade', ru: 'Игровые автоматы' }, board: 'dusk', pieces: 'pixel', sound: 'retro' },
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

/**
 * Tema önizlemesi (2x2 kare) için arka plan: tam tahta görsellerinde sol üst 2x2 kare gösterilir,
 * böylece önizleme tahtadakiyle birebir aynıdır.
 */
export function swatchStyle(theme) {
  if (!theme.img) return {};
  if (theme.full) return { backgroundImage: themeImage(theme), backgroundSize: '400% 400%', backgroundPosition: '0 0' };
  return { backgroundImage: themeImage(theme), backgroundSize: 'cover' };
}

/**
 * Taş takımı önizlemesi için seçili tahtanın üst sırasından 4 kare (açık, koyu, açık, koyu):
 * önizlemedeki taşlar, tahtada görünecekleri zeminle gösterilir.
 */
export function squareStripStyle(theme, cellPx = 34) {
  if (theme.full) return { backgroundImage: themeImage(theme), backgroundSize: `${cellPx * 8}px ${cellPx * 8}px`, backgroundPosition: '0 0' };
  const stripes = `linear-gradient(90deg, ${theme.light} 0 25%, ${theme.dark} 25% 50%, ${theme.light} 50% 75%, ${theme.dark} 75%)`;
  return { backgroundImage: theme.img ? `${stripes}, ${themeImage(theme)}` : stripes, backgroundSize: theme.img ? '100% 100%, cover, cover' : '100% 100%', backgroundPosition: '0 0' };
}
