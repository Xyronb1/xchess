// Ayarlar, profil, oyun arşivi ve başarımlar (tarayıcının localStorage'ında saklanır).
import { storage, toast, todayKey, IS_APP } from './util.js';
import { applyBoardTheme } from './themes.js';
import { t, L } from './i18n.js';
import { PATTERNS, BOSSES } from './data/patterns.js';

const DEFAULT_SETTINGS = {
  username: 'XC',
  boardTheme: 'wood',
  pieceSet: 'cburnett',
  sound: true,
  soundPack: 'notes',
  pickSound: true,
  haptics: true,
  effects: 'anime',
  battleSound: true,
  animMs: 180,
  coords: true,
  showDests: true,
  autoQueen: false,
  premove: true,
  analysisEngine: 'full',
  reviewDepth: 14,
  confirmResign: true,
  liveCoach: true,
};

const DEFAULT_PROFILE = {
  rating: 800,
  ratingHistory: [],
  puzzleRating: 800,
  puzzleHistory: [],
  puzzles: {},
  themeTraining: {},
  lessons: {},
  rush: { m3: 0, m5: 0, survival: 0 },
  vision: { best: 0 },
  achievements: {},
  streak: { last: null, count: 0 },
  daily: { date: null, solved: false },
  stats: { wins: 0, losses: 0, draws: 0, brilliants: 0, mistakesSolved: 0 },
  beatenBots: {},
  mates: { best: {}, patterns: {}, boss: {} },
  themeStats: {},
  xp: 0,
  quest: { day: null, counts: {} },
};

let settings = { ...DEFAULT_SETTINGS, ...storage.get('settings', {}) };
// Telefonda 99 MB'lık tam NNUE motoru sürekli çalışınca arayüz takılır: uygulamada bir kez lite'a geçilir
// (kullanıcı Ayarlar'dan tekrar tam motoru seçebilir)
if (IS_APP && !storage.get('appLiteEngine', false)) {
  settings.analysisEngine = 'lite';
  storage.set('settings', settings);
  storage.set('appLiteEngine', true);
}
// 1.1.0: anime sahneleri geldi. Efektleri açık olanlar bir kez yeni düzeye geçer (sade/kapalı seçenlere dokunulmaz)
if (typeof localStorage !== 'undefined' && !storage.get('animeFx', false)) {
  if (settings.effects === 'full') { settings.effects = 'anime'; storage.set('settings', settings); }
  storage.set('animeFx', true);
}
// Eski varsayılan (160) ayar listesinde yoktu ve "Kapalı" görünüyordu
if (settings.animMs === 160) settings.animMs = DEFAULT_SETTINGS.animMs;
// Eski sürümün varsayılan adı kişiseldi: bir kez yeni varsayılana çevrilir. Sonradan bu adı seçene dokunulmaz.
if (typeof localStorage !== 'undefined' && !storage.get('nameMoved', false)) {
  if (settings.username === 'Xyron') { settings.username = DEFAULT_SETTINGS.username; storage.set('settings', settings); }
  storage.set('nameMoved', true);
}
let profile = mergeProfile(storage.get('profile', {}));

function mergeProfile(p) {
  const out = { ...structuredClone(DEFAULT_PROFILE), ...p };
  out.rush = { ...DEFAULT_PROFILE.rush, ...(p.rush || {}) };
  out.stats = { ...DEFAULT_PROFILE.stats, ...(p.stats || {}) };
  out.vision = { ...DEFAULT_PROFILE.vision, ...(p.vision || {}) };
  out.streak = { ...DEFAULT_PROFILE.streak, ...(p.streak || {}) };
  out.daily = { ...DEFAULT_PROFILE.daily, ...(p.daily || {}) };
  return out;
}

export function getSettings() { return settings; }
export function setSettings(patch) {
  settings = { ...settings, ...patch };
  storage.set('settings', settings);
  applyTheme();
}
export function applyTheme() {
  applyBoardTheme(settings.boardTheme, settings.pieceSet);
}

export function getProfile() { return profile; }
export function saveProfile() { storage.set('profile', profile); }
export function updateProfile(fn) { fn(profile); saveProfile(); }

export function resetAll() {
  for (const k of ['settings', 'profile', 'games', 'mistakes', 'retry']) storage.remove(k);
  settings = { ...DEFAULT_SETTINGS };
  profile = mergeProfile({});
}

/** Günlük aktiviteyi işler (seri sayacı). */
export function markActivity() {
  const today = todayKey();
  if (profile.streak.last === today) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  profile.streak.count = profile.streak.last === todayKey(y) ? profile.streak.count + 1 : 1;
  profile.streak.last = today;
  saveProfile();
  checkAchievements();
}

/** Elo güncellemesi. score: 1 kazanç, 0.5 beraberlik, 0 kayıp */
export function eloUpdate(rating, opp, score, k = 32) {
  const exp = 1 / (1 + Math.pow(10, (opp - rating) / 400));
  // Puan 100 altına inmez (chess.com tabanı)
  return Math.max(100, Math.round(rating + k * (score - exp)));
}

// ---- Oyun arşivi ----
export function getGames() { return storage.get('games', []); }
/** Oyun listesini kaydeder; tarayıcı kotası dolarsa eski incelemeleri ve oyunları budayarak tekrar dener. */
function storeGames(games) {
  let list = games.slice(0, 60);
  if (storage.set('games', list)) return true;
  for (let i = list.length - 1; i >= 5; i--) {
    if (list[i].review) { delete list[i].review; if (storage.set('games', list)) return true; }
  }
  while (list.length > 5) {
    list = list.slice(0, list.length - 5);
    if (storage.set('games', list)) return true;
  }
  return false;
}
export function saveGame(game) {
  const games = getGames().filter((g) => g.id !== game.id);
  games.unshift(game);
  if (!storeGames(games)) toast(t('err.storageFull'));
}
export function getGame(id) { return getGames().find((g) => g.id === id) || null; }
export function updateGame(id, patch) {
  const games = getGames();
  const g = games.find((x) => x.id === id);
  if (g) { Object.assign(g, patch); storeGames(games); }
}

// ---- Hatalarımdan öğren destesi (aralıklı tekrar) ----
export function getMistakes() { return storage.get('mistakes', []); }
export function saveMistakes(list) { storage.set('mistakes', list.slice(0, 300)); }
export function addMistakes(items) {
  const list = getMistakes();
  const known = new Set(list.map((m) => m.fen));
  let added = 0;
  for (const it of items) {
    if (known.has(it.fen)) continue;
    list.unshift({ ...it, due: Date.now(), interval: 0, streak: 0, added: Date.now() });
    known.add(it.fen);
    added++;
  }
  saveMistakes(list);
  return added;
}
/** Doğru çözülürse aralık büyür (1, 3, 7, 16 gün...), yanlışsa ertesi gün tekrar. */
export function gradeMistake(fen, correct) {
  const list = getMistakes();
  const m = list.find((x) => x.fen === fen);
  if (!m) return;
  const day = 86400000;
  if (correct) {
    m.streak += 1;
    m.interval = m.interval ? Math.round(m.interval * 2.3) : 1;
    m.due = Date.now() + m.interval * day;
    profile.stats.mistakesSolved += 1;
    saveProfile();
  } else {
    m.streak = 0;
    m.interval = 0;
    m.due = Date.now() + day / 2;
  }
  saveMistakes(list);
  checkAchievements();
}

// ---- Yanlış çözülen bulmacalar (aralıklı tekrar) ve tema karnesi ----
const HOUR = 3600000;
const RETRY_STEPS = [24 * HOUR, 72 * HOUR]; // iki başarılı tekrar arası; üçüncüde kuyruktan çıkar

export function getRetries() { return storage.get('retry', []); }
export const dueRetries = () => getRetries().filter((r) => r.due <= Date.now()).sort((a, b) => a.due - b.due);

/** Yanlış yapılan bulmacayı kuyruğa alır (yarım saat sonra çıkar). */
export function addRetry({ id, fen, moves, rating, themes }) {
  if (!id) return;
  const list = getRetries().filter((r) => r.id !== id);
  list.unshift({ id, fen, moves, rating, themes, step: 0, due: Date.now() + HOUR / 2 });
  storage.set('retry', list.slice(0, 120));
}

export function gradeRetry(id, ok) {
  const list = getRetries();
  const item = list.find((r) => r.id === id);
  if (!item) return;
  if (ok && item.step >= RETRY_STEPS.length) { storage.set('retry', list.filter((r) => r !== item)); return; }
  item.due = Date.now() + (ok ? RETRY_STEPS[item.step] : 12 * HOUR);
  item.step = ok ? item.step + 1 : 0;
  storage.set('retry', list);
}

/** Çözülen/kaçırılan bulmacanın temalarını karneye işler. */
export function noteThemes(themes, ok) {
  if (!themes?.length) return;
  updateProfile((p) => {
    p.themeStats = p.themeStats || {};
    for (const th of themes) {
      const s = p.themeStats[th] || { s: 0, n: 0 };
      p.themeStats[th] = { s: s.s + (ok ? 1 : 0), n: s.n + 1 };
    }
  });
}

/** Başarı oranına göre temalar (zayıftan güçlüye). allowed: sayılacak temalar, min: en az deneme. */
export function themeRates(allowed, min = 4) {
  return Object.entries(profile.themeStats || {}).filter(([th, s]) => s.n >= min && allowed.includes(th))
    .map(([th, s]) => ({ theme: th, n: s.n, rate: s.s / s.n })).sort((a, b) => a.rate - b.rate || b.n - a.n);
}

// ---- Başarımlar ----
export const ACHIEVEMENTS = [
  { id: 'first_win', icon: '🏆', name: { tr: 'İlk Zafer', en: 'First Victory', ru: 'Первая победа' }, desc: { tr: 'Bir botu yen', en: 'Beat a bot', ru: 'Победи бота' } },
  { id: 'beat_1000', icon: '🥉', name: { tr: 'Kulüp Oyuncusu', en: 'Club Player', ru: 'Клубный игрок' }, desc: { tr: '1000+ Elo bir botu yen', en: 'Beat a 1000+ bot', ru: 'Победи бота 1000+' } },
  { id: 'beat_1500', icon: '🥈', name: { tr: 'Turnuva Oyuncusu', en: 'Tournament Player', ru: 'Турнирный игрок' }, desc: { tr: '1500+ Elo bir botu yen', en: 'Beat a 1500+ bot', ru: 'Победи бота 1500+' } },
  { id: 'beat_2000', icon: '🥇', name: { tr: 'Uzman', en: 'Expert', ru: 'Эксперт' }, desc: { tr: '2000+ Elo bir botu yen', en: 'Beat a 2000+ bot', ru: 'Победи бота 2000+' } },
  { id: 'beat_2500', icon: '👑', name: { tr: 'Büyükusta Avcısı', en: 'GM Hunter', ru: 'Охотник на гроссмейстеров' }, desc: { tr: '2500+ Elo bir botu yen', en: 'Beat a 2500+ bot', ru: 'Победи бота 2500+' } },
  { id: 'beat_xyrox', icon: '🤖', name: { tr: 'Makineyi Yenen', en: 'Machine Slayer', ru: 'Победитель машины' }, desc: { tr: 'XR Chess Engine\'i yen', en: 'Beat XR Chess Engine', ru: 'Победи XR Chess Engine' } },
  { id: 'world_tour', icon: '🌍', name: { tr: 'Dünya Turu', en: 'World Tour', ru: 'Кругосветка' }, desc: { tr: '10 farklı ülkeden bot yen', en: 'Beat bots from 10 countries', ru: 'Победи ботов из 10 стран' } },
  { id: 'brilliant', icon: '💎', name: { tr: 'Parlak Zihin', en: 'Brilliant Mind', ru: 'Блестящий ум' }, desc: { tr: 'Bir Brilliant hamle yap', en: 'Play a Brilliant move', ru: 'Сделай блестящий ход' } },
  { id: 'accuracy_90', icon: '🎯', name: { tr: 'Keskin Nişancı', en: 'Sharpshooter', ru: 'Снайпер' }, desc: { tr: 'Bir oyunda %90+ isabet', en: '90%+ accuracy in a game', ru: 'Точность 90%+ в партии' } },
  { id: 'puzzles_10', icon: '🧩', name: { tr: 'Bulmaca Çırağı', en: 'Puzzle Apprentice', ru: 'Ученик задач' }, desc: { tr: '10 bulmaca çöz', en: 'Solve 10 puzzles', ru: 'Реши 10 задач' } },
  { id: 'puzzles_100', icon: '🧠', name: { tr: 'Bulmaca Ustası', en: 'Puzzle Master', ru: 'Мастер задач' }, desc: { tr: '100 bulmaca çöz', en: 'Solve 100 puzzles', ru: 'Реши 100 задач' } },
  { id: 'puzzles_300', icon: '🌟', name: { tr: 'Bulmaca Efsanesi', en: 'Puzzle Legend', ru: 'Легенда задач' }, desc: { tr: '300 bulmacanın hepsini çöz', en: 'Solve all 300 puzzles', ru: 'Реши все 300 задач' } },
  { id: 'lessons_10', icon: '📘', name: { tr: 'Öğrenci', en: 'Student', ru: 'Студент' }, desc: { tr: '10 ders bitir', en: 'Finish 10 lessons', ru: 'Пройди 10 уроков' } },
  { id: 'lessons_100', icon: '🎓', name: { tr: 'Mezun', en: 'Graduate', ru: 'Выпускник' }, desc: { tr: '100 ders bitir', en: 'Finish 100 lessons', ru: 'Пройди 100 уроков' } },
  { id: 'lessons_250', icon: '🏛️', name: { tr: 'Profesör', en: 'Professor', ru: 'Профессор' }, desc: { tr: '250 ders bitir', en: 'Finish 250 lessons', ru: 'Пройди 250 уроков' } },
  { id: 'rush_15', icon: '⚡', name: { tr: 'Şimşek', en: 'Lightning', ru: 'Молния' }, desc: { tr: 'Bulmaca Yarışında 15+ puan', en: '15+ in Puzzle Rush', ru: '15+ в штурме задач' } },
  { id: 'rush_30', icon: '🌩️', name: { tr: 'Fırtına', en: 'Storm', ru: 'Буря' }, desc: { tr: 'Bulmaca Yarışında 30+ puan', en: '30+ in Puzzle Rush', ru: '30+ в штурме задач' } },
  { id: 'streak_7', icon: '🔥', name: { tr: 'Ateşli Hafta', en: 'Hot Week', ru: 'Жаркая неделя' }, desc: { tr: '7 gün üst üste oyna', en: 'Play 7 days in a row', ru: 'Играй 7 дней подряд' } },
  { id: 'vision_20', icon: '👁️', name: { tr: 'Kartal Göz', en: 'Eagle Eye', ru: 'Орлиный глаз' }, desc: { tr: 'Görüş antrenmanında 20+ puan', en: '20+ in Vision training', ru: '20+ в тренировке зрения' } },
  { id: 'mistakes_10', icon: '♻️', name: { tr: 'Hatalardan Ders', en: 'Learning from Mistakes', ru: 'Уроки ошибок' }, desc: { tr: 'Kendi hatalarından 10 bulmaca çöz', en: 'Solve 10 of your own mistakes', ru: 'Реши 10 своих ошибок' } },
  { id: 'mate_ladder', icon: '🪜', name: { tr: 'Merdiven Ustası', en: 'Ladder Master', ru: 'Мастер лестницы' }, desc: { tr: 'Mat merdiveninde 5. kata çık', en: 'Reach floor 5 of the mate ladder', ru: 'Дойди до 5 этажа матовой лестницы' } },
  { id: 'mate_atlas', icon: '🗺️', name: { tr: 'Mat Kaşifi', en: 'Mate Explorer', ru: 'Исследователь матов' }, desc: { tr: 'Atlastaki bütün mat kalıplarını öğren', en: 'Learn every pattern in the mate atlas', ru: 'Выучи все узоры матового атласа' } },
  { id: 'mate_boss', icon: '⚔️', name: { tr: 'Son Vuruş', en: 'Finisher', ru: 'Завершитель' }, desc: { tr: 'Motora karşı bütün matları tamamla', en: 'Finish every mate against the engine', ru: 'Поставь все маты против движка' } },
];
export function checkAchievements() {
  const p = profile;
  const solved = Object.values(p.puzzles).filter((x) => x.solved).length;
  const lessons = Object.keys(p.lessons).length;
  const beaten = Object.values(p.beatenBots);
  const maxBeaten = beaten.reduce((m, b) => Math.max(m, b.elo), 0);
  const countries = new Set(beaten.map((b) => b.country).filter((c) => c !== 'global'));
  const rushBest = Math.max(p.rush.m3, p.rush.m5, p.rush.survival);
  const cond = {
    first_win: beaten.length > 0,
    beat_1000: maxBeaten >= 1000,
    beat_1500: maxBeaten >= 1500,
    beat_2000: maxBeaten >= 2000,
    beat_2500: maxBeaten >= 2500,
    beat_xyrox: !!p.beatenBots.xyrox,
    world_tour: countries.size >= 10,
    brilliant: p.stats.brilliants > 0,
    accuracy_90: !!p.stats.bestAccuracy && p.stats.bestAccuracy >= 90,
    puzzles_10: solved >= 10,
    puzzles_100: solved >= 100,
    puzzles_300: solved >= 300,
    lessons_10: lessons >= 10,
    lessons_100: lessons >= 100,
    lessons_250: lessons >= 250,
    rush_15: rushBest >= 15,
    rush_30: rushBest >= 30,
    streak_7: p.streak.count >= 7,
    vision_20: p.vision.best >= 20,
    mistakes_10: p.stats.mistakesSolved >= 10,
    mate_ladder: (p.mates?.best?.ladder || 0) >= 5,
    mate_atlas: Object.keys(p.mates?.patterns || {}).length >= PATTERNS.length,
    mate_boss: Object.keys(p.mates?.boss || {}).length >= BOSSES.length,
  };
  let changed = false;
  for (const a of ACHIEVEMENTS) {
    if (cond[a.id] && !p.achievements[a.id]) {
      p.achievements[a.id] = Date.now();
      changed = true;
      toast(`${a.icon} ${t('ach.unlocked')}: ${L(a.name)}`, 'ach', 4000);
    }
  }
  if (changed) saveProfile();
}
