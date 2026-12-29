// 36 bot: farklı ülkeler, farklı güç ve oyun tarzları. İsimler İngilizce klavyeyle yazıldı.
// style: aggressive | positional | defensive | tactical | random | solid | endgame | gambit
// book: botun sevdiği açılışlar (SAN). Beyazken white, siyahken black satırlarından biri denenir.

export const STYLE_LABELS = {
  random: { tr: 'Rastgele', en: 'Random', ru: 'Случайный' },
  aggressive: { tr: 'Saldırgan', en: 'Aggressive', ru: 'Атакующий' },
  positional: { tr: 'Pozisyonel', en: 'Positional', ru: 'Позиционный' },
  defensive: { tr: 'Savunmacı', en: 'Defensive', ru: 'Оборонительный' },
  tactical: { tr: 'Taktikçi', en: 'Tactical', ru: 'Тактик' },
  solid: { tr: 'Sağlam', en: 'Solid', ru: 'Надёжный' },
  endgame: { tr: 'Oyun sonu ustası', en: 'Endgame expert', ru: 'Мастер эндшпиля' },
  gambit: { tr: 'Gambitçi', en: 'Gambiteer', ru: 'Гамбитист' },
};

export const BOTS = [
  { id: 'emre', name: 'Emre Kaya', country: 'tr', countryName: 'Türkiye', elo: 250, style: 'random', color: '#e35d5b',
    hello: 'Selam! Satranca yeni basladim, nazik ol :)', win: 'Oley, kazandim!', lose: 'Tebrikler, cok iyiydin!',
    bio: 'İstanbul\'da yaşayan 9 yaşında bir öğrenci. Taşların nasıl gittiğini yeni öğreniyor.',
    book: { white: ['e4 e5 Qh5'], black: ['e4 e5'] } },
  { id: 'sofia', name: 'Sofia Rossi', country: 'it', countryName: 'İtalya', elo: 400, style: 'aggressive', color: '#4caf50',
    hello: 'Ciao! Giochiamo una bella partita!', win: 'Evviva! Ho vinto!', lose: 'Complimenti, sei bravo!',
    bio: 'Floransalı bir pizza ustası. Vezirini oyunun başında çıkarmayı çok sever.',
    book: { white: ['e4 e5 Nf3 Nc6 Bc4'], black: ['e4 e5 Nf3 Nc6'] } },
  { id: 'liam', name: "Liam O'Brien", country: 'ie', countryName: 'İrlanda', elo: 500, style: 'random', color: '#2e7d32',
    hello: 'Dia duit! Good luck to ye!', win: 'Ah, lady luck was with me!', lose: 'Well played, friend!',
    bio: 'Dublin\'de bir pub\'da satranç oynayan emekli postacı. Bazen taş unutur.',
    book: { white: ['d4 d5'], black: ['d4 d5'] } },
  { id: 'ana', name: 'Ana Silva', country: 'br', countryName: 'Brezilya', elo: 600, style: 'aggressive', color: '#fbc02d',
    hello: 'Ola! Vamos jogar!', win: 'Que jogo! Ganhei!', lose: 'Parabens, jogou muito bem!',
    bio: 'Rio\'lu bir sambacı. Satrançta da tempo sever, hep saldırır.',
    book: { white: ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4'], black: ['e4 e5 Nf3 Nc6 Bc4 Nf6'] } },
  { id: 'hans', name: 'Hans Becker', country: 'de', countryName: 'Almanya', elo: 700, style: 'solid', color: '#616161',
    hello: 'Guten Tag! Viel Glueck!', win: 'Sehr gut. Ordnung muss sein.', lose: 'Gut gespielt!',
    bio: 'Münihli bir mühendis. Düzenli ve sakin oynar ama bazen geç kalır.',
    book: { white: ['d4 d5 c4 e6 Nc3 Nf6'], black: ['e4 e6 d4 d5'] } },
  { id: 'priya', name: 'Priya Sharma', country: 'in', countryName: 'Hindistan', elo: 800, style: 'tactical', color: '#ff9800',
    hello: 'Namaste! Shall we play?', win: 'Shabash! What a game!', lose: 'Very well played!',
    bio: 'Chennai\'de bir kodlama öğrencisi. Satrancın anavatanından gelen bir taktik sever.',
    book: { white: ['e4 c5 Nf3 d6 d4'], black: ['e4 c5'] } },
  { id: 'kwame', name: 'Kwame Mensah', country: 'gh', countryName: 'Gana', elo: 850, style: 'aggressive', color: '#c62828',
    hello: 'Akwaaba! Let us play!', win: 'Ayekoo! Victory!', lose: 'You played well, my friend.',
    bio: 'Akra\'lı bir futbol antrenörü. Kanatlardan hücum etmeyi satranca da taşıyor.',
    book: { white: ['e4 e5 f4'], black: ['e4 e5 Nf3 Nc6'] } },
  { id: 'chloe', name: 'Chloe Dubois', country: 'fr', countryName: 'Fransa', elo: 900, style: 'defensive', color: '#1565c0',
    hello: 'Bonjour! Bonne chance!', win: 'Magnifique!', lose: 'Bravo, bien joue!',
    bio: 'Lyon\'lu bir pastacı. Fransız savunmasını en sevdiği tatlı kadar sever.',
    book: { white: ['e4 e6 d4 d5'], black: ['e4 e6 d4 d5 Nc3 Nf6', 'd4 e6'] } },
  { id: 'mateo', name: 'Mateo Gonzalez', country: 'ar', countryName: 'Arjantin', elo: 1000, style: 'tactical', color: '#4fc3f7',
    hello: 'Hola che! Jugamos?', win: 'Vamos! Gane!', lose: 'Bien jugado, maestro!',
    bio: 'Buenos Aires\'li bir tango dansçısı. Taşlarını ritimle oynatır.',
    book: { white: ['e4 e5 Nf3 Nc6 Bb5'], black: ['e4 c5 Nf3 Nc6'] } },
  { id: 'aiko', name: 'Aiko Tanaka', country: 'jp', countryName: 'Japonya', elo: 1100, style: 'positional', color: '#d81b60',
    hello: 'Konnichiwa! Yoroshiku onegaishimasu.', win: 'Arigatou gozaimashita.', lose: 'Subarashii! Omedetou!',
    bio: 'Kyoto\'lu bir shogi oyuncusu. Satrançta da sabırla pozisyon kurar.',
    book: { white: ['Nf3 d5 g3'], black: ['e4 c6 d4 d5'] } },
  { id: 'olusegun', name: 'Olusegun Adeyemi', country: 'ng', countryName: 'Nijerya', elo: 1150, style: 'gambit', color: '#43a047',
    hello: 'Bawo ni! Ready for some fire?', win: 'Ese! I take the win!', lose: 'Well done, my brother!',
    bio: 'Lagos\'lu bir müzisyen. Gambit oynamaktan ve piyon feda etmekten çekinmez.',
    book: { white: ['e4 e5 d4 exd4 c3'], black: ['d4 d5 c4 e5'] } },
  { id: 'minh', name: 'Nguyen Van Minh', country: 'vn', countryName: 'Vietnam', elo: 1200, style: 'tactical', color: '#e53935',
    hello: 'Xin chao! Choi thoi!', win: 'Tuyet voi!', lose: 'Ban choi hay qua!',
    bio: 'Hanoi\'li bir öğretmen. Kısa taktik kombinasyonlarda çok hızlıdır.',
    book: { white: ['e4 c5 Nf3 e6'], black: ['e4 c5 Nf3 e6'] } },
  { id: 'fatima', name: 'Fatima Benali', country: 'ma', countryName: 'Fas', elo: 1250, style: 'solid', color: '#b71c1c',
    hello: 'Salam! Bslama, let us begin.', win: 'Hamdoulah, a good win.', lose: 'Mabrouk! Very nice.',
    bio: 'Marakeşli bir mimar. Piyon yapısını bir saray gibi inşa eder.',
    book: { white: ['d4 Nf6 c4 e6 Nc3 Bb4'], black: ['d4 Nf6 c4 e6'] } },
  { id: 'ali', name: 'Ali Rezaei', country: 'ir', countryName: 'İran', elo: 1300, style: 'positional', color: '#00897b',
    hello: 'Salaam! Shatranj time!', win: 'Kheili khoob!', lose: 'Afarin! Great game.',
    bio: 'Tahranlı bir halı tasarımcısı. Satrancın eski adı "shatranj"ı hatırlatmayı sever.',
    book: { white: ['d4 d5 c4 c6'], black: ['d4 d5 c4 c6'] } },
  { id: 'jakub', name: 'Jakub Nowak', country: 'pl', countryName: 'Polonya', elo: 1400, style: 'aggressive', color: '#dc143c',
    hello: 'Czesc! Gramy!', win: 'Super! Wygralem!', lose: 'Gratulacje!',
    bio: 'Krakowlu bir maden mühendisi. Polonya Savunmasının hayranı.',
    book: { white: ['e4 e5 Nf3 Nc6 d4'], black: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'] } },
  { id: 'ingrid', name: 'Ingrid Larsen', country: 'no', countryName: 'Norveç', elo: 1450, style: 'endgame', color: '#1e88e5',
    hello: 'Hei! Lykke til!', win: 'Takk for spillet!', lose: 'Godt spilt!',
    bio: 'Bergenli bir balıkçı. Sade oyun, oyun sonuna kadar sabır.',
    book: { white: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6'], black: ['e4 e5 Nf3 Nc6 Bb5 Nf6'] } },
  { id: 'diego', name: 'Diego Hernandez', country: 'mx', countryName: 'Meksika', elo: 1500, style: 'aggressive', color: '#2e7d32',
    hello: 'Que onda! Arriba!', win: 'Andale! Gane!', lose: 'Muy bien jugado, amigo!',
    bio: 'Guadalajara\'lı bir mariachi gitaristi. Şaha saldırmadan duramaz.',
    book: { white: ['e4 e5 Nf3 Nc6 Bc4 Bc5 c3'], black: ['e4 d5 exd5 Qxd5'] } },
  { id: 'elif', name: 'Elif Sahin', country: 'tr', countryName: 'Türkiye', elo: 1550, style: 'tactical', color: '#e53935',
    hello: 'Merhaba! Hadi guzel bir oyun olsun!', win: 'Iyi oyundu, tesekkurler!', lose: 'Tebrikler, harika oynadin!',
    bio: 'İzmirli bir üniversite öğrencisi ve okul takımı kaptanı. Sicilyalı keskin pozisyonlara bayılır.',
    book: { white: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4'], black: ['e4 c5 Nf3 d6', 'd4 Nf6 c4 g6'] } },
  { id: 'mikko', name: 'Mikko Virtanen', country: 'fi', countryName: 'Finlandiya', elo: 1600, style: 'defensive', color: '#0d47a1',
    hello: 'Moi! Pelataanko?', win: 'Hyva peli!', lose: 'Onnittelut!',
    bio: 'Helsinkili bir sauna sahibi. Baskı altında soğukkanlı kalır.',
    book: { white: ['c4 e5 Nc3'], black: ['e4 c6 d4 d5 Nc3 dxe4'] } },
  { id: 'seoyeon', name: 'Park Seo-yeon', country: 'kr', countryName: 'Güney Kore', elo: 1650, style: 'tactical', color: '#c2185b',
    hello: 'Annyeonghaseyo! Jal butakdeuryeoyo.', win: 'Gamsahamnida!', lose: 'Daebak! Chukahaeyo!',
    bio: 'Seullü bir e-spor oyuncusu. Hızlı hesaplar, keskin oynar.',
    book: { white: ['e4 c5 c3'], black: ['e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6'] } },
  { id: 'pieter', name: 'Pieter de Vries', country: 'nl', countryName: 'Hollanda', elo: 1700, style: 'positional', color: '#ff6f00',
    hello: 'Hallo! Veel succes!', win: 'Lekker gespeeld!', lose: 'Goed gespeeld!',
    bio: 'Amsterdamlı bir bisiklet tamircisi. Hollanda Savunmasıyla gurur duyar.',
    book: { white: ['d4 f5 g3'], black: ['d4 f5'] } },
  { id: 'oksana', name: 'Oksana Kovalenko', country: 'ua', countryName: 'Ukrayna', elo: 1750, style: 'solid', color: '#1976d2',
    hello: 'Pryvit! Hai shchastyt!', win: 'Chudova hra!', lose: 'Vitayu, dobre zihrano!',
    bio: 'Lvivli bir piyano öğretmeni. Uyumlu, sağlam ve dengeli oynar.',
    book: { white: ['d4 d5 c4 e6'], black: ['d4 Nf6 c4 e6 Nf3 b6'] } },
  { id: 'carlos', name: 'Carlos Mendoza', country: 'co', countryName: 'Kolombiya', elo: 1800, style: 'gambit', color: '#fdd835',
    hello: 'Hola parcero! A jugar!', win: 'Que chimba! Gane!', lose: 'Bien jugado, hermano!',
    bio: 'Medellinli bir kahve üreticisi. Oyunlarını kahvesi gibi sert sever.',
    book: { white: ['e4 e5 Nf3 Nc6 Bc4 Bc5 b4'], black: ['e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5'] } },
  { id: 'lars', name: 'Lars Andersson', country: 'se', countryName: 'İsveç', elo: 1850, style: 'positional', color: '#0288d1',
    hello: 'Hej! Lycka till!', win: 'Tack for partiet!', lose: 'Bra spelat!',
    bio: 'Stockholmlü bir mobilya tasarımcısı. Taşları milimetrik yerleştirir.',
    book: { white: ['Nf3 Nf6 c4'], black: ['e4 e5 Nf3 Nc6 Bb5 a6'] } },
  { id: 'wei', name: 'Zhang Wei', country: 'cn', countryName: 'Çin', elo: 1900, style: 'positional', color: '#d32f2f',
    hello: 'Ni hao! Qing duo zhijiao.', win: 'Xiexie, hao qi!', lose: 'Ni xia de hen hao!',
    bio: 'Şanghaylı bir Go oyuncusu. Alan kontrolünü satranca da uyguluyor.',
    book: { white: ['d4 Nf6 c4 g6 Nc3 Bg7 e4'], black: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6'] } },
  { id: 'nikos', name: 'Nikos Papadopoulos', country: 'gr', countryName: 'Yunanistan', elo: 2000, style: 'tactical', color: '#1565c0',
    hello: 'Geia sou! Kali tyhi!', win: 'Bravo! Niki!', lose: 'Sygharitiria!',
    bio: 'Atinalı bir felsefe hocası. Her hamleyi bir argüman gibi kurar.',
    book: { white: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O'], black: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'] } },
  { id: 'tamar', name: 'Tamar Beridze', country: 'ge', countryName: 'Gürcistan', elo: 2050, style: 'aggressive', color: '#c62828',
    hello: 'Gamarjoba! Gisurvebt tsarmatebas!', win: 'Gaumarjos!', lose: 'Kargad itamashe!',
    bio: 'Tiflisli bir kadın usta. Gürcü kadın satranç ekolünün gururu.',
    book: { white: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5'], black: ['e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6'] } },
  { id: 'zsofia', name: 'Zsofia Nagy', country: 'hu', countryName: 'Macaristan', elo: 2100, style: 'tactical', color: '#388e3c',
    hello: 'Szia! Sok szerencset!', win: 'Szep jatszma volt!', lose: 'Gratulalok!',
    bio: 'Budapeşteli bir matematikçi. Hesaplama gücü yüksek, net oynar.',
    book: { white: ['e4 e5 Nf3 Nc6 d4 exd4 Nxd4'], black: ['d4 Nf6 c4 c5 d5 b5'] } },
  { id: 'ivan', name: 'Ivan Petrov', country: 'ru', countryName: 'Rusya', elo: 2200, style: 'endgame', color: '#455a64',
    hello: 'Privet! Udachi!', win: 'Khoroshaya partiya.', lose: 'Pozdravlyayu!',
    bio: 'Moskovalı eski bir antrenör. Klasik okuldan: önce sağlamlık, sonra oyun sonu.',
    book: { white: ['e4 e5 Nf3 Nf6 Nxe5 d6'], black: ['e4 e5 Nf3 Nf6'] } },
  { id: 'armen', name: 'Armen Sargsyan', country: 'am', countryName: 'Ermenistan', elo: 2300, style: 'positional', color: '#f57c00',
    hello: 'Barev! Hajoghutyun!', win: 'Shnorhakalutyun, lav khagh er.', lose: 'Shnorhavorum em!',
    bio: 'Erivanlı bir satranç okulu hocası. Profilaksi ve sabır uzmanı.',
    book: { white: ['d4 d5 c4 e6 Nc3 Be7'], black: ['d4 Nf6 c4 e6 Nc3 Bb4'] } },
  { id: 'sarah', name: 'Sarah Mitchell', country: 'us', countryName: 'ABD', elo: 2400, style: 'aggressive', color: '#3949ab',
    hello: 'Hey there! Let us have a great game!', win: 'GG! That was fun.', lose: 'Wow, well played!',
    bio: 'Bostonlu bir veri bilimci ve uluslararası usta. Hızlı ve saldırgan.',
    book: { white: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3'], black: ['e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'] } },
  { id: 'oliver', name: 'Oliver Bennett', country: 'gb', countryName: 'Birleşik Krallık', elo: 2500, style: 'solid', color: '#283593',
    hello: 'Hello! Fancy a game? Best of luck.', win: 'Jolly good game.', lose: 'Brilliant, well played!',
    bio: 'Oxfordlu bir tarih profesörü ve büyükusta. İngiliz Açılışının sadık savunucusu.',
    book: { white: ['c4 e5 Nc3 Nf6 Nf3 Nc6'], black: ['d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7'] } },
  { id: 'rustam', name: 'Rustam Karimov', country: 'uz', countryName: 'Özbekistan', elo: 2600, style: 'tactical', color: '#00acc1',
    hello: 'Assalomu alaykum! Omad!', win: 'Rahmat, yaxshi oyin!', lose: 'Tabriklayman!',
    bio: 'Semerkantlı genç bir büyükusta. Keskin hesap ve cesur fedalar.',
    book: { white: ['e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4'], black: ['e4 e5 Nf3 Nc6 Bb5 Nf6'] } },
  { id: 'kemal', name: 'Kemal Arslan', country: 'tr', countryName: 'Türkiye', elo: 2700, style: 'positional', color: '#d32f2f',
    hello: 'Hos geldin! Kolay gelsin.', win: 'Iyi mucadeleydi.', lose: 'Bravo! Ustaca oynadin.',
    bio: 'Ankaralı bir büyükusta ve olimpiyat takımı oyuncusu. Rakibi yavaş yavaş boğar.',
    book: { white: ['d4 Nf6 c4 e6 Nf3 d5 Nc3'], black: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7'] } },
  { id: 'aleksandar', name: 'Aleksandar Jovanovic', country: 'rs', countryName: 'Sırbistan', elo: 2850, style: 'solid', color: '#b71c1c',
    hello: 'Zdravo! Srecno!', win: 'Dobra partija.', lose: 'Svaka cast! Neverovatno!',
    bio: 'Belgratlı bir süper büyükusta. Hatasız oyunu ve demir disipliniyle bilinir.',
    book: { white: ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3'], black: ['e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6'] } },
  { id: 'hamza', name: 'Hamza Al-Farsi', country: 'ae', countryName: 'BAE', elo: 3000, style: 'tactical', color: '#00796b',
    hello: 'Marhaba! Bil tawfiq!', win: 'Alhamdulillah, a fine game.', lose: 'Mabrook! Incredible!',
    bio: 'Dubaili bir yapay zekâ araştırmacısı. Bilgisayar gibi hesaplar.',
    book: { white: ['d4 Nf6 c4 e6 Nf3 d5'], black: ['e4 e5 Nf3 Nc6 Bb5 Nf6'] } },
  { id: 'xyrox', name: 'XR Chess Engine', country: 'global', countryName: 'Global', elo: 3200, style: 'solid', color: '#81b64c',
    hello: 'XR Chess Engine online. Stockfish 19, full power. Ready?', win: 'Calculated. Victory.', lose: 'Impossible... What a game!',
    bio: 'Son boss: Stockfish 19\'un sınırsız gücü. Yenebilirsen efsanesin.',
    book: { white: [], black: [] } },
];

export function botById(id) {
  return BOTS.find((b) => b.id === id) || null;
}

/** Bot gücünü motor parametrelerine çevirir. */
export function botParams(bot) {
  const elo = bot.elo;
  // Son boss: sınırsız tam güç Stockfish
  if (elo >= 3200) return { mode: 'limit', full: true, movetime: 2500, blunder: 0 };
  // 2200-3199: derinlik arttıkça güç düzenli artar (Stockfish UCI_Elo kısa sürede zayıf kaldığı için
  // bot-arena testiyle bu yönteme geçildi)
  if (elo >= 2200) {
    const u = (elo - 2200) / 800; // 0..1
    // En üstte çoklu varyant süre sınırına takılıp gücü eşitliyordu (arena: 2700/2850/3000 = %50);
    // bu yüzden 2800+ botlar daha az varyantla daha derine iner.
    const top = elo >= 2800;
    return {
      mode: 'human',
      depth: top ? (elo >= 2950 ? 24 : 19) : Math.round(10 + (elo - 2200) / 100), // 2200:10 ... 2700:15, 2850:19, 3000:24
      multipv: top ? (elo >= 2950 ? 1 : 2) : 4,
      temperature: Math.round(15 - u * 12), // 15 -> 3
      blunder: 0,
      randomMove: 0,
      movetime: 3000,
    };
  }
  // 250..2199 arası: MultiPV + softmax ile insansı seçim
  const t = (elo - 250) / (2200 - 250); // 0..1
  return {
    mode: 'human',
    depth: Math.round(3 + t * 6), // 3..9
    multipv: elo < 800 ? 8 : 6,
    temperature: Math.round(420 * Math.pow(1 - t, 1.6) + 20),
    blunder: Math.max(0.006, 0.32 * Math.pow(1 - t, 2.2)),
    randomMove: elo < 600 ? 0.18 * (1 - t * 2) : 0,
  };
}

/** Bayrak yerine dünya simgesi kullanan, ülkesiz bot. */
export const GLOBAL = 'global';
export const BOT_FLAGS = [...new Set(BOTS.map((b) => b.country))].filter((c) => c !== GLOBAL);
export const flagUrl = (cc) => (cc === GLOBAL ? 'img/global.svg' : `vendor/flags/${cc}.svg`);

// Bot biyografileri (İngilizce ve Rusça; Türkçesi bot nesnesindeki bio alanında)
const BIOS = {
  emre: { en: 'A 9-year-old student from Istanbul who is just learning how the pieces move.', ru: '9-летний школьник из Стамбула, который только учится ходить фигурами.' },
  sofia: { en: 'A pizza chef from Florence who loves bringing her queen out early.', ru: 'Пиццайола из Флоренции, обожает рано выводить ферзя.' },
  liam: { en: 'A retired postman who plays in a Dublin pub. Sometimes forgets a piece.', ru: 'Почтальон на пенсии, играет в дублинском пабе. Иногда забывает фигуру.' },
  ana: { en: 'A samba dancer from Rio. She loves tempo and always attacks.', ru: 'Танцовщица самбы из Рио. Любит темп и всегда атакует.' },
  hans: { en: 'An engineer from Munich. Calm and orderly, but sometimes too slow.', ru: 'Инженер из Мюнхена. Спокойный и аккуратный, но иногда медлит.' },
  priya: { en: 'A coding student from Chennai, a tactician from the birthplace of chess.', ru: 'Студентка-программистка из Ченнаи, тактик с родины шахмат.' },
  kwame: { en: 'A football coach from Accra who attacks down the wings on the board too.', ru: 'Футбольный тренер из Аккры, и на доске атакует по флангам.' },
  chloe: { en: 'A pastry chef from Lyon who loves the French Defence as much as her desserts.', ru: 'Кондитер из Лиона, любит французскую защиту не меньше десертов.' },
  mateo: { en: 'A tango dancer from Buenos Aires who moves his pieces with rhythm.', ru: 'Танцор танго из Буэнос-Айреса, двигает фигуры в ритме.' },
  aiko: { en: 'A shogi player from Kyoto who builds her position patiently.', ru: 'Игрок в сёги из Киото, терпеливо строит позицию.' },
  olusegun: { en: 'A musician from Lagos who never hesitates to play a gambit.', ru: 'Музыкант из Лагоса, без колебаний играет гамбиты.' },
  minh: { en: 'A teacher from Hanoi, very quick at short tactical combinations.', ru: 'Учитель из Ханоя, очень быстр в коротких комбинациях.' },
  fatima: { en: 'An architect from Marrakesh who builds her pawn structure like a palace.', ru: 'Архитектор из Марракеша, строит пешечную структуру как дворец.' },
  ali: { en: 'A carpet designer from Tehran who likes to recall the old name of chess: shatranj.', ru: 'Дизайнер ковров из Тегерана, любит вспоминать старое имя шахмат — шатрандж.' },
  jakub: { en: 'A mining engineer from Krakow and a fan of sharp Sicilians.', ru: 'Горный инженер из Кракова, поклонник острой сицилианской.' },
  ingrid: { en: 'A fisherwoman from Bergen. Simple play and patience until the endgame.', ru: 'Рыбачка из Бергена. Простая игра и терпение до эндшпиля.' },
  diego: { en: 'A mariachi guitarist from Guadalajara who cannot stop attacking the king.', ru: 'Гитарист-мариачи из Гвадалахары, не может не атаковать короля.' },
  elif: { en: 'A university student from Izmir and school team captain who loves sharp Sicilians.', ru: 'Студентка из Измира, капитан команды, обожает острые сицилианские позиции.' },
  mikko: { en: 'A sauna owner from Helsinki who stays cool under pressure.', ru: 'Владелец сауны из Хельсинки, хладнокровен под давлением.' },
  seoyeon: { en: 'An esports player from Seoul. Calculates fast and plays sharp.', ru: 'Киберспортсменка из Сеула. Быстро считает и играет остро.' },
  pieter: { en: 'A bicycle mechanic from Amsterdam, proud of the Dutch Defence.', ru: 'Велосипедный мастер из Амстердама, гордится голландской защитой.' },
  oksana: { en: 'A piano teacher from Lviv. Harmonious, solid and balanced.', ru: 'Учительница музыки из Львова. Гармоничная, надёжная и сбалансированная.' },
  carlos: { en: 'A coffee grower from Medellin who likes his games as strong as his coffee.', ru: 'Кофейный фермер из Медельина, любит партии крепкие, как кофе.' },
  lars: { en: 'A furniture designer from Stockholm who places pieces with millimetre precision.', ru: 'Дизайнер мебели из Стокгольма, ставит фигуры с точностью до миллиметра.' },
  wei: { en: 'A Go player from Shanghai who applies territory control to chess.', ru: 'Игрок в го из Шанхая, переносит контроль территории в шахматы.' },
  nikos: { en: 'A philosophy professor from Athens who builds every move like an argument.', ru: 'Профессор философии из Афин, строит каждый ход как аргумент.' },
  tamar: { en: 'A woman master from Tbilisi, pride of the Georgian women\'s chess school.', ru: 'Мастер из Тбилиси, гордость грузинской женской шахматной школы.' },
  zsofia: { en: 'A mathematician from Budapest with precise and powerful calculation.', ru: 'Математик из Будапешта, точный и сильный расчёт.' },
  ivan: { en: 'A former coach from Moscow. Classical school: solidity first, then the endgame.', ru: 'Бывший тренер из Москвы. Классическая школа: сначала надёжность, потом эндшпиль.' },
  armen: { en: 'A chess school teacher from Yerevan, an expert in prophylaxis and patience.', ru: 'Учитель шахматной школы из Еревана, мастер профилактики и терпения.' },
  sarah: { en: 'A data scientist and International Master from Boston. Fast and aggressive.', ru: 'Специалист по данным и международный мастер из Бостона. Быстрая и атакующая.' },
  oliver: { en: 'A history professor from Oxford and grandmaster, loyal to the English Opening.', ru: 'Профессор истории из Оксфорда и гроссмейстер, верен английскому началу.' },
  rustam: { en: 'A young grandmaster from Samarkand: sharp calculation and bold sacrifices.', ru: 'Молодой гроссмейстер из Самарканда: острый расчёт и смелые жертвы.' },
  kemal: { en: 'A grandmaster from Ankara and Olympiad team player who slowly squeezes opponents.', ru: 'Гроссмейстер из Анкары, игрок олимпийской сборной, медленно душит соперника.' },
  aleksandar: { en: 'A super grandmaster from Belgrade known for flawless play and iron discipline.', ru: 'Супергроссмейстер из Белграда, известен безошибочной игрой и железной дисциплиной.' },
  hamza: { en: 'An AI researcher from Dubai who calculates like a computer.', ru: 'Исследователь ИИ из Дубая, считает как компьютер.' },
  xyrox: { en: 'The final boss: the unlimited power of Stockfish 19. Beat it and you are a legend.', ru: 'Финальный босс: безграничная сила Stockfish 19. Победишь — станешь легендой.' },
};

/** Botun biyografisini seçili dile göre döndürür. */
export function botBio(bot, lang) {
  if (lang === 'tr') return bot.bio;
  return BIOS[bot.id]?.[lang] || BIOS[bot.id]?.en || bot.bio;
}