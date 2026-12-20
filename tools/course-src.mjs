// Xchess ders müfredatı: kurallardan usta seviyesine 9 kademe + açılışlar + ünlü oyunlar.
// build-lessons.mjs bu dosyayı okur, her pozisyonu chess.js ve Stockfish ile doğrular, public/data/lessons.json üretir.
//
// Adım türleri:
//  T(text, {fen|startMoves, arrows, marks})  açıklama; arrows: ['e2e4', 'c7e8:red'], marks: ['e4'] (vurgulu kareler)
//  Q(soru, seçenekler, doğruIndex, açıklama)  çoktan seçmeli
//  F(pos, çözüm, text)  hamleyi bul. Çözüm UCI dizisi [oyuncu, rakip, oyuncu...]; rakip hamlesi '*' ise motor seçer.
//                       Derleyici her oyuncu hamlesinin motorun TEK en iyi hamlesi olduğunu doğrular (son hamle mat ise her mat kabul).
//  A(pos, koşul, text)  kural alıştırması: check | mate | capture | capture:r | promote | castle | enpassant | block | double
//  G(fen, hedef, maxHamle, text)  motora karşı hedef: mate | promote | win | draw (motorla doğrulanır)
//  B(pos, text, tolerans)  motorun değerlendirdiği serbest "en iyi hamle"
//  P(temalar, [minPuan, maxPuan], adet, text)  lichess bulmaca veritabanından temaya ve puana göre seçilen bulmacalar
import { strategy, openings, famous, CATEGORIES as OLD } from './lessons-src.mjs';

/** Eski müfredattan, yenisinde karşılığı olmayan konular (motor doğrulamasından geçer). */
const fromOld = (catId, titles) => {
  const list = OLD.find((c) => c.id === catId).lessons;
  return titles.map((tt) => { const l = list.find((x) => (x.title.tr || x.title) === tt); if (!l) throw new Error(`eski ders yok: ${tt}`); return l; });
};
const matesClassic = fromOld('mates', ["Philidor'un mirası", 'Vezir-fil bataryası', 'Damiano matı', 'Greco matı', 'Apolet matı', 'Opera matı', 'Morphy matı',
  'Pillsbury matı', 'Lolli matı', 'Köşe matı', 'Blackburne matı', 'Réti matı', 'Çifte şah matı', 'Piyon matı']);
const endgames2 = fromOld('endgames', ['Anahtar kareler', 'Uzak opozisyon', 'Piyonu doğru sürmek', 'Korunan geçer piyon', 'Bağlı geçer piyonlar', 'İki merkez piyonu',
  'Piyon çoğunluğu', 'Aktif şah', 'Pat tuzağına dikkat', 'Şahı kesme tekniği', 'Kale piyona karşı', 'Kale 7. yatayda', 'Kale geçer piyonun arkasında',
  'Kale oyun sonunda aktiflik', 'Kısa kenar savunması', 'Vancura savunması', 'Yanlış renkli fil', 'İyi fil, kötü at', 'Fil oyun sonu: piyonları doğru renge koy',
  'At oyun sonu', 'Vezir oyun sonu: merkezileşme', 'Kale ve fil vs kale', 'Değişerek kazan', 'Şah piyon oyun sonu: hesap']);

const x = (tr, en, ru) => ({ tr, en, ru });
const T = (text, extra = {}) => ({ type: 'text', text, ...extra });
const Q = (q, options, answer, explain) => ({ type: 'quiz', q, options, answer, explain });
const F = (pos, solution, text) => ({ type: 'find', ...pos, solution, text });
const A = (pos, accept, text) => ({ type: 'find', ...pos, accept, text });
const G = (fen, goal, maxMoves, text) => ({ type: 'goal', fen, goal, maxMoves, text });
const B = (pos, text, tolerance = 60) => ({ type: 'best', ...pos, text, tolerance });
const P = (themes, band, count, text) => ({ type: 'puzzles', themes, band, count, text });
const fen = (f, extra = {}) => ({ fen: f, ...extra });
const mv = (m, extra = {}) => ({ startMoves: m, ...extra });
const lesson = (title, desc, steps) => ({ title, desc, steps });

// Sık kullanılan alıştırma cümleleri
const SOLVE = x('Gerçek oyunlardan pozisyonlar: her birinde kazandıran hamleyi bul.', 'Positions from real games: find the winning move in each.', 'Позиции из реальных партий: найдите выигрывающий ход в каждой.');
const SOLVE_HARDER = x('Biraz daha zor: aynı fikir, daha uzun hesap.', 'A bit harder: the same idea, longer calculation.', 'Чуть сложнее: та же идея, расчёт длиннее.');
const MATE1 = x('Her pozisyonda tek hamlede mat et.', 'Checkmate in one move in each position.', 'В каждой позиции поставьте мат в один ход.');
const MATE2 = x('Her pozisyonda 2 hamlede mat et. Önce zorlayıcı hamlelere bak: şah, alma, tehdit.', 'Checkmate in 2 moves in each position. Look at forcing moves first: checks, captures, threats.', 'В каждой позиции поставьте мат в 2 хода. Сначала смотрите форсирующие ходы: шахи, взятия, угрозы.');
const MATE3 = x('Her pozisyonda 3 hamlede mat et. Rakibin tüm cevaplarını hesapla.', 'Checkmate in 3 moves in each position. Calculate all of the replies.', 'В каждой позиции поставьте мат в 3 хода. Рассчитайте все ответы.');

// ================================================================= 1. KURALLAR
const rules = [
  lesson(x('Tahta ve kareler', 'The board and squares', 'Доска и поля'), x('64 kare, harfler ve rakamlar', '64 squares, letters and numbers', '64 поля, буквы и цифры'), [
    T(x('Satranç tahtası 8×8 = 64 kareden oluşur. Dikey sütunlara (hat) a\'dan h\'ye harf, yatay sıralara (yatay) 1\'den 8\'e rakam verilir. Her karenin adı harf + rakamdır: işaretli kareler e4 ve d5.',
      'The chessboard has 8×8 = 64 squares. Columns (files) are lettered a to h, rows (ranks) are numbered 1 to 8. Every square is named letter + number: the marked squares are e4 and d5.',
      'Шахматная доска состоит из 8×8 = 64 полей. Вертикали обозначаются буквами от a до h, горизонтали — цифрами от 1 до 8. Имя поля — буква + цифра: отмечены поля e4 и d5.'), fen('4k3/8/8/8/8/8/8/4K3 w - - 0 1', { marks: ['e4', 'd5'] })),
    T(x('Tahta kurulurken sağ alt köşe (h1) her zaman açık renklidir: "sağda beyaz". Aynı renkli karelerden oluşan eğik çizgilere çapraz denir.',
      'When you set up the board, the bottom-right corner (h1) is always light: "light on the right". Slanted lines of same-coloured squares are called diagonals.',
      'При расстановке правое нижнее поле (h1) всегда светлое. Наклонные линии из полей одного цвета называются диагоналями.'), fen('4k3/8/8/8/8/8/8/4K3 w - - 0 1', { marks: ['h1'], arrows: ['a1h8', 'h1a8'] })),
    Q(x('Satranç tahtasında kaç kare vardır?', 'How many squares are on a chessboard?', 'Сколько полей на шахматной доске?'), ['32', '64', '81', '100'], 1, x('8 × 8 = 64 kare.', '8 × 8 = 64 squares.', '8 × 8 = 64 поля.')),
    Q(x('Beyazın sağ alt köşesindeki kare hangisidir?', 'Which square is in White\'s bottom-right corner?', 'Какое поле в правом нижнем углу у белых?'), ['a1', 'h1', 'h8', 'a8'], 1, x('h1, ve her zaman açık renklidir.', 'h1, and it is always light.', 'h1, и оно всегда светлое.')),
  ]),
  lesson(x('Taşlar ve başlangıç dizilişi', 'Pieces and the starting position', 'Фигуры и начальная позиция'), x('16 taş nereye konur?', 'Where do the 16 pieces go?', 'Куда ставятся 16 фигур?'), [
    T(x('Her oyuncunun 16 taşı vardır: 8 piyon, 2 kale, 2 at, 2 fil, 1 vezir ve 1 şah. Kaleler köşelere, yanlarına atlar, sonra filler gelir. Piyonlar önde bir sıra oluşturur.',
      'Each player has 16 pieces: 8 pawns, 2 rooks, 2 knights, 2 bishops, 1 queen and 1 king. Rooks go in the corners, then knights, then bishops. Pawns form a row in front.',
      'У каждого игрока 16 фигур: 8 пешек, 2 ладьи, 2 коня, 2 слона, ферзь и король. Ладьи в углах, рядом кони, затем слоны. Пешки стоят рядом впереди.'), fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')),
    T(x('Vezir kendi rengindeki kareye konur: beyaz vezir açık renkli d1\'e, siyah vezir koyu renkli d8\'e. Şahlar yanlarındaki e1 ve e8 karelerindedir.',
      'The queen goes on her own colour: the white queen on light d1, the black queen on dark d8. The kings stand next to them on e1 and e8.',
      'Ферзь ставится на поле своего цвета: белый на светлое d1, чёрный на тёмное d8. Короли стоят рядом на e1 и e8.'), fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { marks: ['d1', 'd8', 'e1', 'e8'] })),
    Q(x('Beyaz vezir başlangıçta hangi karededir?', 'Where does the white queen start?', 'Где стоит белый ферзь в начале?'), ['e1', 'd1', 'c1', 'd8'], 1, x('Vezir kendi rengini sever: beyaz vezir açık renkli d1\'de.', 'The queen loves her colour: the white queen is on light d1.', 'Ферзь любит свой цвет: белый ферзь на светлом d1.')),
    Q(x('Oyuna kim başlar?', 'Who moves first?', 'Кто ходит первым?'), [x('Siyah', 'Black', 'Чёрные'), x('Beyaz', 'White', 'Белые'), x('Kura ile belirlenir', 'Decided by lot', 'По жребию')], 1, x('İlk hamleyi her zaman beyaz yapar.', 'White always makes the first move.', 'Первый ход всегда делают белые.')),
  ]),
  lesson(x('Piyon', 'The pawn', 'Пешка'), x('İleri gider, çapraz alır', 'Moves forward, captures diagonally', 'Ходит вперёд, бьёт наискосок'), [
    T(x('Piyon bir kare ileri gider; ilk hamlesinde iki kare de gidebilir (yeşil oklar). Ama taş alırken bir kare çapraz ileri alır (kırmızı ok). Asla geri gitmez.',
      'A pawn moves one square forward; on its first move it may go two (green arrows). But it captures one square diagonally forward (red arrow). It never moves back.',
      'Пешка ходит на одно поле вперёд, а первым ходом может на два (зелёные стрелки). Бьёт она на одно поле наискосок вперёд (красная стрелка). Назад не ходит.'), fen('4k3/8/8/3p4/4P3/8/2P5/4K3 w - - 0 1', { arrows: ['c2c3', 'c2c4', 'e4d5:red'] })),
    A(fen('4k3/8/8/8/8/8/3P4/4K3 w - - 0 1'), 'double', x('Piyonu ilk hamlesinde iki kare ilerlet.', 'Move the pawn two squares on its first move.', 'Продвиньте пешку на два поля первым ходом.')),
    A(fen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'), 'capture', x('Piyon çapraz alır: d5 piyonunu al.', 'Pawns capture diagonally: take the pawn on d5.', 'Пешка бьёт наискосок: возьмите пешку d5.')),
    Q(x('Önü kapalı bir piyon (tam önünde taş var) ileri gidebilir mi?', 'Can a pawn move forward if a piece stands right in front of it?', 'Может ли пешка идти вперёд, если прямо перед ней стоит фигура?'), [x('Evet', 'Yes', 'Да'), x('Hayır', 'No', 'Нет')], 1, x('Piyon düz ileri alamaz; önü kapalıysa ancak çapraz alarak ilerleyebilir.', 'A pawn cannot capture straight ahead; when blocked it can only advance by capturing diagonally.', 'Пешка не бьёт прямо; если путь закрыт, она может продвинуться только взятием.')),
  ]),
  lesson(x('Kale', 'The rook', 'Ладья'), x('Düz çizgilerde istediği kadar', 'Any distance in straight lines', 'Любое расстояние по прямой'), [
    T(x('Kale yatay ve dikey olarak istediği kadar gider. Önünde taş varsa üzerinden atlayamaz: rakip taşsa onu alabilir, kendi taşıysa orada durur. Değeri 5 piyondur.',
      'The rook moves any distance along ranks and files. It cannot jump: it may capture an enemy piece in its way, but stops before its own. It is worth 5 pawns.',
      'Ладья ходит на любое расстояние по горизонтали и вертикали. Перепрыгивать нельзя: фигуру соперника можно взять, перед своей — остановиться. Стоит 5 пешек.'), fen('4k3/8/3p4/8/1P1R4/8/8/4K3 w - - 0 1', { arrows: ['d4d6:red', 'd4d1', 'd4h4', 'd4c4'] })),
    A(fen('4k3/8/1n6/8/8/8/1R6/4K3 w - - 0 1'), 'capture', x('Kale ile b6\'daki atı al.', 'Take the knight on b6 with the rook.', 'Возьмите ладьёй коня на b6.')),
    A(fen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'check', x('Kaleyi rakip şaha saldıracak bir kareye götür.', 'Move the rook to a square where it attacks the enemy king.', 'Поставьте ладью так, чтобы она нападала на короля.')),
  ]),
  lesson(x('Fil', 'The bishop', 'Слон'), x('Çaprazlarda istediği kadar', 'Any distance diagonally', 'Любое расстояние по диагонали'), [
    T(x('Fil sadece çapraz gider ve hep aynı renkli karelerde kalır. Bu yüzden her oyuncunun bir açık kareli, bir koyu kareli fili vardır. Değeri 3 piyondur.',
      'The bishop moves only diagonally and always stays on one colour. That is why each player has a light-squared and a dark-squared bishop. It is worth 3 pawns.',
      'Слон ходит только по диагонали и всегда остаётся на полях одного цвета. Поэтому у каждого есть светлопольный и тёмнопольный слон. Стоит 3 пешки.'), fen('4k3/8/8/8/3B4/8/8/4K3 w - - 0 1', { arrows: ['d4a7', 'd4h8', 'd4a1', 'd4g1'] })),
    A(fen('4k3/8/6r1/8/8/3B4/8/4K3 w - - 0 1'), 'capture', x('Fil ile g6\'daki kaleyi al.', 'Take the rook on g6 with the bishop.', 'Возьмите слоном ладью на g6.')),
  ]),
  lesson(x('Vezir', 'The queen', 'Ферзь'), x('En güçlü taş', 'The strongest piece', 'Сильнейшая фигура'), [
    T(x('Vezir kale ile filin gücünü birleştirir: yatay, dikey ve çapraz istediği kadar gider. Değeri 9 piyondur, onu gereksiz yere tehlikeye atma.',
      'The queen combines rook and bishop: any distance along ranks, files and diagonals. She is worth 9 pawns, so do not put her in danger for nothing.',
      'Ферзь объединяет ладью и слона: ходит на любое расстояние по вертикали, горизонтали и диагонали. Стоит 9 пешек — не подставляйте его зря.'), fen('4k3/8/8/8/3Q4/8/8/4K3 w - - 0 1', { arrows: ['d4d8', 'd4h8', 'd4h4', 'd4g1', 'd4d1', 'd4a1', 'd4a4', 'd4a7'] })),
    A(fen('4k3/8/8/8/b7/8/8/3QK3 w - - 0 1'), 'capture', x('Vezir çapraz da gider: a4\'teki fili al.', 'The queen also moves diagonally: take the bishop on a4.', 'Ферзь ходит и по диагонали: возьмите слона на a4.')),
  ]),
  lesson(x('At', 'The knight', 'Конь'), x('L şeklinde zıplar', 'Jumps in an L-shape', 'Прыгает буквой Г'), [
    T(x('At "L" şeklinde gider: iki kare düz, bir kare yana. Taşların üzerinden atlayabilen tek taştır. Her hamlede kare rengi değişir. Değeri 3 piyondur.',
      'The knight moves in an "L": two squares straight, one to the side. It is the only piece that jumps over others. It changes square colour every move. It is worth 3 pawns.',
      'Конь ходит буквой «Г»: два поля прямо и одно в сторону. Это единственная фигура, которая перепрыгивает через другие. Каждым ходом меняет цвет поля. Стоит 3 пешки.'), fen('4k3/8/8/8/3N4/8/8/4K3 w - - 0 1', { arrows: ['d4c6', 'd4e6', 'd4f5', 'd4f3', 'd4e2', 'd4c2', 'd4b3', 'd4b5'] })),
    A(fen('4k3/8/2q5/8/3N4/8/8/4K3 w - - 0 1'), 'capture', x('At ile c6\'daki veziri al!', 'Take the queen on c6 with the knight!', 'Возьмите конём ферзя на c6!')),
    T(x('Başlangıçta atlar piyonların üzerinden atlayarak hemen oyuna girebilir.', 'At the start, knights can jump over the pawns straight away.', 'В начале партии кони сразу перепрыгивают через пешки.'), fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', { arrows: ['b1c3', 'g1f3'] })),
  ]),
  lesson(x('Şah', 'The king', 'Король'), x('Her yöne bir kare', 'One square in any direction', 'На одно поле в любую сторону'), [
    T(x('Şah her yöne bir kare gider. En önemli taştır: şah mat olursa oyun biter. Şah, rakibin saldırdığı bir kareye asla gidemez.',
      'The king moves one square in any direction. He is the most important piece: if he is checkmated, the game is over. The king may never step onto an attacked square.',
      'Король ходит на одно поле в любую сторону. Это главная фигура: мат королю заканчивает партию. Король не может вставать на атакованное поле.'), fen('7k/8/8/8/4K3/8/8/8 w - - 0 1', { arrows: ['e4d5', 'e4e5', 'e4f5', 'e4f4', 'e4f3', 'e4e3', 'e4d3', 'e4d4'] })),
    A(fen('7k/8/8/8/4K3/3p4/8/8 w - - 0 1'), 'capture', x('Şah ile korumasız d3 piyonunu al.', 'Take the undefended pawn on d3 with the king.', 'Возьмите королём незащищённую пешку d3.')),
  ]),
  lesson(x('Taşların değeri', 'Piece values', 'Ценность фигур'), x('Piyon 1, at ve fil 3, kale 5, vezir 9', 'Pawn 1, knight and bishop 3, rook 5, queen 9', 'Пешка 1, конь и слон 3, ладья 5, ферзь 9'), [
    T(x('Taş değişirken değerlere bak: piyon 1, at 3, fil 3, kale 5, vezir 9. Şah paha biçilemez. Rakibe az değerli bir taş verip daha değerlisini almak avantaj kazandırır.',
      'Count values when trading: pawn 1, knight 3, bishop 3, rook 5, queen 9. The king is priceless. Giving a cheaper piece for a more valuable one gains an advantage.',
      'Считайте ценность при разменах: пешка 1, конь 3, слон 3, ладья 5, ферзь 9. Король бесценен. Отдать более дешёвую фигуру за более ценную — выгодно.')),
    Q(x('Hangisi daha değerlidir?', 'Which is worth more?', 'Что ценнее?'), [x('At', 'A knight', 'Конь'), x('Kale', 'A rook', 'Ладья'), x('İkisi eşit', 'They are equal', 'Одинаково')], 1, x('Kale 5, at 3 değerindedir.', 'A rook is worth 5, a knight 3.', 'Ладья стоит 5, конь — 3.')),
    Q(x('Rakibin kalesini alıp karşılığında fil verirsen ne olur?', 'You win the opponent\'s rook and give a bishop. What happened?', 'Вы взяли ладью соперника, отдав слона. Что произошло?'), [x('Malzeme kaybettim', 'I lost material', 'Я потерял материал'), x('2 puan kazandım', 'I won 2 points', 'Я выиграл 2 единицы'), x('Eşit değişim', 'Equal trade', 'Равный размен')], 1, x('5 − 3 = +2. Buna "kalite kazanmak" denir.', '5 − 3 = +2. This is called "winning the exchange".', '5 − 3 = +2. Это называется «выиграть качество».')),
    A(fen('4k3/8/2n3r1/8/8/8/2Q5/4K3 w - - 0 1'), 'capture:r', x('Vezir hem ata hem kaleye saldırıyor. Daha değerli olanı al!', 'Your queen attacks both a knight and a rook. Take the more valuable one!', 'Ферзь нападает на коня и ладью. Возьмите более ценную фигуру!')),
  ]),
  lesson(x('Şah çekmek ve şahtan kurtulmak', 'Check and escaping check', 'Шах и защита от шаха'), x('Kaç, araya gir ya da al', 'Move, block or capture', 'Уйти, закрыться или взять'), [
    T(x('Bir taş rakip şaha saldırıyorsa buna şah denir. Şah çekilen taraf hemen kurtulmak zorundadır, üç yolu vardır: 1) şahı kaçırmak, 2) araya taş koymak, 3) şah çeken taşı almak.',
      'When a piece attacks the enemy king, that is check. The side in check must escape at once, in one of three ways: 1) move the king, 2) block, 3) capture the checking piece.',
      'Если фигура нападает на короля — это шах. От шаха нужно сразу защититься одним из трёх способов: 1) уйти королём, 2) закрыться, 3) взять атакующую фигуру.'), fen('4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1', { arrows: ['e8e1:red'] })),
    A(fen('6k1/8/8/8/8/8/4BP2/4K3 w - - 0 1'), 'check', x('Fil ile şah çek.', 'Give check with the bishop.', 'Объявите шах слоном.')),
    A(fen('4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1'), 'block', x('Kale e hattından şah çekiyor. Fili araya koy!', 'The rook checks along the e-file. Block with the bishop!', 'Ладья шахует по вертикали e. Закройтесь слоном!')),
    A(fen('4k3/8/8/8/8/5n2/8/3QK3 w - - 0 1'), 'capture', x('At şah çekiyor. Şah çeken taşı al!', 'The knight is giving check. Capture the checking piece!', 'Конь объявил шах. Возьмите атакующую фигуру!')),
  ]),
  lesson(x('Şah mat ve pat', 'Checkmate and stalemate', 'Мат и пат'), x('Oyunun iki farklı sonu', 'Two very different endings', 'Два очень разных финала'), [
    T(x('Şah mat: şah çekilmiştir ve kurtulmanın hiçbir yolu yoktur. Oyunu mat eden kazanır. Burada siyah şahın önündeki kendi piyonları kaçışı kapatıyor.',
      'Checkmate: the king is in check and there is no way out. Whoever delivers mate wins. Here Black\'s own pawns block the king\'s escape.',
      'Мат: королю объявлен шах, и спастись невозможно. Поставивший мат побеждает. Здесь собственные пешки чёрных не дают королю уйти.'), fen('3R2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1', { arrows: ['d8g8:red'], marks: ['g8'] })),
    A(fen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'), 'mate', x('Tek hamlede mat et!', 'Checkmate in one move!', 'Поставьте мат в один ход!')),
    T(x('Pat: sıra gelen tarafın hiç yasal hamlesi yoktur ama şahı da tehdit altında değildir. Pat beraberliktir! Burada siyah şah hiçbir yere gidemez, ama şah da çekilmiyor.',
      'Stalemate: the side to move has no legal moves but is not in check. Stalemate is a draw! Here the black king cannot move anywhere, yet it is not in check.',
      'Пат: у стороны, чей ход, нет ходов, но и шаха нет. Пат — это ничья! Здесь чёрному королю некуда ходить, но шаха нет.'), fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', { marks: ['h8'] })),
    Q(x('Çok öndeyken rakibi pat edersen sonuç ne olur?', 'You are far ahead and stalemate your opponent. What is the result?', 'Вы сильно впереди и поставили пат. Каков результат?'), [x('Kazanırım', 'I win', 'Победа'), x('Beraberlik', 'Draw', 'Ничья'), x('Kaybederim', 'I lose', 'Поражение')], 1, x('Pat her zaman beraberliktir; önde olan taraf dikkat etmeli.', 'Stalemate is always a draw, so the stronger side must be careful.', 'Пат — всегда ничья, поэтому сильнейшей стороне нужно быть осторожной.')),
  ]),
  lesson(x('Rok', 'Castling', 'Рокировка'), x('Şahı güvene al, kaleyi oyuna sok', 'King to safety, rook into play', 'Король в безопасность, ладья в игру'), [
    T(x('Rokta şah kaleye doğru iki kare gider, kale de şahın üzerinden atlayıp yanına geçer. Kısa rok (O-O) h kalesiyle, uzun rok (O-O-O) a kalesiyle yapılır.',
      'In castling the king moves two squares towards a rook, and the rook jumps over to the king\'s other side. Short castling (O-O) uses the h-rook, long castling (O-O-O) the a-rook.',
      'При рокировке король идёт на два поля к ладье, а ладья перепрыгивает через него. Короткая (O-O) — с ладьёй h, длинная (O-O-O) — с ладьёй a.'), fen('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1', { arrows: ['e1g1', 'h1f1', 'e1c1:blue', 'a1d1:blue'] })),
    T(x('Rok için: şah ve o kale daha önce hiç oynamamış olmalı, aralarında taş olmamalı, şah şahta olmamalı ve geçtiği ya da konduğu kare saldırı altında olmamalı.',
      'To castle: neither the king nor that rook may have moved, the squares between them must be empty, the king may not be in check, and it may not pass through or land on an attacked square.',
      'Для рокировки: король и эта ладья ещё не ходили, между ними пусто, король не под шахом и не проходит через атакованное поле и не встаёт на него.')),
    A(fen('r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1'), 'castle', x('Rok yap (kısa veya uzun).', 'Castle (short or long).', 'Сделайте рокировку (короткую или длинную).')),
    Q(x('Şahın geçeceği kare rakip taşın saldırısı altındaysa rok yapılabilir mi?', 'Can you castle if the king would pass over an attacked square?', 'Можно ли рокироваться, если король проходит через атакованное поле?'), [x('Evet', 'Yes', 'Да'), x('Hayır', 'No', 'Нет')], 1, x('Şah saldırı altındaki bir kareden geçemez.', 'The king may not pass through an attacked square.', 'Король не может проходить через атакованное поле.')),
  ]),
  lesson(x('Geçerken alma', 'En passant', 'Взятие на проходе'), x('Piyonun özel alma kuralı', 'The pawn\'s special capture', 'Особое взятие пешкой'), [
    T(x('Bir piyon ilk hamlesinde iki kare ilerleyip senin piyonunun yanına gelirse, onu sanki bir kare ilerlemiş gibi çapraz alabilirsin. Bu hak sadece hemen bir sonraki hamlede geçerlidir.',
      'If a pawn advances two squares and lands right beside your pawn, you may capture it as if it had moved only one. You can do it only on the very next move.',
      'Если пешка ходит на два поля и встаёт рядом с вашей пешкой, её можно взять так, будто она сходила на одно поле. Только сразу же, следующим ходом.'), mv('e4 a6 e5 d5', { arrows: ['e5d6'] })),
    A(mv('e4 a6 e5 d5'), 'enpassant', x('Siyah d5 oynadı. Geçerken alarak d5 piyonunu al!', 'Black just played d5. Capture it en passant!', 'Чёрные сыграли d5. Возьмите на проходе!')),
  ]),
  lesson(x('Terfi', 'Promotion', 'Превращение'), x('Son yataya ulaşan piyon', 'A pawn reaching the last rank', 'Пешка на последней горизонтали'), [
    T(x('Piyon son yataya ulaşınca vezir, kale, fil ya da ata dönüşür. Neredeyse her zaman vezir seçilir; nadiren at gibi başka bir taş (alt terfi) daha iyidir.',
      'When a pawn reaches the last rank it becomes a queen, rook, bishop or knight. You almost always choose a queen; rarely another piece (underpromotion) is better.',
      'Дойдя до последней горизонтали, пешка превращается в ферзя, ладью, слона или коня. Почти всегда выбирают ферзя, изредка лучше другая фигура.'), fen('8/4P2k/8/8/8/8/8/4K3 w - - 0 1', { arrows: ['e7e8'] })),
    A(fen('8/4P2k/8/8/8/8/8/4K3 w - - 0 1'), 'promote', x('Piyonu terfi ettir!', 'Promote the pawn!', 'Превратите пешку!')),
  ]),
  lesson(x('Beraberlik türleri', 'Ways to draw', 'Виды ничьей'), x('Pat, tekrar, 50 hamle, yetersiz malzeme', 'Stalemate, repetition, 50 moves, insufficient material', 'Пат, повторение, 50 ходов, недостаток материала'), [
    T(x('Oyun beraberlikle de bitebilir: pat, aynı pozisyonun üç kez tekrarı, 50 hamle boyunca piyon oynamaması ve taş alınmaması, mat için yetersiz malzeme (ör. şah + at, şah + fil) veya oyuncuların anlaşması.',
      'A game can also end in a draw: stalemate, the same position three times, 50 moves without a pawn move or capture, insufficient material to mate (e.g. king + knight, king + bishop), or agreement.',
      'Партия может закончиться ничьей: пат, троекратное повторение позиции, 50 ходов без хода пешкой и взятия, недостаток материала для мата (король + конь, король + слон) или соглашение.')),
    Q(x('Şah + at, tek şaha karşı mat edebilir mi?', 'Can king + knight checkmate a lone king?', 'Могут ли король и конь заматовать одинокого короля?'), [x('Evet', 'Yes', 'Да'), x('Hayır, beraberlik', 'No, it is a draw', 'Нет, ничья')], 1, x('Tek at ile mat zorlanamaz; yetersiz malzemedir.', 'A lone knight cannot force mate: insufficient material.', 'Одним конём мат не поставить: недостаточно материала.')),
    Q(x('Aynı pozisyon kaç kez tekrarlanırsa beraberlik istenebilir?', 'How many repetitions of a position give a draw?', 'Сколько раз должна повториться позиция для ничьей?'), ['2', '3', '5'], 1, x('Üç kez tekrar beraberliktir.', 'Threefold repetition is a draw.', 'Троекратное повторение — ничья.')),
  ]),
  lesson(x('Satranç notasyonu', 'Chess notation', 'Шахматная нотация'), x('Hamleleri okumak ve yazmak', 'Reading and writing moves', 'Как читать и записывать ходы'), [
    T(x('Hamleler taşın harfi ve gittiği kareyle yazılır: Ş/K = şah (K), V/Q = vezir (Q), K/R = kale (R), F/B = fil (B), A/N = at (N). Piyonda harf yoktur. "x" alma, "+" şah, "#" mat, "O-O" kısa rok demektir. Örnek: Nf3 = at f3\'e.',
      'Moves are written as the piece letter and the target square: K = king, Q = queen, R = rook, B = bishop, N = knight. Pawns have no letter. "x" is a capture, "+" check, "#" mate, "O-O" short castling. Example: Nf3 = knight to f3.',
      'Ход записывается буквой фигуры и полем: K — король, Q — ферзь, R — ладья, B — слон, N — конь. У пешки буквы нет. «x» — взятие, «+» — шах, «#» — мат, «O-O» — короткая рокировка. Пример: Nf3 — конь на f3.'), mv('e4 e5 Nf3', { arrows: ['g1f3'] })),
    Q(x('"Bxe5+" ne demek?', 'What does "Bxe5+" mean?', 'Что означает «Bxe5+»?'), [x('Fil e5\'te taş alır ve şah çeker', 'A bishop captures on e5 with check', 'Слон берёт на e5 с шахом'), x('Piyon e5\'e gider', 'A pawn goes to e5', 'Пешка идёт на e5'), x('At e5\'te mat eder', 'A knight mates on e5', 'Конь ставит мат на e5')], 0, x('B = fil, x = alma, + = şah.', 'B = bishop, x = capture, + = check.', 'B — слон, x — взятие, + — шах.')),
    Q(x('"O-O-O" ne demek?', 'What does "O-O-O" mean?', 'Что означает «O-O-O»?'), [x('Kısa rok', 'Short castling', 'Короткая рокировка'), x('Uzun rok', 'Long castling', 'Длинная рокировка'), x('Beraberlik teklifi', 'A draw offer', 'Предложение ничьей')], 1, x('Üç O uzun (vezir kanadı) rok demektir.', 'Three O\'s mean long (queenside) castling.', 'Три «O» — длинная рокировка.')),
  ]),
];

// ================================================================= 2. İLK MATLAR
const firstMates = [
  lesson(x('Tek hamlede mat', 'Mate in one', 'Мат в один ход'), x('Şah çekip kaçışları kapatmak', 'Check and cover the escape squares', 'Шах и перекрытие путей отхода'), [
    T(x('Mat bulmak için önce tüm şahları dene. Her şah için sor: rakip şah kaçabilir mi, araya taş koyabilir mi, şah çeken taşı alabilir mi? Üçüne de "hayır" diyorsan matı buldun.',
      'To find mate, try every check. For each one ask: can the king run, can something block, can the checker be captured? If all three are "no", you have found mate.',
      'Чтобы найти мат, перебирайте все шахи. Для каждого спросите: может ли король уйти, закрыться, взять атакующую фигуру? Если на всё «нет» — это мат.')),
    F(fen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'), ['a1a8'], x('Kale ile arka yatayda mat et.', 'Mate with the rook on the back rank.', 'Поставьте мат ладьёй по последней горизонтали.')),
    F(fen('6k1/8/6K1/8/8/8/8/1Q6 w - - 0 1'), ['b1b8'], x('Vezir ve şah birlikte: tek hamlede mat.', 'Queen and king together: mate in one.', 'Ферзь и король вместе: мат в один ход.')),
    P(['mateIn1'], [400, 750], 4, MATE1),
  ]),
  lesson(x('Arka yatay matı', 'Back rank mate', 'Мат по последней горизонтали'), x('Kendi piyonları şahı hapseder', 'The king\'s own pawns trap it', 'Король заперт своими пешками'), [
    T(x('Rok yapmış şahın önündeki üç piyon kaçış karelerini kapatır. Bir kale ya da vezir arka yataya ulaşırsa mat olur. Korunmak için şaha "hava" aç (h3/h6 gibi) veya arka yatayı koru.',
      'The three pawns in front of a castled king cover its escape squares. If a rook or queen reaches the back rank, it is mate. To be safe, give the king "air" (like h3/h6) or guard the back rank.',
      'Три пешки перед рокированным королём перекрывают ему пути. Если ладья или ферзь проникнет на последнюю горизонталь — мат. Защита: «форточка» (h3/h6) или охрана последней горизонтали.'), fen('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', { arrows: ['d1d8'], marks: ['f7', 'g7', 'h7'] })),
    F(fen('2r3k1/5ppp/8/8/8/8/5PPP/2R1R1K1 w - - 0 1'), ['c1c8'], x('Hangi kale mat eder? Dikkat: biri savunmaya yakalanır.', 'Which rook mates? Careful: one of them gets captured.', 'Какая ладья ставит мат? Осторожно: одну из них можно взять.')),
    P(['backRankMate'], [450, 950], 4, x('Arka yatay zayıflığını kullan.', 'Use the back rank weakness.', 'Используйте слабость последней горизонтали.')),
  ]),
  lesson(x('Vezirle mat', 'Mating with the queen', 'Мат ферзём'), x('Vezir ve şah: kutu yöntemi', 'Queen and king: the box method', 'Ферзь и король: метод коробки'), [
    T(x('Vezir, şahtan bir at hamlesi uzaklıkta durarak onu bir "kutuya" hapseder. Kutuyu adım adım küçült, şahı kenara it. Sonra kendi şahını getir ve vezirle mat et.',
      'Standing a knight\'s jump away from the king, the queen traps it in a "box". Shrink the box step by step and push the king to the edge. Then bring your own king and mate with the queen.',
      'Стоя на расстоянии хода коня от короля, ферзь запирает его в «коробке». Сужайте коробку и прижмите короля к краю. Затем подведите своего короля и поставьте мат.'), fen('8/8/8/4k3/8/3Q4/8/4K3 w - - 0 1', { marks: ['d3', 'e5'] })),
    T(x('Pat tehlikesi: rakip şahın hiç hamlesi kalmazsa ve şah da çekilmiyorsa oyun berabere biter. Şah kenara geldiğinde her hamlede ona bir kare bırak.',
      'Stalemate danger: if the enemy king has no moves and is not in check, it is a draw. Once the king is on the edge, always leave it a square.',
      'Опасность пата: если у короля нет ходов и нет шаха — ничья. Когда король на краю, всегда оставляйте ему поле.')),
    G('7k/8/6Q1/8/8/8/8/6K1 w - - 0 1', 'mate', 10, x('Pat yapmadan mat et.', 'Mate without stalemating.', 'Поставьте мат, не допустив пата.')),
    G('8/8/8/4k3/8/8/8/3QK3 w - - 0 1', 'mate', 25, x('Vezir ve şahla mat et.', 'Checkmate with queen and king.', 'Поставьте мат ферзём и королём.')),
  ]),
  lesson(x('İki kale ile merdiven matı', 'The ladder mate', 'Линейный мат'), x('Kaleler sırayla yatay keser', 'Rooks take turns cutting ranks', 'Ладьи по очереди отрезают горизонтали'), [
    T(x('Bir kale bir yatayı keser, diğeri bir sonrakinde şah çeker. Şah her seferinde bir yatay geriye itilir. Şah kaleye yaklaşırsa kaleyi tahtanın öbür ucuna kaydır.',
      'One rook cuts off a rank, the other gives check on the next. The king is pushed back one rank at a time. If the king approaches a rook, slide it to the far side of the board.',
      'Одна ладья отрезает горизонталь, другая шахует на следующей. Король отступает на одну горизонталь за раз. Если король подходит к ладье, переведите её на другой край доски.'), fen('8/8/3k4/8/8/R7/1R6/4K3 w - - 0 1', { arrows: ['b2b6', 'a3a7:blue'] })),
    G('8/8/3k4/8/8/8/8/R3K2R w - - 0 1', 'mate', 15, x('İki kale ile mat et.', 'Mate with two rooks.', 'Поставьте мат двумя ладьями.')),
  ]),
  lesson(x('Kaleyle mat', 'Mating with the rook', 'Мат ладьёй'), x('Kale ve şah: karşılıklı duruş', 'Rook and king: the opposition', 'Ладья и король: оппозиция'), [
    T(x('Kale bir hattı keserek şahı küçük bir alana hapseder. Kendi şahını rakip şahın tam karşısına getir (aralarında bir kare); o anda kale şah çekerek bir yatay daha kazanır.',
      'The rook cuts off a line and confines the king. Bring your king face to face with the enemy king (one square between them); then a rook check gains another rank.',
      'Ладья отрезает линию и запирает короля. Поставьте своего короля напротив чужого (через одно поле) — тогда шах ладьёй отбрасывает его ещё на горизонталь.'), fen('8/8/4k3/8/4K3/8/8/R7 w - - 0 1', { arrows: ['a1a6'], marks: ['e5'] })),
    G('8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 'mate', 40, x('Kale ve şahla mat et.', 'Mate with rook and king.', 'Поставьте мат ладьёй и королём.')),
  ]),
  lesson(x('Çoban matı ve savunması', 'Scholar\'s mate and how to stop it', 'Детский мат и защита'), x('f7 karesi neden zayıf?', 'Why is f7 weak?', 'Почему поле f7 слабое?'), [
    T(x('Açılışta f7 (beyaz için f2) sadece şah tarafından korunur. Vezir ve fil birlikte bu kareye saldırırsa tek hamlede mat olabilir.',
      'In the opening f7 (f2 for White) is guarded only by the king. If queen and bishop both attack it, mate can come in one move.',
      'В дебюте f7 (у белых f2) защищает только король. Если ферзь и слон атакуют его вместе, мат возможен одним ходом.'), mv('e4 e5 Bc4 Nc6 Qh5', { arrows: ['h5f7:red', 'c4f7:red'] })),
    F(mv('e4 e5 Bc4 Nc6 Qh5 Nf6'), ['h5f7'], x('Siyah atı f6\'ya getirerek hata yaptı. Çoban matını uygula!', 'Black erred with Nf6. Deliver Scholar\'s mate!', 'Чёрные ошиблись, сыграв Nf6. Поставьте детский мат!')),
    B(mv('e4 e5 Qh5 Nc6 Bc4'), x('Siyahsın. f7\'yi savun (g6, Qe7 veya Qf6 gibi).', 'You are Black. Defend f7 (with g6, Qe7 or Qf6, for example).', 'Вы играете чёрными. Защитите f7 (например g6, Qe7 или Qf6).'), 80),
  ]),
  lesson(x('Mat 1 antrenmanı', 'Mate-in-one training', 'Тренировка: мат в 1'), x('Gerçek oyunlardan tek hamlelik matlar', 'One-move mates from real games', 'Маты в один ход из реальных партий'), [
    P(['mateIn1'], [750, 1100], 5, MATE1),
    P(['mateIn1'], [1100, 1500], 3, x('Bu matlar daha gizli: sessiz bir taş hamlesi de olabilir.', 'These mates are better hidden: the move might be a quiet one.', 'Эти маты спрятаны лучше: ход может быть тихим.')),
  ]),
  lesson(x('İlk 2 hamlede mat', 'First mates in two', 'Первые маты в 2 хода'), x('Önce zorla, sonra bitir', 'Force first, then finish', 'Сначала форсируйте, затем добейте'), [
    T(x('İki hamlelik matlarda ilk hamle çoğu zaman şah ya da feda olur: rakip şahı kötü bir kareye zorlar veya savunan taşı ortadan kaldırır. Sonra mat gelir.',
      'In mates in two, the first move is usually a check or a sacrifice: it drives the king to a bad square or removes a defender. Then comes mate.',
      'В матах в 2 хода первый ход обычно шах или жертва: он загоняет короля на плохое поле или уничтожает защитника. Затем следует мат.')),
    P(['mateIn2'], [500, 1000], 4, MATE2),
  ]),
];

// ================================================================= 3. TEMEL TAKTİKLER
const tactics1 = [
  lesson(x('Asılı taşlar', 'Hanging pieces', 'Висящие фигуры'), x('Bedava malzemeyi gör', 'Spot free material', 'Замечайте бесплатный материал'), [
    T(x('Korumasız ve saldırı altındaki taşa "asılı" denir. Her hamleden önce iki soru sor: Rakip bir şeyi korumasız bıraktı mı? Benim korumasız bir taşım var mı?',
      'A piece that is attacked and undefended is "hanging". Before every move ask two questions: Did my opponent leave something undefended? Is any of my pieces undefended?',
      'Фигура под ударом без защиты — «висящая». Перед каждым ходом спросите: оставил ли соперник что-то без защиты? Есть ли у меня незащищённые фигуры?'), fen('4k3/pp3ppp/8/3n4/8/8/PP3PPP/3QK3 w - - 0 1', { arrows: ['d1d5:red'], marks: ['d5'] })),
    F(fen('4k3/pp3ppp/8/3n4/8/8/PP3PPP/3QK3 w - - 0 1'), ['d1d5'], x('Korumasız atı al.', 'Take the undefended knight.', 'Возьмите незащищённого коня.')),
    P(['hangingPiece'], [400, 900], 4, x('Her pozisyonda korumasız bir taş var. Bul ve al!', 'Each position has an undefended piece. Find it and take it!', 'В каждой позиции есть незащищённая фигура. Найдите и возьмите!')),
  ]),
  lesson(x('Saldırı altındaki taşı kurtar', 'Save the attacked piece', 'Спасите атакованную фигуру'), x('Kaç, koru ya da karşı saldır', 'Move it, defend it or counter-attack', 'Уйти, защитить или контратаковать'), [
    T(x('Taşın saldırı altındaysa seçeneklerin: güvenli bir kareye kaçmak, onu korumak, araya taş koymak, saldıran taşı almak veya daha büyük bir tehditle karşılık vermek. Önce saldıranın değerine bak: piyon veziri kovalıyorsa korumak yetmez, kaçmalısın.',
      'When your piece is attacked you can: move it to safety, defend it, block, capture the attacker or answer with a bigger threat. Check the attacker\'s value: if a pawn hits your queen, defending is not enough, you must move.',
      'Если фигура атакована: уведите её, защитите, закройтесь, возьмите нападающего или создайте большую угрозу. Смотрите на ценность нападающего: если пешка бьёт ферзя, защиты мало — нужно уходить.')),
    Q(x('Piyonun vezirine saldırıyor. Veziri korumak yeterli mi?', 'A pawn attacks your queen. Is defending the queen enough?', 'Пешка атакует ферзя. Достаточно ли его защитить?'), [x('Evet', 'Yes', 'Да'), x('Hayır, kaçmalı', 'No, it must move', 'Нет, нужно уходить')], 1, x('Piyon (1) vezirle (9) değişirse 8 puan kaybedersin.', 'Trading queen (9) for pawn (1) loses 8 points.', 'Размен ферзя (9) на пешку (1) — минус 8.')),
    P(['defensiveMove'], [600, 1150], 4, x('Tehdidi gör ve en iyi savunmayı bul.', 'See the threat and find the best defence.', 'Увидьте угрозу и найдите лучшую защиту.')),
  ]),
  lesson(x('Çatal', 'The fork', 'Вилка'), x('Bir taşla iki hedef', 'One piece, two targets', 'Одна фигура — две цели'), [
    T(x('Çatal: bir taş aynı anda iki veya daha fazla rakip taşa saldırır. Rakip ancak birini kurtarabilir. Atlar çatal ustasıdır ama piyon, vezir ve diğer taşlar da çatal yapar.',
      'A fork: one piece attacks two or more enemy pieces at once. The opponent can save only one. Knights are fork masters, but pawns, queens and other pieces fork too.',
      'Вилка: одна фигура нападает сразу на две или больше. Соперник спасёт лишь одну. Кони — мастера вилок, но вилки делают и пешки, и ферзь, и другие фигуры.'), fen('r3k3/2N5/8/8/8/8/5PPP/6K1 b - - 0 1', { arrows: ['c7e8:red', 'c7a8:red'] })),
    F(fen('r3k3/8/8/3N4/8/8/5PPP/6K1 w - - 0 1'), ['d5c7', '*', 'c7a8'], x('Atla şah ve kaleye aynı anda saldır.', 'Attack the king and the rook at the same time with the knight.', 'Нападите конём одновременно на короля и ладью.')),
    P(['fork'], [450, 900], 4, SOLVE),
    P(['fork'], [900, 1300], 3, SOLVE_HARDER),
  ]),
  lesson(x('Açmaz', 'The pin', 'Связка'), x('Arkasındakini koruyan taş oynayamaz', 'A piece shielding another cannot move', 'Фигура, прикрывающая другую, скована'), [
    T(x('Açmazda bir taş, arkasındaki daha değerli taşı açığa çıkarmamak için hareket edemez. Arkada şah varsa (mutlak açmaz) taşın oynaması kuraldışıdır. Açmazdaki taşa ikinci kez saldır!',
      'In a pin, a piece cannot move without exposing a more valuable piece behind it. If the king is behind (an absolute pin), moving is illegal. Attack the pinned piece again!',
      'При связке фигура не может уйти, не открыв более ценную фигуру за ней. Если сзади король (абсолютная связка), ход невозможен. Атакуйте связанную фигуру ещё раз!'), fen('4k3/8/8/4q3/8/8/3K4/4R3 b - - 0 1', { arrows: ['e1e8:red'], marks: ['e5'] })),
    F(fen('4k3/8/8/4q3/8/8/3K4/R7 w - - 0 1'), ['a1e1'], x('Siyah veziri şaha karşı açmaza al.', 'Pin the black queen to the king.', 'Свяжите чёрного ферзя с королём.')),
    P(['pin'], [500, 950], 4, SOLVE),
    P(['pin'], [950, 1350], 3, SOLVE_HARDER),
  ]),
  lesson(x('Şiş', 'The skewer', 'Сквозной удар'), x('Öndeki kaçar, arkadaki gider', 'The front piece runs, the back one falls', 'Передняя уходит — задняя гибнет'), [
    T(x('Şiş, açmazın tersidir: önce değerli taşa (çoğu zaman şaha) saldırırsın; o kaçınca arkasındaki taşı alırsın.',
      'A skewer is a reverse pin: you attack the valuable piece (often the king) first; when it moves away, you take the piece behind it.',
      'Сквозной удар — связка наоборот: сначала нападаете на ценную фигуру (часто короля), а когда она уходит, забираете фигуру за ней.'), fen('r7/8/8/3k4/8/5B2/6P1/4K3 b - - 0 1', { arrows: ['f3a8:red'] })),
    F(fen('r7/8/8/3k4/8/8/4B1P1/4K3 w - - 0 1'), ['e2f3', '*', 'f3a8'], x('Şahı ve arkasındaki kaleyi aynı çaprazda yakala.', 'Catch the king and the rook behind it on one diagonal.', 'Поймайте короля и ладью за ним на одной диагонали.')),
    P(['skewer'], [600, 1150], 4, SOLVE),
  ]),
  lesson(x('Açarak saldırı', 'Discovered attack', 'Вскрытое нападение'), x('Bir taş çekilir, arkadaki saldırır', 'One piece moves, the one behind attacks', 'Одна фигура уходит — другая атакует'), [
    T(x('Kale, fil veya vezirin önündeki kendi taşını oynattığında arkadaki taş saldırıya geçer. Oynayan taş da başka bir şeye saldırırsa iki tehdit birden olur. Arkadaki taş şah çekiyorsa buna açarak şah denir.',
      'When you move a piece that stands in front of your rook, bishop or queen, the piece behind starts attacking. If the moving piece attacks something too, you make two threats at once. If the piece behind gives check, it is a discovered check.',
      'Когда вы уводите фигуру, стоящую перед ладьёй, слоном или ферзём, задняя фигура начинает атаковать. Если уходящая фигура тоже угрожает — две угрозы сразу. Если задняя фигура шахует — это вскрытый шах.'), mv('e4 e5 Nf3 Nf6 Nxe5 Nxe4 Qe2 Nf6 Nc6+', { arrows: ['e2e8:red', 'c6d8:red'] })),
    P(['discoveredAttack'], [600, 1150], 4, SOLVE),
  ]),
  lesson(x('Çifte şah', 'Double check', 'Двойной шах'), x('İki taş birden şah çeker', 'Two pieces give check at once', 'Шах сразу двумя фигурами'), [
    T(x('Açarak şahta oynayan taş da şah çekerse çifte şah olur. Araya girmek ya da almak işe yaramaz: iki saldırı birden durdurulamaz, şah kaçmak zorundadır. Kaçacak yer yoksa mattır.',
      'If the moving piece also gives check in a discovered check, it is a double check. Blocking or capturing does not help, because two attacks cannot both be stopped: the king must move. If it cannot, it is mate.',
      'Если при вскрытом шахе уходящая фигура тоже шахует — это двойной шах. Закрыться или взять нельзя: две атаки не остановить, король обязан уйти. Если некуда — мат.'), mv('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+', { arrows: ['g5d8:red', 'd1d8:red'] })),
    P(['doubleCheck'], [700, 1300], 4, SOLVE),
  ]),
  lesson(x('Hapsolmuş taş', 'Trapped pieces', 'Пойманная фигура'), x('Kaçacak karesi olmayan taş', 'A piece with nowhere to go', 'Фигура, которой некуда уйти'), [
    T(x('Taşın kaçacak güvenli karesi yoksa ona saldırmak onu kazanmak demektir. Kenardaki atlar, a2/h2 piyonunu alan filler ve rakip kampa dalan vezirler sık hapsolur.',
      'If a piece has no safe square, attacking it wins it. Knights on the rim, bishops that grab a2/h2 and queens that raid the enemy camp get trapped often.',
      'Если у фигуры нет безопасных полей, атака её выигрывает. Часто попадаются кони на краю, слоны, взявшие a2/h2, и ферзи, ворвавшиеся в лагерь соперника.')),
    P(['trappedPiece'], [700, 1250], 4, SOLVE),
  ]),
  lesson(x('Terfi taktikleri', 'Promotion tactics', 'Тактика превращения'), x('Piyonu vezire çıkar', 'Turn the pawn into a queen', 'Проведите пешку в ферзи'), [
    T(x('İleri bir piyon bir vezir kadar tehlikelidir. Terfi karesini savunan taşı saptır, şah çekerek zaman kazan veya piyonun önündeki taşı feda ederek yol aç.',
      'An advanced pawn is as dangerous as a queen. Deflect the piece guarding the promotion square, gain time with checks, or sacrifice to clear the way.',
      'Далёкая пешка опасна, как ферзь. Отвлеките защитника поля превращения, выиграйте темп шахами или жертвой расчистите путь.')),
    P(['promotion'], [500, 1100], 4, x('Piyonu terfi ettirmenin yolunu bul.', 'Find the way to promote.', 'Найдите путь к превращению.')),
    P(['advancedPawn'], [900, 1350], 3, SOLVE_HARDER),
  ]),
  lesson(x('Karışık tekrar: temel taktikler', 'Mixed review: basic tactics', 'Повторение: базовая тактика'), x('Tema söylenmeden', 'No theme given', 'Без подсказки темы'), [
    T(x('Gerçek oyunda kimse "burada çatal var" demez. Her pozisyonda sırayla şahları, almaları ve tehditleri tara.',
      'In a real game nobody tells you "there is a fork". In every position scan checks, captures and threats, in that order.',
      'В партии никто не скажет «здесь вилка». В каждой позиции перебирайте шахи, взятия и угрозы — по порядку.')),
    P(['fork', 'pin', 'skewer', 'hangingPiece', 'discoveredAttack', 'mateIn1'], [900, 1300], 6, SOLVE),
  ]),
];

// ================================================================= 4. AÇILIŞ PRENSİPLERİ
const openingPrinciples = [
  lesson(x('Merkezi kontrol et', 'Control the centre', 'Контролируйте центр'), x('e4, d4, e5, d5', 'e4, d4, e5, d5', 'e4, d4, e5, d5'), [
    T(x('e4, d4, e5 ve d5 tahtanın kalbidir. Merkezdeki taşlar daha çok kareye etki eder ve iki kanada da hızla geçer. İlk hamlelerde merkez piyonlarını oynat ve merkeze bakan taşlar geliştir.',
      'e4, d4, e5 and d5 are the heart of the board. Central pieces control more squares and switch quickly to either side. Play central pawns early and develop pieces towards the centre.',
      'e4, d4, e5 и d5 — сердце доски. Центральные фигуры контролируют больше полей и быстро переходят на любой фланг. Играйте центральными пешками и развивайте фигуры к центру.'), mv('e4 e5 Nf3 Nc6 d4', { marks: ['d4', 'e4', 'd5', 'e5'] })),
    Q(x('Merkezdeki bir at en fazla kaç kareye saldırır?', 'How many squares can a centralised knight attack?', 'Сколько полей атакует конь в центре?'), ['2', '4', '8'], 2, x('Merkezde 8, köşede sadece 2.', '8 in the centre, only 2 in the corner.', '8 в центре и только 2 в углу.')),
    B(mv('e4 e5 Nf3 Nc6'), x('Beyazsın: merkezi destekleyen veya gelişen iyi bir hamle yap.', 'You are White: make a good developing or centre-supporting move.', 'Вы белые: сделайте хороший развивающий или центральный ход.'), 50),
  ]),
  lesson(x('Taşlarını geliştir', 'Develop your pieces', 'Развивайте фигуры'), x('Önce atlar ve filler', 'Knights and bishops first', 'Сначала кони и слоны'), [
    T(x('İlk 10 hamlede amacın atları ve filleri oyuna sokmak, rok atmak ve kaleleri bağlamaktır. Aynı taşı iki kez oynatmak ve erken vezir çıkışları zaman kaybettirir.',
      'In the first ten moves aim to bring out knights and bishops, castle and connect the rooks. Moving the same piece twice or bringing the queen out early wastes time.',
      'В первые десять ходов выведите коней и слонов, рокируйте и соедините ладьи. Ходить одной фигурой дважды или рано выводить ферзя — потеря времени.'), mv('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6', { arrows: ['f1e1'] })),
    Q(x('Hangisi gelişim hamlesidir?', 'Which is a developing move?', 'Какой ход развивающий?'), ['h4', 'Nf3', 'Ra3'], 1, x('At f3\'te gelişir, merkezi kontrol eder ve roka yol açar.', 'The knight develops to f3, eyes the centre and clears the way to castle.', 'Конь развивается на f3, смотрит в центр и освобождает путь для рокировки.')),
    B(mv('d4 d5 c4 e6 Nc3'), x('Siyahsın: bir gelişim hamlesi yap.', 'You are Black: make a developing move.', 'Вы чёрные: сделайте развивающий ход.'), 50),
  ]),
  lesson(x('Şahını güvene al', 'Keep your king safe', 'Обезопасьте короля'), x('Erken rok ve piyon siperi', 'Castle early, keep the pawn shield', 'Ранняя рокировка и пешечный щит'), [
    T(x('Merkez açılmadan önce rok at. Roktan sonra şahın önündeki f, g, h piyonlarını gereksiz oynatma: siper zayıflar ve çaprazlar açılır.',
      'Castle before the centre opens. After castling, do not push the f, g and h pawns in front of your king without reason: the shield weakens and diagonals open.',
      'Рокируйте до вскрытия центра. После рокировки не двигайте без нужды пешки f, g, h: щит ослабнет, откроются диагонали.')),
    Q(x('Rok yaptıktan sonra g piyonunu ileri sürmek genelde...', 'After castling, pushing the g-pawn usually...', 'После рокировки ход пешкой g обычно...'), [x('Şahı zayıflatır', 'weakens the king', 'ослабляет короля'), x('Şahı güçlendirir', 'strengthens the king', 'укрепляет короля'), x('Etkisizdir', 'changes nothing', 'ничего не меняет')], 0, x('Siper zayıflar, h6 ve f6 gibi kareler hedef olur.', 'The shield weakens and squares like h6 and f6 become targets.', 'Щит ослабевает, поля вроде h6 и f6 становятся мишенями.')),
    B(mv('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7'), x('Beyazsın: şah güvenliğini sağlayan hamleyi yap.', 'You are White: make the move that secures your king.', 'Вы белые: обезопасьте короля.'), 50),
  ]),
  lesson(x('Açılışta sık yapılan hatalar', 'Common opening mistakes', 'Типичные дебютные ошибки'), x('Erken vezir, piyon avı, f piyonu', 'Early queen, pawn grabbing, the f-pawn', 'Ранний ферзь, охота за пешками, пешка f'), [
    T(x('Yeni başlayanların üç büyük hatası: veziri erkenden çıkarıp kovalanmak, gelişim yerine piyon toplamak ve f piyonunu oynatarak şahı açmak. Her hamlede "hangi taşım henüz oynamadı?" diye sor.',
      'Three classic beginner mistakes: bringing the queen out early and getting chased, grabbing pawns instead of developing, and opening the king with the f-pawn. Each move ask "which of my pieces has not moved yet?"',
      'Три классические ошибки новичков: ранний выход ферзя и его преследование, охота за пешками вместо развития и ослабление короля ходом пешки f. Каждый ход спрашивайте: «какие фигуры ещё не ходили?»'), mv('e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6', { arrows: ['f3f7:red'] })),
    P(['opening'], [600, 1150], 5, x('Açılışta yapılan hataları cezalandır.', 'Punish mistakes made in the opening.', 'Накажите ошибки, сделанные в дебюте.')),
  ]),
  lesson(x('İlk oyun planın', 'Your first game plan', 'Ваш первый план игры'), x('Basit ama etkili bir yol haritası', 'A simple but effective roadmap', 'Простая и действенная схема'), [
    T(x('Oyun boyunca kullanabileceğin basit plan: 1) merkezi al, 2) taşlarını geliştir, 3) rok at, 4) kaleleri açık hatlara koy, 5) rakibin zayıf noktasını (korumasız taş, açık şah) hedefle. Her hamle bir amaca hizmet etmeli.',
      'A simple plan for any game: 1) take the centre, 2) develop, 3) castle, 4) put rooks on open files, 5) target a weakness (an undefended piece, an open king). Every move should have a purpose.',
      'Простой план на любую партию: 1) займите центр, 2) развивайтесь, 3) рокируйте, 4) ставьте ладьи на открытые линии, 5) атакуйте слабость (незащищённую фигуру, открытого короля). У каждого хода должна быть цель.'), mv('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3')),
    Q(x('Taşların gelişti ve rok attın. Sıradaki doğal adım nedir?', 'You have developed and castled. What is the natural next step?', 'Фигуры развиты, рокировка сделана. Что естественно дальше?'), [x('Veziri köşeye götürmek', 'Send the queen to a corner', 'Увести ферзя в угол'), x('Kaleleri açık hatlara koymak', 'Put the rooks on open files', 'Поставить ладьи на открытые линии'), x('Şahı merkeze getirmek', 'Walk the king to the centre', 'Вывести короля в центр')], 1, x('Kaleler en çok açık hatlarda işe yarar.', 'Rooks work best on open files.', 'Ладьи сильнее всего на открытых линиях.')),
  ]),
];

// ================================================================= 5. ORTA SEVİYE TAKTİK
const motif = (title, desc, text, theme, extra = {}) => lesson(title, desc, [
  T(text, extra.diagram || {}),
  P([theme], extra.easy || [1000, 1400], 3, SOLVE),
  P([theme], extra.hard || [1400, 1750], 3, SOLVE_HARDER),
]);
const tactics2 = [
  motif(x('Saptırma', 'Deflection', 'Отвлечение'), x('Savunanı görevinden uzaklaştır', 'Lure the defender away', 'Отвлеките защитника'),
    x('Bir taş önemli bir kareyi ya da taşı savunuyorsa, onu başka bir yere çekmeye zorla. Savunduğu şey açıkta kalır. Çoğu zaman bir feda ya da şahla yapılır.',
      'If a piece guards a key square or piece, force it to go somewhere else. Whatever it was guarding is left exposed. It is often done with a sacrifice or a check.',
      'Если фигура защищает важное поле или фигуру, вынудите её уйти. То, что она защищала, останется без прикрытия. Обычно это делается жертвой или шахом.'), 'deflection'),
  motif(x('Çekme', 'Attraction', 'Завлечение'), x('Rakip taşı kötü kareye çek', 'Lure a piece onto a bad square', 'Завлеките фигуру на плохое поле'),
    x('Çekmede genelde bir feda ile rakip şahı ya da veziri istemediği bir kareye çekersin; ardından çatal, şiş ya da mat gelir.',
      'In attraction you usually sacrifice to drag the enemy king or queen onto an unwanted square; then a fork, skewer or mate follows.',
      'При завлечении обычно жертвой затягивают короля или ферзя на плохое поле, после чего следует вилка, сквозной удар или мат.'), 'attraction'),
  motif(x('Savunanı ortadan kaldır', 'Remove the defender', 'Уничтожение защиты'), x('Kilit savunucuyu al', 'Capture the key guard', 'Возьмите ключевого защитника'),
    x('Bir taşı ya da kareyi tek bir taş koruyorsa, önce o savunucuyu al veya değiş. Koruma kalkınca hedef düşer.',
      'If only one piece guards a target, take or trade off that defender first. Once the guard is gone, the target falls.',
      'Если цель защищает одна фигура, сначала возьмите или разменяйте её. Без защиты цель падёт.'), 'capturingDefender'),
  motif(x('Araya girme', 'Interference', 'Перекрытие'), x('İki rakip taşın bağlantısını kes', 'Cut the line between two enemy pieces', 'Перекройте линию между фигурами'),
    x('Rakip taşlar bir hat boyunca birbirini koruyorsa, aralarına bir taş koyarak bağlantıyı kes. Çoğu zaman araya konan taş feda edilir ama bağlantı kopmuştur.',
      'If enemy pieces protect each other along a line, put a piece between them to cut the connection. The blocking piece is often sacrificed, but the link is broken.',
      'Если фигуры соперника защищают друг друга по линии, поставьте между ними фигуру. Её часто жертвуют, но связь разорвана.'), 'interference'),
  motif(x('Hat açma', 'Clearance', 'Освобождение линии'), x('Kendi taşını yoldan çek', 'Get your own piece out of the way', 'Уберите свою фигуру с пути'),
    x('Bazen kendi taşın önemli bir kareyi ya da hattı kapatır. Onu tempo kazanarak (şah veya tehditle) oynatırsan arkadaki taşın yolu açılır.',
      'Sometimes your own piece blocks a key square or line. Move it with tempo (a check or threat) and the piece behind gets a clear path.',
      'Иногда ваша фигура перекрывает важное поле или линию. Уведите её с темпом (шахом или угрозой), и путь для другой фигуры откроется.'), 'clearance'),
  motif(x('Röntgen saldırısı', 'X-ray attack', 'Рентген'), x('Bir taşın içinden geçen saldırı', 'An attack through a piece', 'Удар сквозь фигуру'),
    x('Kale, fil veya vezir bir taşın arkasındaki kareyi de "görür". Aradaki taş alınınca ya da oynayınca arkadaki kare de saldırı altına girer. Değişimlerde sayarken bunu unutma.',
      'A rook, bishop or queen also "sees" through a piece to the square behind it. When the piece in between is captured or moves, that square comes under attack too. Remember this when counting trades.',
      'Ладья, слон или ферзь «видят» сквозь фигуру. Когда промежуточная фигура взята или ушла, поле за ней тоже атаковано. Помните об этом при подсчёте разменов.'), 'xRayAttack'),
  motif(x('Ara hamle', 'Intermezzo', 'Промежуточный ход'), x('Beklenen hamleden önce daha güçlüsü', 'A stronger move before the expected one', 'Сильный ход вместо ожидаемого'),
    x('Rakip "bunu geri alacak" diye beklerken önce daha güçlü bir zorlayıcı hamle (şah veya tehdit) araya sok. Geri alma bir hamle bekleyebilir; ara hamle ise ekstra kazanç getirir.',
      'While your opponent expects a recapture, first insert a stronger forcing move (a check or threat). The recapture can wait a move; the in-between move brings extra profit.',
      'Пока соперник ждёт взятия обратно, вставьте сильный форсирующий ход (шах или угрозу). Взятие подождёт ход, а промежуточный ход даст дополнительную выгоду.'), 'intermezzo'),
  motif(x('Fedakârlık', 'Sacrifice', 'Жертва'), x('Malzeme ver, daha fazlasını al', 'Give material, get more back', 'Отдайте материал — получите больше'),
    x('Fedakârlıkta bilerek malzeme verirsin; karşılığında mat, daha çok malzeme veya ezici bir saldırı alırsın. Feda etmeden önce rakibin tüm cevaplarını hesapla.',
      'In a sacrifice you give material on purpose and get mate, more material or a crushing attack in return. Before sacrificing, calculate every reply.',
      'Жертвуя, вы сознательно отдаёте материал ради мата, большего материала или сокрушительной атаки. Перед жертвой рассчитайте все ответы.'), 'sacrifice'),
  motif(x('f2/f7 saldırısı', 'Attacking f2/f7', 'Атака f2/f7'), x('Açılıştaki en zayıf kare', 'The weakest square in the opening', 'Самое слабое поле в дебюте'),
    x('f7 (ve f2) başlangıçta sadece şah tarafından korunur. Fil, at ve vezirle bu kareye yüklenmek açılışta pek çok oyunu hemen bitirir.',
      'f7 (and f2) is guarded only by the king at the start. Piling up on it with bishop, knight and queen ends many games in the opening.',
      'f7 (и f2) в начале защищает только король. Давление на него слоном, конём и ферзём решает многие партии уже в дебюте.'), 'attackingF2F7', { easy: [800, 1250], hard: [1250, 1650] }),
  motif(x('Açık şah', 'The exposed king', 'Открытый король'), x('Korunmasız şahı cezalandır', 'Punish the unprotected king', 'Накажите незащищённого короля'),
    x('Piyon siperi dağılmış ya da merkezde kalmış şah, şah ve tehditlerle hızla yakalanır. Saldırıya ne kadar çok taş katılırsa o kadar iyi.',
      'A king whose pawn shield is broken, or that stays in the centre, is quickly hunted with checks and threats. The more pieces join the attack, the better.',
      'Король без пешечного щита или застрявший в центре быстро попадает под шахи и угрозы. Чем больше фигур в атаке, тем лучше.'), 'exposedKing'),
  lesson(x('Karışık tekrar: orta seviye', 'Mixed review: intermediate', 'Повторение: средний уровень'), x('Tema söylenmeden', 'No theme given', 'Без подсказки темы'), [
    P(['deflection', 'attraction', 'capturingDefender', 'interference', 'clearance', 'intermezzo', 'sacrifice', 'fork', 'pin', 'skewer', 'discoveredAttack'], [1250, 1650], 6, SOLVE),
  ]),
];

// ================================================================= 6. MAT KALIPLARI
const pattern = (title, desc, text, theme, diagram, solve) => lesson(title, desc, [
  T(text, diagram),
  ...(solve ? [solve] : []),
  P([theme], [800, 1350], 3, x('Bu kalıbı gerçek oyunlarda bul.', 'Find this pattern in real games.', 'Найдите этот узор в реальных партиях.')),
  P([theme], [1350, 1900], 2, SOLVE_HARDER),
]);
const mates2 = [
  pattern(x('Boğmaca mat', 'Smothered mate', 'Спёртый мат'), x('At, kendi taşlarıyla çevrili şahı mat eder', 'A knight mates a king boxed in by its own pieces', 'Конь матует короля, запертого своими фигурами'),
    x('Şah kendi taşlarıyla çevriliyse tek bir at onu mat edebilir. Klasik yol: vezir feda edilerek g8\'e kale çekilir, sonra at f7\'de mat eder.',
      'If the king is surrounded by its own pieces, a lone knight can mate it. The classic route: a queen sacrifice drags a rook to g8, then the knight mates on f7.',
      'Если король окружён своими фигурами, один конь может его заматовать. Классика: жертва ферзя затягивает ладью на g8, затем конь матует на f7.'), 'smotheredMate',
    fen('6rk/5Npp/8/8/8/8/6PP/6K1 b - - 0 1', { arrows: ['f7h8:red'], marks: ['h8'] }),
    F(fen('6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1'), ['g5f7'], x('At ile boğmaca matı yap.', 'Deliver smothered mate with the knight.', 'Поставьте спёртый мат конём.'))),
  pattern(x('Anastasia matı', 'Anastasia\'s mate', 'Мат Анастасии'), x('At ve kale kenar hattında', 'Knight and rook on the edge', 'Конь и ладья на краю'),
    x('At kaçış karelerini keser, kale ya da vezir şahın bulunduğu kenar hattından mat eder. Şahın önündeki kendi piyonu da kaçışı kapatır.',
      'The knight covers the escape squares while a rook or queen mates along the edge file. The king\'s own pawn blocks the way out.',
      'Конь перекрывает поля отступления, а ладья или ферзь матует по крайней вертикали. Собственная пешка мешает королю уйти.'), 'anastasiaMate',
    fen('8/4N1pk/8/3R4/8/8/8/6K1 w - - 0 1', { arrows: ['d5h5'] }),
    F(fen('8/4N1pk/8/3R4/8/8/8/6K1 w - - 0 1'), ['d5h5'], x('Anastasia matını bul.', 'Find Anastasia\'s mate.', 'Найдите мат Анастасии.'))),
  pattern(x('Arap matı', 'Arabian mate', 'Арабский мат'), x('Köşede at ve kale', 'Knight and rook in the corner', 'Конь и ладья в углу'),
    x('Satrancın en eski mat kalıplarından: at, kalenin olduğu kareyi korur ve şahın kaçışını keser; kale köşedeki şahı mat eder.',
      'One of the oldest patterns: the knight protects the rook and covers the escape, and the rook mates the cornered king.',
      'Один из древнейших узоров: конь защищает ладью и перекрывает выход, а ладья матует короля в углу.'), 'arabianMate',
    fen('7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', { arrows: ['a7h7'] }),
    F(fen('7k/R7/5N2/8/8/8/8/6K1 w - - 0 1'), ['a7h7'], x('Kale ve atla Arap matını yap.', 'Deliver the Arabian mate with rook and knight.', 'Поставьте арабский мат ладьёй и конём.'))),
  pattern(x('Boden matı', 'Boden\'s mate', 'Мат Бодена'), x('Çapraz iki fil', 'Two crossing bishops', 'Два слона крест-накрест'),
    x('İki fil kesişen çaprazlardan uzun rok yapmış şahı mat eder. Genelde önce vezir feda edilerek şahın önündeki piyon yapısı açılır.',
      'Two bishops on crossing diagonals mate a king that castled long. Usually a queen sacrifice first opens the pawns in front of the king.',
      'Два слона на пересекающихся диагоналях матуют короля после длинной рокировки. Обычно сначала жертва ферзя вскрывает пешки.'), 'bodenMate',
    fen('2kr4/pp1n1ppp/2n5/8/5B2/5Q2/4BPPP/6K1 w - - 0 1', { arrows: ['f3c6:red', 'e2a6', 'f4b8:blue'] }),
    F(fen('2kr4/pp1n1ppp/2n5/8/5B2/5Q2/4BPPP/6K1 w - - 0 1'), ['f3c6', '*', 'e2a6'], x('2 hamlede Boden matı: vezir fedası ile başla.', 'Boden\'s mate in 2: start with a queen sacrifice.', 'Мат Бодена в 2 хода: начните с жертвы ферзя.'))),
  pattern(x('Çift fil matı', 'Double bishop mate', 'Мат двумя слонами'), x('Yan yana çaprazlarda iki fil', 'Two bishops on parallel diagonals', 'Два слона на соседних диагоналях'),
    x('İki fil yan yana iki çaprazı kontrol eder; biri şah çekerken diğeri kaçış karelerini keser.', 'Two bishops cover neighbouring diagonals: one checks while the other covers the escape squares.', 'Два слона контролируют соседние диагонали: один шахует, другой перекрывает поля отступления.'), 'doubleBishopMate', {}),
  pattern(x('Kırlangıç kuyruğu matı', 'Dovetail mate', 'Мат «ласточкин хвост»'), x('Vezir çaprazdan, şah kendi taşlarıyla kapalı', 'The queen mates diagonally, the king hemmed in', 'Ферзь по диагонали, король зажат'),
    x('Vezir şahın hemen yanına çapraz gelir ve korunur. Şahın arkasındaki iki çapraz kare kendi taşlarıyla doludur; şekil kırlangıç kuyruğuna benzer.',
      'The queen lands diagonally next to the king and is protected. The two squares diagonally behind the king are filled by its own pieces, forming a dovetail shape.',
      'Ферзь встаёт по диагонали рядом с королём под защитой. Два поля позади короля заняты его же фигурами — получается «ласточкин хвост».'), 'dovetailMate', {}),
  pattern(x('Kanca matı', 'Hook mate', 'Мат «крюк»'), x('Kale, at ve piyon birlikte', 'Rook, knight and pawn together', 'Ладья, конь и пешка вместе'),
    x('Piyonla korunan at, şahın yanındaki kaleyi korur; kale şahın dibinde mat eder. Üç küçük parça bir kanca gibi birbirine bağlanır.',
      'A pawn protects the knight, the knight protects the rook, and the rook mates right next to the king. The three pieces link up like a hook.',
      'Пешка защищает коня, конь — ладью, а ладья матует вплотную к королю. Три фигуры сцеплены, как крюк.'), 'hookMate', {}),
  pattern(x('Kutu matı', 'Kill box mate', 'Мат в коробке'), x('Kale ve vezir şahı kutuya kapatır', 'Rook and queen box the king in', 'Ладья и ферзь запирают короля'),
    x('Vezir ve kale birlikte 3×3\'lük bir kutu oluşturur: kale şah çeker, vezir kaleyi korur ve kaçış karelerini keser.',
      'Queen and rook form a 3×3 box: the rook gives check, the queen protects it and covers the escape squares.',
      'Ферзь и ладья образуют коробку 3×3: ладья шахует, ферзь её защищает и перекрывает поля отступления.'), 'killBoxMate', {}),
  pattern(x('Vukoviç matı', 'Vukovic mate', 'Мат Вуковича'), x('Kale ve at merkezde', 'Rook and knight in the middle', 'Ладья и конь в центре'),
    x('Kale şahın dibinde şah çeker, at hem kaleyi korur hem de kaçış karelerini keser. Genellikle kenardaki şaha karşı ortaya çıkar.',
      'The rook checks right next to the king while the knight both protects it and covers the escape squares. It usually happens against a king on the edge.',
      'Ладья шахует вплотную, а конь защищает её и перекрывает отступление. Обычно против короля на краю.'), 'vukovicMate', {}),
  lesson(x('2 hamlede mat', 'Mate in two', 'Мат в 2 хода'), x('Zorlayıcı hamlelerle mat', 'Mate with forcing moves', 'Мат форсирующими ходами'), [
    P(['mateIn2'], [1000, 1450], 4, MATE2),
    P(['mateIn2'], [1450, 1850], 3, MATE2),
  ]),
  lesson(x('3 hamlede mat', 'Mate in three', 'Мат в 3 хода'), x('Daha uzun hesap', 'Longer calculation', 'Расчёт длиннее'), [
    T(x('Üç hamlelik matta her rakip cevabını kontrol et. Rakibin tek bir kaçışı bile varsa çözüm o değildir. Önce şahlar, sonra almalar, sonra sessiz tehditler.',
      'In a mate in three, check every reply. If the opponent has even one escape, that is not the solution. Checks first, then captures, then quiet threats.',
      'В мате в 3 хода проверяйте каждый ответ. Если у соперника есть хоть один выход, это не решение. Сначала шахи, затем взятия, затем тихие угрозы.')),
    P(['mateIn3'], [1300, 1750], 4, MATE3),
  ]),
];

// ================================================================= 7. OYUN SONU
const endgames = [
  lesson(x('Kare kuralı', 'The rule of the square', 'Правило квадрата'), x('Şah piyonu yakalayabilir mi?', 'Can the king catch the pawn?', 'Догонит ли король пешку?'), [
    T(x('Piyondan terfi karesine kadar bir kare çiz. Sıra sende iken şahın bu kareye girebiliyorsa piyonu yakalarsın, giremiyorsa piyon vezir olur.',
      'Draw a square from the pawn to its promotion rank. If your king can step into it on your move, you catch the pawn; if not, it queens.',
      'Постройте квадрат от пешки до поля превращения. Если король может войти в него своим ходом — пешку догонит, если нет — она станет ферзём.'), fen('7k/8/8/8/p7/4K3/8/8 w - - 0 1', { marks: ['a4', 'a1', 'd1', 'd4', 'e4'] })),
    G('7k/8/8/8/p7/4K3/8/8 w - - 0 1', 'draw', 15, x('Siyah piyonu yakala ve beraberliği sağla.', 'Catch the black pawn and hold the draw.', 'Догоните пешку и сделайте ничью.')),
  ]),
  lesson(x('Karşı duruş (opozisyon)', 'The opposition', 'Оппозиция'), x('Şahlar yüz yüze', 'Kings face to face', 'Короли лицом к лицу'), [
    T(x('Şahlar arasında tek kare varken hamle sırası rakipteyse karşı duruş sendedir: rakip şah geri çekilmek zorunda kalır ve senin şahın ilerler. Piyon oyun sonlarının anahtarı budur.',
      'With one square between the kings and the opponent to move, you have the opposition: their king must give way and yours advances. This is the key to pawn endgames.',
      'Если между королями одно поле и ход соперника, оппозиция у вас: его король уступает, ваш продвигается. Это ключ к пешечным эндшпилям.'), fen('4k3/8/4K3/4P3/8/8/8/8 b - - 0 1', { marks: ['e7'] })),
    G('4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', 'promote', 15, x('Şahın önde, piyonu vezire çıkar.', 'Your king is in front: promote the pawn.', 'Король впереди: проведите пешку в ферзи.')),
    G('8/4k3/8/4K3/8/8/4P3/8 w - - 0 1', 'promote', 20, x('Karşı duruşu kazan ve terfi ettir. Gerekirse piyonla tempo harca.', 'Win the opposition and promote. Spend a pawn tempo if needed.', 'Выиграйте оппозицию и проведите пешку. При необходимости потратьте темп пешкой.')),
  ]),
  lesson(x('Önce şah, sonra piyon', 'King first, pawn second', 'Сначала король, потом пешка'), x('Anahtar kareler', 'Key squares', 'Ключевые поля'), [
    T(x('Piyonun iki önündeki üç kareye "anahtar kareler" denir. Şahını oraya sokarsan piyon kendiliğinden vezir olur. Piyonu hemen sürme; önce şahı öne çıkar.',
      'The three squares two ranks ahead of the pawn are its "key squares". Get your king onto one and the pawn queens by force. Do not rush the pawn: bring the king forward first.',
      'Три поля на две горизонтали впереди пешки — «ключевые». Поставьте туда короля, и пешка пройдёт. Не торопитесь двигать пешку: сначала король.'), fen('4k3/8/8/8/8/4K3/4P3/8 w - - 0 1', { marks: ['d4', 'e4', 'f4'] })),
    G('4k3/8/8/8/8/4K3/4P3/8 w - - 0 1', 'promote', 25, x('Şahı öne çıkararak piyonu terfi ettir.', 'Lead with the king and promote the pawn.', 'Ведите короля вперёд и проведите пешку.')),
  ]),
  lesson(x('Kale piyonu beraberliği', 'The rook-pawn draw', 'Ничья с крайней пешкой'), x('Köşeye ulaşan şah', 'The king reaches the corner', 'Король в углу'), [
    T(x('a ve h piyonları özeldir: savunan şah köşeye ulaşırsa kazanmak çoğu zaman imkânsızdır, çünkü saldıran şah piyonu destekleyecek yan kareyi bulamaz.',
      'a- and h-pawns are special: if the defending king reaches the corner, winning is usually impossible, because the attacking king has no side square to support the pawn.',
      'Крайние пешки особенные: если защищающийся король добрался до угла, выиграть обычно нельзя — нападающему королю не хватает места сбоку.')),
    G('7k/8/6K1/7P/8/8/8/8 b - - 0 1', 'draw', 25, x('Siyahsın: köşede kal ve beraberliği tut.', 'You are Black: stay in the corner and hold the draw.', 'Вы чёрные: оставайтесь в углу и удержите ничью.')),
  ]),
  lesson(x('Piyon atılımı ve uzak geçer piyon', 'Breakthrough and the outside passer', 'Прорыв и отдалённая проходная'), x('Piyon oyun sonu silahları', 'Pawn endgame weapons', 'Оружие пешечного эндшпиля'), [
    T(x('Üç piyona karşı üç piyonda doğru fedalarla bir piyon geçebilir (atılım). Uzaktaki geçer piyon ise rakip şahı bir kanada çeker; sen diğer kanatta piyonları toplarsın.',
      'Three pawns against three can produce a passer with the right sacrifices (a breakthrough). An outside passed pawn decoys the enemy king to one wing while you collect pawns on the other.',
      'Три пешки против трёх могут дать проходную при правильных жертвах (прорыв). Отдалённая проходная отвлекает короля на один фланг, а вы забираете пешки на другом.')),
    G('7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', 'promote', 10, x('Atılımı bul (ipucu: ortadaki piyon).', 'Find the breakthrough (hint: the middle pawn).', 'Найдите прорыв (подсказка: средняя пешка).')),
    G('8/5pk1/6p1/7p/P7/6P1/5PKP/8 w - - 0 1', 'win', 50, x('Uzak geçer piyonu kullanarak kazan.', 'Win using the outside passed pawn.', 'Выиграйте с помощью отдалённой проходной.')),
  ]),
  lesson(x('Piyon oyun sonu bulmacaları', 'Pawn endgame puzzles', 'Задачи: пешечный эндшпиль'), x('Her tempo önemli', 'Every tempo counts', 'Каждый темп важен'), [
    P(['pawnEndgame'], [800, 1350], 4, SOLVE),
    P(['pawnEndgame'], [1350, 1800], 2, SOLVE_HARDER),
  ]),
  lesson(x('Lucena pozisyonu', 'The Lucena position', 'Позиция Лусены'), x('Köprü kurarak kazan', 'Win by building a bridge', 'Выигрыш построением моста'), [
    T(x('Kale oyun sonlarının en önemli kazanç tekniği: piyon 7. yatayda, şahın önünde. Kaleni 4. yataya getir, şahını çıkar; rakip kale şah çekince kalenle araya girerek "köprü" kur.',
      'The most important winning technique in rook endgames: the pawn is on the 7th rank with your king in front. Bring your rook to the 4th rank, walk the king out, and when the checks come, block with the rook to "build a bridge".',
      'Главная техника выигрыша ладейных окончаний: пешка на 7-й горизонтали, король впереди. Ладья на 4-ю горизонталь, король выходит, а от шахов закрываетесь ладьёй — «строите мост».')),
    G('1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', 'promote', 25, x('Köprü kurarak piyonu terfi ettir.', 'Build the bridge and promote.', 'Постройте мост и проведите пешку.')),
  ]),
  lesson(x('Philidor savunması', 'The Philidor defence', 'Защита Филидора'), x('Kale 6. yatayda bekler', 'The rook waits on the 6th rank', 'Ладья ждёт на 6-й горизонтали'), [
    T(x('Savunan kale 6. yatayda bekleyerek rakip şahın ilerlemesini engeller. Piyon 6. yataya gelince kale arkaya geçer ve şahı arkadan şah çekerek rahatsız eder.',
      'The defending rook waits on the 6th rank to keep the enemy king out. When the pawn steps to the 6th, the rook drops behind and checks the king from behind.',
      'Защищающаяся ладья стоит на 6-й горизонтали и не пускает короля. Когда пешка встаёт на 6-ю, ладья уходит назад и шахует сзади.')),
    G('3k4/R7/7r/3PK3/8/8/8/8 b - - 0 1', 'draw', 25, x('Siyahsın: Philidor yöntemiyle berabere kal.', 'You are Black: hold the draw the Philidor way.', 'Вы чёрные: удержите ничью методом Филидора.')),
  ]),
  lesson(x('Kale oyun sonu bulmacaları', 'Rook endgame puzzles', 'Задачи: ладейный эндшпиль'), x('En sık görülen oyun sonu', 'The most common endgame', 'Самый частый эндшпиль'), [
    P(['rookEndgame'], [1000, 1500], 4, SOLVE),
    P(['rookEndgame'], [1500, 1900], 2, SOLVE_HARDER),
  ]),
  lesson(x('Vezir piyona karşı', 'Queen against pawn', 'Ферзь против пешки'), x('Şah çek, öne geç, şahı getir', 'Check, get in front, bring the king', 'Шахуйте, вставайте впереди, ведите короля'), [
    T(x('7. yataydaki piyona karşı vezir şah çekerek ve çaprazdan yaklaşarak rakip şahı piyonun önüne girmeye zorlar. Her seferinde bir tempo kazanır ve kendi şahını yaklaştırır.',
      'Against a pawn on the 7th, the queen uses checks and diagonal approaches to force the enemy king in front of its pawn. Each time it gains a tempo to bring its own king closer.',
      'Против пешки на 7-й ферзь шахами и подходами заставляет короля встать перед пешкой. Каждый раз выигрывается темп для подхода своего короля.')),
    G('8/8/8/8/8/2Q5/3pk3/7K w - - 0 1', 'win', 40, x('Piyonu durdur ve kazan.', 'Stop the pawn and win.', 'Остановите пешку и выиграйте.')),
  ]),
  lesson(x('Diğer oyun sonları', 'Other endgames', 'Другие эндшпили'), x('Fil, at ve vezir oyun sonları', 'Bishop, knight and queen endings', 'Слоновые, коневые и ферзевые окончания'), [
    P(['bishopEndgame', 'knightEndgame'], [1000, 1600], 4, SOLVE),
    P(['queenEndgame', 'queenRookEndgame'], [1200, 1800], 3, SOLVE_HARDER),
  ]),
  lesson(x('İki fil ile mat', 'Mate with two bishops', 'Мат двумя слонами'), x('İleri seviye temel mat', 'An advanced basic mate', 'Продвинутый базовый мат'), [
    T(x('İki fil yan yana çaprazlarda bir duvar oluşturur. Şahının yardımıyla rakip şahı önce kenara, sonra köşeye sür. Pat tehlikesine dikkat et.',
      'Two bishops on neighbouring diagonals form a wall. With your king\'s help push the enemy king to the edge, then into a corner. Watch out for stalemate.',
      'Два слона на соседних диагоналях образуют стену. С помощью короля прижмите соперника к краю, затем в угол. Берегитесь пата.')),
    G('8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', 'mate', 50, x('İki fille mat et.', 'Checkmate with two bishops.', 'Поставьте мат двумя слонами.')),
  ]),
  lesson(x('Fil ve at ile mat', 'Mate with bishop and knight', 'Мат слоном и конём'), x('En zor temel mat', 'The hardest basic mate', 'Самый трудный базовый мат'), [
    T(x('Mat sadece filin rengindeki köşede zorlanabilir. Şahı önce kenara it, sonra "W manevrası" ile atı kullanarak yanlış köşeden doğru köşeye sür. 50 hamle kuralını unutma!',
      'Mate can only be forced in a corner of the bishop\'s colour. Push the king to the edge, then use the knight\'s "W manoeuvre" to drive it from the wrong corner to the right one. Mind the 50-move rule!',
      'Мат возможен только в углу цвета слона. Прижмите короля к краю, затем «W-манёвром» коня перегоните его из неправильного угла в правильный. Помните о правиле 50 ходов!')),
    G('8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1', 'mate', 60, x('Fil ve atla mat et (usta seviyesi).', 'Mate with bishop and knight (master level).', 'Поставьте мат слоном и конём (уровень мастера).')),
  ]),
];

// ================================================================= 9. İLERİ SEVİYE
const advanced = [
  lesson(x('Sessiz hamleler', 'Quiet moves', 'Тихие ходы'), x('Şahsız, almasız kazanç', 'Winning without check or capture', 'Выигрыш без шаха и взятия'), [
    T(x('En zor hamleler sessiz olanlardır: şah çekmez, taş almaz ama karşı konulamaz bir tehdit yaratır. Zorlayıcı hamleler işe yaramıyorsa rakibin savunmasını kilitleyen sessiz hamleyi ara.',
      'The hardest moves are quiet ones: no check, no capture, yet an unstoppable threat. When forcing moves fail, look for a quiet move that paralyses the defence.',
      'Самые трудные ходы — тихие: без шаха и взятия, но с неотразимой угрозой. Если форсирующие ходы не работают, ищите тихий ход, парализующий защиту.')),
    P(['quietMove'], [1700, 2150], 3, SOLVE),
    P(['quietMove'], [2150, 2600], 2, SOLVE_HARDER),
  ]),
  lesson(x('Savunma sanatı', 'The art of defence', 'Искусство защиты'), x('Tek kurtaran hamle', 'The only saving move', 'Единственный спасающий ход'), [
    T(x('İyi oyuncular kötü pozisyonları da kurtarır. Rakibin tehdidini tam olarak anla, sonra tüm savunmaları karşılaştır: karşı saldırı çoğu zaman pasif savunmadan iyidir.',
      'Strong players save bad positions too. Understand the threat exactly, then compare every defence: counter-attack is often better than passive defence.',
      'Сильные игроки спасают и плохие позиции. Точно поймите угрозу и сравните все защиты: контратака часто лучше пассивной обороны.')),
    P(['defensiveMove', 'equality'], [1700, 2200], 4, x('Kaybetmemek için tek savunmayı bul.', 'Find the only defence that holds.', 'Найдите единственную защиту.')),
  ]),
  lesson(x('Zugzwang', 'Zugzwang', 'Цугцванг'), x('Hamle yapmak zorunda kalmak', 'Being forced to move', 'Обязанность сделать ход'), [
    T(x('Zugzwang: sıra gelen taraf hangi hamleyi yaparsa yapsın pozisyonu kötüleşir. Özellikle oyun sonlarında, bir bekleme hamlesiyle sırayı rakibe vermek oyunu kazandırır.',
      'Zugzwang: whatever the side to move plays, the position gets worse. Especially in endgames, passing the move with a waiting move wins the game.',
      'Цугцванг: любой ход ухудшает позицию стороны, чей ход. Особенно в эндшпиле выжидательный ход, передающий очередь, приносит победу.')),
    P(['zugzwang'], [1500, 2000], 3, SOLVE),
    P(['zugzwang'], [2000, 2500], 2, SOLVE_HARDER),
  ]),
  lesson(x('Uzun matlar', 'Long mates', 'Длинные маты'), x('4 ve daha fazla hamle', 'Four moves and more', 'Четыре хода и больше'), [
    P(['mateIn4'], [1700, 2200], 3, x('4 hamlede mat et.', 'Checkmate in 4 moves.', 'Поставьте мат в 4 хода.')),
    P(['mateIn5'], [1900, 2500], 2, x('Uzun zorunlu matı sonuna kadar hesapla.', 'Calculate the long forced mate to the end.', 'Рассчитайте длинный форсированный мат до конца.')),
  ]),
  lesson(x('Usta kombinasyonları', 'Master combinations', 'Комбинации мастеров'), x('Uzun ve derin varyantlar', 'Long and deep lines', 'Длинные и глубокие варианты'), [
    P(['veryLong'], [1800, 2300], 3, SOLVE),
    P(['sacrifice', 'clearance', 'interference', 'deflection'], [2200, 2700], 3, SOLVE_HARDER),
  ]),
  lesson(x('Usta seviyesi oyun sonları', 'Master-level endgames', 'Эндшпили мастерского уровня'), x('Hassas teknik', 'Precise technique', 'Точная техника'), [
    P(['endgame'], [1900, 2400], 3, SOLVE),
    P(['rookEndgame', 'pawnEndgame'], [2300, 2800], 2, SOLVE_HARDER),
  ]),
];

const L1 = (n, tr, en, ru) => x(`${n} · ${tr}`, `${n} · ${en}`, `${n} · ${ru}`);
export const CATEGORIES = [
  { id: 'rules', name: L1(1, 'Kurallar', 'Rules', 'Правила'), icon: '♙', level: 1, lessons: rules },
  { id: 'first-mates', name: L1(2, 'İlk matlar', 'First checkmates', 'Первые маты'), icon: '♔', level: 1, lessons: firstMates },
  { id: 'tactics', name: L1(3, 'Temel taktikler', 'Basic tactics', 'Базовая тактика'), icon: '⚔', level: 2, lessons: tactics1 },
  { id: 'principles', name: L1(4, 'Açılış prensipleri', 'Opening principles', 'Принципы дебюта'), icon: '♘', level: 2, lessons: openingPrinciples },
  { id: 'tactics2', name: L1(5, 'Orta seviye taktik', 'Intermediate tactics', 'Тактика: средний уровень'), icon: '⚔', level: 3, lessons: tactics2 },
  { id: 'mates', name: L1(6, 'Mat kalıpları', 'Checkmate patterns', 'Матовые узоры'), icon: '♛', level: 3, lessons: mates2 },
  { id: 'mates-classic', name: L1(7, 'Klasik matlar', 'Classic checkmates', 'Классические маты'), icon: '♛', level: 3, lessons: matesClassic },
  { id: 'endgames', name: L1(8, 'Oyun sonu', 'Endgames', 'Эндшпиль'), icon: '♚', level: 3, lessons: endgames },
  { id: 'strategy', name: L1(9, 'Strateji', 'Strategy', 'Стратегия'), icon: '♜', level: 4, lessons: strategy },
  { id: 'endgames2', name: L1(10, 'İleri oyun sonu', 'Advanced endgames', 'Эндшпиль: продвинутый'), icon: '♚', level: 4, lessons: endgames2 },
  { id: 'advanced', name: L1(11, 'İleri seviye', 'Advanced', 'Продвинутый уровень'), icon: '♕', level: 4, lessons: advanced },
  { id: 'openings', name: x('Açılış kütüphanesi', 'Opening library', 'Библиотека дебютов'), icon: '♗', level: 0, lessons: openings },
  { id: 'famous', name: x('Ünlü oyunlar ve tuzaklar', 'Famous games & traps', 'Знаменитые партии и ловушки'), icon: '♖', level: 0, lessons: famous },
];
