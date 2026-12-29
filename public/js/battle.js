// Anime dövüş efektleri: sert iniş, rüzgar izi, kılıç darbesi, tahtada çatlak, odak çizgileri.
//
// Hafif kalması için:
//  - Bütün parçacıklar tek tuvale çizilir; döngü yalnızca efekt varken döner, bitince tuval gizlenir (boşta yük yok).
//  - Çatlaklar taşların altındaki ikinci tuvale bir kez çizilir, sonra durağan resim olarak kalır.
//  - Sarsıntı, karartma, parlama ve taş hareketi transform/opacity ile ekran kartında yapılır.
//  - Kareler gecikirse yoğunluk (parçacık sayısı + çözünürlük) kendiliğinden düşer.
// Ölçü birimi karedir: tahta 8x8, sol üst köşe (0, 0).

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (p) => 1 - (1 - p) ** 3;
const easeOut5 = (p) => 1 - (1 - p) ** 5;

export const GOLD = { core: '255, 244, 214', glow: '255, 190, 84', edge: '216, 150, 54' };
export const CRIMSON = { core: '255, 226, 220', glow: '255, 78, 62', edge: '176, 24, 30' };
export const WIND = { core: '255, 255, 255', glow: '196, 226, 255', edge: '150, 190, 235' };
export const JADE = { core: '232, 255, 240', glow: '92, 214, 150', edge: '46, 150, 98' };

// ---------- Yoğunluk ----------
const LEVELS = [1, 0.7, 0.45, 0.28];
let level = 0;
let smooth = 0;
let canRise = true;
if (typeof navigator !== 'undefined') {
  const weak = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 3;
  if (weak) level = 1;
}
const density = () => LEVELS[level];
const many = (n) => Math.max(1, Math.round(n * density()));
/** Ölçüm ve test için: şu anki yoğunluk (1 = tam). */
export const fxDensity = () => density();

// ---------- Hazır lekeler ----------
// Gölge/bulanıklık her karede hesaplanmasın diye ışık ve toz bir kez çizilir, sonra resim olarak basılır
const sprites = new Map();
function sprite(key, size, paint) {
  if (!sprites.has(key)) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    paint(c.getContext('2d'), size);
    sprites.set(key, c);
  }
  return sprites.get(key);
}
const glowOf = (rgb) => sprite(`g${rgb}`, 64, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, `rgba(${rgb}, 1)`);
  r.addColorStop(0.35, `rgba(${rgb}, .45)`);
  r.addColorStop(1, `rgba(${rgb}, 0)`);
  g.fillStyle = r;
  g.fillRect(0, 0, s, s);
});
const smoke = () => sprite('smoke', 96, (g, s) => {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU; const x = s / 2 + Math.cos(a) * s * 0.17; const y = s / 2 + Math.sin(a) * s * 0.15;
    const r = g.createRadialGradient(x, y, 0, x, y, s * 0.29);
    r.addColorStop(0, 'rgba(238, 228, 210, .3)');
    r.addColorStop(1, 'rgba(238, 228, 210, 0)');
    g.fillStyle = r;
    g.fillRect(0, 0, s, s);
  }
});

/** İşi boş zamana bırakır. */
export function whenIdle(run) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 }); else setTimeout(run, 400);
}

// ---------- Çatlak ----------
/** Merkezden dallanan kırık çizgileri. d: merkeze yol uzaklığı (0-1), çizim bu sırayla açılır. */
export function crackLines(x, y, { rays = 7, reach = 1, width = 0.07, web = false } = {}) {
  const segs = [];
  const nodes = [];
  const walk = (px, py, angle, left, w, travelled, total, depth) => {
    let [cx, cy, a, rest, go] = [px, py, angle, left, travelled];
    let zig = Math.random() < 0.5 ? -1 : 1;
    const path = [];
    while (rest > 0.05 && segs.length < 460) {
      // Uzun düz parçalar + ters yönlere kısa kırılmalar: kök değil, kırık taş görünümü
      const step = Math.min(rest, rnd(0.2, 0.46) * (0.55 + reach * 0.16));
      zig = -zig;
      a += zig * rnd(0.08, 0.5);
      const nx = cx + Math.cos(a) * step; const ny = cy + Math.sin(a) * step;
      const thin = w * (1 - 0.8 * Math.sqrt(clamp(go / total))) * rnd(0.7, 1.15); // merkezde geniş, hızla incelir
      segs.push({ x0: cx, y0: cy, x1: nx, y1: ny, w: thin, d: clamp(go / total) });
      go += step; rest -= step; cx = nx; cy = ny;
      path.push([cx, cy, go / total]);
      if (cx < -0.2 || cy < -0.2 || cx > 8.2 || cy > 8.2) break;
      if (depth < 2 && Math.random() < 0.34) walk(cx, cy, a + rnd(0.45, 0.95) * (Math.random() < 0.5 ? -1 : 1), rest * rnd(0.3, 0.6), thin * 0.65, go, total, depth + 1);
      a = angle + (a - angle) * 0.4; // ana yönünü kaybetmesin
    }
    if (depth === 0) nodes.push(path);
  };
  const turn = rnd(0, TAU);
  for (let i = 0; i < rays; i++) {
    const length = reach * rnd(0.7, 1.15);
    walk(x, y, turn + (i / rays) * TAU + rnd(-0.22, 0.22), length, width, 0, reach * 1.15, 0);
  }
  // Komşu kolları birleştiren halkalar ve aralarında ton farkı olan levhalar: kırılıp kaymış taş görünümü
  const plates = [];
  if (web) {
    nodes.forEach((path, i) => {
      const next = nodes[(i + 1) % nodes.length];
      for (let k = 0; k < Math.min(path.length, next.length, 9) - 1; k++) {
        if (Math.random() < 0.38) continue;
        plates.push({ d: clamp(path[k][2]), tone: rnd(-1, 1) * (1 - k / 11), pts: [path[k], path[k + 1], next[k + 1], next[k]] });
      }
    });
    for (let ring = 1; ring < 8; ring += 1 + (ring > 2)) {
      nodes.forEach((path, i) => {
        const next = nodes[(i + 1) % nodes.length];
        if (!path[ring] || !next[ring] || Math.random() < 0.25 + ring * 0.05) return;
        const [ax, ay, d] = path[ring]; const [bx, by] = next[ring];
        const mx = (ax + bx) / 2 + rnd(-0.15, 0.15); const my = (ay + by) / 2 + rnd(-0.15, 0.15);
        segs.push({ x0: ax, y0: ay, x1: mx, y1: my, w: width * 0.4, d: clamp(d) }, { x0: mx, y0: my, x1: bx, y1: by, w: width * 0.35, d: clamp(d + 0.05) });
      });
    }
  }
  segs.sort((p, q) => p.d - q.d);
  segs.plates = plates;
  return segs;
}

export class BattleFx {
  /** @param {{el: HTMLElement, under: HTMLElement, over: HTMLElement}} layers el: tahta, under: taşların altına eklenecek yerin öncesi, over: efekt katmanı */
  constructor({ el, under, over }) {
    this.el = el;
    this.over = over;
    this.items = [];
    this.timers = new Set();
    this.raf = 0;
    this.slow = 1;
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'fx-canvas';
    this.canvas.hidden = true;
    this.scar = document.createElement('canvas');
    this.scar.className = 'fx-scar';
    this.scar.hidden = true;
    this.dimEl = document.createElement('div');
    this.dimEl.className = 'fx-dim';
    this.flashEl = document.createElement('div');
    this.flashEl.className = 'fx-flash';
    under.after(this.scar, this.dimEl);
    over.append(this.canvas, this.flashEl);
    this.frame = this.frame.bind(this);
  }

  /** İlk vuruşta takılma olmasın: lekeler, tuvaller ve şerit yazı tipi önceden hazırlanır. */
  prepare(texts) {
    if (!this.over.isConnected) return;
    smoke();
    for (const p of [GOLD, CRIMSON, WIND]) glowOf(p.glow);
    this.fit(this.canvas);
    this.fit(this.scar);
    for (const text of texts) {
      const band = this.bandEl(text || '', 'win');
      band.style.opacity = '0.001'; // görünmez ama yazı tipi yüklenip çizilir
      this.over.append(band);
      setTimeout(() => band.remove(), 120);
    }
  }

  // ---------- Motor ----------
  /** Tuvali tahtanın boyutuna getirir (çözünürlük yoğunlukla sınırlı). */
  fit(canvas) {
    const css = this.over.clientWidth || 1;
    const px = Math.round(css * Math.min(window.devicePixelRatio || 1, level === 0 ? 2 : level === 1 ? 1.5 : 1));
    if (canvas.width !== px) { canvas.width = px; canvas.height = px; }
    const g = canvas.getContext('2d');
    g.setTransform(px / 8, 0, 0, px / 8, 0, 0);
    return g;
  }

  /** Efekt ekler. draw(g, p): p 0-1 arası ilerleme. big: sıradaki hamlede hemen kesilir. */
  add(delay, dur, draw, { big = false } = {}) {
    this.items.push({ at: performance.now() + delay * this.slow, dur: dur * this.slow, draw, big });
    if (!this.raf) {
      this.g = this.fit(this.canvas);
      this.canvas.hidden = false;
      this.prev = 0; this.late = 0; this.frames = 0;
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  after(ms, fn) {
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms * this.slow);
    this.timers.add(id);
  }

  /** Darbe anında tuvali birkaç kare dondurur (anime "impact frame"). */
  hold(delay, ms) {
    this.after(delay, () => { this.frozen = { at: performance.now(), until: performance.now() + ms * this.slow }; });
  }

  frame(real) {
    const { g } = this;
    if (this.prev) this.measure(real - this.prev);
    this.prev = real;
    let now = real;
    if (this.frozen) {
      if (real < this.frozen.until) now = this.frozen.at;
      else { // donan süre kadar bütün parçacıklar ötelenir: kaldığı yerden akar
        const lost = this.frozen.until - this.frozen.at;
        for (const it of this.items) it.at += lost;
        this.frozen = null;
      }
    }
    g.clearRect(0, 0, 8, 8);
    let busy = false;
    let keep = 0;
    for (const it of this.items) {
      const p = (now - it.at) / it.dur;
      if (p >= 1) continue;
      this.items[keep++] = it;
      busy = true;
      if (p < 0) continue;
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      it.draw(g, p);
    }
    this.items.length = keep;
    if (busy) { this.raf = requestAnimationFrame(this.frame); return; }
    this.raf = 0;
    g.clearRect(0, 0, 8, 8);
    this.canvas.hidden = true;
  }

  /** Kareler üst üste gecikiyorsa yoğunluğu bir kademe düşürür. */
  measure(gap) {
    if (gap > 250) return; // sekme arka plandaydı
    this.frames++;
    if (gap > 24) this.late++;
    if (this.frames >= 20) {
      if (this.late >= 7 && level < LEVELS.length - 1) { level++; smooth = 0; this.g = this.fit(this.canvas); }
      // Yavaşlık geçiciydiyse (motor açılışı gibi) oturumda bir kez geri yükselir; ileri geri salınmaz
      else if (this.late === 0 && level > 0 && canRise && ++smooth >= 12) { level--; smooth = 0; canRise = false; }
      this.frames = 0; this.late = 0;
    }
  }

  /** Yeni hamle geldi: büyük sahne kesilir, küçük kalıntılar kendi sönmesini bitirir. */
  settle() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    this.items = this.items.filter((it) => !it.big && it.at <= performance.now());
    this.dimAnim?.cancel();
    this.frozen = null;
    this.over.querySelectorAll('.fx-band').forEach((b) => b.remove());
    this.healScar(220);
  }

  /** Her şeyi anında siler (tahta çevrildi veya sayfa değişti). */
  clear() {
    this.settle();
    this.items = [];
    this.scar.hidden = true;
  }

  destroy() {
    this.clear();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    // Tuval belleği hemen geri verilsin
    for (const c of [this.canvas, this.scar]) { c.width = 0; c.height = 0; c.remove(); }
  }

  // ---------- Ekran kartında yürüyenler ----------
  shake(delay, strength, dur) {
    this.after(delay, () => {
      const n = 7;
      const frames = [{ transform: 'none' }];
      for (let i = 0; i < n; i++) {
        const k = strength * (1 - i / n);
        frames.push({ transform: `translate(${(i % 2 ? -1 : 1) * k * rnd(0.6, 1)}%, ${(i % 3 ? 1 : -1) * k * rnd(0.5, 1)}%)` });
      }
      frames.push({ transform: 'none' });
      this.el.animate(frames, { duration: dur * this.slow });
    });
  }

  /** Kamera darbe noktasına kısa bir an yaklaşır. */
  punch(delay, [x, y], strength, dur) {
    this.after(delay, () => {
      this.el.style.transformOrigin = `${(x / 8) * 100}% ${(y / 8) * 100}%`;
      this.el.animate([{ scale: 1 }, { scale: 1 + strength, offset: 0.12, easing: 'cubic-bezier(.2, .8, .3, 1)' }, { scale: 1 + strength * 0.55, offset: 0.55 }, { scale: 1 }], { duration: dur * this.slow });
    });
  }

  /** Tek ve yumuşak parlama (art arda yanıp sönme yok: ışığa duyarlı gözler için). */
  flash(delay, strength, rgb = '255, 250, 238') {
    this.after(delay, () => {
      this.flashEl.style.background = `rgb(${rgb})`;
      this.flashEl.animate([{ opacity: strength }, { opacity: 0 }], { duration: 240 * this.slow, easing: 'ease-out' });
    });
  }

  dim(delay, strength, hold) {
    this.after(delay, () => {
      const total = (hold + 420) * this.slow;
      this.dimAnim = this.dimEl.animate([{ opacity: 0 }, { opacity: strength, offset: 120 / (hold + 420) }, { opacity: strength, offset: hold / (hold + 420) }, { opacity: 0 }], { duration: total });
    });
  }

  bandEl(text, tone) {
    const band = document.createElement('div');
    band.className = `fx-band ${tone}`;
    const label = document.createElement('b');
    label.textContent = text;
    band.append(label);
    return band;
  }

  /** Tahtayı boydan boya geçen eğik şerit yazı. */
  band(delay, text, tone, hold = 1050) {
    if (!text) return;
    this.after(delay, () => {
      const band = this.bandEl(text, tone);
      const label = band.firstChild;
      this.over.append(band);
      const duration = (hold + 420) * this.slow;
      const opt = { duration, fill: 'both' };
      band.animate([
        { transform: 'translateY(-50%) rotate(-7deg) scaleX(0)', opacity: 1, easing: 'cubic-bezier(.1, .9, .2, 1)' },
        { transform: 'translateY(-50%) rotate(-7deg) scaleX(1)', opacity: 1, offset: 0.14 },
        { transform: 'translateY(-50%) rotate(-7deg) scaleX(1)', opacity: 1, offset: 0.82 },
        { transform: 'translateY(-50%) rotate(-7deg) scaleX(1)', opacity: 0 },
      ], opt);
      // Şeridin üstünden bir kez ışık geçer
      const shine = document.createElement('i');
      band.append(shine);
      shine.animate([{ transform: 'translateX(-120%) skewX(-24deg)' }, { transform: 'translateX(420%) skewX(-24deg)' }], { duration: 620 * this.slow, delay: 260 * this.slow, easing: 'ease-in-out', fill: 'both' });
      label.animate([
        { transform: 'translateX(-60%) scale(1.5)', opacity: 0, easing: 'cubic-bezier(.1, .9, .2, 1)' },
        { transform: 'translateX(-2%) scale(1)', opacity: 1, offset: 0.2, easing: 'linear' },
        { transform: 'translateX(2%) scale(1)', opacity: 1, offset: 0.82, easing: 'ease-in' },
        { transform: 'translateX(40%) scale(1)', opacity: 0 },
      ], opt);
      setTimeout(() => band.remove(), duration + 40);
    });
  }

  // ---------- Çatlak izi ----------
  crack(delay, x, y, opts, { dur = 260, glow = null, heal = 0 } = {}) {
    const segs = crackLines(x, y, opts);
    this.after(delay, () => {
      const g = this.fit(this.scar);
      this.healing?.cancel();
      this.healing = null;
      if (this.scar.hidden) g.clearRect(0, 0, 8, 8);
      this.scar.hidden = false;
      g.lineCap = 'round';
      let done = 0;
      const start = performance.now();
      const grow = () => {
        const p = easeOut((performance.now() - start) / (dur * this.slow));
        const from = done;
        while (done < segs.length && (segs[done].d <= p || p >= 1)) done++;
        const batch = segs.slice(from, done);
        for (const s of segs.plates) {
          if (s.drawn || s.d > p) continue;
          s.drawn = true;
          g.fillStyle = s.tone > 0 ? `rgba(255, 244, 222, ${(s.tone * 0.17).toFixed(3)})` : `rgba(10, 5, 4, ${(-s.tone * 0.24).toFixed(3)})`;
          g.beginPath();
          s.pts.forEach(([px, py], i) => { if (i) g.lineTo(px, py); else g.moveTo(px, py); });
          g.fill();
        }
        // Koyu yarık + alt kenarda ince aydınlık: oyulmuş görünür
        this.strokes(g, batch, 'rgba(255, 246, 228, .5)', 0.9, 0.014);
        this.strokes(g, batch, 'rgba(14, 7, 5, .85)', 1, 0);
        if (done < segs.length) this.growing = requestAnimationFrame(grow);
      };
      grow();
      if (glow) this.ember(segs, glow, dur);
      if (heal) this.after(dur + heal, () => this.healScar(500));
    });
  }

  /** Çatlağın içinden sızan ışık: yayılırken parlar, sonra soğuyup sönen tek çizim. */
  ember(segs, rgb, grow) {
    const steps = 6;
    const parts = Array.from({ length: steps }, () => new Path2D());
    for (const s of segs) { const q = parts[Math.min(steps - 1, Math.floor(s.d * steps))]; q.moveTo(s.x0, s.y0); q.lineTo(s.x1, s.y1); }
    const total = grow + 900;
    this.add(0, total, (g, p) => {
      const open = easeOut(clamp((p * total) / grow)) * steps;
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      parts.forEach((path, i) => {
        if (i > open) return;
        const k = clamp((1 - p) * 1.5) * (1 - (i / steps) * 0.35);
        g.globalAlpha = 0.32 * k; g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 0.15; g.stroke(path);
        g.globalAlpha = 0.95 * k; g.strokeStyle = 'rgb(255, 232, 190)'; g.lineWidth = 0.028; g.stroke(path);
      });
    }, { big: true });
  }

  strokes(g, segs, color, scale, shift) {
    g.strokeStyle = color;
    for (const s of segs) {
      g.lineWidth = Math.max(0.01, s.w * scale);
      g.beginPath();
      g.moveTo(s.x0 + shift, s.y0 + shift);
      g.lineTo(s.x1 + shift, s.y1 + shift);
      g.stroke();
    }
  }

  healScar(ms) {
    if (this.scar.hidden || this.healing) return;
    cancelAnimationFrame(this.growing);
    this.healing = this.scar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
    const mine = this.healing;
    setTimeout(() => {
      if (this.healing !== mine) return; // bu sırada yeni çatlak açıldı
      this.scar.hidden = true;
      mine.cancel();
      this.healing = null;
    }, ms + 20);
  }

  /** Kalenin vuruşu: toprak hedefe doğru yarılır. */
  fissure(delay, [x0, y0], [x1, y1]) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const n = Math.max(3, Math.round(len * 2.4));
    const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len];
    for (let i = 1; i <= n; i++) {
      const k = (i / n) * len;
      this.debris(delay + i * 22, x0 + ux * k, y0 + uy * k + 0.25, { n: 3, colors: ['#6b5844', '#c9b490'], size: 0.1, speed: 1.1, dur: 420 });
    }
    this.dash(delay, [x0, y0 + 0.2], [x1, y1 + 0.2], { w: 0.1, tone: GOLD, dur: 420 });
  }

  // ---------- Parçacıklar ----------
  ring(delay, x, y, { from = 0.2, to = 1.4, w = 0.16, tone = WIND, dur = 420, big } = {}) {
    this.add(delay, dur, (g, p) => {
      const r = from + (to - from) * easeOut5(p);
      g.globalAlpha = (1 - p) ** 1.4;
      g.strokeStyle = `rgb(${tone.core})`;
      g.lineWidth = w * (1 - p) + 0.01;
      g.beginPath(); g.ellipse(x, y, r, r * 0.94, 0, 0, TAU); g.stroke();
      g.globalAlpha *= 0.4;
      g.strokeStyle = `rgb(${tone.glow})`;
      g.lineWidth = w * 2.6 * (1 - p) + 0.01;
      g.beginPath(); g.ellipse(x, y, r, r * 0.94, 0, 0, TAU); g.stroke();
    }, { big });
  }

  /** Rüzgar izleri: merkezden dönerek açılan, iki ucu sivri ince yaylar. */
  wind(delay, x, y, { n = 8, reach = 1.7, tone = WIND, dur = 520 } = {}) {
    const turn = rnd(0, TAU);
    const count = many(n);
    const arcs = Array.from({ length: count }, (_, i) => ({ a: turn + (i / count) * TAU + rnd(-0.25, 0.25), r: rnd(0.4, 0.75), go: rnd(0.62, 1) * reach, len: rnd(0.9, 1.7), w: rnd(0.022, 0.06), late: rnd(0, 0.2), out: rnd(0.1, 0.32) }));
    const N = 9;
    this.add(delay, dur, (g, p) => {
      g.fillStyle = `rgb(${tone.core})`;
      g.strokeStyle = 'rgb(30, 38, 66)'; // açık renkli karelerde de seçilsin
      g.lineWidth = 0.022;
      for (const s of arcs) {
        const q = clamp((p - s.late) / (1 - s.late));
        if (q <= 0 || q >= 1) continue;
        const e = easeOut(q);
        const r = s.r + (s.go - s.r) * e;
        const a = s.a + e * 1.15;
        const len = s.len * Math.sin(Math.PI * clamp(0.12 + q * 0.95));
        g.beginPath();
        for (const side of [1, -1]) {
          for (let i = 0; i <= N; i++) {
            const k = side > 0 ? i / N : 1 - i / N;
            const ang = a + (k - 0.5) * len;
            const rr = r + k * s.out + side * s.w * Math.sin(Math.PI * k) * (1 - q * 0.5); // dışa açılan sarmal
            if (i || side < 0) g.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); else g.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
          }
        }
        g.closePath();
        g.globalAlpha = 0.28 * (1 - q); g.stroke();
        g.globalAlpha = 0.95 * (1 - q * q); g.fill();
      }
    });
  }

  dust(delay, x, y, { n = 8, reach = 1.1, size = 0.9, dur = 620 } = {}) {
    const img = smoke();
    const puffs = Array.from({ length: many(n) }, () => { const a = rnd(0, TAU); return { dx: Math.cos(a) * rnd(0.4, 1) * reach, dy: Math.sin(a) * rnd(0.25, 0.7) * reach, s: rnd(0.6, 1.1) * size, up: rnd(0.05, 0.3) }; });
    this.add(delay, dur, (g, p) => {
      const e = easeOut(p);
      g.globalAlpha = 0.8 * (1 - p) ** 1.5;
      for (const d of puffs) {
        const s = d.s * (0.5 + e * 0.9);
        g.drawImage(img, x + d.dx * e - s / 2, y + 0.22 + d.dy * e - d.up * p - s / 2, s, s);
      }
    });
  }

  /** Kıvılcım: yerçekimiyle düşen kısa ışık çizgileri. dir: [dx, dy] savrulma yönü. */
  sparks(delay, x, y, { n = 14, speed = 2.6, tone = GOLD, dir = [0, 0], dur = 560 } = {}) {
    const list = Array.from({ length: many(n) }, () => { const a = rnd(0, TAU); const v = rnd(0.35, 1) * speed; return { vx: Math.cos(a) * v + dir[0] * speed * 0.5, vy: Math.sin(a) * v + dir[1] * speed * 0.5 - 0.5, w: rnd(0.02, 0.05), l: rnd(0.6, 1) }; });
    this.add(delay, dur, (g, p) => {
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      const t = easeOut(p) * 0.62;
      const tail = Math.max(0, t - 0.09 * (1 - p));
      for (const s of list) {
        if (p > s.l) continue;
        const k = 1 - p / s.l;
        const gx = (q) => x + s.vx * q; const gy = (q) => y + s.vy * q + 2.2 * q * q;
        g.globalAlpha = k;
        g.strokeStyle = `rgb(${tone.glow})`;
        g.lineWidth = s.w * 2.2;
        g.beginPath(); g.moveTo(gx(tail), gy(tail)); g.lineTo(gx(t), gy(t)); g.stroke();
        g.strokeStyle = `rgb(${tone.core})`;
        g.lineWidth = s.w;
        g.stroke();
      }
    });
  }

  /** Taş veya tahta parçaları: dönerek savrulan çokgenler. */
  debris(delay, x, y, { n = 12, colors = ['#efe3cb', '#cdb892'], edge = 'rgba(20, 12, 8, .45)', speed = 2.2, size = 0.17, dir = [0, 0], dur = 680 } = {}) {
    const list = Array.from({ length: many(n) }, (_, i) => {
      const a = rnd(0, TAU); const v = rnd(0.4, 1) * speed; const sides = 3 + (i % 3);
      return { vx: Math.cos(a) * v + dir[0] * speed * 0.45, vy: Math.sin(a) * v + dir[1] * speed * 0.45 - 1.1, spin: rnd(-9, 9), s: rnd(0.45, 1) * size, c: colors[i % colors.length], pts: Array.from({ length: sides }, (_x, k) => { const q = (k / sides) * TAU + rnd(-0.3, 0.3); return [Math.cos(q) * rnd(0.7, 1), Math.sin(q) * rnd(0.6, 1)]; }) };
    });
    this.add(delay, dur, (g, p) => {
      const t = p * 0.72;
      g.globalAlpha = clamp((1 - p) * 2.6);
      g.strokeStyle = edge;
      g.lineWidth = 0.014;
      for (const s of list) {
        const cx = x + s.vx * t; const cy = y + s.vy * t + 3.6 * t * t;
        const c = Math.cos(s.spin * t); const n2 = Math.sin(s.spin * t);
        g.fillStyle = s.c;
        g.beginPath();
        s.pts.forEach(([px, py], i) => { const X = cx + (px * c - py * n2) * s.s; const Y = cy + (px * n2 + py * c) * s.s; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
        g.closePath(); g.fill(); g.stroke();
      }
    });
  }

  /** Kılıç darbesi: başı hızla ilerleyen, kuyruğu ardından kapanan sivri hilal. */
  slash(delay, x, y, { angle = 0.8, len = 2, w = 0.2, tone = WIND, dur = 380, bend = 0.22 } = {}) {
    const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
    const at = (s) => { const k = s * 2 - 1; const b = (1 - k * k) * bend * len * 0.5; return [x + ux * k * len * 0.5 - uy * b, y + uy * k * len * 0.5 + ux * b]; };
    const shape = (g, a, b, width) => {
      const N = 10;
      g.beginPath();
      for (let i = 0; i <= N; i++) { const s = a + (b - a) * (i / N); const [px, py] = at(s); const h = width * Math.sin(Math.PI * (i / N)) ; if (i) g.lineTo(px - uy * h, py + ux * h); else g.moveTo(px, py); }
      for (let i = N; i >= 0; i--) { const s = a + (b - a) * (i / N); const [px, py] = at(s); const h = width * 0.35 * Math.sin(Math.PI * (i / N)); g.lineTo(px + uy * h, py - ux * h); }
      g.closePath(); g.fill();
    };
    this.add(delay, dur, (g, p) => {
      const head = easeOut5(clamp(p / 0.38)); const tail = easeOut(clamp((p - 0.2) / 0.8));
      if (head - tail < 0.01) return;
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.5 * (1 - p * 0.6);
      g.fillStyle = `rgb(${tone.glow})`;
      shape(g, tail, head, w * 1.9);
      g.globalAlpha = 1 - p * 0.5;
      g.fillStyle = `rgb(${tone.core})`;
      shape(g, tail, head, w * (1 - p * 0.5));
    });
  }

  /** Hamle yolundaki hız çizgileri. */
  dash(delay, [x0, y0], [x1, y1], { tone = WIND, w = 0.3, dur = 360, alpha = 0.6 } = {}) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [ux, uy] = [(x1 - x0) / len, (y1 - y0) / len];
    const lines = Array.from({ length: many(7) + 1 }, (_, i) => ({ off: i ? rnd(-1, 1) * w : 0, from: rnd(0, 0.35), w: i ? rnd(0.02, 0.05) : 0.1, late: rnd(0, 0.2) }));
    this.add(delay, dur, (g, p) => {
      g.fillStyle = `rgb(${tone.core})`;
      for (const l of lines) {
        const q = clamp((p - l.late) / (1 - l.late));
        const head = easeOut(clamp(q * 2.2)); const tail = Math.max(l.from, easeOut(q));
        if (head <= tail) continue;
        g.globalAlpha = alpha * (1 - q);
        const ox = x0 - uy * l.off; const oy = y0 + ux * l.off;
        const hx = ox + ux * len * head; const hy = oy + uy * len * head;
        g.beginPath(); // kuyruk sivri, baş kalın
        g.moveTo(ox + ux * len * tail, oy + uy * len * tail);
        g.lineTo(hx - uy * l.w, hy + ux * l.w); g.lineTo(hx + uy * l.w, hy - ux * l.w);
        g.closePath(); g.fill();
      }
    });
  }

  /** Anime odak çizgileri: kenarlardan hedefe yönelen kamalar (saniyede ~20 kez değişir). */
  focus(delay, x, y, { tone = WIND, dur = 900, hole = 1.5, alpha = 0.5 } = {}) {
    const n = many(54);
    const sets = Array.from({ length: 3 }, () => Array.from({ length: n }, (_, i) => ({ a: (i / n) * TAU + rnd(-0.05, 0.05), w: rnd(0.006, 0.026), r: hole * rnd(0.9, 1.7) })));
    this.add(delay, dur, (g, p) => {
      const set = sets[Math.floor((p * dur) / 50) % 3];
      g.globalAlpha = alpha * Math.min(1, p * 8) * clamp((1 - p) * 2.5);
      g.fillStyle = `rgb(${tone.core})`;
      g.beginPath();
      for (const s of set) {
        g.moveTo(x + Math.cos(s.a) * s.r, y + Math.sin(s.a) * s.r);
        g.lineTo(x + Math.cos(s.a - s.w) * 12, y + Math.sin(s.a - s.w) * 12);
        g.lineTo(x + Math.cos(s.a + s.w) * 12, y + Math.sin(s.a + s.w) * 12);
        g.closePath();
      }
      g.fill();
    }, { big: true });
  }

  burst(delay, x, y, { tone = GOLD, size = 2, dur = 340, alpha = 0.9 } = {}) {
    const img = glowOf(tone.glow);
    this.add(delay, dur, (g, p) => {
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = alpha * (1 - p) ** 2;
      const s = size * (0.4 + easeOut(p) * 0.8);
      g.drawImage(img, x - s / 2, y - s / 2, s, s);
    });
  }

  /** Taşın arkasından yayılan, ağır dönen ışık hüzmesi (terfi). */
  rays(delay, x, y, { tone = GOLD, dur = 950, reach = 2.7, n = 11 } = {}) {
    const beams = Array.from({ length: n }, (_, i) => ({ a: (i / n) * TAU, w: rnd(0.05, 0.13), r: rnd(0.65, 1) * reach }));
    this.add(delay, dur, (g, p) => {
      const open = easeOut5(clamp(p * 2.2)); const fade = clamp((1 - p) * 1.9);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgb(${tone.glow})`;
      for (const [scale, alpha] of [[1, 0.2], [0.72, 0.26], [0.45, 0.3]]) { // üç kat: uca doğru solar
        g.globalAlpha = alpha * fade;
        g.beginPath();
        for (const b of beams) {
          const a = b.a + p * 0.55; const r = b.r * open * scale;
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(a - b.w) * r, y + Math.sin(a - b.w) * r);
          g.lineTo(x + Math.cos(a + b.w) * r, y + Math.sin(a + b.w) * r);
          g.closePath();
        }
        g.fill();
      }
    });
  }

  /** Yükselen köz (yenilgi, terfi) veya süzülen altın varak (zafer). */
  drift(delay, { n = 34, tone = GOLD, dur = 1900, up = true, x = 4, spread = 8.4, y = null } = {}) {
    const img = glowOf(tone.glow);
    const list = Array.from({ length: many(n) }, () => ({ x: x + rnd(-0.5, 0.5) * spread, y: up ? (y ?? 8.2) + rnd(-0.3, 0.6) : rnd(-3, -0.2), v: rnd(0.55, 1), sway: rnd(0, TAU), s: rnd(0.09, 0.22), w: rnd(0.05, 0.12), h: rnd(0.1, 0.2), spin: rnd(4, 11) }));
    this.add(delay, dur, (g, p) => {
      g.globalAlpha = clamp((1 - p) * 2.2) * Math.min(1, p * 6);
      if (up) {
        g.globalCompositeOperation = 'lighter';
        const lift = y === null ? 6 : 2.6;
        for (const s of list) { const k = s.s * (1 - p * 0.6); g.drawImage(img, s.x + Math.sin(s.sway + p * 5) * 0.25 - k / 2, s.y - s.v * p * lift - k / 2, k, k); }
        return;
      }
      for (const s of list) {
        const flip = Math.cos(s.sway + p * s.spin);
        g.fillStyle = flip > 0 ? `rgb(${tone.glow})` : `rgb(${tone.core})`;
        g.fillRect(s.x + Math.sin(s.sway + p * 6) * 0.4, s.y + s.v * p * 12, s.w, s.h * Math.abs(flip) + 0.015);
      }
    });
  }

  // ---------- Sahneler ----------
  /** Şah çeken taşın inişi. k: şahın konumu, T: taşın yere değdiği an (ms). */
  checkScene(T, a, b, k, type = 'Q') {
    const [x, y] = b;
    this.dash(T * 0.3, a, b);
    this.hold(T, 45);
    if (type === 'N') { // at: iki toynak darbesi
      this.ring(T + 60, x - 0.3, y + 0.2, { to: 0.9, w: 0.1, dur: 340 });
      this.ring(T + 110, x + 0.3, y + 0.2, { to: 0.9, w: 0.1, dur: 340 });
      this.dust(T + 60, x, y, { n: 7, reach: 1.5, size: 1 });
    } else if (type === 'B') { // fil: çapraz iki ışık keskisi
      this.slash(T, x, y, { angle: Math.PI / 4, len: 2.5, w: 0.09, tone: GOLD, bend: 0.05 });
      this.slash(T + 60, x, y, { angle: -Math.PI / 4, len: 2.5, w: 0.09, tone: GOLD, bend: 0.05 });
    } else if (type === 'R' && k) this.fissure(T + 30, b, k);
    else if (type === 'Q') this.rays(T, x, y, { reach: 1.9, dur: 620, n: 9 });
    this.crack(T, x, y + 0.12, { rays: 9, reach: 1.25, width: 0.06 }, { dur: 130, heal: 700 });
    this.flash(T, 0.16);
    this.ring(T, x, y, { to: 1.55 });
    this.ring(T + 70, x, y, { to: 2.3, w: 0.08, dur: 520 });
    this.wind(T, x, y, { n: 11, reach: 2.1 });
    this.dust(T, x, y, { n: 8 });
    this.debris(T, x, y + 0.2, { n: 7, colors: ['#6b5844', '#c9b490'], size: 0.1, speed: 1.8, dur: 520 });
    this.shake(T, 0.65, 260);
    if (!k) return;
    // Darbe dalgası şaha ulaşır
    const dist = Math.hypot(k[0] - x, k[1] - y) || 1;
    this.slash(T + 50, (x + k[0]) / 2, (y + k[1]) / 2, { angle: Math.atan2(k[1] - y, k[0] - x), len: dist, w: 0.09, tone: CRIMSON, dur: 340, bend: 0.06 });
    this.burst(T + 170, k[0], k[1], { tone: CRIMSON, size: 2.1, dur: 420, alpha: 0.75 });
    this.ring(T + 170, k[0], k[1], { from: 0.35, to: 0.95, w: 0.1, tone: CRIMSON, dur: 380 });
  }

  /** Taş alma. tier: 0 piyon, 1 at/fil, 2 kale, 3 vezir. chips: taş renkleri. */
  captureScene(T, a, b, tier, chips) {
    const [x, y] = b;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const dir = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const along = Math.atan2(dir[1], dir[0]);
    const angle = along + rnd(0.65, 1) * (Math.random() < 0.5 ? -1 : 1);
    this.debris(T, x, y, { n: [8, 11, 17, 18][tier], colors: chips, size: [0.14, 0.16, 0.2, 0.18][tier], dir, speed: 1.9 + tier * 0.35 });
    if (tier === 0) { this.dust(T, x, y, { n: 4, reach: 0.7, size: 0.6, dur: 420 }); return angle; }
    if (tier >= 2) this.hold(T, tier === 3 ? 70 : 40);
    if (tier >= 2) this.dash(T * 0.3, a, b);
    this.slash(T - 40, x, y, { angle, len: 1.7 + tier * 0.5, w: 0.13 + tier * 0.035, tone: tier === 3 ? GOLD : WIND });
    this.sparks(T, x, y, { n: 8 + tier * 5, dir, tone: tier === 3 ? GOLD : WIND });
    this.ring(T, x, y, { to: 1 + tier * 0.35, w: 0.08 + tier * 0.02 });
    this.shake(T, 0.25 + tier * 0.22, 180 + tier * 40);
    if (tier === 2) {
      this.dust(T, x, y, { n: 10, reach: 1.3 }); // kale: yıkılan duvar
      this.crack(T, x, y + 0.1, { rays: 6, reach: 0.95, width: 0.055 }, { dur: 130, heal: 480 });
    }
    if (tier === 3) {
      this.slash(T + 90, x, y, { angle: angle + 1.45, len: 3, w: 0.2, tone: GOLD });
      this.flash(T, 0.26, GOLD.core);
      this.punch(T, b, 0.022, 420);
      this.burst(T, x, y, { size: 3.4, dur: 420 });
      this.wind(T, x, y, { n: 7, reach: 2, tone: GOLD });
      this.focus(T - 20, x, y, { dur: 420, hole: 1.3, alpha: 0.32, tone: GOLD });
      this.crack(T, x, y + 0.1, { rays: 8, reach: 1.25, width: 0.06 }, { dur: 150, glow: GOLD.glow, heal: 620 });
    }
    return angle;
  }

  /** Mat: tahta boydan boya çatlar. won: true zafer, false yenilgi, null tarafsız. */
  mateScene(T, a, b, k, won, text) {
    const tone = won === false ? CRIMSON : GOLD;
    const [x, y] = b;
    this.dash(T * 0.3, a, b, { w: 0.4 });
    this.hold(T, 95);
    this.punch(T, b, 0.05, 900);
    this.rays(T, x, y, { tone, reach: 3.4, dur: 900, n: 13 });
    this.drift(T + 700, { tone, n: 20, x: (x + k[0]) / 2, y: y + 0.6, spread: 5, dur: 1700 }); // çatlaktan yükselen köz
    this.dim(Math.max(0, T - 110), 0.52, 1150);
    this.flash(T, 0.42, tone.core);
    this.focus(T, k[0], k[1], { dur: 1050, tone });
    this.ring(T, x, y, { to: 2.6, w: 0.24, dur: 520 });
    this.ring(T + 90, x, y, { to: 5, w: 0.14, dur: 720, tone });
    this.wind(T, x, y, { n: 14, reach: 3.1, dur: 700 });
    this.dust(T, x, y, { n: 14, reach: 2, size: 1.2, dur: 800 });
    this.debris(T, x, y, { n: 20, colors: ['#5c4a38', '#c9b490', '#8a7256'], size: 0.16, speed: 3.4, dur: 900 });
    this.sparks(T, x, y, { n: 22, speed: 4, tone, dur: 720 });
    // Kısa bir duraksamadan sonra çatlak yayılır ve kalır (sıradaki hamleye kadar)
    this.crack(T + 60, x, y + 0.1, { rays: 13, reach: 5.6, width: 0.075, web: true }, { dur: 560, glow: tone.glow });
    this.crack(T + 340, k[0], k[1] + 0.1, { rays: 9, reach: 1.6, width: 0.055, web: true }, { dur: 240, glow: tone.glow });
    this.shake(T, 1.5, 460);
    this.shake(T + 640, 0.6, 240); // şah devrildi
    this.ring(T + 640, k[0], k[1], { to: 1.9, w: 0.12, tone, dur: 520 });
    this.dust(T + 640, k[0], k[1], { n: 8, reach: 1.2 });
    this.band(T + 240, text, won === false ? 'lose' : 'win');
    if (won === true) this.drift(T + 750, { up: false, n: 46, dur: 2100 });
    else if (won === false) this.drift(T + 300, { tone: CRIMSON, n: 30 });
  }

  promoteScene(T, b) {
    const [x, y] = b;
    this.rays(T - 30, x, y);
    this.burst(T, x, y, { size: 2.6 });
    this.ring(T, x, y, { to: 1.7, tone: GOLD });
    this.drift(T + 80, { n: 16, x, y: y + 0.4, spread: 1.4, dur: 900 });
    this.sparks(T, x, y, { n: 10, speed: 1.8 });
  }

  /** Rok: şahın önünde kapanan kalkan. */
  castleScene(T, k, rook) {
    const [x, y] = k;
    this.dash(T * 0.2, rook, k, { w: 0.22, tone: GOLD });
    this.add(T, 520, (g, p) => {
      const s = 0.62 + 0.16 * easeOut5(p);
      g.globalAlpha = (1 - p) ** 1.2;
      g.strokeStyle = `rgb(${GOLD.glow})`;
      g.lineWidth = 0.09 * (1 - p) + 0.012;
      g.beginPath();
      for (let i = 0; i <= 6; i++) { const q = (i / 6) * TAU + Math.PI / 6; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(q) * s, y + Math.sin(q) * s); }
      g.closePath(); g.stroke();
      g.globalAlpha *= 0.16;
      g.fillStyle = `rgb(${GOLD.core})`;
      g.fill();
    });
    this.dust(T, x, y, { n: 5, reach: 0.8, size: 0.7 });
  }

  /** Bulmaca/ders çözüldü (mat değilse). */
  solveScene(T, b) {
    const [x, y] = b;
    this.burst(T, x, y, { tone: JADE, size: 2.2 });
    this.ring(T, x, y, { to: 1.5, tone: JADE });
    this.sparks(T, x, y, { n: 12, tone: JADE, speed: 2.1 });
  }

  /** Kısa çağrı yazısı: seri sayacı gibi (ör. "5 SERİ"). */
  callout(text, tone = 'win') { this.band(0, text, `small ${tone}`, 520); }
}

// ---------- Taş hareketleri (transform) ----------
/** Taş havaya kalkar ve T anında yere çakılır. face: taşın iç katmanı. power: 0-1. */
export function slamPiece(face, T, power, slow = 1) {
  const total = T + 230;
  const up = 16 + power * 16; const big = 1.22 + power * 0.32;
  face.animate([
    { transform: 'none', easing: 'cubic-bezier(.2, .7, .4, 1)' },
    { transform: `translateY(-${up}%) scale(${big})`, offset: (T * 0.6) / total, easing: 'ease-in' },
    { transform: `translateY(-${up * 0.8}%) scale(${big})`, offset: (T * 0.84) / total, easing: 'cubic-bezier(.7, 0, 1, .6)' },
    { transform: `translateY(3%) scale(${1.05 + power * 0.07}, ${0.9 - power * 0.08})`, offset: T / total },
    { transform: 'translateY(0) scale(.97, 1.06)', offset: (T + 100) / total },
    { transform: 'none' },
  ], { duration: total * slow });
}

/** Darbeyle yerinden zıplayan komşu taş. */
export function hopPiece(face, delay, power, slow = 1) {
  face.animate([
    { transform: 'none' }, { transform: `translateY(-${9 * power}%) rotate(${rnd(-5, 5) * power}deg)`, offset: 0.35, easing: 'ease-in' }, { transform: 'none' },
  ], { duration: 230 * slow, delay: delay * slow });
}

/** Tehdit altındaki şahın titremesi. */
export function rattlePiece(face, delay, slow = 1) {
  face.animate([0, -5, 5, -4, 4, -2, 0].map((x) => ({ transform: `translateX(${x}%)` })), { duration: 340 * slow, delay: delay * slow });
}

/** Alınan taş darbe çizgisi boyunca ikiye ayrılır; bitince el kaldırılır. */
export function splitPiece(el, T, angle, slow = 1) {
  const face = el.firstChild;
  const twin = face.cloneNode(true);
  el.append(twin);
  const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
  const [nx, ny] = [-uy, ux];
  const poly = (side) => [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([s, n]) => `${50 + ux * s * 120 + nx * n * side * 120}% ${50 + uy * s * 120 + ny * n * side * 120}%`).join(', ');
  [face, twin].forEach((half, i) => {
    const side = i ? -1 : 1;
    half.style.clipPath = `polygon(${poly(side)})`;
    half.animate([
      { transform: 'none', opacity: 1 },
      { transform: `translate(${nx * side * 9 + ux * side * 5}%, ${ny * side * 9 + uy * side * 5}%)`, opacity: 1, offset: 0.3, easing: 'ease-in' },
      { transform: `translate(${nx * side * 42 + ux * side * 16}%, ${ny * side * 30 + 38}%) rotate(${side * 34}deg)`, opacity: 0 },
    ], { duration: 460 * slow, delay: T * slow, fill: 'both' });
  });
  setTimeout(() => el.remove(), (T + 480) * slow);
}
