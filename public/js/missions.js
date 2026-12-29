// Günlük görevler, deneyim puanı (XP) ve seviye. İlerleme profilde saklanır; her gün üç görev seçilir.
import { getProfile, updateProfile } from './store.js';
import { seededRng, todayKey, toast } from './util.js';
import { t, L } from './i18n.js';

/** Her olayın kendi XP'si; görev ödülü bunun üstüne gelir. */
const EVENT_XP = { game: 10, win: 40, mate: 15, puzzle: 8, lesson: 25, rush: 2, mistake: 10, queen: 5, arena: 6 };

const POOL = [
  { id: 'win1', event: 'win', goal: 1, xp: 60, icon: '🏆' },
  { id: 'game2', event: 'game', goal: 2, xp: 50, icon: '⚔️' },
  { id: 'mate1', event: 'mate', goal: 1, xp: 60, icon: '💥' },
  { id: 'puzzle5', event: 'puzzle', goal: 5, xp: 50, icon: '🧩' },
  { id: 'puzzle10', event: 'puzzle', goal: 10, xp: 90, icon: '🧠' },
  { id: 'lesson1', event: 'lesson', goal: 1, xp: 50, icon: '📘' },
  { id: 'rush10', event: 'rush', goal: 10, xp: 60, icon: '⚡' },
  { id: 'queen2', event: 'queen', goal: 2, xp: 50, icon: '🗡️' },
  { id: 'arena8', event: 'arena', goal: 8, xp: 70, icon: '👑' },
  { id: 'mistake3', event: 'mistake', goal: 3, xp: 50, icon: '♻️' },
];
const ALL_DONE_XP = 100;

/** Unvanlar: bu seviyeden itibaren geçerli. */
const RANKS = [
  { from: 1, piece: '♟', name: { tr: 'Piyon', en: 'Pawn', ru: 'Пешка' } },
  { from: 4, piece: '♞', name: { tr: 'At', en: 'Knight', ru: 'Конь' } },
  { from: 8, piece: '♝', name: { tr: 'Fil', en: 'Bishop', ru: 'Слон' } },
  { from: 13, piece: '♜', name: { tr: 'Kale', en: 'Rook', ru: 'Ладья' } },
  { from: 20, piece: '♛', name: { tr: 'Vezir', en: 'Queen', ru: 'Ферзь' } },
  { from: 30, piece: '♚', name: { tr: 'Şah', en: 'King', ru: 'Король' } },
];

/** n. seviyeden sonrakine gereken XP: 100, 150, 200... */
const stepXp = (n) => 50 + n * 50;

/** Toplam XP'den seviye: {level, into, need, rank} */
export function levelOf(xp) {
  let level = 1;
  let into = Math.max(0, Math.floor(xp) || 0);
  while (into >= stepXp(level)) { into -= stepXp(level); level++; }
  return { level, into, need: stepXp(level), rank: RANKS.filter((r) => r.from <= level).pop() };
}

/** Günün üç görevi: tarihten türetilir, gün içinde değişmez; aynı olaydan iki görev gelmez. */
export function missionsFor(day) {
  const rng = seededRng(`gorev-${day}`);
  const pool = [...POOL];
  const out = [];
  while (out.length < 3) {
    const pick = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    if (!out.some((m) => m.event === pick.event)) out.push(pick);
  }
  return out;
}

/** Bugünün görevleri ve ilerlemesi. */
export function today() {
  const day = todayKey();
  const saved = getProfile().quest;
  const counts = saved?.day === day ? saved.counts : {};
  return missionsFor(day).map((m) => ({ ...m, count: Math.min(m.goal, counts[m.event] || 0), done: (counts[m.event] || 0) >= m.goal }));
}

let onLevelUp = () => {};
/** Seviye atlayınca çağrılacak sahne (app.js bağlar). */
export function setLevelUpScene(fn) { onLevelUp = fn; }

/** Oyundaki bir olayı işler: XP verir, biten görevi ve seviye atlamayı duyurur. */
export function track(event, n = 1) {
  if (!(n > 0) || !EVENT_XP[event]) return;
  const day = todayKey();
  const before = today();
  const oldLevel = levelOf(getProfile().xp).level;
  let gained = EVENT_XP[event] * n;
  updateProfile((p) => {
    if (p.quest?.day !== day) p.quest = { day, counts: {} };
    p.quest.counts[event] = (p.quest.counts[event] || 0) + n;
  });
  const after = today();
  const fresh = after.filter((m, i) => m.done && !before[i].done);
  for (const m of fresh) {
    gained += m.xp;
    toast(`${m.icon} ${t('quest.doneToast', { name: t(`quest.${m.id}`), xp: m.xp })}`, 'ach', 3200);
  }
  if (fresh.length && after.every((m) => m.done)) {
    gained += ALL_DONE_XP;
    toast(`🎁 ${t('quest.allDone', { xp: ALL_DONE_XP })}`, 'ach', 3800);
  }
  updateProfile((p) => { p.xp = (p.xp || 0) + gained; });
  const now = levelOf(getProfile().xp);
  if (now.level > oldLevel) onLevelUp({ level: now.level, piece: now.rank.piece, name: L(now.rank.name) });
}
