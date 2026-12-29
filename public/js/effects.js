// Tahta efektleri: taş kırılması, dalga, konfeti, açılış dizilişi. Hepsi Web Animations ile, bitince kendini siler.
// Düzey: 'anime' (dövüş sahneleri, bkz. battle.js) | 'full' (klasik) | 'soft' (parçacıksız) | 'off'

const REDUCED = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const canAnimate = () => typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function' && !REDUCED.matches;

/** İstenen düzeyi cihaz tercihine göre sınırlar (hareketi azalt açıksa efekt yok). */
export function effectLevel(wanted) {
  return canAnimate() ? wanted : 'off';
}

function spawn(layer, cls, style, frames, timing) {
  const el = document.createElement('i');
  el.className = cls;
  Object.assign(el.style, style);
  layer.append(el);
  el.animate(frames, { fill: 'both', ...timing });
  // Zamanlayıcıyla silinir: arka plandaki sekmede animasyon bitiş olayı gelmez, parçalar birikirdi
  setTimeout(() => el.remove(), timing.duration + (timing.delay || 0) + 60);
}

/** Kareden dışarı açılan halka. col/row: ekrandaki kare konumu (0-7). */
export function ripple(layer, [col, row], { color = 'rgba(240, 205, 138, .9)', size = 1.5, ms = 460 } = {}) {
  spawn(layer, 'fx-ring', { left: `${(col + 0.5) * 12.5}%`, top: `${(row + 0.5) * 12.5}%`, borderColor: color }, [
    { transform: 'translate(-50%, -50%) scale(.35)', opacity: 0.95 },
    { transform: `translate(-50%, -50%) scale(${size})`, opacity: 0 },
  ], { duration: ms, easing: 'cubic-bezier(.2, .7, .3, 1)' });
}

/** Alınan taşın parçaları: hamlenin geldiği yöne doğru savrulur. dir: [dx, dy] ekran yönü. */
export function shatter(layer, [col, row], { color, edge, dir = [0, 0], count = 10 }) {
  const len = Math.hypot(dir[0], dir[1]) || 1;
  const push = [dir[0] / len, dir[1] / len];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const reach = 200 + Math.random() * 260;
    const x = Math.cos(a) * reach + push[0] * 140;
    const y = Math.sin(a) * reach + push[1] * 140;
    const s = 2 + Math.random() * 2.2;
    const spin = (Math.random() - 0.5) * 540;
    spawn(layer, 'fx-chip', {
      left: `${(col + 0.5) * 12.5}%`, top: `${(row + 0.55) * 12.5}%`, width: `${s}%`, height: `${s}%`, background: `linear-gradient(0deg, ${edge}, ${color} 85%)`,
      clipPath: i % 2 ? 'polygon(50% 0, 100% 80%, 0 100%)' : 'polygon(12% 0, 100% 22%, 80% 100%, 0 72%)',
    }, [
      { transform: 'translate(-50%, -50%) rotate(0deg)', opacity: 1 },
      { transform: `translate(calc(-50% + ${x * 0.8}%), calc(-50% + ${y * 0.8}%)) rotate(${spin * 0.7}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${x}%), calc(-50% + ${y + 120}%)) rotate(${spin}deg) scale(.4)`, opacity: 0 },
    ], { duration: 420 + Math.random() * 200, easing: 'cubic-bezier(.15, .75, .4, 1)' });
  }
}

/** Kazanınca tahtanın üstünden dökülen altın varaklar. */
export function confetti(layer, count = 44) {
  const colors = ['#f0cd8a', '#d8ab62', '#fff3d6', '#a97b35', '#f7f1e5'];
  for (let i = 0; i < count; i++) {
    const drift = (Math.random() - 0.5) * 900;
    const spin = 360 + Math.random() * 720;
    const height = 1.6 + Math.random() * 1.6;
    const fall = (104 / height) * 100; // tahta boyu, varağın kendi yüksekliği cinsinden (%)
    spawn(layer, 'fx-chip', {
      left: `${Math.random() * 100}%`, top: '-3%', width: `${0.9 + Math.random() * 0.9}%`, height: `${height}%`,
      background: colors[i % colors.length], borderRadius: '1px',
    }, [
      { transform: 'translate(0, 0) rotate(0deg) rotateX(0deg)', opacity: 1 },
      { transform: `translate(${drift * 0.6}%, ${fall * 0.72}%) rotate(${spin * 0.7}deg) rotateX(${spin}deg)`, opacity: 1, offset: 0.75 },
      { transform: `translate(${drift}%, ${fall}%) rotate(${spin}deg) rotateX(${spin * 1.6}deg)`, opacity: 0 },
    ], { duration: 1500 + Math.random() * 1100, delay: Math.random() * 350, easing: 'cubic-bezier(.25, .4, .6, 1)' });
  }
}

/** Yeni oyunda taşlar sıra sıra yerine iner. items: [{el, col, row}] (el: taşın iç katmanı) */
export function dealIn(items) {
  for (const { el, col, row } of items) {
    // Arka sıra önce, sonra piyonlar; ortadan kenarlara doğru
    const back = row === 0 || row === 7 ? 0 : 90;
    el.animate([
      { transform: `translateY(${row < 4 ? -45 : 45}%) scale(.8)`, opacity: 0 },
      { transform: 'translateY(0) scale(1.05)', opacity: 1, offset: 0.7 },
      { transform: 'none', opacity: 1 },
    ], { duration: 340, delay: back + Math.abs(col - 3.5) * 34, easing: 'cubic-bezier(.2, .8, .3, 1)', fill: 'backwards' });
  }
}
