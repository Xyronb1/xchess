// Oyun, inceleme ve analiz ekranlarının ortak parçaları.
import { h, svgEl, IS_APP } from './util.js';
import { pieceUrl, Board } from './board.js';
import { classIcon, ICONS } from './icons.js';
import { formatScore, expectedPoints } from './engine.js';
import { getSettings } from './store.js';
import { playSound } from './sound.js';
import { flagUrl } from './data/bots.js';
import { t } from './i18n.js';

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const START_COUNT = { p: 8, n: 2, b: 2, r: 2, q: 1 };

const HAPTIC_MS = { pick: 8, premove: 14, illegal: 28, slam: 34, slash: 18, slashBig: [22, 40, 30], guard: 14, rise: 20, mate: [60, 50, 110] };

/** Taşa dokunma hissi: ses, telefonda ayrıca kısa titreşim. */
function boardFeel(kind) {
  playSound(kind);
  if (IS_APP && getSettings().haptics) navigator.vibrate?.(HAPTIC_MS[kind] || 0);
}

/** Ayarlara göre yapılandırılmış tahta oluşturur. */
export function createBoard(container, opts = {}) {
  const s = getSettings();
  return new Board(container, {
    coords: s.coords, animMs: s.animMs, showDests: s.showDests, autoQueen: s.autoQueen, premove: s.premove, effects: s.effects, onFeel: boardFeel,
    labels: { mate: t('fx.mate'), mated: t('fx.mated') }, ...opts,
  });
}

/** Hamleden sonra tahtaya verilecek bilgi: son hamle ve şah altındaki kare. */
export function afterMove(chess, m) {
  return { lastMove: [m.from, m.to], check: chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null };
}

/** Alınan taşlar ve malzeme farkı (FEN'den). color: bu oyuncunun aldığı taşlar */
export function capturedFor(fen, color) {
  const placement = fen.split(' ')[0];
  const count = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const ch of placement) {
    if (!/[pnbrqPNBRQ]/.test(ch)) continue;
    const c = ch === ch.toUpperCase() ? 'w' : 'b';
    count[c][ch.toLowerCase()]++;
  }
  const opp = color === 'w' ? 'b' : 'w';
  const pieces = [];
  for (const t of ['p', 'n', 'b', 'r', 'q']) {
    const missing = Math.max(0, START_COUNT[t] - count[opp][t]);
    for (let i = 0; i < missing; i++) pieces.push(opp + t.toUpperCase());
  }
  const mat = (c) => Object.entries(count[c]).reduce((a, [t, n]) => a + VAL[t] * n, 0);
  return { pieces, diff: mat(color) - mat(opp) };
}

export function playerBar({ avatar, name, rating, flagCc, clock = false, isWhiteClock = false }) {
  const cap = h('div', { class: 'captured' });
  const clockEl = clock ? h('div', { class: `clock ${isWhiteClock ? 'white-side' : ''}` }, '--:--') : null;
  const nameEl = h('div', { class: 'pname' }, name, rating ? h('span', { class: 'rt' }, `(${rating})`) : null,
    flagCc ? h('img', { class: 'flag-inline', src: flagUrl(flagCc), alt: '', style: { marginLeft: '6px' } }) : null);
  const el = h('div', { class: 'player-bar' }, avatar, h('div', { class: 'info' }, nameEl, cap), clockEl);
  return {
    el, clockEl, nameEl,
    setCaptured(fen, color) {
      const { pieces, diff } = capturedFor(fen, color);
      cap.innerHTML = '';
      for (const p of pieces) cap.append(h('img', { src: pieceUrl(p), alt: '' }));
      if (diff > 0) cap.append(h('span', { class: 'adv' }, `+${diff}`));
    },
  };
}

export class EvalBar {
  constructor() {
    this.white = h('div', { class: 'white', style: { height: '50%' } });
    this.top = h('div', { class: 'num top' }, '');
    this.bottom = h('div', { class: 'num bottom' }, '0.0');
    this.el = h('div', { class: 'eval-bar', title: t('game.evaluation') }, this.white, this.top, this.bottom);
  }
  setFlipped(flipped) { this.el.classList.toggle('flipped', flipped); this.flipped = flipped; }
  /** score: beyaz açısından {cp, mate} */
  set(score) {
    let pct;
    if (score && score.mate === 0) pct = score.winner === 'w' ? 100 : 0;
    else pct = Math.round(expectedPoints(score) * 100);
    pct = Math.max(3, Math.min(97, pct));
    if (score && score.mate === 0) pct = score.winner === 'w' ? 100 : 0;
    this.white.style.height = `${pct}%`;
    const txt = score && score.mate === 0 ? (score.winner === 'w' ? '1-0' : '0-1') : formatScore(score, true).replace('+', '');
    const whiteAhead = pct >= 50;
    // Sayıyı önde olan tarafın renginde yaz
    const showBottom = this.flipped ? !whiteAhead : whiteAhead;
    this.top.textContent = showBottom ? '' : txt;
    this.bottom.textContent = showBottom ? txt : '';
    this.top.style.color = whiteAhead ? '#403d39' : '#fff';
    this.bottom.style.color = whiteAhead ? '#403d39' : '#fff';
  }
}

/** Hamle listesi. onSelect(ply) — ply: kaçıncı hamleden sonraki pozisyon (0 = başlangıç) */
export class MoveList {
  constructor(onSelect) {
    this.onSelect = onSelect;
    this.el = h('div', { class: 'moves' });
    this.sans = [];
    this.classes = [];
    this.current = 0;
    this.startBlack = false;
    this.startNumber = 1;
    this.drawn = []; // ekrandaki hücreler (san|sınıf)
  }
  setStart(fen) {
    const parts = fen.split(' ');
    this.startBlack = parts[1] === 'b';
    this.startNumber = Number(parts[5]) || 1;
    this.drawn = [];
    this.cellByPly = null;
    this.el.replaceChildren();
  }
  set(sans, classes = []) {
    this.sans = sans;
    this.classes = classes;
    this.render();
  }
  /** Güncel hamleyi değiştirir: liste yeniden çizilmez, yalnızca işaret taşınır (uzun oyunda akıcı). */
  setCurrent(ply) {
    if (!this.cellByPly) { this.current = ply; this.render(); return; }
    if (ply === this.current) { this.scrollToCurrent(); return; }
    this.cellByPly.get(this.current)?.classList.remove('cur');
    this.current = ply;
    this.cellByPly.get(ply)?.classList.add('cur');
    this.scrollToCurrent();
  }
  /** Yatay hamle şeridinde (Android uygulaması) güncel hamleyi ortaya getirir; yoksa son hamleye gider. */
  keepCurrentVisibleX() {
    if (this.el.scrollWidth <= this.el.clientWidth + 1) return;
    const cur = this.el.querySelector('.mv.cur');
    if (!cur) { this.el.scrollLeft = this.current === 0 ? 0 : this.el.scrollWidth; return; }
    this.el.scrollLeft = cur.offsetLeft - (this.el.clientWidth - cur.offsetWidth) / 2;
  }
  /** Yalnızca değişen satırdan sonrasını yeniden kurar: uzun oyunda her hamle bütün listeyi çizmez. */
  render() {
    this.cellByPly ??= new Map();
    const cells = this.startBlack ? [null, ...this.sans] : this.sans;
    const shift = this.startBlack ? 1 : 0;
    const keys = cells.map((san, i) => `${san}|${this.classes[i - shift] || ''}`);
    let same = 0;
    while (same < keys.length && same < this.drawn.length && keys[same] === this.drawn[same]) same++;
    const first = same === keys.length && same === this.drawn.length ? cells.length : same - (same % 2);
    this.drawn = keys;
    for (const ply of [...this.cellByPly.keys()]) if (ply + shift > first) this.cellByPly.delete(ply);
    const frag = document.createDocumentFragment();
    for (let i = first; i < cells.length; i += 2) {
      frag.append(h('div', { class: 'no' }, `${this.startNumber + i / 2}.`));
      for (let j = 0; j < 2; j++) {
        const idx = i + j - shift; // sans dizisindeki indeks
        const san = cells[i + j];
        if (san === undefined || san === null) { frag.append(h('div', { class: 'mv' }, san === null ? '...' : '')); continue; }
        const cls = this.classes[idx];
        const cell = h('div', { class: `mv ${this.current === idx + 1 ? 'cur' : ''}`, onclick: () => this.onSelect?.(idx + 1) },
          cls ? svgEl(classIcon(cls, 16)) : null, san);
        this.cellByPly.set(idx + 1, cell);
        frag.append(cell);
      }
    }
    const keep = (Math.ceil(first / 2)) * 3; // satır başına üç öğe: numara, beyaz, siyah
    while (this.el.childElementCount > keep) this.el.lastElementChild.remove();
    this.el.append(frag);
    this.scrollToCurrent();
  }
  /** Görünür kılma işi karede bir kez yapılır: her çağrıda sayfayı ölçtürmek yavaş telefonda takılma yapıyordu. */
  scrollToCurrent() {
    if (this.scrolling) return;
    this.scrolling = requestAnimationFrame(() => { this.scrolling = 0; this.scrollNow(); });
  }
  scrollNow() {
    const cur = this.cellByPly?.get(this.current);
    if (cur) {
      const parent = this.el.parentElement;
      if (parent && (cur.offsetTop < parent.scrollTop || cur.offsetTop > parent.scrollTop + parent.clientHeight - 30)) {
        parent.scrollTop = cur.offsetTop - parent.clientHeight / 2;
      }
    }
    this.keepCurrentVisibleX();
  }
}

export function navControls({ onFirst, onPrev, onNext, onLast, onFlip, extra = [], center = null }) {
  const b = (icon, title, fn) => h('button', { class: 'icon-btn', title, 'aria-label': title, onclick: fn, html: ICONS[icon] });
  return h('div', { class: 'ctrl-row' },
    b('first', t('nav.first'), onFirst), b('prev', t('nav.prev'), onPrev), center, b('next', t('nav.next'), onNext), b('last', t('nav.last'), onLast),
    onFlip ? b('flip', t('nav.flip'), onFlip) : null, ...extra);
}

/** Klavye kısayolları; temizleme fonksiyonu döndürür. */
export function bindNavKeys({ onFirst, onPrev, onNext, onLast, onFlip }) {
  const fn = (e) => {
    if (e.target instanceof Element && e.target.matches('input, textarea, select')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft') { onPrev?.(); e.preventDefault(); }
    else if (e.key === 'ArrowRight') { onNext?.(); e.preventDefault(); }
    else if (e.key === 'Home') { onFirst?.(); e.preventDefault(); }
    else if (e.key === 'End') { onLast?.(); e.preventDefault(); }
    else if (e.key === 'f' || e.key === 'F') onFlip?.();
  };
  window.addEventListener('keydown', fn);
  return () => window.removeEventListener('keydown', fn);
}

/** Değerlendirme grafiği (beyaz kazanma olasılığı). onClick(ply) */
export function evalGraph(whiteEvals, classes, onClick, current = 0) {
  const w = 600; const hgt = 90;
  const n = whiteEvals.length;
  const x = (i) => (n <= 1 ? 0 : (i / (n - 1)) * w);
  const y = (v) => hgt - v * hgt;
  let d = `M0,${hgt} `;
  whiteEvals.forEach((e, i) => { d += `L${x(i).toFixed(1)},${y(e.white).toFixed(1)} `; });
  d += `L${w},${hgt} Z`;
  let dots = '';
  const colors = { brilliant: '#26c2a3', great: '#749bbf', blunder: '#fa412d', mistake: '#ffa459', miss: '#ff7769' };
  (classes || []).forEach((c, i) => {
    if (colors[c]) dots += `<circle cx="${x(i + 1).toFixed(1)}" cy="${y(whiteEvals[i + 1].white).toFixed(1)}" r="4" fill="${colors[c]}" stroke="#fff" stroke-width="1"/>`;
  });
  const svg = svgEl(`<svg class="eval-graph" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none">
    <path d="${d}" fill="#fff"/>
    <line x1="0" y1="${hgt / 2}" x2="${w}" y2="${hgt / 2}" stroke="#888" stroke-width="1" stroke-dasharray="4 4"/>
    <line class="cursor" x1="${x(current)}" y1="0" x2="${x(current)}" y2="${hgt}" stroke="#81b64c" stroke-width="2"/>
    ${dots}
  </svg>`);
  svg.addEventListener('click', (e) => {
    const rect = svg.getBoundingClientRect();
    const ply = Math.round(((e.clientX - rect.left) / rect.width) * (n - 1));
    onClick?.(Math.max(0, Math.min(n - 1, ply)));
  });
  svg.setCursor = (ply) => {
    const line = svg.querySelector('.cursor');
    line.setAttribute('x1', x(ply)); line.setAttribute('x2', x(ply));
  };
  return svg;
}
