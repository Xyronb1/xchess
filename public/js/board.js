// Etkileşimli satranç tahtası: sürükle-bırak, tıkla-oyna, ok çizme, terfi, zincirleme ön hamle, rozetler, efektler.
import { classIcon } from './icons.js';
import { pieceUrl, PIECE_SETS, pieceSetId } from './themes.js';
import { effectLevel, ripple, shatter, confetti, dealIn } from './effects.js';
import { BattleFx, whenIdle, slamPiece, hopPiece, rattlePiece, splitPiece } from './battle.js';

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

/** Ön hamle için geometrik hedefler (engeller yok sayılır; rok için köşede kale aranır). */
export function premoveDests(code, sq, position) {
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
    if (sq === (white ? 'e1' : 'e8')) {
      if (position.get(`h${sq[1]}`) === `${code[0]}R`) add(f + 2, r);
      if (position.get(`a${sq[1]}`) === `${code[0]}R`) add(f - 2, r);
    }
  }
  return out;
}

/** Şahın iki kare gittiği (rok) hamlede kalenin [çıkış, varış] karesi; rok değilse null. */
function castleRook(code, from, to) {
  if (code?.[1] !== 'K' || Math.abs(fileOf(from) - fileOf(to)) !== 2) return null;
  return fileOf(to) > fileOf(from) ? [`h${from[1]}`, `f${from[1]}`] : [`a${from[1]}`, `d${from[1]}`];
}

/**
 * Sıradaki ön hamleleri pozisyona uygular (kural denetimi yok, yalnızca görüntü için).
 * Kaynağında beklenen taş kalmamış ön hamlede durur; geçerli olanların sayısını da döndürür.
 */
export function applyPremoves(base, premoves) {
  const position = new Map(base);
  let valid = 0;
  for (const { from, to, code } of premoves) {
    if (position.get(from) !== code) break;
    const rook = castleRook(code, from, to);
    position.delete(from);
    position.set(to, code[1] === 'P' && (to[1] === '8' || to[1] === '1') ? `${code[0]}Q` : code);
    if (rook && position.get(rook[0]) === `${code[0]}R`) { position.delete(rook[0]); position.set(rook[1], `${code[0]}R`); }
    valid++;
  }
  return { position, valid };
}

const ARROW_COLORS = { green: '#15781bcc', red: '#882020cc', blue: '#003088cc', orange: '#e68f00cc', teal: '#26c2a3dd', yellow: '#f7c631dd', engine: '#3b82d6e6' };

/** Alınan taşın sahne ağırlığı: piyon 0, at/fil 1, kale 2, vezir 3. */
const TIER = { P: 0, N: 1, B: 1, R: 2, Q: 3 };

/**
 * İki pozisyon arasında lastMove gerçekten oynandıysa hamlenin ne olduğunu çıkarır (geri gitme ve atlamada null).
 * Dönen: {from, to, code, captured, capSq, promo, castle: kalenin yeni karesi | null}
 */
export function readHit(before, after, lastMove) {
  if (!lastMove) return null;
  const [from, to] = lastMove;
  const moved = before.get(from);
  const code = after.get(to);
  if (!moved || !code || after.has(from) || moved[0] !== code[0] || before.get(to) === code) return null;
  if (moved !== code && moved[1] !== 'P') return null;
  let capSq = before.has(to) ? to : null;
  const ep = to[0] + from[1];
  if (!capSq && moved[1] === 'P' && from[0] !== to[0] && before.has(ep) && !after.has(ep)) capSq = ep;
  const castle = moved[1] === 'K' && Math.abs(fileOf(from) - fileOf(to)) === 2 ? (to[0] === 'g' ? 'f' : 'd') + to[1] : null;
  return { from, to, code, captured: capSq ? before.get(capSq) : null, capSq, promo: moved !== code, castle };
}

export class Board {
  /**
   * @param {HTMLElement} container
   * @param {object} opts
   *  orientation 'white'|'black', coords bool, animMs number,
   *  getDests(square) => [{to, promotion}] (sıra gelen tarafın yasal hamleleri)
   *  onMove(from, to, promotion) => void
   *  movable: 'w'|'b'|'both'|null, turn: 'w'|'b', premove bool, autoQueen bool, showDests bool
   *  waiting: 'w'|'b'|null  rakip cevap verirken bu rengin taşları tutulabilir (hedefler sıra gelince çıkar)
   *  effects: 'anime'|'full'|'soft'|'off', labels: {mate, mated}  (mat şeridi yazıları)
   *  onFeel(kind) => void  ('pick'|'premove'|'illegal' ve anime sahneleri: ses ve titreşim)
   */
  constructor(container, opts = {}) {
    this.opts = { orientation: 'white', coords: true, animMs: 160, movable: null, turn: 'w', premove: true, waiting: null, autoQueen: false, showDests: true, effects: 'full', ...opts };
    this.container = container;
    this.base = new Map(); // gerçek pozisyon
    this.position = new Map(); // ekranda görünen (ön hamleler uygulanmış)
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
    this.premoves = []; // [{from, to, code}] sırayla oynanacak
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
    this.fxEl = document.createElement('div');
    this.fxEl.className = 'fx';
    this.el.append(this.squaresEl, this.piecesEl, this.badgesEl, this.arrowsEl, this.fxEl);
    container.append(this.el);
    this.hit = null; // oynanan hamlenin anime sahnesi
    if (this.anime) whenIdle(() => { if (this.el.isConnected) this.fx.prepare([this.opts.labels?.mate, this.opts.labels?.mated]); });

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

  /** Anime dövüş sahneleri açık mı? */
  get anime() { return this.opts.animMs > 0 && effectLevel(this.opts.effects) === 'anime'; }

  /** Parçacıklı efektler (anime veya klasik) açık mı? */
  get rich() { return ['anime', 'full'].includes(effectLevel(this.opts.effects)); }

  /** Sahne motoru ilk ihtiyaçta kurulur. */
  get fx() {
    this.battle ??= new BattleFx({ el: this.el, under: this.squaresEl, over: this.fxEl });
    return this.battle;
  }

  /** Ağır çekim katsayısı (1 = normal): sahneler ve taş kayması birlikte yavaşlar. */
  setSlow(k) {
    this.fx.slow = k;
    this.el.style.setProperty('--anim', `${this.opts.animMs * k}ms`);
  }

  destroy() {
    this.drag = null;
    this.hit = null;
    this.battle?.destroy();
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
    this.dotsKey = '';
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
    this.cancelDrag();
    this.closePromotion();
    this.battle?.clear();
    this.opts.orientation = o;
    this.buildSquares();
    for (const [sq, el] of this.pieceEls) this.placeEl(el, sq, false);
    this.renderBadges();
    this.renderArrows();
  }

  flip() { this.setOrientation(this.white ? 'black' : 'white'); }

  set(opts) {
    Object.assign(this.opts, 'movable' in opts ? { waiting: null } : null, opts);
    if ('coords' in opts) this.buildSquares();
    if ('animMs' in opts) this.el.style.setProperty('--anim', `${this.opts.animMs}ms`);
    if (!this.opts.movable) this.closePromotion(); // süre bitti veya oyun kapandı
    if ('movable' in opts || 'turn' in opts) this.refreshSelection();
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
    // Görsel iç katmanda: dış katman konumu (translate), iç katman büyüme/yatma gibi efektleri taşır
    const face = document.createElement('i');
    face.style.backgroundImage = `url(${pieceUrl(code)})`;
    el.append(face);
    this.piecesEl.append(el);
    return el;
  }

  /**
   * Pozisyonu ayarlar. lastMove: [from, to], check: kare.
   * movable/turn verilirse pozisyonla aynı anda değişir: tutulan taşın hedefleri doğru sıraya göre hesaplanır.
   */
  setPosition(fen, { lastMove = null, check = null, animate = true, movable, turn } = {}) {
    if (movable !== undefined) Object.assign(this.opts, { movable, waiting: null });
    if (turn !== undefined) this.opts.turn = turn;
    const newCheck = check && check !== this.checkSq;
    this.closePromotion();
    const before = this.base;
    this.base = parsePlacement(fen);
    this.battle?.settle();
    this.hit = animate && this.anime && !this.el.classList.contains('blind') ? readHit(before, this.base, lastMove) : null;
    if (this.hit) this.stageHit(check);
    this.lastMove = lastMove;
    this.checkSq = check;
    this.renderPieces(animate, true);
    if (newCheck && animate) this.flashCheck();
  }

  /** Karenin efekt koordinatı (kare birimi, orta nokta). */
  spot(sq) { const [c, r] = this.displayPos(sq); return [c + 0.5, r + 0.5]; }

  /**
   * Hamlenin sahnesini hazırlar. Mat olup olmadığı hemen ardından (showMate) belli olduğu için
   * sahne aynı iş parçasının sonunda, bütün bilgi toplanınca başlar.
   */
  stageHit(check) {
    const { hit } = this;
    hit.check = check;
    // Elle bırakılan taş zaten yerinde: kısa bir kalkış yeter. Kayan taş, yolun sonunda çakılır.
    hit.T = this.dropped ? 150 : this.opts.animMs + 50;
    this.dropped = false;
    queueMicrotask(() => { if (this.hit === hit) this.playHit(hit); });
  }

  playHit(hit) {
    const { from, to, code, captured, castle, promo, check, mate, T, victim } = hit;
    hit.played = true;
    const shown = this.pieceEls.get(to);
    const el = shown?.dataset.code === code ? shown : null; // ön hamle taşı başka karede gösteriyor olabilir
    const { fx } = this;
    const { slow } = fx;
    const a = this.spot(from); const b = this.spot(to);
    const tier = captured ? TIER[captured[1]] : -1;
    const power = mate ? 1 : check ? 0.55 : tier >= 1 ? tier * 0.2 : promo ? 0.25 : 0;
    if (el && power > 0) {
      el.classList.add('striker');
      setTimeout(() => el.classList.remove('striker'), (T + 260) * slow);
      slamPiece(el.firstChild, T, power, slow);
      this.hopAround(to, T, power, mate ? 11 : 1.2 + power * 1.8);

    }
    if (captured) {
      const set = PIECE_SETS.find((p) => p.id === pieceSetId())?.chips || ['#f3ead6', '#2f2a26'];
      const chips = captured[0] === 'w' ? [set[0], '#ffffff'] : [set[1], '#8f8882'];
      const angle = fx.captureScene(T, a, b, tier, chips);
      if (victim?.isConnected) splitPiece(victim, T, angle, slow);
    }
    const king = mate ? this.kingSquare(mate.loser) : check;
    if (mate && king) {
      fx.mateScene(T, a, b, this.spot(king), mate.won, mate.won === false ? this.opts.labels?.mated : this.opts.labels?.mate);
      setTimeout(() => { if (this.hit === hit) this.pieceEls.get(king)?.classList.add('toppled'); }, (T + 200) * slow);
    } else if (check) {
      fx.checkScene(T, a, b, this.spot(check), code[1]);
      const face = this.pieceEls.get(check)?.firstChild;
      if (face) rattlePiece(face, T + 170, slow);
    }
    // Uzun menzilli sakin hamle: arkasında belli belirsiz bir rüzgar
    if (!power && !captured && !castle && 'QRB'.includes(code[1]) && Math.hypot(b[0] - a[0], b[1] - a[1]) >= 3) fx.dash(T * 0.25, a, b, { w: 0.2, alpha: 0.26, dur: 300 });
    if (promo) fx.promoteScene(T, b);
    if (castle) fx.castleScene(T, b, this.spot(castle));
    const sound = mate ? 'mate' : check ? 'slam' : tier === 3 ? 'slashBig' : tier >= 1 ? 'slash' : promo ? 'rise' : castle ? 'guard' : null;
    if (sound) setTimeout(() => { if (this.el.isConnected) this.opts.onFeel?.(sound); }, T * slow);
  }

  /** Darbenin çevresindeki taşlar uzaklığa göre dalga dalga zıplar (matta bütün tahta). */
  hopAround(sq, T, power, radius) {
    const [cx, cy] = this.displayPos(sq);
    for (const [other, el] of this.pieceEls) {
      if (other === sq) continue;
      const [x, y] = this.displayPos(other);
      const d = Math.hypot(x - cx, y - cy);
      if (d <= radius) hopPiece(el.firstChild, T + d * 32, power * (1 - d / (radius + 1)) + 0.25, this.fx.slow);
    }
  }

  kingSquare(color) {
    for (const [sq, code] of this.base) if (code === `${color}K`) return sq;
    return null;
  }

  /** Bulmaca veya ders adımı çözüldü: hedef karede kısa parlama. */
  celebrate(sq) {
    if (sq && this.anime) this.fx.solveScene(this.hit ? this.hit.T : 0, this.spot(sq));
  }

  /** Tahtanın üstünden geçen kısa yazı (ör. seri sayacı). */
  callout(text) {
    if (this.anime) this.fx.callout(text);
  }

  /** Ön hamleler yalnızca oynanabilir (güncel) pozisyonda gösterilir; geçmişe bakarken gizlenir. */
  showsPremoves() {
    return this.premoves.length > 0 && (this.opts.movable === 'w' || this.opts.movable === 'b');
  }

  /** Taş elemanlarını görünen pozisyona taşır; tutulan veya seçili taş yerindeyse bırakılmaz. */
  renderPieces(animate, moved = false) {
    let next = this.base;
    if (this.showsPremoves()) {
      const { position, valid } = applyPremoves(this.base, this.premoves);
      this.premoves.length = valid;
      next = position;
    }
    const selectedEl = this.selected ? this.pieceEls.get(this.selected) : null;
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
    for (const [sq, el] of oldEls) this.removePiece(el, sq, animate && moved);
    for (const [sq, el] of newEls) if (!el.style.transform) this.placeEl(el, sq, false);
    for (const el of newEls.values()) el.classList.remove('toppled');
    this.pieceEls = newEls;
    this.position = next;
    const d = this.drag;
    if (d) {
      d.rect = null; // yan panel değişince tahta kaymış olabilir
      if (newEls.get(d.from) !== d.el) { this.drag = null; this.endDragVisuals(d); }
    }
    if (!this.drag && this.selected && newEls.get(this.selected) !== selectedEl) this.selected = null;
    this.refreshSelection();
  }

  /** Tahtadan çıkan taş: son hamleyle alındıysa kırılma efektiyle, değilse doğrudan kaldırılır. */
  removePiece(el, sq, animate) {
    if (this.drag?.el === el) this.placeEl(el, sq, false); // elde tutulurken alındı: efekt karesinde oynasın
    if (animate && this.hit?.capSq === sq) {
      // Anime: değerli taş darbe anına kadar yerinde durur, sonra ikiye ayrılır
      el.classList.add('doomed');
      if (el.dataset.code[1] !== 'P') this.hit.victim = el;
      // Sahne başlamadan yarıda kesilse bile taş tahtada kalmasın
      setTimeout(() => el.remove(), (this.hit.T + (this.hit.victim ? 520 : 0)) * this.fx.slow);
      return;
    }
    const level = animate && this.opts.animMs > 0 ? effectLevel(this.opts.effects) : 'off';
    const [from, to] = this.lastMove || [];
    // En passant: alınan piyon varış karesinde değil, çıkış sırasındadır
    const captured = to && (sq === to || (sq === to[0] + from[1] && el.dataset.code[1] === 'P'));
    if (level === 'off' || !captured || this.el.classList.contains('blind')) { el.remove(); return; }
    el.classList.add('taken');
    setTimeout(() => el.remove(), 200);
    if (!this.rich) return;
    const a = this.displayPos(from); const b = this.displayPos(to);
    const chips = PIECE_SETS.find((p) => p.id === pieceSetId())?.chips || ['#f3ead6', '#2f2a26'];
    const white = el.dataset.code[0] === 'w';
    setTimeout(() => shatter(this.fxEl, this.displayPos(sq), {
      color: chips[white ? 0 : 1], edge: white ? '#ffffff' : '#a9a4a0', dir: [b[0] - a[0], b[1] - a[1]],
    }), this.opts.animMs * 0.45);
  }

  /** Şah tehdidini vurgular (yeni şah veya şahtayken geçersiz deneme). */
  flashCheck() {
    const el = this.checkSq && this.squareEls.get(this.checkSq);
    if (!el || effectLevel(this.opts.effects) === 'off') return;
    el.classList.remove('flash');
    void el.offsetWidth; // animasyonu baştan başlatır
    el.classList.add('flash');
  }

  /** Mat: kaybeden şah devrilir. won: true oyuncu kazandı, false kaybetti, null tarafsız (bulmaca, arkadaşla oyun). */
  showMate(loserColor, won = null) {
    const level = effectLevel(this.opts.effects);
    if (level === 'off') return;
    if (this.hit && !this.hit.played) { this.hit.mate = { loser: loserColor, won }; return; } // mat vuruşu sahnesi
    for (const [sq, el] of this.pieceEls) {
      if (el.dataset.code !== `${loserColor}K`) continue;
      el.classList.add('toppled');
      ripple(this.fxEl, this.displayPos(sq), { color: 'rgba(240, 87, 74, .9)', size: 2.6, ms: 800 });
    }
    if (won && this.rich) confetti(this.fxEl);
  }

  /** Oyun başında taşları sıra sıra dizer. */
  playIntro() {
    if (effectLevel(this.opts.effects) === 'off' || this.opts.animMs === 0) return;
    dealIn([...this.pieceEls].map(([sq, el]) => { const [col, row] = this.displayPos(sq); return { el: el.firstChild, col, row }; }));
  }

  refreshSquareStates() {
    if (!this.squareEls) return;
    for (const [sq, el] of this.squareEls) {
      el.classList.toggle('last', !!this.lastMove && (this.lastMove[0] === sq || this.lastMove[1] === sq));
      el.classList.toggle('sel', this.selected === sq);
      el.classList.toggle('check', this.checkSq === sq);
      el.classList.toggle('mark-red', this.userMarks.has(sq));
      for (const cls of ['hint', 'threat', 'wrong', 'right', 'target']) {
        el.classList.toggle(cls, (this.squareClasses.get(cls) || new Set()).has(sq));
      }
    }
    this.renderPremoveMarks();
    this.renderDots();
  }

  /** Ön hamle kareleri; zincirde birden çok hamle varsa varış karesine sıra numarası yazılır. */
  renderPremoveMarks() {
    const list = this.showsPremoves() ? this.premoves : [];
    const marked = new Set(list.flatMap((p) => [p.from, p.to]));
    for (const [sq, el] of this.squareEls) {
      el.classList.toggle('premove', marked.has(sq));
      const nos = list.length > 1 ? list.flatMap((p, i) => (p.to === sq ? [i + 1] : [])).join('·') : '';
      if (nos) el.dataset.pm = nos; else delete el.dataset.pm;
    }
  }

  /** Gidilebilir kare işaretleri. Seçim değişmedikçe yeniden çizilmez (animasyon baştan oynamasın). */
  renderDots() {
    const list = this.selected && this.opts.showDests ? [...new Set(this.dests.filter((d) => !d.castle).map((d) => d.to))] : [];
    const key = `${this.selected}|${list.map((to) => to + (this.position.has(to) ? 'x' : '')).join()}`;
    if (key === this.dotsKey) return;
    this.dotsKey = key;
    this.squaresEl.querySelectorAll('.dot').forEach((d) => d.remove());
    for (const to of list) {
      const dot = document.createElement('div');
      dot.className = `dot${this.position.has(to) ? ' cap' : ''}`;
      const dist = Math.max(Math.abs(fileOf(to) - fileOf(this.selected)), Math.abs(rankOf(to) - rankOf(this.selected)));
      dot.style.setProperty('--d', `${(dist - 1) * 16}ms`);
      this.squareEls.get(to)?.append(dot);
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
      el.firstChild.style.backgroundImage = `url(${pieceUrl(el.dataset.code)})`;
      el.classList.toggle('shadowed', !!shadow);
    }
  }

  setBlind(on) { this.el.classList.toggle('blind', !!on); }
  setPeek(on) { this.el.classList.toggle('peek', !!on); }

  canMoveColor(color) {
    const m = this.opts.movable;
    return m === 'both' || m === color;
  }

  /** Taş tutulabilir mi? (sıra beklerken de tutulabilir, bkz. opts.waiting) */
  canGrabColor(color) {
    return this.canMoveColor(color) || this.opts.waiting === color;
  }

  isPremoveMode(color) {
    return this.opts.premove && this.opts.movable !== 'both' && color !== this.opts.turn;
  }

  /** Taşın gidebileceği kareler: sıra oyuncudaysa yasal hamleler, değilse ön hamle kareleri. */
  destsFor(code, sq) {
    if (!this.canMoveColor(code[0])) return [];
    const dests = this.isPremoveMode(code[0])
      ? premoveDests(code, sq, this.position).map((to) => ({ to, premove: true }))
      : [...(this.opts.getDests?.(sq) || [])];
    // Şahı kalenin üstüne sürüklemek de roktur
    for (const d of [...dests]) {
      const rook = castleRook(code, sq, d.to);
      if (rook && this.position.get(rook[0]) === `${code[0]}R` && !dests.some((x) => x.to === rook[0])) dests.push({ ...d, to: rook[0], castle: d.to });
    }
    return dests;
  }

  select(sq) {
    const code = this.position.get(sq);
    if (!code || !this.canGrabColor(code[0])) { this.clearSelection(); return false; }
    this.selected = sq;
    this.dests = this.destsFor(code, sq);
    this.refreshSquareStates();
    return true;
  }

  /**
   * Pozisyon, sıra veya yetki değişince seçimi korur ve hedefleri yeniden hesaplar.
   * Rakip, taş elimizdeyken oynadığında sürükleme bu sayede kesilmez.
   */
  refreshSelection() {
    const d = this.drag;
    const sq = d ? d.from : this.selected;
    if (!sq) { this.clearSelection(); return; }
    const ok = this.select(sq);
    if (d) {
      if (!ok) { this.cancelDrag(); return; }
      d.el.classList.remove('anim');
      this.setHover(d, null);
      this.positionDragged(d);
    } else if (ok && !this.dests.length && !this.opts.waiting) this.clearSelection();
  }

  clearSelection() {
    this.selected = null;
    this.dests = [];
    this.refreshSquareStates();
  }

  addPremove(from, to) {
    this.premoves.push({ from, to, code: this.position.get(from) });
    this.selected = null;
    this.renderPieces(true);
    this.opts.onFeel?.('premove');
  }

  /** Bekleyen tüm ön hamleleri siler, taşlar gerçek yerlerine döner. */
  cancelPremove() {
    if (!this.premoves.length && this.position === this.base) return;
    this.premoves = [];
    this.renderPieces(true);
  }

  /**
   * Sıra oyuncuya geçince sıradaki ön hamleyi kuyruktan alır (yoksa null).
   * Çağıran ya hamleyi oynayıp setPosition çağırmalı ya da cancelPremove ile zinciri bozmalı.
   */
  shiftPremove() {
    return this.premoves.shift() || null;
  }

  tryMove(from, to) {
    const dest = this.dests.filter((d) => d.to === to);
    if (!dest.length) return false;
    const target = dest[0].castle || to;
    if (dest[0].premove) {
      this.addPremove(from, target);
      return true;
    }
    const promos = dest.filter((d) => d.promotion);
    if (promos.length) {
      if (this.opts.autoQueen) this.finishMove(from, target, 'q');
      else this.showPromotion(from, target);
      return true;
    }
    this.finishMove(from, target, undefined);
    return true;
  }

  finishMove(from, to, promotion) {
    this.clearSelection();
    this.opts.onMove?.(from, to, promotion);
  }

  /** Açık terfi menüsünü kapatır; piyon kaynak karesine döner. */
  closePromotion() {
    const p = this.promo;
    if (!p) return;
    this.promo = null;
    p.box.remove();
    const el = this.pieceEls.get(p.from);
    if (el) this.placeEl(el, p.from, false);
    this.clearSelection();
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
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.promo = null; box.remove(); this.finishMove(from, to, p); });
      return b;
    });
    const cancel = document.createElement('button');
    cancel.className = 'x';
    cancel.textContent = '×';
    cancel.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      this.closePromotion();
    });
    if (top) box.append(...buttons, cancel); else box.append(cancel, ...buttons.reverse());
    this.el.append(box);
    this.promo = { box, from };
  }

  onPointerDown(e) {
    if (e.isPrimary === false) return; // ikinci parmak
    if (this.promo) { this.closePromotion(); return; }
    const sq = this.squareAt(e.clientX, e.clientY);
    if (!sq) return;
    if (e.button === 2) {
      this.rightStart = { sq, color: e.shiftKey ? 'red' : e.altKey ? 'blue' : e.ctrlKey ? 'orange' : 'green' };
      this.cancelPremove();
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    this.cancelDrag(); // bırakma olayı kaçmış eski sürükleme
    // Sol tık: kullanıcı oklarını temizle
    if (this.userArrows.length || this.userMarks.size) {
      this.userArrows = [];
      this.userMarks.clear();
      this.renderArrows();
      this.refreshSquareStates();
    }
    this.opts.onSquareClick?.(sq);
    if (this.selected && this.selected !== sq && this.dests.some((d) => d.to === sq && !d.castle)) {
      this.tryMove(this.selected, sq);
      return;
    }
    const code = this.position.get(sq);
    if (code && this.canGrabColor(code[0])) {
      const wasSelected = this.selected === sq;
      this.select(sq);
      const el = this.pieceEls.get(sq);
      if (el) this.startDrag(e, sq, el, wasSelected);
      if (!wasSelected) this.opts.onFeel?.('pick');
      // Şahtayken oynatılamayan taşa basıldı: neden oynanmadığını göster
      if (this.checkSq && !this.dests.length && this.canMoveColor(code[0])) this.flashCheck();
    } else {
      this.cancelPremove();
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
    this.setHover(d, over && over !== d.from && this.dests.some((x) => x.to === over) ? over : null);
  }

  /** Bırakılabilecek kareyi çerçeveler. */
  setHover(d, sq) {
    if (sq === d.hover) return;
    if (d.hover) this.squareEls.get(d.hover)?.classList.remove('hover');
    if (sq) this.squareEls.get(sq)?.classList.add('hover');
    d.hover = sq;
  }

  onPointerMove(e) {
    const d = this.drag;
    if (!d || (d.pointerId !== undefined && e.pointerId !== d.pointerId)) return;
    // Sürüklerken sağ tuşa basmak vazgeçmektir (yoksa taş imlece yapışık kalırdı)
    if (e.pointerType === 'mouse' && (e.buttons & 2)) { this.cancelDrag(true); this.clearSelection(); return; }
    d.x = e.clientX;
    d.y = e.clientY;
    if (!d.moved && Math.hypot(d.x - d.startX, d.y - d.startY) >= 4) {
      d.moved = true;
      // Kaynak karede silik bir kopya bırak
      d.ghost = d.el.cloneNode(true);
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
    this.setHover(d, null);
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
      this.land(to);
      this.dropped = true;
      const played = this.tryMove(d.from, to);
      this.dropped = false;
      if (played) return;
    }
    // Yasal değilse taş yumuşakça yerine döner
    this.placeEl(d.el, d.from, true);
    // Sıra henüz gelmediyse seçim kalsın: sıra gelince hedefe tıklamak yeter
    if (this.opts.waiting) return;
    if (to && this.dests.every((x) => !x.premove)) {
      this.opts.onFeel?.('illegal');
      if (this.checkSq) this.flashCheck();
    }
    this.clearSelection();
  }

  /** Bırakılan taşın kareye oturması: kısa bir halka (taşın kendisi CSS ile esneyerek küçülür). */
  land(sq) {
    if (effectLevel(this.opts.effects) === 'off') return;
    ripple(this.fxEl, this.displayPos(sq), { color: 'rgba(255, 246, 224, .75)', size: 1.25, ms: 320 });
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
    if (sq && cls === 'brilliant' && this.rich) {
      ripple(this.fxEl, this.displayPos(sq), { color: 'rgba(38, 194, 163, .95)', size: 2.2, ms: 700 });
    }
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
