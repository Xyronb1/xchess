// Bulmaca verisinin yüklenmesi, tema isimleri ve tema antrenmanı listesi.
// Bulmacalar lichess bulmaca veritabanından (CC0) tools/import-lichess-puzzles.mjs ile seçilir.
import { getLang } from '../i18n.js';
const cache = {};

async function load(name) {
  if (!cache[name]) {
    cache[name] = fetch(`data/${name}.json`).then((r) => {
      if (!r.ok) throw new Error(`${name}.json (${r.status})`);
      return r.json();
    }).catch((err) => { delete cache[name]; throw err; });
  }
  return cache[name];
}

/** 300 bölümlük ana bulmaca listesi (kolaydan zora). */
export const loadPuzzles = () => load('puzzles');
/** Yarış ve günün bulmacası için karışık ek havuz. */
export const loadExtraPuzzles = () => load('puzzles-extra');
/** Tek bir temanın bulmacaları (puana göre sıralı). */
export const loadThemePuzzles = (id) => load(`puzzles/${id}`);

// [ad, hedef cümlesi] x [tr, en, ru]
const T = (tr, en, ru, gtr, gen, gru) => ({ name: [tr, en, ru], goal: [gtr, gen, gru] });
const FIND = ['En iyi hamleyi bul!', 'Find the best move!', 'Найдите лучший ход!'];
const F = (tr, en, ru) => T(tr, en, ru, ...FIND);

/** Tema antrenmanında gösterilen temalar, gruplar halinde. Sıra = ekrandaki sıra. */
export const THEME_GROUPS = [
  { id: 'mates', name: ['Mat bulmacaları', 'Checkmate puzzles', 'Задачи на мат'], themes: ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'] },
  { id: 'patterns', name: ['Mat kalıpları', 'Mating patterns', 'Матовые узоры'], themes: ['backRankMate', 'smotheredMate', 'anastasiaMate', 'arabianMate', 'bodenMate', 'doubleBishopMate', 'dovetailMate', 'hookMate', 'killBoxMate', 'vukovicMate'] },
  { id: 'motifs', name: ['Taktik motifleri', 'Tactical motifs', 'Тактические мотивы'], themes: ['hangingPiece', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'trappedPiece', 'sacrifice', 'deflection', 'attraction', 'capturingDefender', 'interference', 'clearance', 'xRayAttack', 'intermezzo', 'quietMove', 'defensiveMove', 'zugzwang'] },
  { id: 'attack', name: ['Saldırı', 'Attack', 'Атака'], themes: ['kingsideAttack', 'queensideAttack', 'exposedKing', 'attackingF2F7'] },
  { id: 'endgames', name: ['Oyun sonu', 'Endgames', 'Эндшпиль'], themes: ['pawnEndgame', 'rookEndgame', 'bishopEndgame', 'knightEndgame', 'queenEndgame', 'queenRookEndgame', 'promotion', 'underPromotion', 'advancedPawn'] },
  { id: 'phases', name: ['Oyun evresi ve uzunluk', 'Phase and length', 'Стадия и длина'], themes: ['opening', 'middlegame', 'endgame', 'oneMove', 'short', 'long', 'veryLong'] },
];

export const THEMES = {
  mate: F('Mat', 'Mate', 'Мат'),
  mateIn1: T('1 hamlede mat', 'Mate in 1', 'Мат в 1 ход', '1 hamlede mat et!', 'Checkmate in 1 move!', 'Поставьте мат в 1 ход!'),
  mateIn2: T('2 hamlede mat', 'Mate in 2', 'Мат в 2 хода', '2 hamlede mat et!', 'Checkmate in 2 moves!', 'Поставьте мат в 2 хода!'),
  mateIn3: T('3 hamlede mat', 'Mate in 3', 'Мат в 3 хода', '3 hamlede mat et!', 'Checkmate in 3 moves!', 'Поставьте мат в 3 хода!'),
  mateIn4: T('4 hamlede mat', 'Mate in 4', 'Мат в 4 хода', '4 hamlede mat et!', 'Checkmate in 4 moves!', 'Поставьте мат в 4 хода!'),
  mateIn5: T('5+ hamlede mat', 'Mate in 5+', 'Мат в 5+ ходов', 'Uzun bir zorunlu matı bul!', 'Find the long forced mate!', 'Найдите длинный форсированный мат!'),
  backRankMate: T('Arka yatay matı', 'Back rank mate', 'Мат по последней горизонтали', 'Arka yatayda mat et!', 'Mate on the back rank!', 'Поставьте мат по последней горизонтали!'),
  smotheredMate: T('Boğmaca mat', 'Smothered mate', 'Спёртый мат', 'Atla boğmaca mat yap!', 'Deliver a smothered mate with the knight!', 'Поставьте спёртый мат конём!'),
  anastasiaMate: T('Anastasia matı', 'Anastasia\'s mate', 'Мат Анастасии', 'At ve kale ile kenarda mat et!', 'Mate on the edge with knight and rook!', 'Поставьте мат конём и ладьёй на краю!'),
  arabianMate: T('Arap matı', 'Arabian mate', 'Арабский мат', 'At ve kale ile köşede mat et!', 'Mate in the corner with knight and rook!', 'Поставьте мат конём и ладьёй в углу!'),
  bodenMate: T('Boden matı', 'Boden\'s mate', 'Мат Бодена', 'Çapraz fillerle mat et!', 'Mate with two crossing bishops!', 'Поставьте мат двумя слонами крест-накрест!'),
  doubleBishopMate: T('Çift fil matı', 'Double bishop mate', 'Мат двумя слонами', 'İki fille mat et!', 'Mate with two bishops!', 'Поставьте мат двумя слонами!'),
  dovetailMate: T('Kırlangıç kuyruğu matı', 'Dovetail mate', 'Мат «ласточкин хвост»', 'Vezirle kırlangıç kuyruğu matı yap!', 'Deliver a dovetail mate with the queen!', 'Поставьте мат ферзём «ласточкин хвост»!'),
  hookMate: T('Kanca matı', 'Hook mate', 'Мат «крюк»', 'Kale, at ve piyonla mat et!', 'Mate with rook, knight and pawn!', 'Поставьте мат ладьёй, конём и пешкой!'),
  killBoxMate: T('Kutu matı', 'Kill box mate', 'Мат в коробке', 'Kale ve vezirle kutu matı yap!', 'Trap the king in a kill box!', 'Запри короля в «коробке» и поставь мат!'),
  vukovicMate: T('Vukoviç matı', 'Vukovic mate', 'Мат Вуковича', 'Kale ve atla mat et!', 'Mate with rook and knight!', 'Поставьте мат ладьёй и конём!'),
  hangingPiece: T('Asılı taş', 'Hanging piece', 'Висящая фигура', 'Korumasız taşı kazan!', 'Win the undefended piece!', 'Выиграйте незащищённую фигуру!'),
  fork: T('Çatal', 'Fork', 'Вилка', 'Çatalı bul: iki taşa birden saldır!', 'Find the fork: attack two pieces at once!', 'Найдите вилку: нападите на две фигуры сразу!'),
  pin: T('Açmaz', 'Pin', 'Связка', 'Açmazdan yararlan!', 'Use the pin!', 'Используйте связку!'),
  skewer: T('Şiş', 'Skewer', 'Сквозной удар', 'Şişi bul: öndeki taş kaçınca arkadakini al!', 'Find the skewer: hit the front piece, win the one behind!', 'Найдите сквозной удар!'),
  discoveredAttack: T('Açarak saldırı', 'Discovered attack', 'Вскрытое нападение', 'Bir taşı çekerek arkadaki taşla saldır!', 'Move one piece to unleash another!', 'Уведите фигуру и откройте линию для другой!'),
  doubleCheck: T('Çifte şah', 'Double check', 'Двойной шах', 'Çifte şah çek!', 'Give a double check!', 'Объявите двойной шах!'),
  trappedPiece: T('Hapsolmuş taş', 'Trapped piece', 'Пойманная фигура', 'Kaçacak yeri olmayan taşı yakala!', 'Trap the piece with no escape!', 'Поймайте фигуру, которой некуда бежать!'),
  sacrifice: T('Fedakârlık', 'Sacrifice', 'Жертва', 'Malzeme feda ederek kazan!', 'Win by sacrificing material!', 'Выиграйте с помощью жертвы!'),
  deflection: T('Saptırma', 'Deflection', 'Отвлечение', 'Savunan taşı görevinden saptır!', 'Deflect the defender from its duty!', 'Отвлеките защитника!'),
  attraction: T('Çekme', 'Attraction', 'Завлечение', 'Rakip taşı kötü bir kareye çek!', 'Lure an enemy piece onto a bad square!', 'Завлеките фигуру соперника на плохое поле!'),
  capturingDefender: T('Savunanı alma', 'Capture the defender', 'Уничтожение защиты', 'Kilit savunucuyu ortadan kaldır!', 'Remove the key defender!', 'Уничтожьте ключевого защитника!'),
  interference: T('Araya girme', 'Interference', 'Перекрытие', 'Rakip taşlar arasındaki bağlantıyı kes!', 'Cut the line between enemy pieces!', 'Перекройте линию между фигурами соперника!'),
  clearance: T('Hat açma', 'Clearance', 'Освобождение линии', 'Kendi taşını çekip yolu aç!', 'Clear a square or line for another piece!', 'Освободите поле или линию!'),
  xRayAttack: T('Röntgen saldırısı', 'X-ray attack', 'Рентген', 'Bir taşın içinden geçen saldırıyı bul!', 'Find the attack through a piece!', 'Найдите удар сквозь фигуру!'),
  intermezzo: T('Ara hamle', 'Intermezzo', 'Промежуточный ход', 'Beklenen hamleden önce daha güçlü bir ara hamle yap!', 'Insert a stronger in-between move!', 'Сделайте сильный промежуточный ход!'),
  quietMove: T('Sessiz hamle', 'Quiet move', 'Тихий ход', 'Şah ya da alma olmadan kazandıran sessiz hamleyi bul!', 'Find the quiet winning move: no check, no capture!', 'Найдите тихий выигрывающий ход!'),
  defensiveMove: T('Savunma hamlesi', 'Defensive move', 'Защитный ход', 'Kaybetmemek için tek savunmayı bul!', 'Find the only defence!', 'Найдите единственную защиту!'),
  zugzwang: T('Zugzwang', 'Zugzwang', 'Цугцванг', 'Rakibi hamle yapmak zorunda bırak!', 'Put your opponent in zugzwang!', 'Поставьте соперника в цугцванг!'),
  kingsideAttack: T('Şah kanadı saldırısı', 'Kingside attack', 'Атака на королевском фланге', 'Rok yapmış şaha saldır!', 'Attack the castled king!', 'Атакуйте рокированного короля!'),
  queensideAttack: T('Vezir kanadı saldırısı', 'Queenside attack', 'Атака на ферзевом фланге', 'Uzun rok yapmış şaha saldır!', 'Attack the queenside king!', 'Атакуйте короля на ферзевом фланге!'),
  exposedKing: T('Açık şah', 'Exposed king', 'Открытый король', 'Korunmasız şahı cezalandır!', 'Punish the exposed king!', 'Накажите открытого короля!'),
  attackingF2F7: T('f2/f7 saldırısı', 'Attacking f2/f7', 'Атака f2/f7', 'Zayıf f2/f7 karesine saldır!', 'Strike the weak f2/f7 square!', 'Ударьте по слабому полю f2/f7!'),
  pawnEndgame: F('Piyon oyun sonu', 'Pawn endgame', 'Пешечный эндшпиль'),
  rookEndgame: F('Kale oyun sonu', 'Rook endgame', 'Ладейный эндшпиль'),
  bishopEndgame: F('Fil oyun sonu', 'Bishop endgame', 'Слоновый эндшпиль'),
  knightEndgame: F('At oyun sonu', 'Knight endgame', 'Коневой эндшпиль'),
  queenEndgame: F('Vezir oyun sonu', 'Queen endgame', 'Ферзевый эндшпиль'),
  queenRookEndgame: F('Vezir ve kale oyun sonu', 'Queen and rook endgame', 'Ферзь и ладья'),
  promotion: T('Terfi', 'Promotion', 'Превращение', 'Piyonu terfi ettir!', 'Promote your pawn!', 'Проведите пешку в ферзи!'),
  underPromotion: T('Alt terfi', 'Underpromotion', 'Слабое превращение', 'Vezir dışında bir taşa terfi et!', 'Promote to something other than a queen!', 'Превратите пешку не в ферзя!'),
  advancedPawn: T('İlerlemiş piyon', 'Advanced pawn', 'Продвинутая пешка', 'İleri piyonun gücünü kullan!', 'Use the power of the advanced pawn!', 'Используйте силу продвинутой пешки!'),
  opening: F('Açılış', 'Opening', 'Дебют'),
  middlegame: F('Oyun ortası', 'Middlegame', 'Миттельшпиль'),
  endgame: F('Oyun sonu', 'Endgame', 'Эндшпиль'),
  oneMove: T('Tek hamle', 'One move', 'Один ход', 'Tek hamlede kazan!', 'Win in one move!', 'Выиграйте одним ходом!'),
  short: T('Kısa (2 hamle)', 'Short (2 moves)', 'Короткие (2 хода)', 'İki hamlelik kombinasyonu bul!', 'Find the two-move combination!', 'Найдите комбинацию в 2 хода!'),
  long: T('Uzun (3 hamle)', 'Long (3 moves)', 'Длинные (3 хода)', 'Üç hamlelik kombinasyonu bul!', 'Find the three-move combination!', 'Найдите комбинацию в 3 хода!'),
  veryLong: T('Çok uzun (4+ hamle)', 'Very long (4+ moves)', 'Очень длинные (4+ хода)', 'Uzun kombinasyonu sonuna kadar hesapla!', 'Calculate the long combination to the end!', 'Рассчитайте длинную комбинацию до конца!'),
  crushing: F('Ezici', 'Crushing', 'Сокрушительно'),
  advantage: F('Avantaj', 'Advantage', 'Преимущество'),
  equality: T('Eşitlik', 'Equality', 'Равенство', 'Kaybeden pozisyonu kurtar!', 'Save the losing position!', 'Спасите проигранную позицию!'),
  master: F('Usta oyunu', 'Master game', 'Партия мастеров'),
  masterVsMaster: F('Usta vs usta', 'Master vs master', 'Мастер против мастера'),
  superGM: F('Süper GM', 'Super GM', 'Супергроссмейстер'),
  castling: T('Rok', 'Castling', 'Рокировка', 'Rokla kazan!', 'Win with castling!', 'Выиграйте с помощью рокировки!'),
  enPassant: T('Geçerken alma', 'En passant', 'Взятие на проходе', 'Geçerken almayı kullan!', 'Use en passant!', 'Используйте взятие на проходе!'),
};

/** Tüm tema antrenmanı kimlikleri (veri üreticisi de bunu kullanır). */
export const TRAINING_THEMES = THEME_GROUPS.flatMap((g) => g.themes);

const li = () => ({ tr: 0, en: 1, ru: 2 }[getLang()] ?? 0);
export function themeLabel(theme) {
  const row = THEMES[theme];
  return row ? row.name[li()] : theme;
}
export function themeGoal(theme) {
  const row = THEMES[theme];
  return row ? row.goal[li()] : FIND[li()];
}
export const groupLabel = (g) => g.name[li()];
