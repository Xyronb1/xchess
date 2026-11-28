// 300 bölümlük bulmaca haritası, bulmaca çözme ekranı ve günün bulmacası.
import { h, toast, todayKey, seededRng } from '../util.js';
import { createBoard } from '../components.js';
import { PuzzleRunner } from '../puzzle-runner.js';
import { loadPuzzles, loadExtraPuzzles, themeLabel } from '../data/puzzle-data.js';
import { getProfile, updateProfile, eloUpdate, checkAchievements, markActivity } from '../store.js';
import { ICONS } from '../icons.js';
import { refreshNav } from '../app.js';
import { t } from '../i18n.js';

/** Bölüm durumu: kilitli mi? Önceki bölüm geçildiyse açılır. */
function isUnlocked(n, progress) {
  if (n === 1) return true;
  const prev = progress[n - 1];
  return !!(prev && (prev.solved || prev.passed));
}

export async function render(main, { route, args, query }) {
  if (query.get('daily') === '1') return renderSolver(main, { daily: true });
  if (route === 'puzzle' && args[0]) return renderSolver(main, { level: Number(args[0]) });
  return renderMap(main);
}

async function renderMap(main) {
  const puzzles = await loadPuzzles();
  const p = getProfile();
  const progress = p.puzzles;
  const solved = Object.values(progress).filter((x) => x.solved).length;
  const stars = Object.values(progress).reduce((a, x) => a + (x.stars || 0), 0);
  let next = 1;
  while (next <= puzzles.length && (progress[next]?.solved || progress[next]?.passed)) next++;
  const page = h('div', { class: 'page' },
    h('div', { class: 'row wrap', style: { marginBottom: '14px' } },
      h('h1', { style: { margin: 0 } }, t('nav.puzzles')), h('span', { class: 'spacer' }),
      h('a', { class: 'btn', href: '#/puzzles?daily=1', html: `${ICONS.star}<span>${t('home.daily')}</span>` }),
      next <= puzzles.length ? h('a', { class: 'btn primary', href: `#/puzzle/${next}`, html: `${ICONS.play}<span>${t('puz.continueLevel', { n: next })}</span>` }) : null),
    h('div', { class: 'stat-row' },
      h('div', { class: 'stat' }, h('div', { class: 'v' }, `${solved}/${puzzles.length}`), h('div', { class: 'l' }, t('puz.solvedLevels'))),
      h('div', { class: 'stat' }, h('div', { class: 'v' }, `⭐ ${stars}`), h('div', { class: 'l' }, t('puz.totalStars', { n: puzzles.length * 3 }))),
      h('div', { class: 'stat' }, h('div', { class: 'v' }, p.puzzleRating), h('div', { class: 'l' }, t('home.statPuzzle')))),
    h('p', { class: 'muted' }, t('puz.intro')));
  const map = h('div', { class: 'level-map' });
  for (let n = 1; n <= puzzles.length; n++) {
    const st = progress[n];
    const unlocked = isUnlocked(n, progress);
    const cls = ['level', st?.solved ? 'done' : '', st && !st.solved && st.passed ? 'failed' : '', !unlocked ? 'locked' : '', n === next ? 'next' : ''].join(' ');
    map.append(h('button', {
      class: cls, title: unlocked ? `${t('puz.level')} ${n} · ${puzzles[n - 1].rating}` : t('puz.locked'),
      onclick: () => { if (unlocked) location.hash = `#/puzzle/${n}`; else toast(t('puz.passPrevious')); },
    }, n, st?.stars ? h('span', { class: 'stars' }, '★'.repeat(st.stars)) : null));
  }
  page.append(map);
  main.append(page);
  return null;
}

async function renderSolver(main, { level, daily = false }) {
  const puzzles = await loadPuzzles();
  let puzzle;
  if (daily) {
    let pool = puzzles;
    try { pool = pool.concat(await loadExtraPuzzles()); } catch { /* ek havuz yoksa ana liste */ }
    const rng = seededRng(todayKey());
    const mid = pool.filter((x) => x.rating >= 1000 && x.rating <= 1900);
    const list = mid.length ? mid : pool;
    puzzle = list[Math.floor(rng() * list.length)];
  } else {
    if (!Number.isInteger(level) || level < 1 || level > puzzles.length) { location.hash = '#/puzzles'; return null; }
    if (!isUnlocked(level, getProfile().puzzles)) { toast(t('puz.lockedToast')); location.hash = '#/puzzles'; return null; }
    puzzle = puzzles[level - 1];
  }

  const page = h('div', { class: 'page' });
  main.append(page);
  const boardWrap = h('div');
  const status = h('div', { class: 'puzzle-status' });
  const themes = h('div', { class: 'row wrap', style: { gap: '6px' } });
  const ratingInfo = h('div', { class: 'muted small' });
  const hintBtn = h('button', { class: 'btn', html: `${ICONS.hint}<span>${t('game.hint')}</span>` });
  const solBtn = h('button', { class: 'btn', html: `${ICONS.eye}<span>${t('puz.showSolution')}</span>` });
  const retryBtn = h('button', { class: 'btn', html: `${ICONS.retry}<span>${t('puz.retry')}</span>` });
  const nextBtn = h('button', { class: 'btn primary', html: `${ICONS.next}<span>${daily ? t('puz.backToPuzzles') : t('puz.nextLevel')}</span>` });
  const side = h('div', { class: 'side-panel', style: { height: 'auto', minHeight: '0' } },
    h('div', { class: 'side-head', html: ICONS.puzzle }, h('span', {}, daily ? `${t('home.daily')} · ${todayKey()}` : `${t('puz.level')} ${level} / ${puzzles.length}`)),
    h('div', { style: { padding: '14px', display: 'grid', gap: '12px' } }, status, ratingInfo, themes,
      h('div', { class: 'row wrap', style: { gap: '8px' } }, hintBtn, solBtn, retryBtn), nextBtn,
      daily ? null : h('a', { class: 'btn ghost', href: '#/puzzles' }, t('puz.map'))));
  page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, boardWrap)), side));

  const board = createBoard(boardWrap, { movable: null });
  const profile = getProfile();
  const firstTry = daily ? !(profile.daily.date === todayKey()) : !profile.puzzles[level];
  let attemptCounted = false;

  const setStatus = (kind, text) => {
    status.className = `puzzle-status ${kind}`;
    status.innerHTML = '';
    status.append(h('span', { class: 'turn-dot', style: { background: runner.playerColor === 'w' ? '#fff' : '#000' } }), h('span', {}, text));
  };

  /** Puan sadece ilk denemede ve bir kez değişir. */
  function recordRating(success) {
    if (attemptCounted || !firstTry) { attemptCounted = true; return; }
    attemptCounted = true;
    updateProfile((p) => {
      const before = p.puzzleRating;
      p.puzzleRating = eloUpdate(before, puzzle.rating, success ? 1 : 0, 28);
      p.puzzleHistory.push({ t: Date.now(), r: p.puzzleRating });
      if (p.puzzleHistory.length > 500) p.puzzleHistory.shift();
      const d = p.puzzleRating - before;
      ratingInfo.textContent = `${t('home.statPuzzle')}: ${p.puzzleRating} (${d >= 0 ? '+' : ''}${d})`;
    });
  }

  /** Bölüm ilerlemesi: çözüldü veya çözüm görüldü -> sonraki bölüm açılır. */
  function recordProgress(success, stars, shown) {
    updateProfile((p) => {
      if (daily) {
        p.daily = { date: todayKey(), solved: success || (p.daily.date === todayKey() && p.daily.solved) };
        return;
      }
      const prev = p.puzzles[level] || {};
      p.puzzles[level] = {
        solved: !!prev.solved || success, passed: true, stars: Math.max(prev.stars || 0, stars),
        attempts: (prev.attempts || 0) + 1, shown: !!shown || !!prev.shown,
      };
    });
    markActivity();
    checkAchievements();
    refreshNav();
  }

  const runner = new PuzzleRunner({
    board, puzzle,
    onCorrect: () => setStatus('ok', t('puz.correctContinue')),
    onWrong: () => {
      setStatus('bad', t('puz.notThis'));
      recordRating(false);
    },
    onSolved: ({ mistakes, hints, shown }) => {
      const stars = shown ? 0 : mistakes === 0 && hints === 0 ? 3 : mistakes + hints <= 1 ? 2 : 1;
      if (shown) setStatus('bad', daily ? t('puz.solutionShown') : t('puz.solutionShownNext'));
      else setStatus('ok', `${t('puz.solved')} ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`);
      recordRating(!shown && mistakes === 0 && hints === 0);
      recordProgress(!shown, stars, shown);
      themes.innerHTML = '';
      for (const t of puzzle.themes || []) themes.append(h('span', { class: 'tag' }, themeLabel(t)));
      ratingInfo.textContent = `${ratingInfo.textContent ? ratingInfo.textContent + ' · ' : ''}${t('puz.difficulty')}: ${puzzle.rating}`;
    },
  });
  hintBtn.onclick = () => { runner.hint(); setStatus('', t('puz.lookMarked')); };
  solBtn.onclick = () => { runner.showSolution(); };
  retryBtn.onclick = () => { runner.start(); setStatus('', `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${t('puz.findBest')}`); };
  nextBtn.onclick = () => {
    if (daily) { location.hash = '#/puzzles'; return; }
    const st = getProfile().puzzles[level];
    if (!st || !st.passed) { toast(t('puz.solveFirst')); return; }
    if (level < puzzles.length) location.hash = `#/puzzle/${level + 1}`;
    else { toast(t('puz.allDone')); location.hash = '#/puzzles'; }
  };

  setStatus('', `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${t('puz.findBest')}`);
  ratingInfo.textContent = firstTry ? '' : t('puz.replay');
  runner.start();
  return () => { runner.stop(); board.destroy(); };
}
