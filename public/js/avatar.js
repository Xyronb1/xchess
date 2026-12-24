// Bot portreleri. Çizimler hazır WebP'dir (tools/gen-bots.mjs):
//  - avatarEl: hareketsiz; bütün botlar tek resimden (all.webp) gösterilir, liste tek doku kullanır.
//  - liveAvatar: ekranda tek tane; el sallar, göz kırpar, tepki verir. Hareket yalnızca transform ile
//    ekran kartında yapılır ve iş bitince durur: sürekli dönen animasyon yok, boştayken yük sıfır.
import { h, svgEl } from './util.js';
import { BOTS } from './data/bots.js';
import { ATLAS_COLS, LAYERS } from './avatar-layout.js';
import { effectLevel } from './effects.js';
import { getSettings } from './store.js';

const ROWS = Math.ceil(BOTS.length / ATLAS_COLS);
const INDEX = new Map(BOTS.map((b, i) => [b.id, i]));
const pct = (i, n) => `${n > 1 ? (i / (n - 1)) * 100 : 0}%`;
const animated = () => effectLevel(getSettings().effects) !== 'off';

function shell(bot, face, extra = '') {
  return h('span', { class: `avatar ${extra}` }, face, bot.country ? h('img', { class: 'flag', src: `vendor/flags/${bot.country}.svg`, alt: '' }) : null);
}

export function avatarEl(bot, size = 48) {
  const i = INDEX.get(bot.id) ?? 0;
  return shell(bot, h('span', {
    class: 'face bot-face', role: 'img', 'aria-label': bot.name,
    style: { width: `${size}px`, height: `${size}px`, backgroundPosition: `${pct(i % ATLAS_COLS, ATLAS_COLS)} ${pct(Math.floor(i / ATLAS_COLS), ROWS)}` },
  }));
}

const WAVE = [
  { transform: 'translateY(70%) rotate(14deg)', easing: 'cubic-bezier(.2, .9, .3, 1.2)' },
  { transform: 'translateY(0) rotate(-6deg)', offset: 0.18 },
  { transform: 'translateY(0) rotate(12deg)', offset: 0.32 },
  { transform: 'translateY(0) rotate(-8deg)', offset: 0.46 },
  { transform: 'translateY(0) rotate(12deg)', offset: 0.6 },
  { transform: 'translateY(0) rotate(-4deg)', offset: 0.74 },
  { transform: 'translateY(0) rotate(0)', offset: 0.82, easing: 'ease-in' },
  { transform: 'translateY(70%) rotate(14deg)' },
];
const HEAD = {
  greet: [[{ transform: 'none' }, { transform: 'rotate(5deg) translateY(-1.5%)' }, { transform: 'rotate(-3deg)' }, { transform: 'rotate(4deg) translateY(-1%)' }, { transform: 'none' }], 1700],
  happy: [[{ transform: 'none' }, { transform: 'translateY(-6%) scale(1.02, .99)' }, { transform: 'translateY(1.5%) scale(1.02, .98)' }, { transform: 'translateY(-4%)' }, { transform: 'none' }], 760],
  sad: [[{ transform: 'none' }, { transform: 'translateY(4%) rotate(-3deg)', offset: 0.35 }, { transform: 'translateY(4%) rotate(-3deg)', offset: 0.7 }, { transform: 'none' }], 1300],
  wow: [[{ transform: 'none' }, { transform: 'translateY(-7%) scale(1.04)' }, { transform: 'translateY(1%) scale(.99)' }, { transform: 'none' }], 420],
};

/**
 * Canlı portre. Dönen nesne: el (DOM), greet() el sallar, react('happy' | 'sad' | 'wow', ms) yüz ifadesi (ms 0: kalıcı).
 * Üstüne dokununca da selam verir.
 */
export function liveAvatar(bot, size = 48) {
  const src = `img/bots/${bot.id}.webp`;
  const layer = (name) => h('i', { class: name === 'back' ? 'l-back' : name === 'arm' ? 'l-arm' : 'l-head', style: { backgroundImage: `url(${src})`, backgroundPosition: `${pct(LAYERS.indexOf(name), LAYERS.length)} 0` } });
  const head = layer('idle');
  const arm = layer('arm');
  const face = h('span', { class: 'face live-face', role: 'img', 'aria-label': bot.name, style: { width: `${size}px`, height: `${size}px` }, onclick: () => { greet(); } }, layer('back'), head, arm);
  const el = shell(bot, face, 'live');
  const image = new Image();
  image.src = src;
  const ready = image.decode().catch(() => {}); // resim yoksa portre boş kalır, oyun etkilenmez

  let mood = 'idle';
  let moodTimer = 0;
  let waving = false;
  const show = (name) => { head.style.backgroundPosition = `${pct(LAYERS.indexOf(name), LAYERS.length)} 0`; };

  function setMood(name, ms) {
    clearTimeout(moodTimer);
    mood = name;
    show(name);
    if (ms) moodTimer = setTimeout(() => { mood = 'idle'; show('idle'); }, ms);
  }

  function move(kind) {
    const [frames, duration] = HEAD[kind];
    head.animate(frames, { duration, easing: 'ease-in-out' });
  }

  async function greet() {
    if (waving) return;
    waving = true;
    await ready;
    if (!animated()) { waving = false; setMood('happy', 1500); return; }
    setMood('happy', 1800);
    move('greet');
    arm.style.visibility = 'visible';
    arm.animate(WAVE, { duration: 1900 });
    // Zamanlayıcıyla biter: arka plandaki sekmede animasyon bitiş olayı gelmeyebilir
    setTimeout(() => { arm.style.visibility = ''; waving = false; }, 1900);
  }

  async function react(name, ms = 1500) {
    await ready;
    setMood(name, ms);
    if (animated()) move(name);
  }

  // Göz kırpma: birkaç saniyede bir tek kare değişir; portre ekrandan kalkınca zincir biter
  function blinkLater() {
    setTimeout(() => {
      if (!el.isConnected) return;
      if (mood === 'idle' && !document.hidden && animated()) {
        show('blink');
        setTimeout(() => { if (mood === 'idle') show('idle'); }, 130);
      }
      blinkLater();
    }, 2800 + Math.random() * 3800);
  }
  blinkLater();

  return { el, greet, react };
}

/** Kullanıcı avatarı: en fazla iki harf (kısa adlarda adın kendisi, uzunlarda baş harfler) */
export function initials(name) {
  const clean = (name || 'XC').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const raw = clean.length <= 2 ? clean : words.length > 1 ? words[0][0] + words[1][0] : clean[0];
  return raw.toLocaleUpperCase().replace(/[<>&"']/g, '');
}

let uid = 0;

export function userAvatarEl(name, size = 40) {
  const text = initials(name);
  const fontSize = text.length > 1 ? 26 : 32;
  uid++;
  return h('span', { class: 'avatar' }, svgEl(`<svg class="face" viewBox="0 0 64 64" width="${size}" height="${size}"><defs><linearGradient id="ua${uid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f0cd8a"/><stop offset="1" stop-color="#a8762f"/></linearGradient></defs><rect width="64" height="64" fill="url(#ua${uid})"/><text x="32" y="${text.length > 1 ? 41 : 44}" text-anchor="middle" font-family="Segoe UI, Arial" font-size="${fontSize}" font-weight="800" fill="#1d1406">${text}</text></svg>`));
}
