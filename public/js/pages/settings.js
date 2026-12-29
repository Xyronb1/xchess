// Ayarlar: dil, tahta teması, taş takımı, ses, animasyon, analiz motoru, veri yedekleme.
import { Chess } from '../../vendor/chess.js';
import { h, toast, confirmModal, download, storage, IS_APP } from '../util.js';
import { getSettings, setSettings, resetAll } from '../store.js';
import { createBoard, afterMove } from '../components.js';
import { refreshNav, route } from '../app.js';
import { playSound, soundForMove, SOUND_PACKS } from '../sound.js';
import { BOARD_THEMES, PIECE_SETS, COMBOS, pieceUrl, swatchStyle, squareStripStyle } from '../themes.js';
import { t, L, LANGS, getLang, setLang } from '../i18n.js';
import { updateRow } from '../updater.js';

/** Efekt düğmeleri: [başlangıç FEN'i, oynanacak hamle] */
const DEMOS = {
  check: ['r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 'c4f7'],
  queen: ['r1b1kbnr/ppp2ppp/2n5/3q4/3P4/2N5/PP3PPP/R1BQKBNR w KQkq - 0 1', 'c3d5'],
  rook: ['4k3/pp3ppp/8/8/3r4/5N2/PP3PPP/4K2R w K - 0 1', 'f3d4'],
  promo: ['8/3P1k2/8/8/8/8/5PPP/6K1 w - - 0 1', 'd7d8q'],
  mate: ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 'h5f7'],
};

export function render(main) {
  const s = getSettings();
  const preview = h('div', { style: { maxWidth: '320px' } });
  const row = (label, control, hint) => h('div', { class: 'form-row' }, h('div', {}, h('b', {}, label), hint ? h('div', { class: 'small muted' }, hint) : null), control);
  const check = (key) => h('label', { class: 'toggle', style: { width: 'fit-content' } }, h('input', {
    type: 'checkbox', checked: !!s[key],
    onchange: (e) => { setSettings({ [key]: e.target.checked }); if (key === 'sound' && e.target.checked) playSound('move'); rebuildPreview(); },
  }), t('common.on'));

  const themeGrid = h('div', { class: 'theme-swatches' }, BOARD_THEMES.map((th) => h('div', {},
    h('button', {
      'data-id': th.id,
      class: `swatch ${s.boardTheme === th.id ? 'active' : ''}`, title: L(th.name),
      style: swatchStyle(th),
      onclick: () => applyLook({ boardTheme: th.id }),
    }, h('i', { style: { background: th.light } }), h('i', { style: { background: th.dark } }), h('i', { style: { background: th.dark } }), h('i', { style: { background: th.light } })),
    h('div', { class: 'swatch-label' }, L(th.name)))));

  const pieceGrid = h('div', { class: 'piece-sets' }, PIECE_SETS.map((ps) => h('button', {
    'data-id': ps.id, class: `piece-set ${s.pieceSet === ps.id ? 'active' : ''}`, onclick: () => applyLook({ pieceSet: ps.id }),
  }, pieceStrip(ps.id), L(ps.name))));

  const comboGrid = h('div', { class: 'piece-sets' }, COMBOS.map((c) => h('button', {
    'data-id': c.id, class: 'piece-set', onclick: () => applyLook({ boardTheme: c.board, pieceSet: c.pieces, soundPack: c.sound }, true),
  }, pieceStrip(c.pieces, squareStripStyle(BOARD_THEMES.find((x) => x.id === c.board))), L(c.name))));

  function pieceStrip(setId, style = {}) {
    return h('div', { class: 'imgs', style }, ['wK', 'bQ', 'wN', 'bP'].map((code) => h('img', { src: pieceUrl(code, setId), alt: '', loading: 'lazy', decoding: 'async' })));
  }

  /** Görünüm ayarını uygular; önizleme, seçili işaretleri ve ses seçimi birlikte tazelenir. */
  function applyLook(patch, demo = false) {
    setSettings(patch);
    markActiveLook();
    paintPieceStrips();
    rebuildPreview();
    if (!demo) return;
    board.playIntro();
    demoSounds();
  }

  function markActiveLook() {
    const cur = getSettings();
    const mark = (grid, id) => grid.querySelectorAll('[data-id]').forEach((x) => x.classList.toggle('active', x.dataset.id === id));
    mark(themeGrid, cur.boardTheme);
    mark(pieceGrid, cur.pieceSet);
    mark(comboGrid, COMBOS.find((c) => c.board === cur.boardTheme && c.pieces === cur.pieceSet && c.sound === cur.soundPack)?.id);
    soundSel.value = cur.soundPack;
  }

  function surprise() {
    const cur = getSettings();
    const pick = (list, not) => { const rest = list.filter((x) => x !== not); return rest[Math.floor(Math.random() * rest.length)]; };
    const boardTheme = pick(BOARD_THEMES.map((x) => x.id), cur.boardTheme);
    const pieceSet = pick(PIECE_SETS.map((x) => x.id), cur.pieceSet);
    applyLook({ boardTheme, pieceSet, soundPack: pick(SOUND_PACKS, cur.soundPack) }, true);
    toast(`${L(BOARD_THEMES.find((x) => x.id === boardTheme).name)} + ${L(PIECE_SETS.find((x) => x.id === pieceSet).name)}`);
  }

  /** Seçili paketi duyurur: tut, koy, al. */
  function demoSounds() {
    ['pick', 'move', 'capture'].forEach((kind, i) => setTimeout(() => playSound(kind), i * 230));
  }

  /** Taş önizlemelerinin zemini seçili tahta teması olur (tahtada nasıl görüneceği). */
  function paintPieceStrips() {
    const th = BOARD_THEMES.find((x) => x.id === getSettings().boardTheme) || BOARD_THEMES[0];
    const st = squareStripStyle(th);
    pieceGrid.querySelectorAll('.imgs').forEach((el) => Object.assign(el.style, st));
  }
  const langSel = h('div', { class: 'seg', style: { maxWidth: '420px' } }, LANGS.map((l) => h('button', {
    class: l.id === getLang() ? 'active' : '', onclick: () => { setLang(l.id); route(); },
  }, l.label)));

  const nameInput = h('input', { type: 'text', value: s.username, maxlength: 24, onchange: (e) => { const v = e.target.value.trim().slice(0, 24) || 'Player'; setSettings({ username: v }); refreshNav(); } });
  const select = (key, options, parse = (v) => v) => h('select', { onchange: (e) => setSettings({ [key]: parse(e.target.value) }) },
    options.map(([v, label]) => h('option', { value: v, selected: String(s[key]) === String(v) }, label)));
  const soundSel = h('select', { onchange: (e) => { setSettings({ soundPack: e.target.value }); markActiveLook(); demoSounds(); } },
    SOUND_PACKS.map((id) => h('option', { value: id, selected: s.soundPack === id }, t(`settings.sound_${id}`))));
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' }, onchange: importData });

  // Güncelleme yalnızca exe ve APK'da var
  const versionSlot = h('div', { class: 'card', style: { marginTop: '14px', display: 'none' } });
  updateRow().then((el) => { if (el) { versionSlot.append(row(t('settings.version'), el)); versionSlot.style.display = ''; } });

  const page = h('div', { class: 'page', style: { maxWidth: '940px' } },
    h('h1', {}, t('nav.settings')),
    h('div', { class: 'card' },
      row(t('settings.language'), langSel),
      row(t('settings.username'), nameInput),
      row(t('settings.preview'), preview, t('settings.previewHint')),
      row(t('settings.combos'), h('div', { class: 'combo-box' }, h('button', { class: 'btn', onclick: surprise }, t('settings.surprise')), comboGrid), t('settings.combosHint')),
      row(t('settings.boardTheme'), themeGrid),
      row(t('settings.pieceSet'), pieceGrid),
      row(t('settings.coords'), check('coords')),
      row(t('settings.showDests'), check('showDests')),
      row(t('settings.autoQueen'), check('autoQueen')),
      row(t('settings.premove'), check('premove'), t('settings.premoveHint')),
      row(t('settings.sound'), check('sound')),
      row(t('settings.soundPack'), soundSel),
      row(t('settings.pickSound'), check('pickSound')),
      IS_APP ? row(t('settings.haptics'), check('haptics')) : null,
      row(t('settings.confirmResign'), check('confirmResign')),
      row(t('settings.anim'), select('animMs', [[0, t('settings.animOff')], [120, t('settings.animFast')], [180, t('settings.animNormal')], [280, t('settings.animSlow')]], Number)),
      row(t('settings.effects'), h('div', { class: 'row wrap' }, select('effects', [['anime', t('settings.effectsAnime')], ['full', t('settings.effectsFull')], ['soft', t('settings.effectsSoft')], ['off', t('settings.animOff')]]),
        h('div', { class: 'row wrap', style: { gap: '6px' } }, Object.keys(DEMOS).map((k) => h('button', { class: 'btn small', onclick: () => demoScene(k) }, t(`settings.demo_${k}`))))), t('settings.effectsHint')),
      row(t('settings.battleSound'), check('battleSound')),
      row(t('settings.engine'), select('analysisEngine', [['full', t('settings.engineFull')], ['lite', t('settings.engineLite')]]), t('settings.engineHint')),
      row(t('settings.depth'), select('reviewDepth', [[10, `10 · ${t('settings.dVeryFast')}`], [12, `12 · ${t('settings.dFast')}`], [14, `14 · ${t('settings.dBalanced')}`], [16, `16 · ${t('settings.dDeep')}`], [18, `18 · ${t('settings.dVeryDeep')}`]], Number))),
    versionSlot,
    h('h2', { style: { marginTop: '24px' } }, t('settings.data')),
    h('div', { class: 'card' },
      h('p', { class: 'muted' }, t('settings.dataText')),
      h('div', { class: 'row wrap' },
        h('button', { class: 'btn', onclick: exportData }, t('settings.export')),
        h('button', { class: 'btn', onclick: () => fileInput.click() }, t('settings.import')),
        h('button', { class: 'btn danger', onclick: reset }, t('settings.reset')), fileInput)));
  main.append(page);

  /** Sahneyi önizleme tahtasında oynatır (Ayarlar > Tahta efektleri düğmeleri). */
  let demoTimer = 0;
  function demoScene(kind) {
    const [fen, uci] = DEMOS[kind];
    rebuildPreview();
    preview.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const c = new Chess(fen);
    board.set({ movable: null });
    board.setPosition(fen, { animate: false });
    demoTimer = setTimeout(() => {
      const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
      board.setPosition(c.fen(), afterMove(c, m));
      soundForMove(m, c.inCheck());
      if (c.isCheckmate()) board.showMate(c.turn(), true);
      demoTimer = setTimeout(rebuildPreview, c.isCheckmate() ? 3200 : 1700);
    }, 650);
  }

  let board = null;
  function rebuildPreview() {
    clearTimeout(demoTimer);
    board?.destroy();
    preview.innerHTML = '';
    // Önizleme oynanabilir: seçilen taş, ses ve efektler burada denenir
    const chess = new Chess('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3');
    board = createBoard(preview, {
      movable: 'both', premove: false,
      getDests: (sq) => chess.moves({ square: sq, verbose: true }).map((m) => ({ to: m.to, promotion: m.promotion })),
      onMove: (from, to, promotion) => {
        const m = chess.move({ from, to, promotion });
        board.setPosition(chess.fen(), { lastMove: [m.from, m.to], check: chess.inCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null, turn: chess.turn() });
        soundForMove(m, chess.inCheck());
        if (chess.isCheckmate()) board.showMate(chess.turn(), true);
        if (chess.isGameOver()) demoTimer = setTimeout(rebuildPreview, 3200);
      },
    });
    board.setPosition(chess.fen(), { lastMove: ['b8', 'c6'], animate: false, turn: 'w' });
  }
  rebuildPreview();
  paintPieceStrips();
  markActiveLook();

  function exportData() {
    const data = {};
    for (const k of ['settings', 'profile', 'games', 'mistakes', 'retry', 'playSetup']) data[k] = storage.get(k, null);
    download(`xchess-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'xchess', version: 2, data }, null, 1));
  }

  function importData(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onerror = () => toast(t('settings.readFail'));
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (!['xchess', 'xyrox-chess'].includes(parsed.app) || !parsed.data) throw new Error(t('settings.notBackup'));
        if (!(await confirmModal(t('settings.importConfirm'), t('settings.import')))) return;
        for (const [k, v] of Object.entries(parsed.data)) if (v !== null && ['settings', 'profile', 'games', 'mistakes', 'retry', 'playSetup'].includes(k)) storage.set(k, v);
        toast(t('settings.imported'));
        setTimeout(() => location.reload(), 800);
      } catch (err) {
        toast(`${t('settings.importFail')}: ${err.message}`);
      }
    };
    reader.readAsText(file);
  }

  async function reset() {
    if (!(await confirmModal(t('settings.resetConfirm'), t('settings.resetYes')))) return;
    resetAll();
    storage.remove('current');
    storage.remove('playSetup');
    toast(t('settings.resetDone'));
    setTimeout(() => location.reload(), 600);
  }

  return () => { clearTimeout(demoTimer); board?.destroy(); };
}
