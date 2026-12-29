// Tam ekran kısa sahneler: açılış logosu, oyun başı kapışma (VS), seviye atlama.
// Hepsi yalnızca transform/opacity ile oynar, bitince DOM'dan kalkar; dokununca hemen geçer.
import { h } from './util.js';
import { effectLevel } from './effects.js';
import { getSettings } from './store.js';
import { liveAvatar, userAvatarEl } from './avatar.js';
import { playSound } from './sound.js';
import { t } from './i18n.js';

const level = () => effectLevel(getSettings().effects);
const POP = 'cubic-bezier(.16, 1.3, .4, 1)';
const SLIDE = 'cubic-bezier(.12, .9, .2, 1)';

/** Sahneyi süresi dolunca veya dokununca kapatır. */
function lifetime(el, ms, fade = 220) {
  return new Promise((resolve) => {
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: fade, fill: 'forwards' });
      setTimeout(() => { el.remove(); resolve(); }, fade);
    };
    el.addEventListener('pointerdown', end, { once: true });
    setTimeout(end, ms);
  });
}

/** Açılış: X belirir, altın fil ortasına çakılır, isim açılır. Oturum başına bir kez. */
export async function splash() {
  const el = document.getElementById('splash');
  if (!el) return;
  let shown = false;
  try { shown = !!sessionStorage.getItem('xchess:splash'); sessionStorage.setItem('xchess:splash', '1'); } catch { /* depolama kapalı */ }
  if (shown || ['off', 'soft'].includes(level())) { el.remove(); return; }
  const art = el.querySelector('.splash-logo');
  try { art.innerHTML = await (await fetch('img/logo.svg')).text(); } catch { el.remove(); return; }
  const x = art.querySelector('#x'); const bishop = art.querySelector('#bishop');
  const svg = art.firstElementChild;
  if (!x || !bishop) { el.remove(); return; }
  svg.animate([{ transform: 'scale(.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 300, easing: POP, fill: 'backwards' });
  // Öğelerin kendi transform niteliği var; hareket sarmalayan gruba verilir
  const lift = (node, frames, timing) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.style.transformBox = 'view-box'; g.style.transformOrigin = '50% 50%';
    node.replaceWith(g); g.append(node);
    g.animate(frames, { fill: 'backwards', ...timing });
  };
  lift(x, [{ transform: 'rotate(-90deg) scale(.2)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: 120, easing: POP });
  lift(bishop, [
    { transform: 'translateY(-70%) scale(1.7)', opacity: 0, easing: 'ease-in' },
    { transform: 'translateY(0) scale(1.05, .9)', opacity: 1, offset: 0.62 },
    { transform: 'translateY(0) scale(.97, 1.05)', opacity: 1, offset: 0.8 },
    { transform: 'none', opacity: 1 },
  ], { duration: 460, delay: 430 });
  svg.animate([{ transform: 'none' }, { transform: 'translate(-2.5%, 1.5%)' }, { transform: 'translate(2%, -1%)' }, { transform: 'none' }], { duration: 190, delay: 715 });
  const ring = el.querySelector('.splash-ring');
  ring.animate([{ transform: 'scale(.3)', opacity: 0.9 }, { transform: 'scale(2.3)', opacity: 0 }], { duration: 560, delay: 715, easing: 'cubic-bezier(.1, .8, .3, 1)', fill: 'both' });
  el.querySelector('.splash-name').animate([{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, delay: 760, easing: SLIDE, fill: 'backwards' });
  await lifetime(el, 1450);
}

/** Oyun başı: iki rakip çaprazdan girer, ortada VS patlar. host: tahtayı saran öğe. */
export function versus(host, { bot, opponent, name, rating }) {
  if (level() !== 'anime') return Promise.resolve();
  const rival = bot ? liveAvatar(bot, 104) : { el: userAvatarEl(opponent, 104), greet() {} }; // Wi-Fi rakibinin portresi yok
  const side = (cls, face, title, sub) => h('div', { class: `vs-side ${cls}` }, h('div', { class: 'vs-card' }, face, h('div', {}, h('b', {}, title), h('span', {}, sub))));
  const top = side('vs-top', rival.el, bot ? bot.name : opponent, bot ? bot.elo : '');
  const bottom = side('vs-bottom', userAvatarEl(name, 104), name, rating);
  const mark = h('div', { class: 'vs-mark' }, 'VS');
  const el = h('div', { class: 'vs-scene', role: 'presentation' }, top, bottom, h('i', { class: 'vs-cut' }), mark);
  host.append(el);
  const enter = (node, from) => node.animate([{ transform: `translateX(${from}%)` }, { transform: 'none' }], { duration: 420, easing: SLIDE, fill: 'backwards' });
  enter(top, -105); enter(bottom, 105);
  // Kartlar ağır ağır kaymaya devam eder: anime giriş hissi
  top.firstChild.animate([{ transform: 'translateX(-14%)' }, { transform: 'translateX(4%)' }], { duration: 1700, easing: SLIDE, fill: 'both' });
  bottom.firstChild.animate([{ transform: 'translateX(14%)' }, { transform: 'translateX(-4%)' }], { duration: 1700, easing: SLIDE, fill: 'both' });
  el.querySelector('.vs-cut').animate([{ transform: 'rotate(-12deg) scaleX(0)' }, { transform: 'rotate(-12deg) scaleX(1)' }], { duration: 260, delay: 300, easing: SLIDE, fill: 'both' });
  mark.animate([{ transform: 'translate(-50%, -50%) scale(3.4)', opacity: 0, easing: 'ease-in' }, { transform: 'translate(-50%, -50%) scale(.92)', opacity: 1, offset: 0.6 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: 360, delay: 340, fill: 'both' });
  setTimeout(() => { if (el.isConnected) { playSound('slam'); rival.greet(); } }, 555);
  return lifetime(el, 1750);
}

/** Seviye atlama şeridi. */
export function levelUp({ level: n, piece, name }) {
  playSound('rise');
  const el = h('div', { class: 'level-up', role: 'status' }, h('span', { class: 'lv-piece' }, piece), h('div', {}, h('b', {}, t('quest.levelUp', { n })), h('span', {}, name)));
  document.body.append(el);
  if (level() !== 'off') {
    el.animate([{ transform: 'translate(-50%, -140%) scale(.9)', opacity: 0 }, { transform: 'translate(-50%, 0) scale(1)', opacity: 1 }], { duration: 420, easing: POP });
    el.firstChild.animate([{ transform: 'rotateY(0)' }, { transform: 'rotateY(360deg)' }], { duration: 900, delay: 200, easing: 'ease-out' });
  }
  lifetime(el, 2900);
}
