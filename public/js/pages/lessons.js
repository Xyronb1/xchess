// Dersler: kategori listesi ve adım adım ders oynatıcı (metin, quiz, hamle bul, motora karşı hedef, açılış satırı, bulmaca seti).
import { Chess } from '../../vendor/chess.js';
import { h, toast, sleep, uciToMove } from '../util.js';
import { createBoard } from '../components.js';
import { PuzzleRunner } from '../puzzle-runner.js';
import { getAnalysisEngine, scoreValue } from '../engine.js';
import { getProfile, updateProfile, checkAchievements, markActivity } from '../store.js';
import { ICONS } from '../icons.js';
import { soundForMove, playSound } from '../sound.js';
import { refreshNav } from '../app.js';
import { t, L } from '../i18n.js';
import { themeGoal } from '../data/puzzle-data.js';

let lessonsCache = null;
async function loadLessons() {
  if (!lessonsCache) {
    lessonsCache = fetch('data/lessons.json').then((r) => {
      if (!r.ok) throw new Error(`lessons.json (${r.status})`);
      return r.json();
    }).catch((err) => { lessonsCache = null; throw err; });
  }
  return lessonsCache;
}

export async function render(main, { route, args }) {
  const data = await loadLessons();
  if (route === 'lesson' && args[0]) return renderLesson(main, data, args[0]);
  return renderList(main, data);
}

function renderList(main, data) {
  const done = getProfile().lessons;
  const all = data.categories.flatMap((c) => c.lessons);
  const doneCount = all.filter((l) => done[l.id]).length;
  const next = all.find((l) => !done[l.id]);
  const page = h('div', { class: 'page' },
    h('div', { class: 'row wrap', style: { marginBottom: '10px' } }, h('h1', { style: { margin: 0 } }, t('nav.lessons')), h('span', { class: 'spacer' }),
      next ? h('a', { class: 'btn primary', href: `#/lesson/${next.id}`, html: `${ICONS.play}<span>${t('les.continue')}: ${L(next.title)}</span>` }) : null),
    h('p', { class: 'muted' }, t('les.intro', { n: all.length, d: doneCount, o: data.categories.find((c) => c.id === 'openings')?.lessons.length || 0 })),
    h('div', { class: 'progress', style: { marginBottom: '20px' } }, h('div', { style: { width: `${Math.round((doneCount / all.length) * 100)}%` } })),
    h('div', { class: 'lesson-cats' }, data.categories.map((cat) => {
      const cd = cat.lessons.filter((l) => done[l.id]).length;
      return h('section', {},
        h('h2', {}, h('span', { class: 'cat-ico' }, cat.icon), L(cat.name),
          cat.level ? h('span', { class: `tier t${cat.level}` }, t(`les.tier${cat.level}`)) : h('span', { class: 'tier' }, t('les.library')),
          h('span', { class: 'cnt' }, `${cd}/${cat.lessons.length}`)),
        h('div', { class: 'lesson-list' }, cat.lessons.map((l, i) => h('a', { class: `lesson-item ${done[l.id] ? 'done' : ''}`, href: `#/lesson/${l.id}` },
          h('div', { class: 'num' }, done[l.id] ? '✓' : i + 1),
          h('div', { style: { minWidth: 0 } }, h('div', { class: 't' }, L(l.title)), h('div', { class: 'd' }, L(l.desc)))))));
    })));
  main.append(page);
  return null;
}

function renderLesson(main, data, id) {
  const all = data.categories.flatMap((c) => c.lessons.map((l) => ({ ...l, cat: c })));
  const idx = all.findIndex((l) => l.id === id);
  if (idx < 0) { location.hash = '#/lessons'; return null; }
  const lesson = all[idx];
  const nextLesson = all[idx + 1];
  const firstTask = lesson.steps.find((st) => st.type !== 'text' && st.fen);
  const lessonSide = firstTask ? firstTask.fen.split(' ')[1] : 'w';
  let stepIndex = 0;
  let stepDone = false;
  let destroyed = false;
  let stepCleanup = null;
  let token = 0;

  const page = h('div', { class: 'page' });
  main.append(page);
  const boardWrap = h('div');
  const dots = h('div', { class: 'step-dots' });
  const content = h('div');
  const status = h('div', { class: 'puzzle-status', style: { margin: '0 14px' } });
  const controls = h('div', { class: 'row wrap', style: { gap: '8px', padding: '0 14px' } });
  const prevBtn = h('button', { class: 'btn', html: `${ICONS.prev}<span>${t('common.back')}</span>`, onclick: () => go(stepIndex - 1) });
  const nextBtn = h('button', { class: 'btn primary', html: `<span>${t('common.continue')}</span>${ICONS.next}`, onclick: () => go(stepIndex + 1) });
  const side = h('div', { class: 'side-panel', style: { height: 'auto', minHeight: '0' } },
    h('div', { class: 'side-head' }, h('span', {}, `${lesson.cat.icon} ${L(lesson.cat.name)}`), h('a', { class: 'btn ghost small', style: { marginLeft: 'auto' }, href: '#/lessons' }, t('les.all'))),
    h('div', { style: { padding: '14px 14px 4px' } }, h('h2', { style: { margin: 0 } }, L(lesson.title)), h('div', { class: 'muted small' }, L(lesson.desc))),
    dots, content, status, controls,
    h('div', { class: 'row', style: { padding: '14px', gap: '8px' } }, prevBtn, h('span', { class: 'spacer' }), nextBtn));
  page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, boardWrap)), side));
  const board = createBoard(boardWrap, { movable: null });
  board.setPosition(new Chess().fen(), { animate: false });

  function setStatus(kind, text) {
    status.className = `puzzle-status ${kind}`;
    status.textContent = text;
    status.style.display = text ? '' : 'none';
  }

  function markStepDone() {
    stepDone = true;
    nextBtn.disabled = false;
    renderDots();
    if (stepIndex === lesson.steps.length - 1) completeLesson();
  }

  function completeLesson() {
    const already = getProfile().lessons[lesson.id];
    updateProfile((p) => { p.lessons[lesson.id] = Date.now(); });
    markActivity();
    checkAchievements();
    refreshNav();
    if (!already) { playSound('win'); toast(`${t('les.completed')}: ${L(lesson.title)} 🎓`); }
    nextBtn.innerHTML = nextLesson ? `<span>${t('les.next')}</span>${ICONS.next}` : `<span>${t('nav.lessons')}</span>`;
  }

  function renderDots() {
    dots.innerHTML = '';
    lesson.steps.forEach((_, i) => dots.append(h('span', { class: i < stepIndex || (i === stepIndex && stepDone) ? 'done' : i === stepIndex ? 'cur' : '' })));
  }

  function go(i) {
    if (i >= lesson.steps.length) {
      if (nextLesson) location.hash = `#/lesson/${nextLesson.id}`;
      else location.hash = '#/lessons';
      return;
    }
    if (i < 0) return;
    stepCleanup?.();
    stepCleanup = null;
    token++;
    stepIndex = i;
    stepDone = false;
    content.innerHTML = '';
    controls.innerHTML = '';
    setStatus('', '');
    board.setArrows([]);
    board.setBadge(null, null);
    for (const cls of ['hint', 'wrong', 'right', 'target', 'mark']) board.setSquareClass(cls, []);
    board.set({ movable: null, onMove: null, getDests: null });
    prevBtn.disabled = i === 0;
    nextBtn.disabled = true;
    nextBtn.innerHTML = `<span>${t('common.continue')}</span>${ICONS.next}`;
    renderDots();
    const step = lesson.steps[i];
    const runner = STEP_RENDERERS[step.type];
    if (!runner) { content.append(h('p', { class: 'lesson-text' }, '?')); markStepDone(); return; }
    stepCleanup = runner(step) || null;
  }

  // ---------------- Adım türleri ----------------
  const textBlock = (text, extra) => h('div', { class: 'lesson-text' }, text, extra);

  const STEP_RENDERERS = {
    text(step) {
      // Anlatım diyagramı dersin oyuncu tarafından gösterilir (diyagramdaki sıra kimde olursa olsun)
      if (step.fen) { board.setOrientation(lessonSide === 'b' && lesson.cat.id !== 'openings' ? 'black' : 'white'); board.setPosition(step.fen); }
      // Anlatımı tahtada göster: oklar ve vurgulu kareler
      if (step.arrows) board.setArrows(step.arrows.map((a) => ({ ...a, color: a.color || 'green' })));
      if (step.marks) board.setSquareClass('mark', step.marks);
      content.append(textBlock(L(step.text), step.ideas ? h('ul', {}, step.ideas.map((x) => h('li', {}, L(x)))) : null));
      markStepDone();
    },

    quiz(step) {
      content.append(textBlock(h('b', {}, L(step.q))));
      const opts = h('div', { class: 'quiz-opts' });
      step.options.forEach((o, i) => opts.append(h('button', {
        onclick: (e) => {
          if (stepDone) return;
          if (i === step.answer) {
            e.currentTarget.classList.add('right');
            setStatus('ok', `${t('common.correct')} ${L(step.explain)}`);
            playSound('correct');
            markStepDone();
          } else {
            e.currentTarget.classList.add('wrong');
            setStatus('bad', t('les.wrongTry'));
            playSound('wrong');
          }
        },
      }, L(o))));
      content.append(opts);
    },

    find(step) {
      content.append(textBlock(L(step.text)));
      const chess = new Chess(step.fen);
      const me = chess.turn();
      board.setOrientation(me === 'w' ? 'white' : 'black');
      board.setPosition(step.fen, { animate: false });
      if (step.solution) {
        const runner = new PuzzleRunner({
          board, puzzle: { fen: step.fen, moves: step.solution }, setup: false,
          onWrong: () => setStatus('bad', t('les.notThis')),
          onCorrect: () => setStatus('ok', t('puz.correctContinue')),
          onSolved: ({ shown }) => { setStatus(shown ? '' : 'ok', shown ? t('puz.solutionShown') : t('les.greatCorrect')); markStepDone(); },
        });
        runner.start();
        controls.append(h('button', { class: 'btn small', onclick: () => runner.hint(), html: `${ICONS.hint}<span>${t('game.hint')}</span>` }),
          h('button', { class: 'btn small', onclick: () => runner.showSolution(), html: `${ICONS.eye}<span>${t('puz.solution')}</span>` }));
        return () => runner.stop();
      }
      // Koşullu kabul (şah çek, al, terfi et...)
      const check = (fen, m) => {
        const tc = new Chess(fen);
        const inCheck = tc.inCheck();
        tc.move(m);
        switch (step.accept) {
          case 'check': return tc.inCheck();
          case 'mate': return tc.isCheckmate();
          case 'capture': return !!m.captured;
          case 'promote': return !!m.promotion;
          case 'castle': return m.flags.includes('k') || m.flags.includes('q');
          case 'enpassant': return m.flags.includes('e');
          case 'block': return inCheck && m.piece !== 'k' && !m.captured;
          case 'double': return m.flags.includes('b');
          default: return step.accept.startsWith('capture:') ? m.captured === step.accept.slice(8) : false;
        }
      };
      const my = token;
      board.set({
        movable: me, turn: me, premove: false,
        getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
        onMove: async (from, to, promotion) => {
          if (stepDone) return;
          const m = chess.moves({ verbose: true }).find((x) => x.from === from && x.to === to && (!x.promotion || x.promotion === (promotion || 'q')));
          if (!m) { board.setPosition(chess.fen()); return; }
          const ok = check(chess.fen(), m);
          const tmp = new Chess(chess.fen());
          tmp.move(m);
          board.setPosition(tmp.fen(), { lastMove: [m.from, m.to] });
          soundForMove(m, tmp.inCheck());
          if (ok) { board.set({ movable: null }); setStatus('ok', t('common.correct')); playSound('correct'); markStepDone(); return; }
          setStatus('bad', t('les.notWhatAsked'));
          playSound('wrong');
          board.set({ movable: null });
          await sleep(700);
          if (my !== token) return;
          board.setPosition(chess.fen(), { animate: true });
          board.set({ movable: me, turn: me });
        },
      });
      controls.append(h('button', { class: 'btn small', html: `${ICONS.hint}<span>${t('game.hint')}</span>`, onclick: () => {
        const m = chess.moves({ verbose: true }).find((x) => check(chess.fen(), x));
        if (m) board.setSquareClass('hint', [m.from]);
      } }));
      return null;
    },

    goal(step) {
      const goalText = (g) => t(`goal.${g}`);
      content.append(textBlock(L(step.text), h('div', { class: 'small muted', style: { marginTop: '6px' } }, t('goal.info', { goal: goalText(step.goal), n: step.maxMoves }))));
      const engine = getAnalysisEngine('lite');
      let chess;
      let me;
      let movesMade = 0;
      let over = false;

      const end = (success, msg) => {
        over = true;
        board.set({ movable: null });
        setStatus(success ? 'ok' : 'bad', msg);
        playSound(success ? 'correct' : 'wrong');
        if (success) markStepDone();
      };

      async function userEval() {
        const r = await engine.analyse(chess.fen(), { depth: 12, multipv: 1 });
        if (!r.lines[0]) return 0;
        const v = scoreValue(r.lines[0]);
        return chess.turn() === me ? v : -v;
      }

      async function afterUserMove(m) {
        const gen = token;
        movesMade++;
        if (chess.isCheckmate()) { end(step.goal === 'mate' || step.goal === 'win', step.goal === 'mate' || step.goal === 'win' ? t('goal.mated') : t('goal.mateWrongGoal')); return; }
        if (chess.isDraw()) {
          if (step.goal === 'draw') end(true, t('goal.drawDone'));
          else end(false, chess.isStalemate() ? t('goal.stalemate') : t('goal.drawFail'));
          return;
        }
        if (step.goal === 'promote' && m.promotion) { end(true, t('goal.promoted')); return; }
        if (step.goal === 'win') {
          const v = await userEval();
          if (gen !== token || over) return;
          const oppPawns = chess.board().flat().filter((p) => p && p.type === 'p' && p.color !== me).length;
          if (v >= 700 && (m.promotion || oppPawns === 0)) { end(true, t('goal.won')); return; }
          if (v < 80) { end(false, t('goal.lostEdge')); return; }
        }
        if (movesMade >= step.maxMoves) {
          if (step.goal === 'draw') {
            const v = await userEval();
            if (gen !== token || over) return;
            end(v > -200, v > -200 ? t('goal.held') : t('goal.lostPos'));
          } else end(false, t('goal.outOfMoves', { n: step.maxMoves }));
          return;
        }
        // Motor cevabı
        board.set({ movable: null, waiting: me });
        const res = await engine.analyse(chess.fen(), { depth: 14, movetime: 600, multipv: 1 });
        if (gen !== token || over || destroyed) return;
        if (!res.bestmove) return;
        const om = chess.move(uciToMove(res.bestmove));
        board.setPosition(chess.fen(), { lastMove: [om.from, om.to], check: chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null });
        soundForMove(om, chess.inCheck());
        if (chess.isCheckmate()) { end(false, t('goal.gotMated')); return; }
        if (chess.isDraw()) {
          if (step.goal === 'draw') end(true, t('goal.drawDone'));
          else end(false, t('goal.drawFail'));
          return;
        }
        if (step.goal === 'promote' && om.promotion) { end(false, t('goal.oppPromoted')); return; }
        if (step.goal === 'draw') {
          const v = await userEval();
          if (gen !== token || over) return;
          if (v < -400) { end(false, t('goal.lostPos')); return; }
        }
        setStatus('', t('goal.moveCount', { a: movesMade, b: step.maxMoves }));
        board.set({ movable: me, turn: me });
      }

      function reset() {
        token++;
        engine.stop();
        chess = new Chess(step.fen);
        me = chess.turn();
        movesMade = 0;
        over = false;
        board.setOrientation(me === 'w' ? 'white' : 'black');
        board.setPosition(step.fen, { animate: false });
        board.setArrows([]);
        setStatus('', `${me === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${t('goal.moveCount', { a: 0, b: step.maxMoves })}`);
        const myTok = token;
        board.set({
          movable: me, turn: me, premove: false,
          getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
          onMove: (from, to, promotion) => {
            if (over || chess.turn() !== me || myTok !== token) return;
            let m;
            try { m = chess.move({ from, to, promotion }); } catch { board.setPosition(chess.fen()); return; }
            board.setArrows([]);
            board.setPosition(chess.fen(), { lastMove: [m.from, m.to], check: chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null });
            soundForMove(m, chess.inCheck());
            afterUserMove(m).catch((err) => { console.error(err); setStatus('bad', t('err.engine')); });
          },
        });
      }
      controls.append(
        h('button', { class: 'btn small', html: `${ICONS.hint}<span>${t('game.hint')}</span>`, onclick: async () => {
          if (over || chess.turn() !== me) return;
          const r = await engine.analyse(chess.fen(), { depth: 16, movetime: 1500 });
          if (r.bestmove && !over) board.setArrows([{ from: r.bestmove.slice(0, 2), to: r.bestmove.slice(2, 4), color: 'teal' }]);
        } }),
        h('button', { class: 'btn small', html: `${ICONS.retry}<span>${t('les.restart')}</span>`, onclick: reset }));
      reset();
      return () => { token++; engine.stop(); };
    },

    best(step) {
      content.append(textBlock(L(step.text)));
      const chess = new Chess(step.fen);
      const me = chess.turn();
      const engine = getAnalysisEngine('lite');
      board.setOrientation(me === 'w' ? 'white' : 'black');
      board.setPosition(step.fen, { animate: false });
      setStatus('', `${me === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${t('puz.findBest')}`);
      let busy = false;
      const my = token;
      const bestPromise = engine.analyse(step.fen, { depth: 16, movetime: 2500, multipv: 1 });
      board.set({
        movable: me, turn: me, premove: false,
        getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
        onMove: async (from, to, promotion) => {
          if (busy || stepDone) return;
          busy = true;
          const tc = new Chess(step.fen);
          let m;
          try { m = tc.move({ from, to, promotion }); } catch { busy = false; board.setPosition(step.fen); return; }
          board.setPosition(tc.fen(), { lastMove: [m.from, m.to] });
          soundForMove(m, tc.inCheck());
          board.set({ movable: null });
          setStatus('', t('les.evaluating'));
          try {
            const best = await bestPromise;
            const after = tc.isGameOver() ? null : await engine.analyse(tc.fen(), { depth: 14, movetime: 1500, multipv: 1 });
            if (my !== token) return;
            const bestVal = best.lines[0] ? scoreValue(best.lines[0]) : 0;
            const mine = tc.isCheckmate() ? 100000 : tc.isDraw() ? 0 : after && after.lines[0] ? -scoreValue(after.lines[0]) : 0;
            const loss = bestVal - mine;
            const bestSan = best.bestmove ? new Chess(step.fen).move(uciToMove(best.bestmove)).san : '?';
            if (loss <= step.tolerance || m.lan === best.bestmove) {
              setStatus('ok', m.lan === best.bestmove ? t('les.perfect', { m: bestSan }) : t('les.veryGood', { m: bestSan }));
              playSound('correct');
              markStepDone();
            } else {
              setStatus('bad', t('les.better', { m: bestSan }));
              playSound('wrong');
              board.setArrows([{ from: best.bestmove.slice(0, 2), to: best.bestmove.slice(2, 4), color: 'green' }]);
              await sleep(1600);
              if (my !== token) return;
              board.setArrows([]);
              board.setPosition(step.fen);
              board.set({ movable: me, turn: me });
            }
          } catch (err) {
            console.error(err);
            setStatus('bad', t('err.engine'));
          } finally {
            busy = false;
          }
        },
      });
      return () => engine.stop();
    },

    line(step) {
      content.append(textBlock(L(step.text)));
      const me = step.side;
      board.setOrientation(me === 'w' ? 'white' : 'black');
      const chess = new Chess();
      let i = 0;
      let wrongTries = 0;
      let score = 0;
      const my = token;
      board.setPosition(chess.fen(), { animate: false });
      const progress = h('div', { class: 'small muted', style: { padding: '0 14px' } });
      content.append(progress);
      const updateProgress = () => { progress.textContent = `${t('les.plies', { a: Math.min(i, step.moves.length), b: step.moves.length })}${step.guess ? ` · ${t('les.guessed')}: ${score}` : ''}`; };

      const playAuto = async () => {
        while (i < step.moves.length && chess.turn() !== me) {
          await sleep(450);
          if (my !== token) return;
          const m = chess.move(uciToMove(step.moves[i]));
          i++;
          board.setPosition(chess.fen(), { lastMove: [m.from, m.to], check: chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null });
          soundForMove(m, chess.inCheck());
          updateProgress();
        }
        if (i >= step.moves.length) {
          board.set({ movable: null });
          setStatus('ok', step.guess ? t('les.gameOverGuess', { n: score }) : t('les.lineDone'));
          markStepDone();
          return;
        }
        board.set({ movable: me, turn: me });
        setStatus('', me === 'w' ? t('les.yourTurnW') : t('les.yourTurnB'));
      };

      board.set({
        movable: null, waiting: me, premove: false,
        getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
        onMove: async (from, to, promotion) => {
          if (chess.turn() !== me || i >= step.moves.length) return;
          const expected = step.moves[i];
          const uci = from + to + (promotion || '');
          const okMove = uci === expected || (expected.length === 5 && uci.slice(0, 4) === expected.slice(0, 4) && !promotion);
          if (okMove) {
            const m = chess.move(uciToMove(expected));
            i++;
            if (wrongTries === 0) score++;
            wrongTries = 0;
            board.setArrows([]);
            board.setPosition(chess.fen(), { lastMove: [m.from, m.to], check: chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null });
            soundForMove(m, chess.inCheck());
            updateProgress();
            board.set({ movable: null, waiting: me });
            playAuto();
            return;
          }
          wrongTries++;
          playSound('wrong');
          board.setPosition(chess.fen(), { animate: true });
          if (step.guess && wrongTries >= 2) {
            const m = chess.move(uciToMove(expected));
            i++;
            wrongTries = 0;
            setStatus('bad', `${t('les.playedInGame')}: ${m.san}`);
            board.setPosition(chess.fen(), { lastMove: [m.from, m.to] });
            soundForMove(m, chess.inCheck());
            updateProgress();
            board.set({ movable: null });
            await sleep(900);
            if (my !== token) return;
            playAuto();
            return;
          }
          setStatus('bad', step.guess ? t('les.notPlayed') : t('les.notInLine'));
          if (!step.guess || wrongTries >= 1) board.setArrows([{ from: expected.slice(0, 2), to: expected.slice(2, 4), color: step.guess ? 'yellow' : 'green', opacity: step.guess ? 0.35 : 0.9 }]);
        },
      });
      updateProgress();
      playAuto();
      return null;
    },

    puzzleset(step) {
      content.append(textBlock(L(step.text)));
      const list = step.puzzles || [];
      let k = 0;
      let solved = 0;
      let runner = null;
      const info = h('div', { class: 'small muted', style: { padding: '0 14px' } });
      content.append(info);
      const nextPuzzleBtn = h('button', { class: 'btn small primary', disabled: true, onclick: () => { k++; load(); } }, t('les.nextPosition'));
      controls.append(h('button', { class: 'btn small', onclick: () => runner?.hint(), html: `${ICONS.hint}<span>${t('game.hint')}</span>` }),
        h('button', { class: 'btn small', onclick: () => runner?.showSolution(), html: `${ICONS.eye}<span>${t('puz.solution')}</span>` }), nextPuzzleBtn);
      function load() {
        runner?.stop();
        nextPuzzleBtn.disabled = true;
        if (k >= list.length) {
          info.textContent = '';
          setStatus('ok', t('les.setDone', { a: solved, b: list.length }));
          markStepDone();
          return;
        }
        let failed = false;
        info.textContent = `${t('les.position')} ${k + 1}/${list.length} · ${t('puz.difficulty')} ${list[k].rating}`;
        runner = new PuzzleRunner({
          board, puzzle: list[k],
          onWrong: () => { failed = true; setStatus('bad', t('les.notThis')); },
          onCorrect: () => setStatus('ok', t('puz.correctContinue')),
          onSolved: ({ shown }) => {
            if (!failed && !shown) solved++;
            setStatus(shown ? '' : 'ok', shown ? t('puz.solutionShown') : t('common.correct'));
            nextPuzzleBtn.disabled = false;
            if (k === list.length - 1) nextPuzzleBtn.textContent = t('les.finishSet');
          },
        });
        const mate = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'].find((m) => list[k].themes?.includes(m));
        setStatus('', `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${mate ? themeGoal(mate) : t('puz.findBest')}`);
        runner.start();
      }
      load();
      return () => runner?.stop();
    },
  };

  go(0);
  return () => { destroyed = true; token++; stepCleanup?.(); board.destroy(); };
}
