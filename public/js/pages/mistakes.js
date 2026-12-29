// Hatalarımdan Öğren: oyun incelemelerindeki kendi hatalarını aralıklı tekrar ile bulmaca olarak çöz.
import { h, toast, confirmModal } from '../util.js';
import { createBoard } from '../components.js';
import { PuzzleRunner } from '../puzzle-runner.js';
import { getMistakes, saveMistakes, gradeMistake, markActivity } from '../store.js';
import { getAnalysisEngine, scoreValue } from '../engine.js';
import { ICONS, classIcon, clsName } from '../icons.js';
import { Chess } from '../../vendor/chess.js';
import { t, locale } from '../i18n.js';
import { track } from '../missions.js';

export function render(main) {
  const page = h('div', { class: 'page' });
  main.append(page);
  let stopSession = null;

  function overview() {
    stopSession?.();
    stopSession = null;
    const list = getMistakes();
    const due = list.filter((m) => m.due <= Date.now());
    page.innerHTML = '';
    page.append(
      h('h1', {}, t('mis.title')),
      h('p', { class: 'muted' }, t('mis.intro')),
      h('div', { class: 'stat-row' },
        h('div', { class: 'stat' }, h('div', { class: 'v' }, due.length), h('div', { class: 'l' }, t('mis.dueToday'))),
        h('div', { class: 'stat' }, h('div', { class: 'v' }, list.length), h('div', { class: 'l' }, t('mis.total'))),
        h('div', { class: 'stat' }, h('div', { class: 'v' }, list.filter((m) => m.streak >= 3).length), h('div', { class: 'l' }, t('mis.learned')))),
      due.length ? h('button', { class: 'btn primary big', style: { maxWidth: '420px' }, onclick: () => session(due), html: `${ICONS.play}<span>${t('mis.startReview', { n: due.length })}</span>` })
        : h('div', { class: 'card' }, list.length ? t('mis.doneToday') : t('mis.empty')),
      list.length ? h('h2', { style: { marginTop: '24px' } }, t('mis.deck')) : null,
      h('div', { class: 'history-list' }, list.slice(0, 100).map((m) => h('div', { class: 'history-item' },
        h('span', { html: classIcon(m.cls, 22) }),
        h('div', {}, h('b', {}, `${t('mis.played')}: ${m.played} → ${t('mis.correct')}: ${m.bestSan}`), h('div', { class: 'small muted' }, `${clsName(m.cls)}${m.opponent ? ` · ${m.opponent}` : ''} · ${t('mis.streak')} ${m.streak}`)),
        h('span', { class: 'small muted' }, m.due <= Date.now() ? t('mis.today') : new Date(m.due).toLocaleDateString(locale())),
        h('button', { class: 'icon-btn', title: t('common.delete'), html: ICONS.x, onclick: async () => {
          if (!(await confirmModal(t('mis.deleteConfirm'), t('common.delete')))) return;
          saveMistakes(getMistakes().filter((x) => x.fen !== m.fen));
          overview();
        } })))));
  }

  function session(items) {
    let i = 0;
    let correctCount = 0;
    page.innerHTML = '';
    const boardWrap = h('div');
    const status = h('div', { class: 'puzzle-status' });
    const info = h('div', { class: 'muted small' });
    const progress = h('div', { class: 'progress' }, h('div', { style: { width: '0%' } }));
    const hintBtn = h('button', { class: 'btn', html: `${ICONS.hint}<span>${t('game.hint')}</span>` });
    const solBtn = h('button', { class: 'btn', html: `${ICONS.eye}<span>${t('puz.solution')}</span>` });
    const nextBtn = h('button', { class: 'btn primary', html: `${ICONS.next}<span>${t('common.next')}</span>`, disabled: true });
    page.append(h('div', { class: 'game-layout' }, h('div', { class: 'board-col' }, h('div', { class: 'board-stack' }, boardWrap)),
      h('div', { class: 'side-panel', style: { height: 'auto', minHeight: 0 } },
        h('div', { class: 'side-head', html: ICONS.mistakes }, h('span', {}, t('mis.title'))),
        h('div', { style: { padding: '14px', display: 'grid', gap: '12px' } }, progress, status, info, h('div', { class: 'row wrap', style: { gap: '8px' } }, hintBtn, solBtn), nextBtn,
          h('button', { class: 'btn ghost', onclick: overview }, t('mis.backToDeck'))))));
    const board = createBoard(boardWrap, { movable: null });
    const engine = getAnalysisEngine('lite');
    let runner = null;

    // Kullanıcının hamlesi en iyi hamleye yakınsa (40 santipiyon) doğru kabul et
    async function validate(fen, uci) {
      const best = await engine.analyse(fen, { depth: 12, multipv: 1 });
      const c = new Chess(fen);
      c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      if (c.isCheckmate()) return true;
      const after = await engine.analyse(c.fen(), { depth: 12, multipv: 1 });
      if (!best.lines[0] || !after.lines[0]) return false;
      const bestVal = scoreValue(best.lines[0]);
      const mine = -scoreValue(after.lines[0]);
      return bestVal - mine <= 40;
    }

    function load() {
      runner?.stop();
      if (i >= items.length) {
        markActivity();
        status.className = 'puzzle-status ok';
        status.textContent = t('mis.sessionDone', { c: correctCount, n: items.length });
        info.textContent = '';
        nextBtn.disabled = true;
        hintBtn.disabled = true;
        solBtn.disabled = true;
        toast(t('mis.greatJob'));
        return;
      }
      const m = items[i];
      progress.firstChild.style.width = `${Math.round((i / items.length) * 100)}%`;
      nextBtn.disabled = true;
      let wrong = false;
      runner = new PuzzleRunner({
        board, puzzle: { fen: m.fen, moves: [m.best] }, setup: false, validate,
        onWrong: () => { wrong = true; status.className = 'puzzle-status bad'; status.textContent = t('puz.tryAgain'); },
        onSolved: ({ shown }) => {
          const ok = !wrong && !shown;
          if (ok) correctCount++;
          gradeMistake(m.fen, ok);
          if (ok) track('mistake');
          status.className = `puzzle-status ${ok ? 'ok' : 'bad'}`;
          status.textContent = ok ? t('mis.foundIt', { m: m.bestSan }) : t('mis.answer', { m: m.bestSan, pv: m.pv });
          nextBtn.disabled = false;
        },
      });
      const turn = new Chess(m.fen).turn() === 'w' ? t('common.whiteToMove') : t('common.blackToMove');
      status.className = 'puzzle-status';
      status.textContent = `${turn}. ${t('mis.findBest')}`;
      info.textContent = `${t('mis.playedInGame')}: ${m.played} (${clsName(m.cls)})${m.opponent ? ` · ${t('game.opponent')}: ${m.opponent}` : ''}`;
      runner.start();
    }
    hintBtn.onclick = () => runner?.hint();
    solBtn.onclick = () => runner?.showSolution();
    nextBtn.onclick = () => { i++; load(); };
    stopSession = () => { runner?.stop(); board.destroy(); };
    load();
  }

  overview();
  return () => stopSession?.();
}
