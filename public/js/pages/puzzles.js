// Bulmacalar: merkez sayfa (bölümler, günün bulmacası, tema antrenmanı), 300 bölüm haritası ve çözme ekranı.
import { h, toast, todayKey, seededRng } from '../util.js';
import { createBoard } from '../components.js';
import { PuzzleRunner } from '../puzzle-runner.js';
import { loadPuzzles, loadExtraPuzzles, loadThemePuzzles, themeLabel, themeGoal, groupLabel, THEME_GROUPS, THEMES } from '../data/puzzle-data.js';
import { getProfile, updateProfile, eloUpdate, checkAchievements, markActivity, addRetry, dueRetries, gradeRetry, getRetries, noteThemes, themeRates } from '../store.js';
import { track } from '../missions.js';
import { ICONS } from '../icons.js';
import { refreshNav } from '../app.js';
import { t } from '../i18n.js';

const MATE_THEMES = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'mateIn5'];

/** Karne ve öneride sayılan, çalışılabilir temalar (evre ve uzunluk temaları anlam taşımaz). */
export const SKILL_THEMES = THEME_GROUPS.filter((g) => g.id !== 'phases' && g.id !== 'mates').flatMap((g) => g.themes);

/** Bulmacanın hedef cümlesi: matsa "N hamlede mat et", değilse tema veya genel hedef. */
function goalOf(puzzle, theme) {
  if (theme) return themeGoal(theme);
  const mate = MATE_THEMES.find((m) => puzzle.themes?.includes(m));
  return mate ? themeGoal(mate) : t('puz.findBest');
}

/** Bölüm durumu: kilitli mi? Önceki bölüm geçildiyse açılır. */
function isUnlocked(n, progress) {
  if (n === 1) return true;
  const prev = progress[n - 1];
  return !!(prev && (prev.solved || prev.passed));
}

let indexCache = null;
async function loadThemeIndex() {
  if (!indexCache) indexCache = fetch('data/puzzles/index.json').then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  return indexCache;
}

export async function render(main, { route, args, query }) {
  if (query.get('daily') === '1') return renderSolver(main, { kind: 'daily' });
  if (route === 'puzzle' && args[0] === 'retry') return renderSolver(main, { kind: 'retry' });
  if (route === 'puzzle' && args[0] === 'theme' && THEMES[args[1]]) return renderSolver(main, { kind: 'theme', theme: args[1] });
  if (route === 'puzzle' && args[0]) return renderSolver(main, { kind: 'level', level: Number(args[0]) });
  if (args[0] === 'levels') return renderMap(main);
  return renderHub(main);
}

function nextLevel(puzzles, progress) {
  let next = 1;
  while (next <= puzzles.length && (progress[next]?.solved || progress[next]?.passed)) next++;
  return next;
}

async function renderHub(main) {
  const [puzzles, index] = await Promise.all([loadPuzzles(), loadThemeIndex()]);
  const p = getProfile();
  const solved = Object.values(p.puzzles).filter((x) => x.solved).length;
  const next = nextLevel(puzzles, p.puzzles);
  const dailyDone = p.daily.date === todayKey() && p.daily.solved;
  const due = dueRetries().length;
  const waiting = getRetries().length;
  const weak = themeRates(SKILL_THEMES)[0];
  const page = h('div', { class: 'page' },
    h('header', { class: 'page-head' },
      h('h1', {}, t('nav.puzzles')),
      h('div', { class: 'head-stat' }, h('span', { class: 'muted' }, t('home.statPuzzle')), h('b', {}, p.puzzleRating))),
    h('div', { class: 'mode-grid' },
      h('a', { class: 'mode-card', href: next <= puzzles.length ? `#/puzzle/${next}` : '#/puzzles/levels' },
        h('span', { class: 'mode-icon', html: ICONS.puzzle }),
        h('div', {}, h('div', { class: 'mode-title' }, t('puz.levels')), h('div', { class: 'mode-sub' }, t('puz.levelsSub', { s: solved, n: puzzles.length })))),
      h('a', { class: 'mode-card', href: '#/puzzles?daily=1' },
        h('span', { class: 'mode-icon', html: ICONS.star }),
        h('div', {}, h('div', { class: 'mode-title' }, t('home.daily')), h('div', { class: 'mode-sub' }, dailyDone ? t('puz.dailyDone') : t('puz.dailySub')))),
      h('a', { class: 'mode-card', href: '#/rush' },
        h('span', { class: 'mode-icon', html: ICONS.rush }),
        h('div', {}, h('div', { class: 'mode-title' }, t('nav.rush')), h('div', { class: 'mode-sub' }, t('puz.rushSub')))),
      h('a', { class: 'mode-card', href: '#/mates' },
        h('span', { class: 'mode-icon', html: ICONS.mates }),
        h('div', {}, h('div', { class: 'mode-title' }, t('nav.mates')), h('div', { class: 'mode-sub' }, t('puz.matesSub')))),
      waiting ? h('a', { class: `mode-card ${due ? '' : 'idle'}`, href: due ? '#/puzzle/retry' : '#/puzzles' },
        h('span', { class: 'mode-icon', html: ICONS.retry }),
        h('div', {}, h('div', { class: 'mode-title' }, t('puz.retryQueue')), h('div', { class: 'mode-sub' }, due ? t('puz.retryDue', { n: due }) : t('puz.retryLater', { n: waiting })))) : null,
      weak && weak.rate < 0.75 ? h('a', { class: 'mode-card', href: `#/puzzle/theme/${weak.theme}` },
        h('span', { class: 'mode-icon', html: ICONS.hint }),
        h('div', {}, h('div', { class: 'mode-title' }, t('puz.weak', { name: themeLabel(weak.theme) })), h('div', { class: 'mode-sub' }, t('puz.weakSub', { p: Math.round(weak.rate * 100) })))) : null),
    h('div', { class: 'row', style: { margin: '4px 0 18px' } }, h('a', { class: 'link', href: '#/puzzles/levels' }, t('puz.map'))));

  for (const g of THEME_GROUPS) {
    const grid = h('div', { class: 'theme-grid' });
    for (const th of g.themes) {
      const total = index[th] || 0;
      if (!total) continue;
      const st = p.themeTraining?.[th] || { solved: 0, tried: 0 };
      grid.append(h('a', { class: 'theme-card', href: `#/puzzle/theme/${th}` },
        h('div', { class: 'theme-name' }, themeLabel(th)),
        h('div', { class: 'theme-meta' }, st.tried ? t('puz.themeProgress', { s: st.solved, n: st.tried }) : t('puz.themeCount', { n: total })),
        h('div', { class: 'bar' }, h('i', { style: { width: `${Math.min(100, Math.round((st.tried / total) * 100))}%` } }))));
    }
    if (grid.children.length) page.append(h('section', { class: 'theme-group' }, h('h2', {}, groupLabel(g)), grid));
  }
  page.append(h('p', { class: 'muted small', style: { marginTop: '24px' } }, t('puz.source')));
  main.append(page);
  return null;
}

async function renderMap(main) {
  const puzzles = await loadPuzzles();
  const p = getProfile();
  const progress = p.puzzles;
  const solved = Object.values(progress).filter((x) => x.solved).length;
  const stars = Object.values(progress).reduce((a, x) => a + (x.stars || 0), 0);
  const next = nextLevel(puzzles, progress);
  const page = h('div', { class: 'page' },
    h('header', { class: 'page-head' },
      h('a', { class: 'back-link', href: '#/puzzles', html: ICONS.prev, title: t('common.back') }),
      h('h1', {}, t('puz.levels')),
      next <= puzzles.length ? h('a', { class: 'btn primary', href: `#/puzzle/${next}`, html: `${ICONS.play}<span>${t('puz.continueLevel', { n: next })}</span>` }) : null),
    h('div', { class: 'stat-row' },
      h('div', { class: 'stat' }, h('div', { class: 'v' }, `${solved}/${puzzles.length}`), h('div', { class: 'l' }, t('puz.solvedLevels'))),
      h('div', { class: 'stat' }, h('div', { class: 'v' }, `★ ${stars}`), h('div', { class: 'l' }, t('puz.totalStars', { n: puzzles.length * 3 }))),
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

/**
 * Tema antrenmanında sıradaki bulmaca: puana göre sıralı listede kaldığın yer.
 * İlk girişte bulmaca puanının biraz altından başlar; liste bitince baştan döner.
 */
function themePointer(list, theme) {
  const st = getProfile().themeTraining?.[theme];
  if (st && Number.isInteger(st.i)) return st.i % list.length;
  const start = getProfile().puzzleRating - 250;
  const i = list.findIndex((x) => x.rating >= start);
  return i < 0 ? Math.max(0, list.length - 20) : i;
}

async function renderSolver(main, mode) {
  const { kind } = mode;
  let puzzle; let level; let list; let pointer;
  if (kind === 'daily') {
    const puzzles = await loadPuzzles();
    let pool = puzzles;
    try { pool = pool.concat(await loadExtraPuzzles()); } catch { /* ek havuz yoksa ana liste */ }
    const rng = seededRng(todayKey());
    const mid = pool.filter((x) => x.rating >= 1000 && x.rating <= 1900);
    const choices = mid.length ? mid : pool;
    puzzle = choices[Math.floor(rng() * choices.length)];
  } else if (kind === 'retry') {
    [puzzle] = dueRetries();
    if (!puzzle) { toast(t('puz.retryEmpty')); location.hash = '#/puzzles'; return null; }
  } else if (kind === 'theme') {
    try { list = await loadThemePuzzles(mode.theme); } catch { list = []; }
    if (!list.length) { toast(t('puz.themeEmpty')); location.hash = '#/puzzles'; return null; }
    pointer = themePointer(list, mode.theme);
    puzzle = list[pointer];
  } else {
    const puzzles = await loadPuzzles();
    level = mode.level;
    if (!Number.isInteger(level) || level < 1 || level > puzzles.length) { location.hash = '#/puzzles/levels'; return null; }
    if (!isUnlocked(level, getProfile().puzzles)) { toast(t('puz.lockedToast')); location.hash = '#/puzzles/levels'; return null; }
    puzzle = puzzles[level - 1];
    list = puzzles;
  }

  const page = h('div', { class: 'page' });
  main.append(page);
  const boardWrap = h('div');
  const status = h('div', { class: 'puzzle-status' });
  const themes = h('div', { class: 'tags' });
  const ratingInfo = h('div', { class: 'muted small' });
  const hintBtn = h('button', { class: 'btn', html: `${ICONS.hint}<span>${t('game.hint')}</span>` });
  const solBtn = h('button', { class: 'btn', html: `${ICONS.eye}<span>${t('puz.showSolution')}</span>` });
  const retryBtn = h('button', { class: 'btn', html: `${ICONS.retry}<span>${t('puz.retry')}</span>` });
  const nextLabel = kind === 'daily' ? t('puz.backToPuzzles') : kind === 'theme' || kind === 'retry' ? t('puz.nextPuzzle') : t('puz.nextLevel');
  const nextBtn = h('button', { class: kind === 'level' ? 'btn primary big' : 'btn big', html: `<span>${nextLabel}</span>${ICONS.next}` });
  const title = kind === 'retry' ? t('puz.retryQueue') : kind === 'daily' ? `${t('home.daily')} · ${todayKey()}` : kind === 'theme' ? themeLabel(mode.theme) : `${t('puz.level')} ${level} / ${list.length}`;
  const backHref = kind === 'level' ? '#/puzzles/levels' : '#/puzzles';
  const side = h('div', { class: 'side-panel compact' },
    h('div', { class: 'side-head' }, h('a', { class: 'back-link', href: backHref, html: ICONS.prev, title: t('common.back') }), h('span', {}, title),
      h('span', { class: 'side-rating' }, `${t('puz.difficulty')} ${puzzle.rating}`)),
    h('div', { class: 'side-body pad' }, status, ratingInfo, themes,
      h('div', { class: 'btn-row' }, hintBtn, solBtn, retryBtn), nextBtn));
  page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, boardWrap)), side));

  const board = createBoard(boardWrap, { movable: null });
  const profile = getProfile();
  const firstTry = kind === 'retry' ? false : kind === 'daily' ? !(profile.daily.date === todayKey())
    : kind === 'theme' ? true : !profile.puzzles[level];
  let attemptCounted = false;
  const goal = goalOf(puzzle, mode.theme);

  const setStatus = (cls, text) => {
    status.className = `puzzle-status ${cls}`;
    status.innerHTML = '';
    status.append(h('span', { class: 'turn-dot', style: { background: runner.playerColor === 'w' ? '#fff' : '#000' } }), h('span', {}, text));
  };
  const showGoal = () => setStatus('', `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')}. ${goal}`);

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

  /** İlerleme: bölüm açılır, tema sayacı ilerler, günün bulmacası işaretlenir. */
  function recordProgress(success, stars, shown) {
    // Aynı bölümü tekrar çözmek veya çözümü izlemek XP vermez
    const fresh = success && !shown && !(kind === 'level' && getProfile().puzzles[level]?.solved) && !(kind === 'daily' && getProfile().daily.date === todayKey() && getProfile().daily.solved);
    noteThemes(puzzle.themes, success);
    if (kind === 'retry') gradeRetry(puzzle.id, success);
    else if (!success) addRetry(puzzle);
    if (kind !== 'retry') updateProfile((p) => {
      if (kind === 'daily') {
        p.daily = { date: todayKey(), solved: success || (p.daily.date === todayKey() && p.daily.solved) };
        return;
      }
      if (kind === 'theme') {
        p.themeTraining = p.themeTraining || {};
        const st = p.themeTraining[mode.theme] || { i: pointer, solved: 0, tried: 0 };
        p.themeTraining[mode.theme] = { i: (pointer + 1) % list.length, solved: st.solved + (success ? 1 : 0), tried: st.tried + 1 };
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
    if (fresh) track('puzzle');
    refreshNav();
  }

  let finished = false;
  const showThemes = () => {
    themes.innerHTML = '';
    for (const th of puzzle.themes || []) if (THEMES[th]) themes.append(h('span', { class: 'tag' }, themeLabel(th)));
  };
  const runner = new PuzzleRunner({
    board, puzzle,
    onCorrect: () => setStatus('ok', t('puz.correctContinue')),
    onWrong: () => { setStatus('bad', t('puz.notThis')); recordRating(false); },
    onSolved: ({ mistakes, hints, shown }) => {
      const clean = !shown && mistakes === 0 && hints === 0;
      const stars = shown ? 0 : clean ? 3 : mistakes + hints <= 1 ? 2 : 1;
      if (shown) setStatus('bad', kind === 'level' ? t('puz.solutionShownNext') : t('puz.solutionShown'));
      else setStatus('ok', kind === 'level' ? `${t('puz.solved')} ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : t('puz.solved'));
      recordRating(clean);
      if (!finished) recordProgress(clean, stars, shown);
      finished = true;
      nextBtn.classList.add('primary');
      showThemes();
    },
  });
  hintBtn.onclick = () => { runner.hint(); setStatus('', t('puz.lookMarked')); };
  solBtn.onclick = () => { runner.showSolution(); };
  retryBtn.onclick = () => { runner.start(); showGoal(); };
  nextBtn.onclick = () => {
    if (kind === 'daily') { location.hash = '#/puzzles'; return; }
    if (kind === 'retry') {
      if (!finished) recordProgress(false, 0, true);
      location.hash = dueRetries().length ? `#/puzzle/retry?n=${Date.now() % 100000}` : '#/puzzles';
      return;
    }
    if (kind === 'theme') {
      if (!finished) recordProgress(false, 0, true); // atlanan bulmaca da sayılır, sıradakine geçilir
      location.hash = `#/puzzle/theme/${mode.theme}?n=${Date.now() % 100000}`;
      return;
    }
    const st = getProfile().puzzles[level];
    if (!st || !st.passed) { toast(t('puz.solveFirst')); return; }
    if (level < list.length) location.hash = `#/puzzle/${level + 1}`;
    else { toast(t('puz.allDone')); location.hash = '#/puzzles/levels'; }
  };

  ratingInfo.textContent = firstTry ? '' : t(kind === 'retry' ? 'puz.retryInfo' : 'puz.replay');
  if (kind === 'theme') showThemes();
  runner.start();
  showGoal();
  return () => { runner.stop(); board.destroy(); };
}
