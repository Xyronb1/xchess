// Bulmaca Yarışı: 3 dakika, 5 dakika veya hayatta kalma (3 hata hakkı). Bulmacalar giderek zorlaşır.
import { h, formatClock, shuffle } from '../util.js';
import { createBoard } from '../components.js';
import { PuzzleRunner } from '../puzzle-runner.js';
import { loadPuzzles, loadExtraPuzzles } from '../data/puzzle-data.js';
import { getProfile, updateProfile, checkAchievements, markActivity, addRetry, noteThemes } from '../store.js';
import { ICONS } from '../icons.js';
import { playSound } from '../sound.js';
import { track } from '../missions.js';
import { t } from '../i18n.js';

const MODES = [
  { id: 'm3', time: 180000 },
  { id: 'm5', time: 300000 },
  { id: 'survival', time: null },
];

export async function render(main) {
  const page = h('div', { class: 'page' });
  main.append(page);
  let cleanupRun = null;

  function menu() {
    cleanupRun?.();
    cleanupRun = null;
    const best = getProfile().rush;
    page.innerHTML = '';
    page.append(h('h1', {}, `⚡ ${t('nav.rush')}`),
      h('p', { class: 'muted' }, t('rush.intro')),
      h('div', { class: 'tiles' }, MODES.map((m) => h('button', { class: 'tile', style: { border: 0, cursor: 'pointer', color: 'inherit', textAlign: 'left' }, onclick: () => start(m) },
        h('div', { class: 'ico', style: { background: '#e6602d33', color: '#e6602d' }, html: ICONS.rush }),
        h('div', {}, h('b', {}, t(`rush.${m.id}`)), h('span', {}, t(`rush.${m.id}.d`)), h('div', { style: { marginTop: '6px', fontWeight: 800 } }, `${t('rush.best')}: ${best[m.id] || 0}`))))));
  }

  async function start(mode) {
    cleanupRun?.();
    cleanupRun = null;
    page.innerHTML = '<div class="spinner"></div>';
    let pool;
    try {
      pool = (await loadPuzzles()).concat(await loadExtraPuzzles().catch(() => []));
    } catch (err) {
      page.innerHTML = '';
      page.append(h('div', { class: 'card' }, `${t('err.puzzlesLoad')}: ${err.message}`));
      return;
    }
    // Zorluk sırası: puan aralıklarından karışık seçim
    const sorted = pool.slice().sort((a, b) => a.rating - b.rating);
    const tiers = [];
    const tierSize = Math.ceil(sorted.length / 12);
    for (let i = 0; i < 12; i++) tiers.push(shuffle(sorted.slice(i * tierSize, (i + 1) * tierSize)));
    const sequence = [];
    for (let i = 0; i < 12; i++) sequence.push(...tiers[i].slice(0, 6));
    for (let i = 0; i < 12; i++) sequence.push(...tiers[i].slice(6));

    let score = 0;
    let strikes = 0;
    let index = 0;
    let timeLeft = mode.time;
    let over = false;
    let last = performance.now();
    page.innerHTML = '';
    const boardWrap = h('div');
    const scoreEl = h('div', { style: { fontSize: '54px', fontWeight: 900, textAlign: 'center' } }, '0');
    const timeEl = h('div', { class: 'clock', style: { textAlign: 'center', fontSize: '30px', margin: '0 auto' } }, mode.time ? formatClock(timeLeft) : '∞');
    const strikesEl = h('div', { style: { fontSize: '26px', textAlign: 'center', letterSpacing: '6px' } });
    const statusEl = h('div', { class: 'puzzle-status' }, t('rush.ready'));
    const log = h('div', { class: 'row wrap', style: { gap: '4px' } });
    const side = h('div', { class: 'side-panel', style: { height: 'auto', minHeight: 0 } },
      h('div', { class: 'side-head', html: ICONS.rush }, h('span', {}, `${t('nav.rush')} · ${t(`rush.${mode.id}`)}`)),
      h('div', { style: { padding: '16px', display: 'grid', gap: '14px' } }, timeEl, scoreEl, strikesEl, statusEl, log,
        h('button', { class: 'btn', onclick: () => end(t('rush.ended')) }, t('rush.finish'))));
    page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, boardWrap)), side));
    const board = createBoard(boardWrap, { movable: null, animMs: 110 });
    let runner = null;
    let combo = 0;

    const drawStrikes = () => { strikesEl.textContent = '✖'.repeat(strikes) + '○'.repeat(3 - strikes); strikesEl.style.color = strikes ? '#fa412d' : '#888'; };
    drawStrikes();

    const timer = mode.time ? setInterval(() => {
      if (over) return;
      const now = performance.now();
      timeLeft -= now - last;
      last = now;
      timeEl.textContent = formatClock(timeLeft);
      timeEl.classList.toggle('low', timeLeft < 20000);
      if (timeLeft <= 0) end(t('rush.timeUp'));
    }, 100) : null;

    function next() {
      if (over) return;
      if (index >= sequence.length) { end(t('rush.allDone')); return; }
      const puzzle = sequence[index++];
      let failed = false;
      runner?.stop();
      runner = new PuzzleRunner({
        board, puzzle,
        onWrong: () => {
          if (failed || over) return;
          failed = true;
          combo = 0;
          addRetry(puzzle);
          noteThemes(puzzle.themes, false);
          strikes++;
          drawStrikes();
          log.append(h('span', { class: 'res l' }, '✖'));
          statusEl.className = 'puzzle-status bad';
          statusEl.textContent = t('common.wrong');
          runner.stop();
          if (strikes >= 3) { setTimeout(() => end(t('rush.threeStrikes')), 500); return; }
          setTimeout(next, 700);
        },
        onSolved: () => {
          if (over || failed) return;
          score++;
          combo++;
          noteThemes(puzzle.themes, true);
          if (combo >= 3) board.callout(t('rush.combo', { n: combo }));
          scoreEl.textContent = String(score);
          log.append(h('span', { class: 'res w' }, '✓'));
          statusEl.className = 'puzzle-status ok';
          statusEl.textContent = t('common.correct');
          setTimeout(next, 350);
        },
        onCorrect: () => { statusEl.className = 'puzzle-status ok'; statusEl.textContent = t('common.continue'); },
      });
      statusEl.className = 'puzzle-status';
      statusEl.textContent = `${runner.playerColor === 'w' ? t('common.whiteToMove') : t('common.blackToMove')} · ${t('puz.difficulty')} ${puzzle.rating}`;
      runner.start();
    }

    function end(reason) {
      if (over) return;
      over = true;
      clearInterval(timer);
      runner?.stop();
      board.set({ movable: null });
      playSound('end');
      const best = getProfile().rush[mode.id] || 0;
      const record = score > best;
      updateProfile((p) => { if (score > (p.rush[mode.id] || 0)) p.rush[mode.id] = score; });
      markActivity();
      checkAchievements();
      track('rush', score);
      side.querySelector('div[style]').prepend(h('div', { class: 'card flat', style: { textAlign: 'center' } },
        h('h2', { style: { margin: '0 0 4px' } }, reason), h('div', {}, `${t('rush.score')}: ${score}`), record ? h('div', { style: { color: 'var(--gold-2)', fontWeight: 800 } }, `🎉 ${t('rush.newRecord')}`) : h('div', { class: 'muted' }, `${t('rush.record')}: ${best}`),
        h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '10px', gap: '8px' } },
          h('button', { class: 'btn primary', onclick: () => start(mode) }, t('common.again')), h('button', { class: 'btn', onclick: menu }, t('common.menu')))));
    }

    cleanupRun = () => { over = true; clearInterval(timer); runner?.stop(); board.destroy(); };
    last = performance.now();
    next();
  }

  menu();
  return () => cleanupRun?.();
}
