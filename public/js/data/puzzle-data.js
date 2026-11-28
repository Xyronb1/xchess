// Bulmaca verisinin yüklenmesi ve tema isimleri.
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
/** Ders ve yarış için ek bulmaca havuzu. */
export const loadExtraPuzzles = () => load('puzzles-extra');

const THEMES = {
  mate: ['Mat', 'Mate', 'Мат'], mateIn1: ['Mat 1', 'Mate in 1', 'Мат в 1'], mateIn2: ['Mat 2', 'Mate in 2', 'Мат в 2'],
  mateIn3: ['Mat 3', 'Mate in 3', 'Мат в 3'], mateIn4: ['Mat 4', 'Mate in 4', 'Мат в 4'], mateIn5: ['Mat 5+', 'Mate in 5+', 'Мат в 5+'],
  backRankMate: ['Arka yatay matı', 'Back rank mate', 'Мат по последней горизонтали'], smotheredMate: ['Boğmaca mat', 'Smothered mate', 'Спёртый мат'],
  fork: ['Çatal', 'Fork', 'Вилка'], pin: ['Açmaz', 'Pin', 'Связка'], skewer: ['Şiş', 'Skewer', 'Сквозной удар'],
  discoveredAttack: ['Açarak saldırı', 'Discovered attack', 'Вскрытое нападение'], doubleCheck: ['Çifte şah', 'Double check', 'Двойной шах'],
  hangingPiece: ['Asılı taş', 'Hanging piece', 'Висящая фигура'], promotion: ['Terfi', 'Promotion', 'Превращение'],
  underPromotion: ['Alt terfi', 'Underpromotion', 'Слабое превращение'], sacrifice: ['Fedakârlık', 'Sacrifice', 'Жертва'],
  quietMove: ['Sessiz hamle', 'Quiet move', 'Тихий ход'], crushing: ['Ezici', 'Crushing', 'Сокрушительно'],
  endgame: ['Oyun sonu', 'Endgame', 'Эндшпиль'], middlegame: ['Oyun ortası', 'Middlegame', 'Миттельшпиль'], opening: ['Açılış', 'Opening', 'Дебют'],
  oneMove: ['Tek hamle', 'One move', 'Один ход'], short: ['Kısa', 'Short', 'Короткая'], long: ['Uzun', 'Long', 'Длинная'], veryLong: ['Çok uzun', 'Very long', 'Очень длинная'],
};

export function themeLabel(theme) {
  const row = THEMES[theme];
  if (!row) return theme;
  return row[{ tr: 0, en: 1, ru: 2 }[getLang()] ?? 0];
}