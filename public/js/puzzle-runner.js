// Bulmaca çözücü: rakip hamlesini oynar, oyuncunun hamlelerini çözümle karşılaştırır.
import { Chess } from '../vendor/chess.js';
import { uciToMove, sleep } from './util.js';
import { soundForMove, playSound } from './sound.js';
import { afterMove } from './components.js';

export class PuzzleRunner {
  /**
   * @param {object} p
   *  board: Board, puzzle: {fen, moves[]}, setup: true ise moves[0] rakibin hamlesidir
   *  onCorrect(step), onWrong(uci), onSolved(), validate(fen, uci) => Promise<bool> (isteğe bağlı ek kabul)
   */
  constructor({ board, puzzle, setup = true, onCorrect, onWrong, onSolved, validate }) {
    this.board = board;
    this.puzzle = puzzle;
    this.setup = setup;
    this.onCorrect = onCorrect;
    this.onWrong = onWrong;
    this.onSolved = onSolved;
    this.validate = validate;
    this.chess = new Chess(puzzle.fen);
    this.idx = 0;
    this.mistakes = 0;
    this.hintsUsed = 0;
    this.done = false;
    this.busy = false;
    this.token = 0;
    this.lastMove = null;
    board.set({
      onMove: (from, to, promotion) => this.userMove(from, to, promotion),
      getDests: (sq) => this.chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
      movable: null,
      premove: false,
    });
  }

  get playerColor() {
    const c = new Chess(this.puzzle.fen);
    if (this.setup) return c.turn() === 'w' ? 'b' : 'w';
    return c.turn();
  }

  async start() {
    const my = ++this.token;
    this.board.setArrows([]);
    this.board.setSquareClass('hint', []);
    this.board.setSquareClass('wrong', []);
    this.board.setSquareClass('right', []);
    this.board.setBadge(null, null);
    this.chess = new Chess(this.puzzle.fen);
    this.idx = 0;
    this.done = false;
    this.pendingWrong = false;
    this.board.setOrientation(this.playerColor === 'w' ? 'white' : 'black');
    this.board.setPosition(this.chess.fen(), { animate: false });
    if (this.setup) {
      this.board.set({ movable: null, waiting: this.playerColor });
      await sleep(550);
      if (my !== this.token) return;
      this.play(this.puzzle.moves[0]);
      this.idx = 1;
    }
    this.enable();
  }

  enable() {
    this.board.set({ movable: this.done ? null : this.chess.turn(), turn: this.chess.turn() });
  }

  play(uci) {
    const m = this.chess.move(uciToMove(uci));
    this.lastMove = [m.from, m.to];
    this.board.setPosition(this.chess.fen(), afterMove(this.chess, m));
    soundForMove(m, this.chess.inCheck());
    return m;
  }

  async userMove(from, to, promotion) {
    if (this.done || this.busy || this.pendingWrong) return;
    const my = this.token;
    const expected = this.puzzle.moves[this.idx];
    const uci = from + to + (promotion || '');
    const test = new Chess(this.chess.fen());
    let mv;
    try { mv = test.move({ from, to, promotion }); } catch { this.board.setPosition(this.chess.fen(), { lastMove: this.lastMove }); return; }
    let ok = uci === expected || (expected && expected.length === 4 && uci.slice(0, 4) === expected && promotion === 'q');
    if (!ok && test.isCheckmate()) ok = true; // her mat hamlesi doğrudur
    if (!ok && this.validate) {
      this.busy = true;
      this.board.set({ movable: null });
      try { ok = await this.validate(this.chess.fen(), mv.lan); } catch { ok = false; }
      this.busy = false;
      if (my !== this.token) return;
    }
    if (!ok) {
      this.mistakes++;
      this.pendingWrong = true;
      this.play(mv.lan);
      this.board.setSquareClass('wrong', [mv.to]);
      playSound('wrong');
      this.board.set({ movable: null });
      this.onWrong?.(mv.lan);
      await sleep(700);
      if (my !== this.token) return;
      this.undoWrong();
      this.board.setSquareClass('wrong', []);
      this.board.setPosition(this.chess.fen(), { lastMove: null });
      this.enable();
      return;
    }
    this.play(mv.lan);
    this.board.setSquareClass('hint', []);
    this.board.setArrows([]);
    this.idx++;
    const finished = this.idx >= this.puzzle.moves.length || this.chess.isGameOver();
    if (finished) {
      this.finish();
      return;
    }
    this.onCorrect?.(this.idx);
    playSound('correct');
    // Rakip cevap verirken oyuncu sıradaki taşını şimdiden tutabilir
    this.board.set({ movable: null, waiting: this.playerColor });
    await sleep(450);
    if (my !== this.token) return;
    this.play(this.puzzle.moves[this.idx]);
    this.idx++;
    if (this.idx >= this.puzzle.moves.length) { this.finish(); return; }
    this.enable();
  }

  finish() {
    this.done = true;
    this.board.set({ movable: null });
    this.board.setSquareClass('right', this.lastMove ? [this.lastMove[1]] : []);
    if (this.chess.isCheckmate()) this.board.showMate(this.chess.turn());
    else this.board.celebrate(this.lastMove?.[1]);
    playSound('correct');
    this.onSolved?.({ mistakes: this.mistakes, hints: this.hintsUsed });
  }

  hint() {
    if (this.done) return;
    const expected = this.puzzle.moves[this.idx];
    if (!expected) return;
    this.hintsUsed++;
    if (this.hintsUsed % 2 === 1) this.board.setSquareClass('hint', [expected.slice(0, 2)]);
    else this.board.setArrows([{ from: expected.slice(0, 2), to: expected.slice(2, 4), color: 'teal' }]);
  }

  /** Yanlış hamle tahtadaysa geri alır. */
  undoWrong() {
    if (!this.pendingWrong) return;
    this.pendingWrong = false;
    this.chess.undo();
  }

  /** Çözümü kalan hamlelerle oynatır. */
  async showSolution() {
    if (this.done || this.busy) return;
    this.undoWrong();
    this.board.setSquareClass('wrong', []);
    const my = ++this.token;
    this.mistakes = Math.max(1, this.mistakes);
    this.board.set({ movable: null });
    while (this.idx < this.puzzle.moves.length) {
      this.play(this.puzzle.moves[this.idx]);
      if (this.chess.isCheckmate()) this.board.showMate(this.chess.turn());
      this.idx++;
      await sleep(this.board.anime ? 850 : 650);
      if (my !== this.token) return;
    }
    this.done = true;
    this.onSolved?.({ mistakes: this.mistakes, hints: this.hintsUsed, shown: true });
  }

  stop() { this.token++; this.done = true; }
}
