// Etkileşimli satranç tahtası: sürükle-bırak, tıkla-oyna, ok çizme, terfi, ön hamle, rozetler.
import { classIcon } from './icons.js';
import { pieceUrl, PIECE_SETS, pieceSetId } from './themes.js';

export { pieceUrl };
const FILES = 'abcdefgh';

/** FEN'in taş yerleşimini {kare: 'wP'} haritasına çevirir. */
export function parsePlacement(fen) {
  const map = new Map();
  const rows = fen.split(' ')[0].split('/');
  for (let r = 0; r < 8; r++) {
    let f = 0;
    for (const ch of rows[r] || '') {
      if (/\d/.test(ch)) { f += Number(ch); continue; }
      const color = ch === ch.toUpperCase() ? 'w' : 'b';
      map.set(FILES[f] + (8 - r), color + ch.toUpperCase());
      f++;
    }
  }
  return map;
}

const fileOf = (sq) => FILES.indexOf(sq[0]);
const rankOf = (sq) => Number(sq[1]) - 1;

/** Ön hamle için geometrik hedefler (engeller yok sayılır). */
function premoveDests(code, sq) {
  const f = fileOf(sq); const r = rankOf(sq);
  const out = [];
  const add = (nf, nr) => { if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) out.push(FILES[nf] + (nr + 1)); };
  const type = code[1]; const white = code[0] === 'w';
  const rays = (dirs) => { for (const [df, dr] of dirs) for (let i = 1; i < 8; i++) add(f + df * i, r + dr * i); };
  const diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const ortho = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  if (type === 'P') {
    const d = white ? 1 : -1;
    add(f, r + d); add(f - 1, r + d); add(f + 1, r + d);
    if ((white && r === 1) || (!white && r === 6)) add(f, r + 2 * d);
  } else if (type === 'N') {
    for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) add(f + a, r + b);
  } else if (type === 'B') rays(diag);
  else if (type === 'R') rays(ortho);
  else if (type === 'Q') rays(diag.concat(ortho));
  else if (type === 'K') {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) add(f + a, r + b);
    if ((white && sq === 'e1') || (!white && sq === 'e8')) { add(f + 2, r); add(f - 2, r); }
  }
  return out;
}

const ARROW_COLORS = { green: '#15781bcc', red: '#882020cc', blue: '#003088cc', orange: '#e68f00cc', teal: '#26c2a3dd', yellow: '#f7c631dd', engine: '#3b82d6e6' };

export class Board {
  /**
   * @param {HTMLElement} container
   * @param {object} opts
   *  orientation 'white'|'black', coords bool, animMs number,
   *  getDests(square) => [{to, promotion}] (sıra gelen tarafın yasal hamleleri)
   *  onMove(from, to, promotion) => void
   *  movable: 'w'|'b'|'both'|null, turn: 'w'|'b', premove bool, autoQueen bool, showDests bool
   */
  constructor(container, opts = {}) {
    this.opts = { orientation: 'white', coords: true, animMs: 160, movable: null, turn: 'w', premove: true, autoQueen: false, showDests: true, ...opts };
    this.container = container;
    this.position = new Map();
    this.pieceEls = new Map();
    this.selected = null;
    this.dests = [];
    this.lastMove = null;
    this.checkSq = null;
    this.userArrows = [];
    this.userMarks = new Set();
    this.autoArrows = [];
    this.badges = new Map();
    this.squareClasses = new Map();
    this.premove = null;
    this.drag = null;
    this.rightStart = null;

    this.el = document.createElement('div');
    this.el.className = 'board';
    this.el.style.setProperty('--anim', `${this.opts.animMs}ms`);
    this.squaresEl = document.createElement('div');
    this.squaresEl.className = 'squares';
    this.piecesEl = document.createElement('div');
    this.piecesEl.className = 'pieces';
    this.arrowsEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.arrowsEl.setAttribute('class', 'arrows');
    this.arrowsEl.setAttribute('viewBox', '0 0 8 8');
    this.badgesEl = document.createElement('div');
    this.badgesEl.className = 'pieces';
    this.el.append(this.squaresEl, this.piecesEl, this.badgesEl, this.arrowsEl);
    container.append(this.el);

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerCancel = this.onPointerCancel.bind(this);
    this.el.addEventListener('pointerdown', this.onPointerDown);
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('blur', this.onPointerCancel);
    this.buildSquares();
  }

  destroy() {
    this.drag = null;
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('blur', this.onPointerCancel);
    this.el.remove();
  }

  get white() { return this.opts.orientation === 'white'; }

  /** Karenin ekrandaki (sütun, satır) konumu */
  displayPos(sq) {
    const f = fileOf(sq); const r = rankOf(sq);
    return this.white ? [f, 7 - r] : [7 - f, r];
  }

  squareAt(clientX, clientY, rect = this.el.getBoundingClientRect()) {
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const f = this.white ? col : 7 - col;
    const r = this.white ? 7 - row : row;
    return FILES[f] + (r + 1);
  }

  buildSquares() {
    this.squaresEl.innerHTML = '';
    this.squareEls = new Map();
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const f = this.white ? col : 7 - col;
        const r = this.white ? 7 - row : row;
        const sq = FILES[f] + (r + 1);
        const el = document.createElement('div');
        el.className = `sq ${(f + r) % 2 === 0 ? 'd' : 'l'}`;
        el.dataset.square = sq;
        if (this.opts.coords) {
          if (col === 0) el.insertAdjacentHTML('beforeend', `<span class="coord rank">${r + 1}</span>`);
          if (row === 7) el.insertAdjacentHTML('beforeend', `<span class="coord file">${FILES[f]}</span>`);
        }
        this.squaresEl.append(el);
        this.squareEls.set(sq, el);
      }
    }
    this.refreshSquareStates();
  }

  setOrientation(o) {
    if (o === this.opts.orientation) return;
    this.opts.orientation = o;
    this.buildSquares();
    for (const [sq, el] of this.pieceEls) this.placeEl(el, sq, false);
    this.renderBadges();
    this.renderArrows();
  }

  flip() { this.setOrientation(this.white ? 'black' : 'white'); }

  set(opts) {
    Object.assign(this.opts, opts);
    if ('coords' in opts) this.buildSquares();
    if ('animMs' in opts) this.el.style.setProperty('--anim', `${this.opts.animMs}ms`);
    if ('movable' in opts || 'turn' in opts) this.clearSelection();
  }

  placeEl(el, sq, animate) {
    const [c, r] = this.displayPos(sq);
    el.classList.toggle('anim', !!animate && this.opts.animMs > 0);
    el.style.transform = `translate(${c * 100}%, ${r * 100}%)`;
  }

  createPieceEl(code) {
    const el = document.createElement('div');
    el.className = `piece${PIECE_SETS.find((p) => p.id === pieceSetId())?.shadow ? ' shadowed' : ''}`;
    el.dataset.code = code;
    el.style.backgroundImage = `url(${pieceUrl(code)})`;
    this.piecesEl.append(el);
    return el;
  }

  /** Pozisyonu ayarlar. lastMove: [from, to], check: kare */
  setPosition(fen, { lastMove = null, check = null, animate = true } = {}) {
    const next = parsePlacement(fen);
    const oldEls = new Map(this.pieceEls);
    const newEls = new Map();
    // Aynı kalanlar
    for (const [sq, code] of next) {
      const el = oldEls.get(sq);
      if (el && el.dataset.code === code) { newEls.set(sq, el); oldEls.delete(sq); }
    }
    // Hareket edenler: en yakın aynı taşı bul
    for (const [sq, code] of next) {
      if (newEls.has(sq)) continue;
      let bestSq = null; let bestD = 99;
      for (const [osq, el] of oldEls) {
        if (el.dataset.code !== code) continue;
        const d = Math.abs(fileOf(osq) - fileOf(sq)) + Math.abs(rankOf(osq) - rankOf(sq));
        if (d < bestD) { bestD = d; bestSq = osq; }
      }
      let el;
      if (bestSq) {
        el = oldEls.get(bestSq);
        oldEls.delete(bestSq);
        this.placeEl(el, sq, animate);
      } else {
        el = this.createPieceEl(code);
        this.placeEl(el, sq, false);
      }
      newEls.set(sq, el);
    }
    for (const el of oldEls.values()) el.remove();
    for (const [sq, el] of newEls) if (!el.style.transform) this.placeEl(el, sq, false);
    this.pieceEls = newEls;
    this.position = next;
    this.lastMove = lastMove;
    this.checkSq = check;
    // Tutulan taş yerinde duruyorsa sürükleme devam eder (rakip hamlesi sırasında)
    const d = this.drag;
    const keepDrag = d && newEls.get(d.from) === d.el;
    if (d && !keepDrag) { this.drag = null; this.endDragVisuals(d); }
    this.clearSelection();
    if (keepDrag) {
      if (!this.select(d.from)) { this.cancelDrag(); } else { d.el.classList.remove('anim'); this.positionDragged(d); }
    }
    this.refreshSquareStates();
  }

  refreshSquareStates() {
    if (!this.squareEls) return;
    for (const [sq, el] of this.squareEls) {
      el.classList.toggle('last', !!this.lastMove && (this.lastMove[0] === sq || this.lastMove[1] === sq));
      el.classList.toggle('sel', this.selected === sq);
      el.classList.toggle('check', this.checkSq === sq);
      el.classList.toggle('premove', !!this.premove && (this.premove.from === sq || this.premove.to === sq));
      el.classList.toggle('mark-red', this.userMarks.has(sq));
      for (const cls of ['hint', 'threat', 'wrong', 'right', 'target']) {
        el.classList.toggle(cls, (this.squareClasses.get(cls) || new Set()).has(sq));
      }
      el.querySelectorAll('.dot').forEach((d) => d.remove());
    }
    if (this.selected && this.opts.showDests) {
      for (const d of this.dests) {
        const el = this.squareEls.get(d.to);
        if (!el || el.querySelector('.dot')) continue;
        const dot = document.createElement('div');
        dot.className = `dot${this.position.has(d.to) ? ' cap' : ''}`;
        el.append(dot);
      }
    }
  }

  setSquareClass(cls, squares) {
    this.squareClasses.set(cls, new Set(squares || []));
    this.refreshSquareStates();
  }

  /** Taş takımı değişince mevcut taşların görselini yeniler. */
  refreshPieces() {
    const shadow = PIECE_SETS.find((p) => p.id === pieceSetId())?.shadow;
    for (const el of this.pieceEls.values()) {
      el.style.backgroundImage = `url(${pieceUrl(el.dataset.code)})`;
      el.classList.toggle('shadowed', !!shadow);
    }
  }

  setBlind(on) { this.el.classList.toggle('blind', !!on); }
  setPeek(on) { this.el.classList.toggle('peek', !!on); }

  canMoveColor(color) {
    const m = this.opts.movable;
    return m === 'both' || m === color;
  }

  isPremoveMode(color) {
    return this.opts.premove && this.opts.movable !== 'both' && color !== this.opts.turn;
  }

  select(sq) {
    const code = this.position.get(sq);
    if (!code || !this.canMoveColor(code[0])) { this.clearSelection(); return false; }
    this.selected = sq;
    if (this.isPremoveMode(code[0])) {
      this.dests = premoveDests(code, sq).map((to) => ({ to, premove: true }));
    } else {
      this.dests = this.opts.getDests ? this.opts.getDests(sq) : [];
    }
    this.refreshSquareStates();
    return true;
  }

  clearSelection() {
    this.selected = null;
    this.dests = [];
    this.refreshSquareStates();
  }

  cancelPremove() {
    this.premove = null;
    this.refreshSquareStates();
  }

  /** Sıra oyuncuya geçince bekleyen ön hamleyi döndürür ve temizler. */
  takePremove() {
    const p = this.premove;
    this.premove = null;
    this.refreshSquareStates();
    return p;
  }

  tryMove(from, to) {
    const dest = this.dests.filter((d) => d.to === to);
    if (!dest.length) return false;
    if (dest[0].premove) {
      this.premove = { from, to };
      this.clearSelection();
      return true;
    }
    const promos = dest.filter((d) => d.promotion);
    if (promos.length) {
      if (this.opts.autoQueen) this.finishMove(from, to, 'q');
      else this.showPromotion(from, to);
      return true;
    }
    this.finishMove(from, to, undefined);
    return true;
  }

  finishMove(from, to, promotion) {
    this.clearSelection();
    this.opts.onMove?.(from, to, promotion);
  }

  showPromotion(from, to) {
    const color = this.position.get(from)[0];
    const [col, row] = this.displayPos(to);
    const box = document.createElement('div');
    box.className = 'promo';
    const top = row === 0;
    box.style.left = `${col * 12.5}%`;
    if (top) box.style.top = '0'; else box.style.bottom = '0';
    const pieces = ['q', 'n', 'r', 'b'];
    const buttons = pieces.map((p) => {
      const b = document.createElement('button');
      b.style.backgroundImage = `url(${pieceUrl(color + p.toUpperCase())})`;
      b.setAttribute('aria-label', p);
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); box.remove(); this.finishMove(from, to, p); });
      return b;
    });
    const cancel = document.createElement('button');
    cancel.className = 'x';
    cancel.textContent = '×';
    cancel.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      box.remove();
      const el = this.pieceEls.get(from);
      if (el) this.placeEl(el, from, false);
      this.clearSelection();
    });
    if (top) box.append(...buttons, cancel); else box.append(cancel, ...buttons.reverse());
    this.el.append(box);
  }

  onPointerDown(e) {
    if (this.el.querySelector('.promo')) return;
    const sq = this.squareAt(e.clientX, e.clientY);
    if (!sq) return;
    if (e.button === 2) {
      this.rightStart = { sq, color: e.shiftKey ? 'red' : e.altKey ? 'blue' : e.ctrlKey ? 'orange' : 'green' };
      if (this.premove) this.cancelPremove();
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    // Sol tık: kullanıcı oklarını temizle
    if (this.userArrows.length || this.userMarks.size) {
      this.userArrows = [];
      this.userMarks.clear();
      this.renderArrows();
      this.refreshSquareStates();
    }
    this.opts.onSquareClick?.(sq);
    if (this.selected && this.selected !== sq && this.dests.some((d) => d.to === sq)) {
      this.tryMove(this.selected, sq);
      return;
    }
    const code = this.position.get(sq);
    if (code && this.canMoveColor(code[0])) {
      const wasSelected = this.selected === sq;
      this.select(sq);
      const el = this.pieceEls.get(sq);
      if (el) this.startDrag(e, sq, el, wasSelected);
    } else {
      if (this.premove) this.cancelPremove();
      this.clearSelection();
    }
  }

  /**
   * chess.com gibi: basıldığı anda taş tutulur ve ortası imlecin altına gelir.
   * Bırakılınca aynı karedeyse seçili kalır, başka kareye tıklayarak da oynanabilir.
   */
  startDrag(e, sq, el, wasSelected) {
    if (this.drag) this.cancelDrag();
    const d = { from: sq, el, wasSelected, moved: false, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    this.drag = d;
    try { this.el.setPointerCapture(e.pointerId); } catch { /* bazı tarayıcılarda gerekmez */ }
    el.classList.remove('anim');
    el.classList.add('drag');
    this.el.classList.add('dragging');
    this.positionDragged(d);
  }

  /** Sürüklenen taşı imlecin tam ortasına yerleştirir. */
  positionDragged(d) {
    // Tahta konumu sürükleme boyunca sabittir: her harekette düzen hesaplatmamak için önbelleğe alınır
    if (!d.rect) d.rect = this.piecesEl.getBoundingClientRect();
    const rect = d.rect;
    const size = rect.width / 8;
    d.el.style.transform = `translate(${d.x - rect.left - size / 2}px, ${d.y - rect.top - size / 2}px)`;
    const over = this.squareAt(d.x, d.y, rect);
    if (over !== d.hover) {
      if (d.hover) this.squareEls.get(d.hover)?.classList.remove('hover');
      d.hover = over;
      if (over && over !== d.from && this.dests.some((x) => x.to === over)) this.squareEls.get(over)?.classList.add('hover');
    }
  }

  onPointerMove(e) {
    const d = this.drag;
    if (!d || (d.pointerId !== undefined && e.pointerId !== d.pointerId)) return;
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.moved && Math.hypot(d.x - d.startX, d.y - d.startY) >= 4) {
      d.moved = true;
      // Kaynak karede silik bir kopya bırak
      d.ghost = d.el.cloneNode(false);
      d.ghost.classList.remove('drag', 'anim');
      d.ghost.classList.add('origin');
      this.placeEl(d.ghost, d.from, false);
      this.piecesEl.append(d.ghost);
    }
    // Tarayıcı pointermove olaylarını zaten kare başına birleştirir; doğrudan taşımak gecikmesiz
    this.positionDragged(d);
  }

  endDragVisuals(d) {
    d.ghost?.remove();
    if (d.hover) this.squareEls.get(d.hover)?.classList.remove('hover');
    d.el.classList.remove('drag');
    this.el.classList.remove('dragging');
    try { if (this.el.hasPointerCapture?.(d.pointerId)) this.el.releasePointerCapture(d.pointerId); } catch { /* yok say */ }
  }

  /** Sürüklemeyi iptal eder, taşı kendi karesine geri koyar (seçim korunur). */
  cancelDrag(animate = false) {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.endDragVisuals(d);
    if (d.el.isConnected) this.placeEl(d.el, d.from, animate);
  }
  onPointerUp(e) {
    if (this.rightStart && e.button === 2) {
      const sq = this.squareAt(e.clientX, e.clientY);
      const start = this.rightStart;
      this.rightStart = null;
      if (!sq) return;
      if (sq === start.sq) {
        if (this.userMarks.has(sq)) this.userMarks.delete(sq); else this.userMarks.add(sq);
        this.refreshSquareStates();
      } else {
        const i = this.userArrows.findIndex((a) => a.from === start.sq && a.to === sq);
        // Aynı renkli ok varsa silinir, farklı renkliyse rengi değişir
        if (i >= 0 && this.userArrows[i].color === start.color) this.userArrows.splice(i, 1);
        else if (i >= 0) this.userArrows[i].color = start.color;
        else this.userArrows.push({ from: start.sq, to: sq, color: start.color });
        this.renderArrows();
      }
      return;
    }
    if (!this.drag || e.button !== 0) return;
    if (this.drag.pointerId !== undefined && e.pointerId !== this.drag.pointerId) return;
    const d = this.drag;
    this.drag = null;
    this.endDragVisuals(d);
    const to = this.squareAt(e.clientX, e.clientY);
    if (to === d.from || (!d.moved && !to)) {
      // Aynı kareye bırakıldı: taş anında yerine oturur, seçili kalır.
      // Önceden seçili taşa sürüklemeden tıklandıysa seçim kalkar.
      this.placeEl(d.el, d.from, false);
      if (!d.moved && d.wasSelected) this.clearSelection();
      return;
    }
    const legal = !!to && this.dests.some((x) => x.to === to);
    if (legal) {
      this.placeEl(d.el, to, false);
      if (this.tryMove(d.from, to)) {
        // Ön hamlede taş kaynakta kalır, hedef mavi işaretlenir
        if (this.premove && this.premove.to === to && d.el.isConnected) this.placeEl(d.el, d.from, false);
        return;
      }
    }
    // Yasal değilse taş yumuşakça yerine döner
    this.placeEl(d.el, d.from, true);
    this.clearSelection();
  }

  onPointerCancel(e) {
    // window 'blur' olayında pointerId yoktur; o durumda da sürükleme bırakılır
    if (this.drag && (e.pointerId === undefined || this.drag.pointerId === undefined || e.pointerId === this.drag.pointerId)) this.cancelDrag(true);
    this.rightStart = null;
  }

  /** Program tarafından çizilen oklar (ipucu, en iyi hamle vb.) */
  setArrows(arrows) {
    this.autoArrows = arrows || [];
    this.renderArrows();
  }

  center(sq) {
    const [c, r] = this.displayPos(sq);
    return [c + 0.5, r + 0.5];
  }

  renderArrows() {
    const all = [...this.autoArrows, ...this.userArrows];
    let markup = '<defs>';
    const used = new Set(all.map((a) => a.color || 'green'));
    for (const c of used) {
      const col = ARROW_COLORS[c] || c;
      markup += `<marker id="ah-${c.replace(/[^a-z0-9]/gi, '')}" markerWidth="4" markerHeight="4" refX="2.05" refY="2" orient="auto" markerUnits="strokeWidth"><path d="M0,0 L4,2 L0,4 z" fill="${col}"/></marker>`;
    }
    markup += '</defs>';
    for (const a of all) {
      const c = a.color || 'green';
      const col = ARROW_COLORS[c] || c;
      const [x1, y1] = this.center(a.from);
      const [x2, y2] = this.center(a.to);
      const df = Math.abs(fileOf(a.from) - fileOf(a.to));
      const dr = Math.abs(rankOf(a.from) - rankOf(a.to));
      const w = a.width || 0.17;
      const id = `ah-${c.replace(/[^a-z0-9]/gi, '')}`;
      // Ok başı çizgi kalınlığıyla ölçeklenir; ucu her kalınlıkta karenin ortasında dursun
      const headGap = w * 1.95 + 0.05;
      const shorten = (sx, sy, ex, ey, by) => {
        const len = Math.hypot(ex - sx, ey - sy) || 1;
        return [ex - ((ex - sx) / len) * by, ey - ((ey - sy) / len) * by];
      };
      if ((df === 1 && dr === 2) || (df === 2 && dr === 1)) {
        // At hamlesi: L şeklinde ok
        const vertFirst = dr === 2;
        const mx = vertFirst ? x1 : x2;
        const my = vertFirst ? y2 : y1;
        const [ex, ey] = shorten(mx, my, x2, y2, headGap);
        const [sx, sy] = shorten(mx, my, x1, y1, 0.0);
        markup += `<path d="M${sx},${sy} L${mx},${my} L${ex},${ey}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linejoin="round" marker-end="url(#${id})" opacity="${a.opacity ?? 1}"/>`;
      } else {
        const [ex, ey] = shorten(x1, y1, x2, y2, headGap);
        markup += `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col}" stroke-width="${w}" stroke-linecap="round" marker-end="url(#${id})" opacity="${a.opacity ?? 1}"/>`;
      }
    }
    this.arrowsEl.innerHTML = markup;
  }

  /** Hamle sınıfı rozetini kareye koyar (ör. 'brilliant'). */
  setBadge(sq, cls) {
    this.badges.clear();
    if (sq && cls) this.badges.set(sq, cls);
    this.renderBadges();
  }

  renderBadges() {
    this.badgesEl.innerHTML = '';
    for (const [sq, cls] of this.badges) {
      const el = document.createElement('div');
      el.className = 'badge';
      const [c, r] = this.displayPos(sq);
      el.style.transform = `translate(${c * 100}%, ${r * 100}%)`;
      el.innerHTML = classIcon(cls, 40);
      this.badgesEl.append(el);
    }
  }
}
