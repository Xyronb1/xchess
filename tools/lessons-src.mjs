// Ders kaynakları. build-lessons.mjs bu dosyayı okuyup doğrular ve public/data/lessons.json üretir.
// Adım türleri:
//  text  : açıklama (+ isteğe bağlı fen/startMoves, arrows)
//  quiz  : çoktan seçmeli soru
//  find  : hamleyi bul. solution: [oyuncu, rakip, oyuncu...] (UCI) veya accept: 'check'|'capture'|'mate'|'promote'|'castle'|'enpassant'
//  goal  : motora karşı hedef: mate | promote | win | draw (maxMoves içinde)
//  best  : motorun değerlendirdiği "en iyi hamleyi bul" (tolerance santipiyon)
//  line  : açılış/oyun satırını oyna (side: w|b). guess: true ise tahmin modu
//  puzzles: bulmaca havuzundan temaya göre otomatik seçilir (derleme sırasında)
import { OPENINGS } from '../public/js/data/openings.js';

const T = (text, extra = {}) => ({ type: 'text', text, ...extra });
const Q = (q, options, answer, explain) => ({ type: 'quiz', q, options, answer, explain });
const F = (pos, solution, text, extra = {}) => ({ type: 'find', ...pos, solution, text, ...extra });
const A = (pos, accept, text, extra = {}) => ({ type: 'find', ...pos, accept, text, ...extra });
const G = (fen, goal, maxMoves, text) => ({ type: 'goal', fen, goal, maxMoves, text });
const B = (pos, text, tolerance = 60) => ({ type: 'best', ...pos, text, tolerance });
const L = (moves, side, text, extra = {}) => ({ type: 'line', moves, side, text, ...extra });
const P = (themes, band, count, text) => ({ type: 'puzzles', themes, band, count, text });
const fen = (f) => ({ fen: f });
const mv = (m) => ({ startMoves: m });

// ---------------------------------------------------------------- TEMELLER
const basics = [
  { title: 'Satranç tahtası', desc: '64 kare, yatay, dikey ve çapraz', steps: [
    T('Satranç tahtası 8x8 = 64 kareden oluşur. Dikey sütunlara a-h harfleri, yatay sıralara 1-8 rakamları verilir. Her karenin bir adı vardır: örneğin şahlar e1 ve e8 karelerinde başlar.', fen('4k3/8/8/8/8/8/8/4K3 w - - 0 1')),
    T('Tahta kurulurken sağ alt köşedeki kare her zaman beyaz (açık renk) olmalıdır. "Sağ el beyaz" diye hatırlayabilirsin.'),
    Q('Satranç tahtasında kaç kare vardır?', ['32', '64', '81', '100'], 1, '8 x 8 = 64 kare.'),
    Q('Beyaz oyuncunun sağ alt köşesindeki kare hangi renktir?', ['Koyu', 'Açık (beyaz)', 'Fark etmez'], 1, 'Sağ alt kare her zaman açık renktir (h1).'),
  ] },
  { title: 'Taşların dizilişi', desc: 'Başlangıç pozisyonu', steps: [
    T('Her oyuncunun 16 taşı vardır: 8 piyon, 2 kale, 2 at, 2 fil, 1 vezir, 1 şah. Kaleler köşelere, yanlarına atlar, sonra filler gelir.', fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')),
    T('Vezir kendi rengindeki kareye konur: beyaz vezir d1 (açık kare), siyah vezir d8 (koyu kare). Şah yanındaki kareye gelir.'),
    Q('Beyaz vezir başlangıçta hangi karededir?', ['e1', 'd1', 'c1', 'd8'], 1, 'Vezir kendi rengini sever: beyaz vezir açık renkli d1 karesinde.'),
    Q('Oyuna kim başlar?', ['Siyah', 'Beyaz', 'Kura ile belirlenir, renk fark etmez'], 1, 'Satrançta ilk hamleyi her zaman beyaz yapar.'),
  ] },
  { title: 'Piyon', desc: 'İleri gider, çapraz alır', steps: [
    T('Piyon bir kare ileri gider. İlk hamlesinde iki kare de gidebilir. Ama taş alırken çapraz ileri alır. Geri gidemez.', fen('8/8/8/3p4/4P3/8/8/4K2k w - - 0 1')),
    F(fen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'), ['e4d5'], 'e4 piyonuyla siyah piyonu al.'),
    F(fen('4k3/8/8/8/8/8/3P4/4K3 w - - 0 1'), ['d2d4'], 'Piyonu ilk hamlesinde iki kare ilerlet (d4).'),
  ] },
  { title: 'Kale', desc: 'Düz çizgilerde istediği kadar', steps: [
    T('Kale yatay ve dikey olarak istediği kadar ilerler. Önünde taş varsa üzerinden atlayamaz. Değeri 5 piyondur.', fen('8/8/8/8/3R4/8/8/4K2k w - - 0 1')),
    F(fen('4k3/8/1n6/8/8/8/1R6/4K3 w - - 0 1'), ['b2b6'], 'Kale ile b6\'daki atı al.'),
    F(fen('4k3/8/8/8/8/8/8/R3K2n w - - 0 1'), ['a1a8'], 'Kaleyle tahtanın öbür ucuna git ve şah çek: Ra8+.'),
  ] },
  { title: 'Fil', desc: 'Çaprazlarda istediği kadar', steps: [
    T('Fil sadece çapraz hareket eder ve hep aynı renkte karelerde kalır. Her oyuncunun bir açık kareli, bir koyu kareli fili vardır. Değeri 3 piyondur.', fen('8/8/8/8/3B4/8/8/4K2k w - - 0 1')),
    F(fen('4k3/8/6r1/8/8/3B4/8/4K3 w - - 0 1'), ['d3g6'], 'Fil ile g6\'daki kaleyi al.'),
  ] },
  { title: 'Vezir', desc: 'En güçlü taş', steps: [
    T('Vezir kale ve filin gücünü birleştirir: yatay, dikey ve çapraz istediği kadar gider. Değeri 9 piyondur.', fen('8/8/8/8/3Q4/8/8/4K2k w - - 0 1')),
    F(fen('4k3/8/8/8/b7/8/8/3QK3 w - - 0 1'), ['d1a4'], 'Vezir çapraz da gider: a4\'teki fili al.'),
  ] },
  { title: 'At', desc: 'L şeklinde zıplar', steps: [
    T('At "L" şeklinde gider: iki kare düz, bir kare yana. Satrançta taşların üzerinden atlayabilen tek taştır. Değeri 3 piyondur.', fen('8/8/8/8/3N4/8/8/4K2k w - - 0 1')),
    F(fen('4k3/8/2q5/8/3N4/8/8/4K3 w - - 0 1'), ['d4c6'], 'At ile c6\'daki veziri al!'),
    F(fen('4k3/8/8/8/8/8/PPP5/1N2K3 w - - 0 1'), ['b1c3'], 'At piyonların üzerinden atlayabilir. b1\'deki atı c3\'e getir.'),
  ] },
  { title: 'Şah', desc: 'Her yöne bir kare', steps: [
    T('Şah her yöne bir kare gider. En önemli taştır: şah mat olursa oyun biter. Şah, saldırı altındaki bir kareye gidemez.', fen('8/8/8/8/4K3/8/8/7k w - - 0 1')),
    F(fen('8/8/8/8/4K3/3p4/8/7k w - - 0 1'), ['e4d3'], 'Şah ile korumasız d3 piyonunu al.'),
  ] },
  { title: 'Taşların değeri', desc: 'Piyon 1, at/fil 3, kale 5, vezir 9', steps: [
    T('Taşları değiştirirken değerlerine bak: Piyon = 1, At = 3, Fil = 3, Kale = 5, Vezir = 9. Şah paha biçilemez.'),
    Q('Hangisi daha değerlidir?', ['Bir at', 'Bir kale', 'İkisi eşit'], 1, 'Kale 5, at 3 değerindedir.'),
    Q('Rakibin kalesini alıp karşılığında fil verirsen ne olur?', ['Malzeme kaybedersin', 'Malzeme kazanırsın (2 puan)', 'Eşit değişim'], 1, 'Kale (5) - fil (3) = +2. Buna "değişimi kazanmak" denir.'),
    Q('Vezir yaklaşık kaç piyon eder?', ['5', '7', '9', '12'], 2, 'Vezir yaklaşık 9 piyon değerindedir.'),
  ] },
  { title: 'Şah çekmek', desc: 'Şaha saldırmak', steps: [
    T('Bir taş rakip şaha saldırıyorsa buna "şah çekmek" denir. Rakip bir sonraki hamlede şahını kurtarmak zorundadır.'),
    A(fen('4k3/8/8/8/8/8/8/R3K3 w - - 0 1'), 'check', 'Kale ile şah çek!'),
    A(fen('6k1/8/8/8/8/8/4BP2/4K3 w - - 0 1'), 'check', 'Fil ile şah çek!'),
  ] },
  { title: 'Şahtan kurtulmanın 3 yolu', desc: 'Kaç, araya gir, al', steps: [
    T('Şah çekildiğinde üç seçenek var: 1) Şahı kaçırmak, 2) Araya bir taş koymak, 3) Şah çeken taşı almak.'),
    F(fen('4k3/8/8/8/8/8/3n4/r3K2R w - - 0 1'), ['e1d2'], 'Siyah kale şah çekiyor ama at korumasız! Şahla d2\'deki atı alarak hem kaç hem kazan.'),
    A(fen('4r1k1/8/8/8/8/8/3B4/4K3 w - - 0 1'), 'block', 'Kale e hattından şah çekiyor. Fili araya koy!'),
  ] },
  { title: 'Şah mat', desc: 'Oyunu kazanmak', steps: [
    T('Şah çekilmiş ve kurtulmanın hiçbir yolu yoksa buna "şah mat" denir. Oyunu kazanırsın!'),
    A(fen('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1'), 'mate', 'Tek hamlede mat et!'),
    A(fen('7k/8/6K1/8/8/8/Q7/8 w - - 0 1'), 'mate', 'Vezirle mat et!'),
  ] },
  { title: 'Pat (beraberlik)', desc: 'Hamle yok ama şah da yok', steps: [
    T('Sırası gelen oyuncunun hiç yasal hamlesi yoksa ama şahı tehdit altında değilse buna PAT denir ve oyun berabere biter. Kazanırken dikkatli ol!', fen('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')),
    Q('Yukarıdaki pozisyonda sıra siyahta. Sonuç nedir?', ['Beyaz kazandı', 'Pat: berabere', 'Siyah kazandı'], 1, 'Siyah şahın gidebileceği kare yok ama şah çekilmiyor: pat.'),
    A(fen('7k/8/4Q1K1/8/8/8/8/8 w - - 0 1'), 'mate', 'Pat yapmadan mat et! (Dikkat: Qf7 pat olur.)'),
  ] },
  { title: 'Rok', desc: 'Şahı güvene al', steps: [
    T('Rok, şah ve kalenin aynı anda oynadığı özel bir hamledir. Şah kaleye doğru iki kare gider, kale şahın üzerinden atlar. Kısa rok (O-O) ve uzun rok (O-O-O) vardır.'),
    T('Rok için: şah ve kale daha önce oynamamış olmalı, aralarında taş olmamalı, şah şu an şahta olmamalı ve geçeceği kareler saldırı altında olmamalı.'),
    A(fen('r3k2r/pppq1ppp/2npbn2/4p3/2B1P3/2NP1N2/PPP2PPP/R2QK2R w KQkq - 0 1'), 'castle', 'Kısa rok at (şahı g1\'e götür).'),
  ] },
  { title: 'Geçerken alma', desc: 'En passant', steps: [
    T('Bir piyon ilk hamlesinde iki kare ilerleyip senin piyonunun yanına gelirse, onu sanki bir kare ilerlemiş gibi çapraz alabilirsin. Bu hak sadece hemen bir sonraki hamlede geçerlidir.'),
    A(fen('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), 'enpassant', 'Siyah az önce d7-d5 oynadı. Geçerken al: exd6!'),
  ] },
  { title: 'Terfi', desc: 'Piyon son sıraya ulaşınca', steps: [
    T('Piyon son yataya ulaşınca vezir, kale, fil veya ata dönüşür. Neredeyse her zaman vezir seçilir.'),
    A(fen('8/4P1k1/8/8/8/8/8/4K3 w - - 0 1'), 'promote', 'Piyonu terfi ettir ve vezir al!'),
  ] },
  { title: 'Beraberlik türleri', desc: 'Pat, tekrar, 50 hamle, yetersiz malzeme', steps: [
    T('Oyun şu durumlarda berabere biter: pat, aynı pozisyonun üç kez tekrarı, 50 hamle boyunca taş alınmaması ve piyon oynanmaması, mat için yetersiz malzeme (ör. şah + at vs şah) ve karşılıklı anlaşma.'),
    Q('Şah + fil, şaha karşı mat edebilir mi?', ['Evet', 'Hayır, yetersiz malzeme'], 1, 'Tek fil veya tek at ile mat yapılamaz.'),
    Q('Aynı pozisyon kaç kez tekrarlanırsa beraberlik olur?', ['2', '3', '5'], 1, 'Üç kez tekrar beraberliktir.'),
  ] },
  { title: 'Satranç notasyonu', desc: 'Hamleleri okumak', steps: [
    T('Hamleler taşın harfi ve gittiği kareyle yazılır: K=Şah (King), Q=Vezir, R=Kale, B=Fil, N=At. Piyon için harf yazılmaz. "x" almak, "+" şah, "#" mat, "O-O" kısa rok demektir.'),
    Q('"Nf3" ne demektir?', ['Fil f3\'e', 'At f3\'e', 'Vezir f3\'e'], 1, 'N = Knight (at).'),
    Q('"Bxe5+" ne demektir?', ['Fil e5\'teki taşı alır ve şah çeker', 'Piyon e5\'e gider', 'Kale e5\'i alır'], 0, 'B=fil, x=alma, +=şah.'),
  ] },
  { title: 'Açılışın 3 altın kuralı', desc: 'Merkez, gelişim, şah güvenliği', steps: [
    T('1) Merkezi kontrol et (e4, d4, e5, d5). 2) Taşlarını hızla geliştir: önce atlar, sonra filler. 3) Rok atarak şahını güvene al. Aynı taşı iki kez oynamaktan ve veziri erken çıkarmaktan kaçın.'),
    Q('Açılışta hangisi iyi bir fikir değildir?', ['Atları geliştirmek', 'Veziri erken çıkarıp tek başına saldırmak', 'Rok atmak'], 1, 'Erken çıkan vezir rakip taşlar tarafından kovalanır ve zaman kaybettirir.'),
    B(fen('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'İyi bir ilk hamle yap: merkezi kontrol eden bir piyon veya at hamlesi.', 70),
  ] },
  { title: 'Korumasız taşları al', desc: 'Bedava malzeme', steps: [
    T('Rakibin korumasız bıraktığı taşlara "asılı taş" denir. Her hamlede kontrol et: rakip bir şey bıraktı mı?'),
    F(fen('r1bqkb1r/pppp1ppp/2n5/4p3/2B1n3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 1'), ['c3e4'], 'e4\'teki siyah at korumasız kaldı. Al!'),
    F(fen('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1'), ['d1d5'], 'Rakip veziri korumasız bıraktı. Al!'),
  ] },
  { title: 'Saldırı altındaki taşı kurtar', desc: 'Savunma düşünmek', steps: [
    T('Rakip senin bir taşına saldırdığında onu kaçır, koru ya da karşı saldırı yap. Önce kendi taşlarının güvenliğine bak.'),
    B(fen('rnbqkb1r/pppp1ppp/5n2/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 2 3'), 'Taşlarını güvende tut ve iyi bir gelişim hamlesi yap.', 80),
  ] },
  { title: 'Değiş tokuş', desc: 'Ne zaman taş değişilir?', steps: [
    T('Taş değişirken değerlere bak. Önde olduğunda taş değiştirmek işine yarar: oyun sadeleşir ve üstünlüğün daha belirgin hale gelir. Gerideysen değişimden kaçın.'),
    Q('Bir kale fazlan var. Rakip vezir değişimi öneriyor. Ne yaparsın?', ['Kabul ederim, sadeleşme önde olana yarar', 'Reddederim, her zaman vezir tutulur', 'Fark etmez'], 0, 'Malzeme üstünlüğü olan taraf için sadeleşme iyidir.'),
  ] },
  { title: 'İki kale ile mat', desc: 'İlk mat tekniğin', steps: [
    T('İki kale merdiven gibi şahı kenara iter: biri bir yatayı keser, diğeri bir sonrakinde şah çeker. Kaleleri şahtan uzak tut ki şah onlara saldıramasın.'),
    G('8/8/3k4/8/8/8/8/R3K2R w - - 0 1', 'mate', 15, 'İki kale ile şahı mat et. Motor savunacak!'),
  ] },
  { title: 'İlk oyun planın', desc: 'Basit ama etkili bir yol haritası', steps: [
    T('Basit bir plan: 1.e4 ile merkezi al, atlarını f3 ve c3\'e, fillerini c4 veya b5\'e çıkar, rok at, sonra kalelerini merkeze getir. Her hamlede "rakip ne tehdit ediyor?" diye sor.'),
    Q('Rakibin her hamlesinden sonra ilk sorman gereken soru nedir?', ['Rakip ne tehdit ediyor?', 'Hangi taşımı süsleyeyim?', 'Kaç hamle kaldı?'], 0, 'Tehditleri görmek hataların çoğunu önler.'),
    L('e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3', 'w', 'Basit planı uygula: hamleleri sırayla oyna.'),
  ] },
  { title: 'Bağlantılı tehditler', desc: 'Aynı anda iki tehdit', steps: [
    T('Aynı anda iki tehdit yaratırsan rakip ikisini birden savunamaz. Bu fikir çatal, açmaz ve açarak saldırı gibi taktiklerin temelidir.'),
    F(fen('r3k3/8/8/8/8/8/8/3QK3 w - - 0 1'), ['d1a4'], 'Hem şah çek hem de a8 kalesine saldır: tek hamlede çifte tehdit! (Qa4+)'),
  ] },
];

// ---------------------------------------------------------------- MAT KALIPLARI
const mates = [
  ['Arka yatay matı', 'Şahın önündeki piyonlar kaçış yolunu kapatır. Kale veya vezir arka yatayda mat eder.', G('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', 'mate', 1, 'Arka yatay matını uygula.')],
  ['Öpücük matı', 'Vezir şahın hemen yanına gelir ve kendi şahı ya da başka bir taş tarafından korunur.', G('7k/Q7/7K/8/8/8/8/8 w - - 0 1', 'mate', 1, 'Vezirini korumalı bir kareye getirip mat et.')],
  ['Boğmaca mat', 'Şah kendi taşlarıyla çevrilidir; at tek başına mat eder.', G('6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', 'mate', 1, 'At ile boğmaca matı yap.')],
  ['Philidor\'un mirası', 'Vezir fedası şahın kaçış karesini kendi kalesiyle kapatır, sonra at boğmaca mat yapar.', G('4r2k/6pp/7N/3Q4/8/8/6PP/6K1 w - - 0 1', 'mate', 2, '2 hamlede mat: önce vezir fedası!')],
  ['Anastasia matı', 'At kaçış karelerini keser, kale veya vezir kenar hattından mat eder.', G('8/4N1pk/8/3R4/8/8/8/6K1 w - - 0 1', 'mate', 1, 'Anastasia matını bul.')],
  ['Arap matı', 'Kale ve at birlikte köşedeki şahı mat eder. Satrancın en eski mat kalıplarından.', G('7k/R7/5N2/8/8/8/8/6K1 w - - 0 1', 'mate', 1, 'Kale ve atla Arap matı.')],
  ['Boden matı', 'İki fil çapraz hatlardan uzun rok yapmış şahı mat eder. Genelde öncesinde bir fedakârlık gelir.', G('2kr4/pp1n1ppp/2n5/8/5B2/5Q2/4BPPP/6K1 w - - 0 1', 'mate', 2, '2 hamlede Boden matı: vezir fedası ile başla.')],
  ['Vezir-fil bataryası', 'Fil ve vezir aynı çaprazda dizilir; vezir h7\'de fil korumasıyla mat eder.', G('5rk1/5ppp/8/7Q/8/3B4/8/6K1 w - - 0 1', 'mate', 1, 'Bataryayı kullanıp mat et.')],
  ['Çoban matı', 'Açılışta vezir ve fil birlikte f7 (veya f2) karesine saldırır. Yeni başlayanların en sık düştüğü tuzak.', F(mv('e4 e5 Bc4 Nc6 Qh5 Nf6'), ['h5f7'], 'Siyah son hamlede hata yaptı. Çoban matını uygula!')],
  ['Aptal matı', 'Satrancın en kısa matı: beyaz f ve g piyonlarını oynayarak şahı açar.', F(mv('f3 e5 g4'), ['d8h4'], 'Siyahsın. Tek hamlede mat et!')],
  ['Damiano matı', 'Vezir, g6 piyonunun koruduğu h7 karesinde mat eder.', G('5rk1/5p2/6P1/8/8/7Q/8/6K1 w - - 0 1', 'mate', 1, 'Piyon desteğiyle mat et.')],
  ['Greco matı', 'Fil g8 karesini keser, vezir veya kale h hattında mat eder.', G('5r1k/6p1/8/8/2B5/8/8/3Q2K1 w - - 0 1', 'mate', 1, 'Greco matını bul.')],
  ['Apolet matı', 'Şahın iki yanındaki kendi kaleleri apolet gibi kaçışı kapatır.', G('3rkr2/8/8/8/8/8/Q7/6K1 w - - 0 1', 'mate', 1, 'Apolet matını uygula.')],
  ['Kuyruk matı', 'Vezir, piyon korumasıyla şahın önünde mat eder; şahın arka çaprazları kendi taşlarıyla kapalıdır.', G('3rkr2/8/3P4/8/7Q/8/8/6K1 w - - 0 1', 'mate', 1, 'Piyon korumalı vezirle mat et.')],
  ['Opera matı', 'Morphy\'nin ünlü Opera oyunundaki gibi: kale arka yatayda, fil koruyarak mat eder.', G('4kb1r/p2n1ppp/8/6B1/8/1Q6/PPP5/2KR4 w k - 0 1', 'mate', 2, 'Morphy gibi oyna: 2 hamlede mat!')],
  ['Morphy matı', 'Fil uzun çaprazdan şah çeker, kale g hattını keser.', G('7k/7p/8/8/7B/8/8/6RK w - - 0 1', 'mate', 1, 'Morphy matını bul.')],
  ['Pillsbury matı', 'Kale g hattından şah çeker, uzun çapraz fil h8 ve g7\'yi kontrol eder.', G('5rk1/5p1p/8/8/8/8/1B5K/R7 w - - 0 1', 'mate', 1, 'Pillsbury matını uygula.')],
  ['Lolli matı', 'f6 piyonu g7 karesini korur, vezir orada mat eder.', G('6k1/5p1p/5PpQ/8/8/8/8/6K1 w - - 0 1', 'mate', 1, 'Lolli matını bul.')],
  ['Köşe matı', 'Kale g hattını keser, at köşedeki şaha mat verir.', G('7k/7p/8/4N3/8/8/8/6RK w - - 0 1', 'mate', 1, 'Köşe matı yap.')],
  ['Blackburne matı', 'İki fil ve at birlikte rok yapmış şahı mat eder.', G('5rk1/5p2/8/6N1/8/3B4/1B6/6K1 w - - 0 1', 'mate', 1, 'Blackburne matını bul.')],
  ['Réti matı', 'Réti - Tartakower (1910): vezir fedası ve fillerle çarpıcı bir mat.', F(mv('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4'), ['d3d8', 'e8d8', 'd2g5', 'd8c7', 'g5d8'], 'Réti\'nin bulduğu kombinasyonu bul: önce vezir fedası!')],
  ['Merdiven matı', 'İki ağır taş sırayla yatayları keser: biri keser, diğeri şah çeker.', G('7k/R7/8/8/8/8/8/1R4K1 w - - 0 1', 'mate', 1, 'Merdiven matını tamamla.')],
  ['Vezirle kenar matı', 'Vezir arka yatayda mat eder; kale yan hattı keser.', G('7k/7p/8/8/8/8/Q7/6RK w - - 0 1', 'mate', 1, 'Vezir ve kale ile mat et.')],
  ['Çifte şah matı', 'İki taş aynı anda şah çeker. Şah sadece kaçabilir; kaçacak yer yoksa mattır.', G('rnbqkb1r/pppp1ppp/5n2/8/4N3/8/PPPP1PPP/R1BQR1K1 w kq - 0 1', 'mate', 1, 'Atı oynatarak çifte şahla mat et.')],
  ['Piyon matı', 'Küçük piyon da mat edebilir! Diğer taşlar kaçış karelerini kontrol eder.', G('8/8/7p/5K1k/7p/6P1/8/8 w - - 0 1', 'mate', 1, 'Piyonla mat et.')],
  ['Mat 1 alıştırmaları', 'Gerçek oyunlardan çıkan tek hamlelik matlar.', P(['mateIn1'], [0, 3000], 5, 'Her pozisyonda tek hamlede mat et.')],
  ['Mat 2 alıştırmaları', 'İki hamlelik mat kombinasyonları.', P(['mateIn2'], [0, 3000], 5, 'İki hamlede mat et.')],
  ['Mat 3+ alıştırmaları', 'Uzun mat kombinasyonları: sabırla hesapla.', P(['mateIn3', 'mateIn4', 'mateIn5'], [0, 3000], 4, 'Zorlayıcı hamlelerle matı bul.')],
  ['Arka yatay alıştırmaları', 'Gerçek oyunlardan arka yatay matları ve tehditleri.', P(['backRankMate'], [0, 3000], 4, 'Arka yataydaki zayıflığı kullan.')],
  ['Çoban matına karşı savunma', 'Erken vezir saldırısına karşı doğru savunma.', B(mv('e4 e5 Qh5 Nc6 Bc4'), 'Siyahsın. f7\'yi savun ve mattan kurtul (g6, Qe7 veya Qf6 gibi).', 80)],
].map(([title, text, step]) => ({ title, desc: text.split('.')[0], steps: [T(text), step] }));

// ---------------------------------------------------------------- OYUN SONLARI
const endgames = [
  ['Vezirle mat (K+V v K)', 'Vezir şahı kutuya hapseder, kutu her hamlede küçülür. Kendi şahını yardıma getir. Pat yapmamaya dikkat!', G('8/8/8/4k3/8/8/8/3QK3 w - - 0 1', 'mate', 25, 'Vezir ve şahla mat et.')],
  ['Kaleyle mat (K+K v K)', 'Kale bir hattı keser, şahlar karşı karşıya gelince kale şah çeker. "Kutu yöntemi" ile şahı kenara it.', G('8/8/8/4k3/8/8/8/R3K3 w - - 0 1', 'mate', 40, 'Kale ve şahla mat et.')],
  ['İki kale ile merdiven', 'İki kale sırayla yatay keserek şahı kenara iter.', G('8/8/3k4/8/8/8/8/R3K2R w - - 0 1', 'mate', 15, 'İki kale ile mat et.')],
  ['İki fil ile mat', 'İki fil yan yana çalışarak şahı köşeye sürer. Şahın da yardım etmeli. Zor ama öğretici!', G('8/8/8/4k3/8/8/8/2B1KB2 w - - 0 1', 'mate', 50, 'İki fille mat et (ileri seviye).')],
  ['Fil ve at ile mat', 'En zor temel mat: şah filin rengindeki köşeye sürülmelidir. W manevrasını öğren!', G('8/8/8/4k3/8/8/8/1N2KB2 w - - 0 1', 'mate', 60, 'Fil ve atla mat et (usta seviyesi).')],
  ['6. yataydaki şah', 'Şahın piyonun önünde 6. yatayda ise, sıra kimde olursa olsun kazanırsın (kale piyonu hariç).', G('4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', 'promote', 15, 'Piyonu vezire çıkar.')],
  ['Karşı karşıya duruş ve yedek tempo', 'Şahlar arasında bir kare varken hamle sırası kendisinde olmayan taraf karşı duruşu kazanır. Piyonla bir tempo harcayarak sırayı rakibe verebilirsin.', G('8/4k3/8/4K3/8/8/4P3/8 w - - 0 1', 'promote', 20, 'Karşı duruşu kazan ve piyonu terfi ettir.')],
  ['Anahtar kareler', 'Piyonun iki önündeki üç kareye (anahtar kareler) şahını sokarsan piyon kendiliğinden vezir olur.', G('4k3/8/8/4K3/4P3/8/8/8 w - - 0 1', 'promote', 15, 'Anahtar kareye gir ve terfi ettir.')],
  ['Şah önde, piyon arkada', 'Piyonu hemen sürme! Önce şahını piyonun önüne getir.', G('4k3/8/8/8/8/4K3/4P3/8 w - - 0 1', 'promote', 25, 'Şahı öne çıkararak piyonu terfi ettir.')],
  ['Kare kuralı', 'Piyondan son yataya kadar bir kare çiz. Şahın bu kareye girebiliyorsa piyonu yakalarsın.', G('7k/8/8/8/p7/4K3/8/8 w - - 0 1', 'draw', 15, 'Siyah piyonu yakala (beraberliği sağla).')],
  ['Kale piyonu beraberliği', 'Savunan şah köşeye ulaşırsa kale piyonu ile kazanmak çoğu zaman imkânsızdır.', G('7k/8/6K1/7P/8/8/8/8 b - - 0 1', 'draw', 25, 'Siyahsın: köşede kal ve beraberliği tut.')],
  ['Uzak geçer piyon', 'Uzaktaki geçer piyon rakip şahı bir kanada çeker; sen diğer kanatta piyonları toplarsın.', G('8/5pk1/6p1/7p/P7/6P1/5PKP/8 w - - 0 1', 'win', 50, 'Uzak geçer piyonu kullanarak kazan.')],
  ['Piyon atılımı', 'Üç piyon üç piyona karşı: doğru fedalarla bir piyon geçer!', G('7k/ppp5/8/PPP5/8/8/8/7K w - - 0 1', 'promote', 10, 'Atılımı bul (ipucu: ortadaki piyon).')],
  ['Lucena pozisyonu', 'Kale oyun sonlarının en önemli kazanç tekniği: "köprü kurma". Kaleyle şahına siper ol.', G('1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', 'promote', 25, 'Köprü kurarak piyonu terfi ettir.')],
  ['Philidor savunması', 'Savunan kale 6. yatayda bekler; piyon ilerleyince arkadan şah çeker.', G('3k4/R7/7r/3PK3/8/8/8/8 b - - 0 1', 'draw', 25, 'Siyahsın: Philidor yöntemiyle berabere kal.')],
  ['Vezir piyona karşı', 'Merkez piyonuna karşı vezir şah çekip piyonun önüne geçer, şahını yaklaştırır.', G('8/8/8/8/8/2Q5/3pk3/7K w - - 0 1', 'win', 40, 'Piyonu durdur ve kazan.')],
  ['Yanlış renkli fil', 'Kale piyonu ve terfi karesini kontrol edemeyen fil: savunan şah köşeye girerse beraberlik.', G('8/6k1/8/6KP/8/8/4B3/8 b - - 0 1', 'draw', 25, 'Siyahsın: köşeye koş ve berabere kal.')],
  ['Korunan geçer piyon', 'Bir piyonla korunan geçer piyon rakip şahı bağlar; şahın serbestçe hareket eder.', G('8/8/2k5/1pP5/1P6/1K6/8/8 w - - 0 1', 'win', 40, 'Korunan geçer piyonu kullanarak kazan.')],
  ['Şahı kesme tekniği', 'Kale rakip şahı bir hatta keserek piyondan uzak tutar.', G('8/8/8/3k4/8/8/3PK3/7R w - - 0 1', 'win', 40, 'Şahı kes ve piyonu terfi ettir.')],
  ['Kale piyona karşı', 'Kale geçer piyonu arkadan durdurur; şahın uzaksa beraberlik bile iyi sonuçtur.', G('8/8/8/8/8/1k6/p7/R3K3 w - - 0 1', 'draw', 20, 'Piyonun terfisini engelle.')],
  ['Bağlı geçer piyonlar', 'Yan yana iki geçer piyon birbirini korur ve şah tek başına durduramaz.', G('8/8/8/4k3/8/8/1PP5/1K6 w - - 0 1', 'promote', 30, 'Piyonları birlikte ilerlet ve terfi ettir.')],
  ['İki merkez piyonu', 'İki merkez piyonu şah desteğiyle kolayca kazanır.', G('8/8/8/4k3/8/8/3PP3/4K3 w - - 0 1', 'promote', 30, 'İki piyonla kazan.')],
  ['Pat tuzağına dikkat', 'Kazanırken rakip şahın hiç hamlesi kalmamasına dikkat et: pat beraberliktir!', G('7k/8/6Q1/8/8/8/8/6K1 w - - 0 1', 'mate', 10, 'Pat yapmadan mat et.')],
  ['Piyon çoğunluğu', 'Vezir kanadındaki piyon çoğunluğu geçer piyon üretir.', G('8/5pk1/6p1/8/PPP5/6P1/5PK1/8 w - - 0 1', 'win', 50, 'Piyon çoğunluğundan geçer piyon yarat.')],
  ['Kısa kenar savunması', 'Kale oyun sonunda kaleni uzun kenara koy ki yandan şah çekebilesin.', G('3R4/8/8/4kP2/8/8/r7/5K2 b - - 0 1', 'draw', 25, 'Siyahsın: berabere kal.')],
  ['Vancura savunması', 'a piyonuna karşı kale yandan piyona saldırır ve rakip kaleyi pasif tutar.', G('8/8/R7/P5k1/8/8/6K1/r7 b - - 0 1', 'draw', 25, 'Siyahsın: Vancura fikriyle berabere kal.')],
  ['Aktif şah', 'Oyun sonunda şah bir saldırı taşıdır. Merkeze getir!', B(fen('8/p4pk1/1p4p1/8/8/1P4P1/P4PK1/8 w - - 0 1'), 'Şahını aktifleştiren en iyi hamleyi bul.', 40)],
  ['İyi fil, kötü at', 'Açık pozisyonlarda fil attan güçlüdür; rakip piyonları fili rengindeyse hedef olurlar.', B(fen('8/5k2/4p3/3pP3/3P4/4BK2/8/5n2 w - - 0 1'), 'Atı tuzağa düşüren veya zayıflıkları hedefleyen hamleyi bul.', 60)],
  ['Kale 7. yatayda', 'Yedinci yataydaki kale piyonlara saldırır ve şahı arka yatayda hapseder.', B(fen('3r2k1/5ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1'), 'Kaleni en etkili yere getir.', 50)],
  ['Kale geçer piyonun arkasında', 'Tarrasch kuralı: kaleler geçer piyonların arkasına aittir, ister kendi ister rakibin olsun.', B(fen('r7/6k1/8/P7/8/6P1/5PK1/7R w - - 0 1'), 'Kaleni doğru yere koy.', 60)],
  ['Uzak opozisyon', 'Şahlar arasında tek sayıda kare varken hamle sırası rakipteyse uzak opozisyon sendedir.', B(fen('8/8/8/4k3/8/8/4P3/4K3 w - - 0 1'), 'Şahını doğru kareye götür.', 60)],
  ['Piyonu doğru sürmek', 'Geçer piyon ne kadar ileride olursa o kadar tehlikelidir; ama şah desteğini unutma.', B(fen('8/8/5k2/8/3P4/3K4/8/8 w - - 0 1'), 'Piyonu kazandıracak en iyi hamle.', 50)],
  ['Kale oyun sonunda aktiflik', 'Pasif kale kaybettirir. Kaleni rakip piyonlara saldıracak şekilde aktif tut.', B(fen('8/5pk1/6p1/7p/8/6P1/r4PKP/2R5 w - - 0 1'), 'Kaleni aktifleştir.', 50)],
  ['Zugzwang', 'Zugzwang: hamle yapmak zorunda olmak dezavantajdır. Rakibi kötü bir hamleye zorla.', B(fen('8/8/8/8/1p6/1Pk5/8/2K5 w - - 0 1'), 'Rakibi zugzwanga sok veya en iyi hamleyi bul.', 60)],
  ['Fil oyun sonu: piyonları doğru renge koy', 'Filin varsa piyonlarını filinin rengindeki karelere değil, zıt renge koy.', B(fen('8/4k3/3p4/2pP4/2P5/4K3/3B4/8 w - - 0 1'), 'En iyi planı başlatan hamleyi bul.', 60)],
  ['At oyun sonu', 'At oyun sonları piyon oyun sonlarına benzer: şah aktivitesi ve geçer piyon belirleyicidir.', B(fen('8/5k2/5p2/3n4/3P4/4K3/5N2/8 w - - 0 1'), 'Atını ve şahını en iyi şekilde kullan.', 60)],
  ['Vezir oyun sonu: merkezileşme', 'Vezir oyun sonlarında vezirini merkeze koy ve rakip şahı sürekli tehdit et.', B(fen('6k1/5pp1/7p/8/3q4/8/5PPP/3Q2K1 w - - 0 1'), 'Vezirini en iyi yere koy.', 60)],
  ['Kale ve fil vs kale', 'Bu oyun sonunda savunan taraf dikkatli olmalı; saldıran taraf şahı kenara sıkıştırır.', B(fen('4k3/8/4K3/4B3/8/8/r7/7R w - - 0 1'), 'En güçlü hamleyi bul.', 80)],
  ['Değişerek kazan', 'Önde olduğunda taşları değiş ve kazanılmış piyon oyun sonuna geç.', B(fen('6k1/5ppp/8/8/8/1r6/1R3PPP/6K1 w - - 0 1'), 'Doğru değişim kararı ver.', 60)],
  ['Şah piyon oyun sonu: hesap', 'Piyon oyun sonlarında her tempo önemlidir. Saymayı öğren!', B(fen('8/1p4k1/8/P7/8/8/6K1/8 w - - 0 1'), 'Doğru planı bul.', 40)],
].map(([title, text, step]) => ({ title, desc: text.split('.')[0], steps: [T(text), step] }));

// ---------------------------------------------------------------- STRATEJİ
export const strategy = [
  { title: 'Gelişim avantajını kullan', desc: 'Önde olduğunda merkezi aç', steps: [
    T('Gelişimde öndeysen merkezi açarak taşlarının gücünü kullan. Rakip gelişmeden önce saldır; zaman geçtikçe avantaj kaybolur.'),
    B(mv('e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 c3 Nf6'), 'Beyazsın: gelişim avantajını kullanan hamleyi bul.', 60),
  ] },
  { title: 'Açık şahı cezalandır', desc: 'Rok yapmamış şaha saldırı', steps: [
    T('Rakip şahı merkezde kaldıysa hatları aç ve saldır. Açık e ve d hatları kalelerin için otoyoldur.'),
    B(mv('e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3'), 'Siyahsın: şahını kurtaracak en iyi savunmayı bul.', 80),
  ] },
  { title: 'Piyon fırtınası', desc: 'Zıt roklarda piyonlarla saldırı', steps: [
    T('Zıt yönlere rok atılmışsa, rakip şahın önündeki piyonlarını ileri sürerek hat açmak güçlü bir plandır. Hız her şeydir!'),
    B(mv('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6 Bc4 Bd7 O-O-O'), 'Siyahsın: karşı saldırıyı başlatan hamleyi bul.', 70),
  ] },  { title: 'Merkez kontrolü', desc: 'Merkez kareler neden önemli?', steps: [
    T('e4, d4, e5, d5 tahtanın kalbidir. Merkezdeki taşlar daha çok kareye etki eder ve iki kanada da hızla geçebilir.'),
    Q('Merkezdeki bir at kaç kareye kadar saldırabilir?', ['2', '4', '8'], 2, 'Merkezdeki at 8 kareyi kontrol eder, köşedeki sadece 2.'),
    B(mv('e4 e5 Nf3 Nc6'), 'Merkezi destekleyen veya gelişen iyi bir hamle yap.', 50),
  ] },
  { title: 'Hızlı gelişim', desc: 'Taşları oyuna sok', steps: [
    T('Her taş oyuna girmeden saldırı yapma. Atlar ve filler ilk 10 hamlede gelişmeli, sonra rok ve kaleler.'),
    Q('Hangisi gelişim hamlesidir?', ['h4', 'Nf3', 'Ra3'], 1, 'At f3\'e gelişir, merkezi kontrol eder ve rok yolunu açar.'),
    B(mv('d4 d5 c4 e6 Nc3'), 'Siyahsın. Gelişim hamlesi yap.', 50),
  ] },
  { title: 'Şah güvenliği', desc: 'Rok ve piyon siperi', steps: [
    T('Merkez açılmadan önce rok at. Rok sonrası şahın önündeki piyonları (f, g, h) gereksiz yere oynatma; siperi zayıflatır.'),
    Q('Rok yaptıktan sonra g piyonunu ileri sürmek genelde...', ['Şahı zayıflatır', 'Şahı güçlendirir', 'Etkisizdir'], 0, 'Piyon siperi zayıflar, çaprazlar açılır.'),
    B(mv('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7'), 'Şah güvenliğini sağlayan en iyi hamleyi bul.', 50),
  ] },
  { title: 'İzole vezir piyonu', desc: 'Güç mü zayıflık mı?', steps: [
    T('İzole vezir piyonu (yanında dost piyon olmayan d piyonu) taşlara aktiflik verir ama oyun sonunda zayıftır. Önündeki kare (d4/d5) rakip için mükemmel bir ileri karakoldur.', mv('d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O')),
    Q('İzole piyona karşı oynayan taraf hangi kareyi hedeflemeli?', ['Piyonun önündeki kare (abluka)', 'Kendi şah kanadı', 'Köşeler'], 0, 'Piyonun önüne bir taş (ideal olarak at) yerleştirmek onu ablukaya alır.'),
    B(mv('d4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6 g3 Nf6 Bg2 Be7 O-O O-O'), 'Beyaz olarak izole piyona baskı kuracak hamleyi bul.', 50),
  ] },
  { title: 'Çift piyon', desc: 'Aynı hattaki iki piyon', steps: [
    T('Aynı hatta iki piyon birbirini koruyamaz ve genelde zayıftır. Ama karşılığında açık hat veya fil çifti verebilir.', mv('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6')),
    Q('İspanyol Değişim varyantında siyahın c6 çift piyonları karşılığında siyah ne kazanır?', ['Fil çifti', 'Bir piyon', 'Rok hakkı'], 0, 'Siyah fil çiftini alır ve açık d hattını kullanır.'),
  ] },
  { title: 'Geri kalmış piyon', desc: 'Komşuları ilerlemiş piyon', steps: [
    T('Geri kalmış piyon komşu piyonlar tarafından korunamaz ve önündeki kare rakip taşlar için mükemmel bir yerdir.', mv('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3')),
    Q('Najdorf\'taki ...e5 sonrası siyahın d6 piyonu için ne söylenebilir?', ['Geri kalmış ama dinamik', 'Geçer piyon', 'İzole piyon'], 0, 'd6 geri kalmıştır ve d5 karesi beyazın hedefidir, ancak siyahın aktif oyunu bunu dengeler.'),
    B(mv('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O'), 'Siyahsın: aktif karşı oyun hamlesi bul.', 70),
  ] },
  { title: 'Geçer piyon', desc: 'Önünde rakip piyon yok', steps: [
    T('Önünde ve yan hatlarında rakip piyon olmayan piyona geçer piyon denir. "Geçer piyonlar ilerlemelidir" (Nimzowitsch).'),
    Q('Geçer piyonu durdurmanın en iyi yolu nedir?', ['Önüne bir taş koymak (abluka)', 'Görmezden gelmek', 'Yanına piyon sürmek'], 0, 'Abluka: piyonun önündeki kareye bir taş, ideal olarak at koymak.'),
    B(fen('6k1/5ppp/8/3P4/8/8/5PPP/6K1 w - - 0 1'), 'Geçer piyonu doğru şekilde kullan.', 50),
  ] },
  { title: 'İleri karakol', desc: 'Piyonla korunan, piyonla kovulamayan kare', steps: [
    T('Rakip piyonların saldıramayacağı ve senin piyonunun koruduğu kareye ileri karakol denir. Atlar için mükemmeldir.', mv('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3')),
    Q('İleri karakola en çok hangi taş yakışır?', ['At', 'Şah', 'Kale'], 0, 'Merkezdeki korunan bir at rakip pozisyonu felç eder.'),
  ] },
  { title: 'Açık hat ve kaleler', desc: 'Kaleler açık hatları sever', steps: [
    T('Piyonsuz hatta açık hat denir. Kalelerini açık hatlara koy; ileride 7. yataya sızabilirler. İki kaleyi aynı hatta dizmek gücü katlar.'),
    B(fen('r4rk1/pp3ppp/2n1b3/8/8/2N1B3/PP3PPP/R4RK1 w - - 0 1'), 'Açık hattı ele geçir.', 50),
  ] },
  { title: 'Fil çifti', desc: 'İki fil birlikte güçlü', steps: [
    T('İki fil birlikte tüm kareleri kontrol eder ve açık pozisyonlarda büyük avantajdır. Rakibin fil çifti varsa pozisyonu kapalı tutmaya çalış.'),
    Q('Fil çifti hangi pozisyonlarda daha güçlüdür?', ['Açık pozisyonlarda', 'Kapalı pozisyonlarda', 'Fark etmez'], 0, 'Açık çaprazlar fillerin gücünü artırır.'),
  ] },
  { title: 'İyi fil, kötü fil', desc: 'Piyonların rengine göre', steps: [
    T('Kendi piyonları filinin rengindeki karelerdeyse o fil "kötü fil"dir: piyonlar filin önünü keser. Fransız Savunmasında siyahın c8 fili klasik örnektir.', mv('e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3')),
    Q('Fransız İlerleme varyantında siyahın hangi fili kötü fil sayılır?', ['c8 fili (açık kareli)', 'f8 fili (koyu kareli)', 'İkisi de iyi'], 0, 'e6-d5 piyonları açık karelerde, c8 filinin önünü kapatır.'),
  ] },
  { title: 'At mı fil mi?', desc: 'Pozisyona göre değer', steps: [
    T('Kapalı ve piyonların kilitli olduğu pozisyonlarda at, açık pozisyonlarda fil daha iyidir. At ileri karakolda filden güçlü olabilir.'),
    Q('Kilitli piyon zincirleri olan bir pozisyonda genelde hangisi daha iyidir?', ['At', 'Fil'], 0, 'At engellerin üzerinden atlar.'),
  ] },
  { title: 'Profilaksi', desc: 'Rakibin planını önle', steps: [
    T('Profilaksi: kendi planından önce rakibin ne yapmak istediğini sor ve onu engelle. Petrosian ve Karpov bu sanatın ustalarıdır.'),
    B(mv('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O'), 'Rakibin Bg4 fikrini önleyen profilaktik hamleyi bul (veya en iyi hamleyi).', 40),
  ] },
  { title: 'Ne zaman değişmeli?', desc: 'Değişim kararları', steps: [
    T('İyi taşını rakibin kötü taşıyla değişme. Savunan taraf taş değiştirerek baskıyı azaltır; saldıran taraf taşlarını tutar.'),
    Q('Rakibin kötü filiyle senin iyi atın değişebilir. Ne yaparsın?', ['Değişmem, kötü fil kendi başına sorun', 'Hemen değişirim'], 0, 'Rakibin kötü taşını tahtada bırak.'),
  ] },
  { title: 'Zayıf kareler', desc: 'Piyonların koruyamadığı kareler', steps: [
    T('Bir kare artık hiçbir piyon tarafından korunamıyorsa kalıcı olarak zayıftır. Özellikle şahın etrafındaki zayıf kareler saldırı için davetiyedir.'),
    B(mv('e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5'), 'd5 karesini hedefleyen hamleyi bul.', 60),
  ] },
  { title: 'Piyon zincirine saldırı', desc: 'Zincirin tabanına vur', steps: [
    T('Bir piyon zincirine saldırırken tabanı hedefle. Fransız İlerleme\'de siyah c5 ile d4\'e saldırır.', mv('e4 e6 d4 d5 e5')),
    B(mv('e4 e6 d4 d5 e5'), 'Siyahsın: piyon zincirinin tabanına saldır.', 40),
  ] },
  { title: 'Alan avantajı', desc: 'Daha çok kare kontrolü', steps: [
    T('Daha çok alanı olan taraf taşlarını rahat manevra ettirir. Alanı az olan taraf taş değiştirerek rahatlamalı.'),
    Q('Alanı az olan taraf ne yapmalı?', ['Taş değiştirerek rahatlamalı', 'Tüm taşlarını geri çekmeli', 'Şahını merkeze getirmeli'], 0, 'Az alanda çok taş sıkışır; değişim rahatlatır.'),
  ] },
  { title: 'Plan yapmak', desc: 'Zayıflığı bul, hedefle', steps: [
    T('Plan yapmak için: 1) Pozisyonun zayıflıklarını bul. 2) Taşlarını o zayıflığa yönelt. 3) Rakibin karşı oyununu önle. 4) Doğru anda kır.'),
    B(mv('d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 Rc1 c6'), 'Beyaz olarak mantıklı bir plan hamlesi yap.', 50),
  ] },
  { title: 'Kanat saldırısı ve merkez', desc: 'Kanatta saldırıya merkezden cevap', steps: [
    T('Kanatta yapılan saldırıya en iyi cevap merkezde karşı saldırıdır. Merkez kapalıysa kanat saldırısı daha güçlüdür.'),
    Q('Rakip şah kanadında piyon fırtınası başlattı, merkez açık. En iyi cevap genelde nedir?', ['Merkezde kırılma', 'Pasif savunma', 'Şahı merkeze getirmek'], 0, 'Merkez açılınca kanat saldırısı zayıflar.'),
  ] },
  { title: 'Taş koordinasyonu', desc: 'Taşlar birlikte çalışmalı', steps: [
    T('Tek tek iyi taşlar değil, birlikte çalışan taşlar kazanır. Taşlarını birbirini destekleyecek ve aynı hedefe bakacak şekilde konumla.'),
    B(fen('r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 1'), 'Taşlarını koordine eden iyi bir hamle yap.', 50),
  ] },
];

// ---------------------------------------------------------------- ÜNLÜ OYUNLAR / TUZAKLAR
export const famous = [
  { title: 'Opera Oyunu (Morphy, 1858)', desc: 'Paris operasında oynanan şaheser', side: 'w', moves: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
    text: 'Paul Morphy, bir opera gösterisi sırasında Brunswick Dükü ve Kont Isouard\'a karşı oynadı. Hızlı gelişim, açık hatlar ve fedakârlıkların ders kitabı.' },
  { title: 'Ölümsüz Oyun (Anderssen, 1851)', desc: 'İki kale, fil ve vezir feda!', side: 'w', moves: 'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
    text: 'Adolf Anderssen, Lionel Kieseritzky\'ye karşı Londra\'da oynadı. Neredeyse tüm ağır taşlarını feda edip küçük taşlarla mat etti.' },
  { title: 'Daima Yeşil Oyun (Anderssen, 1852)', desc: 'Evans Gambiti\'nde muhteşem kombinasyon', side: 'w', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+ Kxd7 Bf5+ Ke8 Bd7+ Kf8 Bxe7#',
    text: 'Anderssen, Jean Dufresne\'ye karşı. Steinitz bu oyuna "Anderssen\'in tacındaki daima yeşil yaprak" dedi.' },
  { title: 'Réti - Tartakower (1910)', desc: 'Vezir fedası ve fil çifti', side: 'w', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+ Kxd8 Bg5+ Kc7 Bd8#',
    text: 'Richard Réti, Viyana\'da Savielly Tartakower\'ı sadece 11 hamlede yendi.' },
  { title: 'Şah Avı (Ed. Lasker - Thomas, 1912)', desc: 'Şah h7\'den g1\'e sürüklendi', side: 'w', moves: 'd4 e6 Nf3 f5 Nc3 Nf6 Bg5 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+ Kxh7 Nxf6+ Kh6 Neg4+ Kg5 h4+ Kf4 g3+ Kf3 Be2+ Kg2 Rh2+ Kg1 Kd2#',
    text: 'Edward Lasker veziri feda edip siyah şahı tahtanın bir ucundan diğerine sürükledi ve şahıyla mat etti!' },
  { title: 'Légal Matı (Légal - Saint Brie, 1750)', desc: 'Vezir feda, üç küçük taşla mat', side: 'w', moves: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#',
    text: 'Kermur de Légal\'in ünlü tuzağı: vezir feda edilir, siyah açgözlülük ederse üç küçük taş mat eder.' },
  { title: 'Blackburne Şilin Tuzağı', desc: 'Siyahın şeytani tuzağı', side: 'b', moves: 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxe5 Qg5 Nxf7 Qxg2 Rf1 Qxe4+ Be2 Nf3#',
    text: 'Siyah e5 piyonunu bilerek bırakır. Beyaz açgözlü davranırsa g2 ve e4 çöker, at f3\'te mat eder.' },
  { title: 'Englund Gambiti Tuzağı', desc: 'Siyahın vezir hamlesiyle mat', side: 'b', moves: 'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#',
    text: 'Englund Gambiti\'nde beyaz doğal görünen hamleler yaparsa c1 karesinde mat olur.' },
  { title: 'Lasker Tuzağı (Albin)', desc: 'Alt terfi ile at almak!', side: 'b', moves: 'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+',
    text: 'Albin Karşı Gambiti\'nin ünlü tuzağı: piyon g1\'de vezir değil AT olur ve şah çeker!' },
  { title: 'Fil Tuzağı (Elephant Trap)', desc: 'Vezir Gambiti Reddi\'nde klasik tuzak', side: 'b', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4+ Qd2 Bxd2+ Kxd2 Kxd8',
    text: 'Beyaz d5 piyonunu kazandığını sanır ama siyah Bb4+ ara hamlesiyle bir taş kazanır.' },
  { title: 'Nuh\'un Gemisi Tuzağı', desc: 'İspanyol\'da fil hapsi', side: 'b', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4',
    text: 'Siyah piyonlarıyla beyazın b3 filini hapseder. Adını gemiye benzeyen piyon zincirinden alır.' },
].map((g) => ({ title: g.title, desc: g.desc, steps: [T(g.text), L(g.moves, g.side, `${g.side === 'w' ? 'Beyaz' : 'Siyah'} hamlelerini tahmin et. Yanılırsan doğru hamle gösterilir.`, { guess: true })] }));

// ---------------------------------------------------------------- TAKTİKLER (bulmaca havuzundan)
const tri = (tr, en, ru) => ({ tr, en, ru });
export const TACTIC_THEMES = [
  { id: 'fork', name: tri('Çatal', 'Fork', 'Вилка'), text: tri('Bir taş aynı anda iki veya daha fazla rakip taşa saldırır. Atlar çatal ustasıdır ama her taş çatal yapabilir.', 'One piece attacks two or more enemy pieces at once. Knights are fork masters, but any piece can fork.', 'Одна фигура нападает сразу на две или больше фигур соперника. Кони — мастера вилок, но вилку может сделать любая фигура.'), themes: ['fork'] },
  { id: 'hanging', name: tri('Asılı taşlar', 'Hanging pieces', 'Висящие фигуры'), text: tri('Korumasız taşları fark et ve al. Her hamlede "rakip bir şey bıraktı mı?" diye sor.', 'Spot undefended pieces and take them. After every move ask: "did my opponent leave something hanging?"', 'Замечай незащищённые фигуры и забирай их. После каждого хода спрашивай: «не оставил ли соперник что-то без защиты?»'), themes: ['hangingPiece'] },
  { id: 'onemove', name: tri('Tek hamlelik taktikler', 'One-move tactics', 'Тактика в один ход'), text: tri('Tek bir doğru hamleyle malzeme kazanılan pozisyonlar. Tüm şahları, almaları ve tehditleri tara.', 'Positions where a single correct move wins material. Scan all checks, captures and threats.', 'Позиции, где один верный ход выигрывает материал. Проверь все шахи, взятия и угрозы.'), themes: ['oneMove'] },
  { id: 'short', name: tri('İki hamlelik kombinasyonlar', 'Two-move combinations', 'Комбинации в два хода'), text: tri('Önce zorlayıcı bir hamle, sonra kazanç. Kısa ama keskin hesap.', 'First a forcing move, then the win. Short but sharp calculation.', 'Сначала форсированный ход, затем выигрыш. Коротко, но остро.'), themes: ['short', 'long', 'veryLong'] },
  { id: 'sacrifice', name: tri('Fedakârlık', 'Sacrifice', 'Жертва'), text: tri('Malzeme vererek daha büyük bir kazanç (mat, daha çok malzeme, inisiyatif) elde et.', 'Give up material to gain something bigger: mate, more material or the initiative.', 'Отдай материал, чтобы получить больше: мат, больше материала или инициативу.'), themes: ['sacrifice', 'quietMove', 'long'] },
  { id: 'crushing', name: tri('Büyük malzeme kazancı', 'Winning big material', 'Крупный выигрыш материала'), text: tri('Rakibin en değerli taşlarını kazanmanın yollarını ara.', 'Look for ways to win your opponent\'s most valuable pieces.', 'Ищи способы выиграть самые ценные фигуры соперника.'), themes: ['crushing'] },
  { id: 'endgame', name: tri('Oyun sonu taktikleri', 'Endgame tactics', 'Тактика в эндшпиле'), text: tri('Az taşla bile taktikler belirleyicidir: geçer piyonlar, şah aktivitesi, saptırma.', 'Even with few pieces tactics decide: passed pawns, king activity, deflection.', 'Даже при малом материале решает тактика: проходные пешки, активность короля, отвлечение.'), themes: ['endgame'] },
  { id: 'opening', name: tri('Açılış tuzakları', 'Opening traps', 'Дебютные ловушки'), text: tri('Açılışta yapılan hatalar hızla cezalandırılır. Gelişmemiş taşlar ve açık şahlar hedeftir.', 'Opening mistakes are punished fast. Undeveloped pieces and open kings are targets.', 'Дебютные ошибки наказываются быстро. Неразвитые фигуры и открытые короли — мишени.'), themes: ['opening'] },
  { id: 'middlegame', name: tri('Oyun ortası kombinasyonları', 'Middlegame combinations', 'Комбинации миттельшпиля'), text: tri('Taşlar gelişmiş, şahlar rok yapmış: taktik fırsatlar her yerde.', 'Pieces developed, kings castled: tactical chances are everywhere.', 'Фигуры развиты, короли рокированы: тактические возможности повсюду.'), themes: ['middlegame'] },
  { id: 'mate', name: tri('Mat saldırıları', 'Mating attacks', 'Матовые атаки'), text: tri('Şaha yönelik saldırılarda zorlayıcı hamleler: şah, alma, tehdit.', 'Forcing moves in attacks on the king: checks, captures, threats.', 'Форсированные ходы в атаке на короля: шахи, взятия, угрозы.'), themes: ['mate'] },
  { id: 'mixed', name: tri('Karışık taktik antrenmanı', 'Mixed tactics training', 'Смешанная тактика'), text: tri('Tema söylenmeden karışık pozisyonlar: gerçek oyundaki gibi taktiği kendin fark et.', 'Mixed positions without a theme hint: spot the tactic yourself, just like in a real game.', 'Смешанные позиции без подсказки темы: найди тактику сам, как в настоящей партии.'), themes: ['middlegame', 'opening', 'endgame'] },
];
export const TACTIC_LEVELS = [
  { name: tri('Başlangıç', 'Beginner', 'Начальный'), band: [0, 1100] },
  { name: tri('Orta', 'Intermediate', 'Средний'), band: [1100, 1600] },
  { name: tri('İleri', 'Advanced', 'Продвинутый'), band: [1600, 3000] },
];
const LEVEL_SENTENCE = tri('Bu derste {lv} seviyede gerçek oyunlardan pozisyonlar çözeceksin.', 'In this lesson you will solve {lv}-level positions from real games.', 'В этом уроке ты решишь позиции уровня «{lv}» из реальных партий.');
const FIND_BEST = tri('{name}: en iyi hamleyi bul.', '{name}: find the best move.', '{name}: найди лучший ход.');
// Elle hazırlanmış ve Stockfish ile doğrulanmış taktik kavram dersleri
const tacticConcepts = [
  ['Açmaz (pin)', 'Açmazda bir taş, arkasındaki daha değerli taşı (şahı) açığa çıkarmamak için hareket edemez. Şaha karşı açmazda taş hiç oynayamaz!', B(fen('4k3/6pp/8/4q3/8/3B4/5KPP/R7 w - - 0 1'), 'Siyah veziri şaha karşı açmaza al ve kazan.', 80)],
  ['Şiş (skewer)', 'Şiş, açmazın tersidir: önce değerli taşa (şaha) saldırırsın, o kaçınca arkasındaki taşı alırsın.', B(fen('r7/6pp/8/3k4/8/8/4BPPP/4K3 w - - 0 1'), 'Şahı ve arkasındaki kaleyi aynı çaprazda yakala.', 80)],
  ['At çatalı', 'At, en sinsi çatal taşıdır: şahla birlikte kaleye veya vezire aynı anda saldırabilir.', B(fen('r3k3/6pp/8/3N4/8/8/5PPP/4K3 w - - 0 1'), 'At ile şah ve kaleye aynı anda saldır.', 80)],
  ['Vezir çatalı', 'Vezir her yöne saldırabildiği için mükemmel çatal yapar. Korumasız taşlara ve şaha dikkat!', B(fen('4k3/6pp/8/8/1r6/8/6PP/3QK3 w - - 0 1'), 'Şah çekerken korumasız kaleye de saldır.', 80)],
  ['Açarak şah', 'Bir taşını oynattığında arkasındaki kale/fil/vezir şah çeker. Oynayan taş serbestçe başka bir şeye saldırabilir!', B(fen('4k3/pp3ppp/8/q3N3/8/8/3P1PPP/4R1K1 w - - 0 1'), 'Atı oynatarak açarak şah çek ve vezire saldır.', 80)],
  ['Terfi için saptırma', 'Piyonun önündeki engeli saptırarak terfiyi garantile. Arka yatay zayıflığı da eklenince çok güçlü!', B(fen('1r4k1/1P3ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1'), 'Kalenin koruduğu terfi karesini aç.', 80)],
  ['Hapsolmuş taş', 'Kaçacak karesi olmayan taş kolay av olur. Özellikle a2/h2 piyonunu alan filler tuzağa düşer.', B(fen('4k3/6pp/8/8/8/8/bPP3PP/2K5 w - - 0 1'), 'Fili hapset ve sonra yakala.', 80)],
];
const tactics = tacticConcepts.map(([title, text, step]) => ({ title, desc: text.split('.')[0], steps: [T(text), step] }));
const per = (fn) => ({ tr: fn('tr'), en: fn('en'), ru: fn('ru') });
for (const th of TACTIC_THEMES) {
  for (const lv of TACTIC_LEVELS) {
    tactics.push({
      title: per((l) => `${th.name[l]} · ${lv.name[l]}`),
      desc: per((l) => th.text[l].split('.')[0]),
      steps: [
        T(per((l) => `${th.text[l]} ${LEVEL_SENTENCE[l].replace('{lv}', l === 'tr' ? lv.name.tr.toLowerCase() : lv.name[l].toLowerCase())}`)),
        P(th.themes, lv.band, 4, per((l) => FIND_BEST[l].replace('{name}', th.name[l]))),
      ],
    });
  }
}

// ---------------------------------------------------------------- AÇILIŞLAR
const SIDE = { w: tri('Beyaz için', 'for White', 'за белых'), b: tri('Siyah için', 'for Black', 'за чёрных') };
const LINE_TEXT = {
  tr: (name, side) => `${name} hamlelerini ${side === 'w' ? 'beyaz' : 'siyah'} olarak oyna. Rakip hamleleri otomatik gelir.`,
  en: (name, side) => `Play the moves of the ${name} as ${side === 'w' ? 'White' : 'Black'}. Your opponent's replies come automatically.`,
  ru: (name, side) => `Сыграй ходы дебюта «${name}» за ${side === 'w' ? 'белых' : 'чёрных'}. Ответы соперника делаются автоматически.`,
};
export const openings = OPENINGS.map((o) => ({
  title: o.name,
  desc: per((l) => `${o.eco} · ${SIDE[o.side][l]}`),
  steps: [
    T(o.desc, { startMoves: o.moves, ideas: o.ideas }),
    L(o.moves, o.side, per((l) => LINE_TEXT[l](o.name[l], o.side))),
  ],
}));

export const CATEGORIES = [
  { id: 'basics', name: tri('Temeller', 'Basics', 'Основы'), icon: '♙', lessons: basics },
  { id: 'mates', name: tri('Mat Kalıpları', 'Checkmate Patterns', 'Матовые узоры'), icon: '♛', lessons: mates },
  { id: 'tactics', name: tri('Taktikler', 'Tactics', 'Тактика'), icon: '⚔️', lessons: tactics },
  { id: 'openings', name: tri('Açılışlar', 'Openings', 'Дебюты'), icon: '📖', lessons: openings },
  { id: 'endgames', name: tri('Oyun Sonları', 'Endgames', 'Эндшпиль'), icon: '♔', lessons: endgames },
  { id: 'strategy', name: tri('Strateji', 'Strategy', 'Стратегия'), icon: '🧭', lessons: strategy },
  { id: 'famous', name: tri('Ünlü Oyunlar ve Tuzaklar', 'Famous Games & Traps', 'Знаменитые партии и ловушки'), icon: '🏛️', lessons: famous },
];
