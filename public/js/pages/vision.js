// Görüş Antrenmanı: 30 saniyede söylenen kareye tıkla. Koordinat ezberini ve tahta görüşünü geliştirir.
import { h, formatClock } from '../util.js';
import { createBoard } from '../components.js';
import { getProfile, updateProfile, checkAchievements, markActivity } from '../store.js';
import { playSound } from '../sound.js';
import { t } from '../i18n.js';

const FILES = 'abcdefgh';
const DURATION = 30000;

export function render(main) {
  let color = 'white';
  let coords = true;
  let running = false;
  let score = 0;
  let target = null;
  let timeLeft = DURATION;
  let timer = null;
  let last = 0;

  const boardWrap = h('div');
  const targetEl = h('div', { class: 'vision-target' }, '—');
  const scoreEl = h('div', { style: { fontSize: '22px', fontWeight: 800, textAlign: 'center' } }, `${t('rush.score')}: 0`);
  const timeEl = h('div', { class: 'clock', style: { margin: '0 auto', textAlign: 'center' } }, formatClock(DURATION));
  const bestEl = h('div', { class: 'muted', style: { textAlign: 'center' } });
  const startBtn = h('button', { class: 'btn primary big', onclick: start }, t('vis.start'));
  const colorSeg = h('div', { class: 'seg' },
    h('button', { class: 'active', onclick: (e) => setColor('white', e.target) }, t('vis.whiteSide')),
    h('button', { onclick: (e) => setColor('black', e.target) }, t('vis.blackSide')));
  const coordToggle = h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { coords = e.target.checked; board.set({ coords }); } }), t('vis.showCoords'));

  const page = h('div', { class: 'page' }, h('div', { class: 'game-layout' },
    h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, boardWrap)),
    h('div', { class: 'side-panel', style: { height: 'auto', minHeight: 0 } },
      h('div', { class: 'side-head' }, `👁️ ${t('vis.title')}`),
      h('div', { style: { padding: '16px', display: 'grid', gap: '14px' } },
        h('p', { class: 'muted', style: { margin: 0 } }, t('vis.intro')),
        targetEl, timeEl, scoreEl, bestEl, colorSeg, coordToggle, startBtn))));
  main.append(page);

  const board = createBoard(boardWrap, { movable: null, coords: true, onSquareClick: (sq) => onClick(sq) });
  board.setPosition('8/8/8/8/8/8/8/8 w - - 0 1', { animate: false });
  showBest();

  function showBest() { bestEl.textContent = `${t('rush.record')}: ${getProfile().vision.best}`; }

  function setColor(c, btn) {
    if (running) return;
    color = c;
    colorSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
    board.setOrientation(c);
  }

  function randomSquare() {
    let sq;
    do { sq = FILES[Math.floor(Math.random() * 8)] + (1 + Math.floor(Math.random() * 8)); } while (sq === target);
    return sq;
  }

  function start() {
    running = true;
    score = 0;
    timeLeft = DURATION;
    scoreEl.textContent = `${t('rush.score')}: 0`;
    startBtn.disabled = true;
    target = randomSquare();
    targetEl.textContent = target;
    last = performance.now();
    timer = setInterval(() => {
      const now = performance.now();
      timeLeft -= now - last;
      last = now;
      timeEl.textContent = formatClock(timeLeft);
      if (timeLeft <= 0) stop();
    }, 100);
  }

  function onClick(sq) {
    if (!running) return;
    if (sq === target) {
      score++;
      scoreEl.textContent = `${t('rush.score')}: ${score}`;
      board.setSquareClass('right', [sq]);
      playSound('tick');
      target = randomSquare();
      targetEl.textContent = target;
    } else {
      board.setSquareClass('wrong', [sq]);
      playSound('wrong');
    }
    setTimeout(() => { board.setSquareClass('right', []); board.setSquareClass('wrong', []); }, 250);
  }

  function stop() {
    running = false;
    clearInterval(timer);
    timeEl.textContent = formatClock(0);
    targetEl.textContent = `${score} ✓`;
    startBtn.disabled = false;
    startBtn.textContent = t('common.again');
    updateProfile((p) => { if (score > p.vision.best) p.vision.best = score; });
    markActivity();
    checkAchievements();
    showBest();
  }

  return () => { clearInterval(timer); board.destroy(); };
}
