<p align="center">
  <img src="docs/banner.png" alt="XR Chess: unlimited chess, your rules" width="100%">
</p>

<p align="center">
  <a href="#-download"><img alt="Download" src="https://img.shields.io/badge/download-Windows%20%7C%20Android-d8ab62?style=for-the-badge&labelColor=1a1712"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0 (code) / GPL-3.0 (app)" src="https://img.shields.io/badge/license-Apache--2.0%20%2F%20GPL--3.0-d8ab62?style=for-the-badge&labelColor=1a1712"></a>
  <a href="https://github.com/Xyronb1/xchess/releases/latest"><img alt="Windows downloads of the latest version" src="https://img.shields.io/github/downloads/Xyronb1/xchess/latest/XR-Chess.exe?style=for-the-badge&label=windows%20downloads&color=d8ab62&labelColor=1a1712"></a>
  <a href="https://github.com/Xyronb1/xchess/releases/latest"><img alt="Android downloads of the latest version" src="https://img.shields.io/github/downloads/Xyronb1/xchess/latest/XR-Chess.apk?style=for-the-badge&label=android%20downloads&color=d8ab62&labelColor=1a1712"></a>
  <img alt="Engine: Stockfish 19" src="https://img.shields.io/badge/engine-Stockfish%2019-d8ab62?style=for-the-badge&labelColor=1a1712">
  <img alt="Languages: EN TR RU" src="https://img.shields.io/badge/languages-EN%20%7C%20TR%20%7C%20RU-d8ab62?style=for-the-badge&labelColor=1a1712">
</p>

<p align="center">
  <b>A complete chess training app that runs on your own machine.</b><br>
  Play 37 human-like bots, get a Stockfish 19 game review after <i>every</i> game, solve thousands of lichess puzzles and work through 234 lessons.<br>
  No daily limits. No ads. No account. Works offline.
</p>

<p align="center">
  <a href="#-why-xr-chess-exists">Why</a> ·
  <a href="#-features">Features</a> ·
  <a href="#-game-review-how-the-coach-thinks">How the coach works</a> ·
  <a href="#-download">Download</a> ·
  <a href="#-run-from-source">Run from source</a> ·
  <a href="#-credits--licenses">Credits</a>
</p>

<p align="center">
  <img src="docs/screenshots/review-brilliant.png" alt="Game Review marking Morphy's 16.Qb8+ in the Opera Game as Brilliant" width="900">
  <br><sub>The coach reviewing Morphy's <i>Opera Game</i> (Paris, 1858): 16.Qb8+ is flagged as <b>Brilliant</b>.</sub>
</p>

---

## 🤔 Why XR Chess exists

I love Chess.com. It has the biggest community in chess, live games against real people at any hour, and great content. But the moment you try to **improve** on a free account, you keep running into walls:

| What you want to do | Chess.com free | Chess.com paid | **XR Chess** |
|---|---|---|---|
| Full Game Review | **1 per day** ([source](https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me)) | Unlimited on Platinum and Diamond | ✅ Unlimited, after every game |
| Puzzles | Small daily allowance | Unlimited from Gold | ✅ 300 levels, 53 themes (mate in 1/2/3, forks, pins...), Puzzle Rush, daily puzzle |
| Lessons | Small daily allowance | Unlimited from Gold | ✅ 234 lessons in 11 levels |
| Ads | Yes | No | ✅ None |
| Works offline | No | No | ✅ Yes |
| Needs an account | Yes | Yes | ✅ No |
| Your data | On their servers | On their servers | ✅ Only on your device |
| Price | Free | ~$6.99 to $16.99 per month in the US (Nov 2026, [captured here](https://www.chessage.com/learn/is-chess-com-premium-worth-it); varies by country) | ✅ Free & open source |
| Play real people online | ✅ Yes | ✅ Yes | ❌ No (bots + local two-player only) |

Game Review is the feature that actually makes you better, and on a free account you get **one a day**. Lose three games in a row and you only get to learn from one of them. That felt backwards to me, so I built the tool I wanted: chess.com's best training ideas, with nothing held back, running entirely on your own computer or phone.

> **Fair is fair:** XR Chess is not a Chess.com replacement. If you want online games against humans, tournaments or a huge community, use Chess.com or [Lichess](https://lichess.org). XR Chess is for training: playing bots, reviewing your games, puzzles and lessons, as much as you like.

---

## ✨ Features

### 🎓 Game Review after every game
A full Stockfish 19 review with chess.com-style move classifications, accuracy for both sides, an estimated performance rating, an evaluation graph, key moments, "show best move", **autoplay** (1 move per second, adjustable) and "retry your mistakes".

<p align="center"><img src="docs/screenshots/review-summary.png" alt="Game Review summary with accuracy, estimated performance and move classification table" width="900"></p>

Every move gets one of eleven classifications, each with its own icon:

| | | | | | |
|:---:|:---:|:---:|:---:|:---:|:---:|
| <img src="docs/icons/brilliant.svg" width="36"><br>**Brilliant** | <img src="docs/icons/great.svg" width="36"><br>**Great** | <img src="docs/icons/best.svg" width="36"><br>**Best** | <img src="docs/icons/excellent.svg" width="36"><br>**Excellent** | <img src="docs/icons/good.svg" width="36"><br>**Good** | <img src="docs/icons/book.svg" width="36"><br>**Book** |
| <img src="docs/icons/forced.svg" width="36"><br>**Forced** | <img src="docs/icons/inaccuracy.svg" width="36"><br>**Inaccuracy** | <img src="docs/icons/mistake.svg" width="36"><br>**Mistake** | <img src="docs/icons/miss.svg" width="36"><br>**Miss** | <img src="docs/icons/blunder.svg" width="36"><br>**Blunder** | |

### ⚡ Instant quick review
The moment a game ends you get a preliminary check (accuracy for both sides and your key moves), then one click opens the full review.

<p align="center"><img src="docs/screenshots/game-over.png" alt="End of game window with quick review" width="900"></p>

### 🤖 37 bots from 34 countries
From a 250-rated beginner to a 3200-rated engine. Each bot has its own name, country, cartoon portrait, opening repertoire and playing style: aggressive, positional, defensive, tactical, solid, gambit, endgame or random. Weak bots make human mistakes instead of random moves, and strong bots play like strong humans instead of a cold engine. Your opponent waves hello, blinks and reacts to checks, captured queens and the result.

<p align="center"><img src="docs/screenshots/bots.png" alt="Bot selection with portraits, ratings and styles" width="900"></p>

<details>
<summary><b>See all 37 bots</b></summary>

| | Bot | Elo | Country | Style |
|---|---|---:|---|---|
| 🇹🇷 | Emre Kaya | 250 | Türkiye | Random |
| 🇮🇹 | Sofia Rossi | 400 | Italy | Aggressive |
| 🇮🇪 | Liam O'Brien | 500 | Ireland | Random |
| 🇧🇷 | Ana Silva | 600 | Brazil | Aggressive |
| 🇩🇪 | Hans Becker | 700 | Germany | Solid |
| 🇮🇳 | Priya Sharma | 800 | India | Tactical |
| 🇬🇭 | Kwame Mensah | 850 | Ghana | Aggressive |
| 🇫🇷 | Chloe Dubois | 900 | France | Defensive |
| 🇦🇷 | Mateo Gonzalez | 1000 | Argentina | Tactical |
| 🇯🇵 | Aiko Tanaka | 1100 | Japan | Positional |
| 🇳🇬 | Olusegun Adeyemi | 1150 | Nigeria | Gambiteer |
| 🇻🇳 | Nguyen Van Minh | 1200 | Vietnam | Tactical |
| 🇲🇦 | Fatima Benali | 1250 | Morocco | Solid |
| 🇮🇷 | Ali Rezaei | 1300 | Iran | Positional |
| 🇵🇱 | Jakub Nowak | 1400 | Poland | Aggressive |
| 🇳🇴 | Ingrid Larsen | 1450 | Norway | Endgame expert |
| 🇲🇽 | Diego Hernandez | 1500 | Mexico | Aggressive |
| 🇹🇷 | Elif Sahin | 1550 | Türkiye | Tactical |
| 🇫🇮 | Mikko Virtanen | 1600 | Finland | Defensive |
| 🇰🇷 | Park Seo-yeon | 1650 | South Korea | Tactical |
| 🇳🇱 | Pieter de Vries | 1700 | Netherlands | Positional |
| 🇺🇦 | Oksana Kovalenko | 1750 | Ukraine | Solid |
| 🇨🇴 | Carlos Mendoza | 1800 | Colombia | Gambiteer |
| 🇸🇪 | Lars Andersson | 1850 | Sweden | Positional |
| 🇨🇳 | Zhang Wei | 1900 | China | Positional |
| 🇬🇷 | Nikos Papadopoulos | 2000 | Greece | Tactical |
| 🇬🇪 | Tamar Beridze | 2050 | Georgia | Aggressive |
| 🇭🇺 | Zsofia Nagy | 2100 | Hungary | Tactical |
| 🇷🇺 | Ivan Petrov | 2200 | Russia | Endgame expert |
| 🇦🇲 | Armen Sargsyan | 2300 | Armenia | Positional |
| 🇺🇸 | Sarah Mitchell | 2400 | United States | Aggressive |
| 🇬🇧 | Oliver Bennett | 2500 | United Kingdom | Solid |
| 🇺🇿 | Rustam Karimov | 2600 | Uzbekistan | Tactical |
| 🇹🇷 | Kemal Arslan | 2700 | Türkiye | Positional |
| 🇷🇸 | Aleksandar Jovanovic | 2850 | Serbia | Solid |
| 🇦🇪 | Hamza Al-Farsi | 3000 | United Arab Emirates | Tactical |
| 🇹🇷 | XR Chess Engine | 3200 | Türkiye | Solid |
</details>

### ♟️ Play like on chess.com
Smooth drag-and-drop with the piece centered under your cursor, click-to-move, chained premoves (queue several moves in a row), right-click arrows and highlights, a live coach that comments on every move, an evaluation bar, threat radar, hints, takebacks, a blindfold mode, time controls and rated games against the bots.

<p align="center"><img src="docs/screenshots/game.png" alt="Playing a bot with the live coach and evaluation bar" width="900"></p>

### 🧩 Real puzzles: levels, 53 themes, Puzzle Rush and a daily puzzle
All puzzles come from the [lichess puzzle database](https://database.lichess.org/#puzzles) (CC0), picked for quality: only well-rated, often-played puzzles with stable ratings. There are 300 levels from 400 to 2700, plus theme training in 53 themes such as *mate in 1*, *mate in 2*, *mate in 3*, back-rank, smothered and Anastasia mates, forks, pins, skewers, deflection, zugzwang and rook endgames. Every theme starts near your puzzle rating and gets harder as you go. Mating puzzles accept any mating move, like on lichess. Puzzle Rush comes in 3-minute, 5-minute and survival modes.

<p align="center">
  <img src="docs/screenshots/puzzles.png" alt="Puzzle hub with themes" width="49%">
  <img src="docs/screenshots/puzzle.png" alt="Solving a puzzle" width="49%">
</p>

### 📚 234 lessons in 11 levels
A graded course from the rules to master-level endgames: first mates, basic and intermediate tactics, opening principles, mating patterns, classic mates, endgames, strategy and advanced technique, plus an 82-opening library and famous games. Lessons explain ideas with arrows and highlighted squares, then let you practise: every "find the move" answer is checked by Stockfish to be the only good move, and the practice sets use real lichess puzzles for each theme.

<p align="center"><img src="docs/screenshots/lessons.png" alt="Lesson categories" width="900"></p>

### 🔬 Analysis board
Stockfish 19 with its two best moves shown as a thick and a thin arrow, opening names, PGN/FEN import and export, and "play this position against a bot".

<p align="center"><img src="docs/screenshots/analysis.png" alt="Analysis board with the engine's two best moves" width="900"></p>

### ⚔️ Anime battle scenes
Checks slam into the board with shockwaves and wind trails, queens and rooks are cut down with a sword slash, promotions burst into light, and checkmate cracks the whole board. The scenes play in games, puzzles, lessons and reviews, and *Watch the final blow* replays the mating move in slow motion. Everything is drawn on one canvas that only runs while a scene is playing, and the detail level drops by itself on slow devices.

<p align="center">
  <img src="docs/screenshots/checkmate.png" alt="Checkmate scene with the board cracking" width="49%">
  <img src="docs/screenshots/versus.png" alt="Versus intro before a game" width="49%">
</p>

### 👑 Mate Arena
- **Challenges:** climb the *Mate Ladder* (longer mates on every floor), race the *Mate Sprint*, keep a one-mistake *Mate Streak* alive, or solve *Memory Mate*, where the pieces vanish after six seconds.
- **Finish against the engine:** mate a fleeing Stockfish with two rooks, a queen, a rook, a pawn, two bishops or bishop and knight, and earn stars for doing it quickly.
- **Atlas of 20 mating patterns**, from Scholar's mate to Boden's, Greco's and the Opera mate: read it, play it, then practise it with real puzzles.

<p align="center"><img src="docs/screenshots/mates.png" alt="Mate Arena with challenges and the pattern atlas" width="900"></p>

### 📶 Play on the same Wi-Fi
Two devices, one network, no server and no internet: one of you opens a table, the other picks it from the list. PC and phone can play each other. Clocks, draw offers, takeback requests and rematches all work, and if the connection drops the clock stops and the game picks up where it left off.

### And more
- **Review queue:** puzzles you miss come back later until you solve them three times in a row, and the puzzle page suggests your weakest theme.
- **Learn from mistakes:** every mistake from your reviewed games becomes a puzzle you can re-solve later.
- **Vision training:** find the named square against the clock to learn the board.
- **Stats & achievements:** Elo history, win rate, best accuracy, brilliant moves, 23 achievements and a tactics report with your strongest and weakest themes.
- **82 board themes and 52 piece sets**: Iznik tile, kilim, Roman mosaic, lava, glacier, ocean, starry night, honeycomb, carbon fiber and cherry blossom, oak, maple, mahogany, cherry wood, bamboo and driftwood, white, green, rose and black-gold marble, onyx, lapis lazuli, jade, granite, basalt, slate, travertine, brushed metal, copper, leather, felt, denim, an old-book diagram, a blueprint and 42 flat colour schemes, plus genuinely different piece designs (Obsidian & Gold, Ruby, Sapphire, Origami, Medallion, Merida, Leipzig, Alpha, California, Cardinal, Maestro, Firi, Şahî, Fantasy, Celtic, Pixel, xkcd, Letters and more). The textured boards are generated from scratch by `tools/gen-boards.mjs`, the XR Chess piece sets by `tools/gen-pieces.mjs`.
- **Ready-made looks:** 14 matching board, piece and sound combinations in one click, or let *Surprise me* pick one.
- **Five piece sound packs and board effects:** notes, wood, marble, velvet or retro sounds, capture shards and a toppling king on checkmate. Effects can be reduced or turned off.
- **Daily missions and levels:** three small goals a day, XP for playing, solving and learning, and ranks from Pawn to King.
- **Automatic updates:** the .exe and .apk tell you when a new version is out and install it when you say so. Updates are signed; anything that fails verification is never installed. You can postpone the first three, the fourth one is required.
- **Three languages:** English, Turkish and Russian, switchable at any time.
- **Backups:** export and import all your progress as a single JSON file.

<p align="center">
  <img src="docs/screenshots/stats.png" alt="Stats and achievements" width="49%">
  <img src="docs/screenshots/themes.png" alt="Board themes and piece sets" width="49%">
</p>

### 📱 Android app
The same app as a native APK, tuned for phones: every board screen fits on one screen without scrolling, the Game Review puts the board on the left and the coach's explanation on the right, moves run in a horizontal strip like the chess.com app, and the bottom bar keeps the four main sections one tap away.

<p align="center">
  <img src="docs/screenshots/android-game.png" alt="Android: playing a bot" width="24%">
  <img src="docs/screenshots/android-review.png" alt="Android: game review" width="24%">
  <img src="docs/screenshots/android-puzzle.png" alt="Android: puzzle" width="24%">
  <img src="docs/screenshots/android-more.png" alt="Android: more menu" width="24%">
</p>

---

## 🧠 Game Review: how the coach thinks

The review is built on the methods the chess world already trusts, not on made-up scores.

- **Move classification** uses expected points, the same idea chess.com describes for its own reviews. Each evaluation is turned into a win probability, and the drop caused by your move decides the class: *excellent* below 2%, *good* below 5%, *inaccuracy* below 10%, *mistake* below 20%, *blunder* above that.
- **Brilliant** is either a sound sacrifice (you give up a piece or more, either at once or in the engine's main line, and the move is still the best or nearly the best) or a hard-to-find quiet only move: a non-capturing, non-checking move that keeps a winning position while the second-best move throws most of it away. Already completely won positions don't count. **Great** is the only good move in a position where everything else loses ground.
- **Explanations are about your actual move.** The coach looks at the position itself (forks, pins, hanging pieces, threats, recaptures, promotions, passed pawns, mating nets) and says what your move did, what the opponent threatens, and what the better move would have achieved, with the evaluation swing.
- **Miss** marks a chance to punish your opponent's mistake that you didn't take. **Book** moves come from a built-in opening tree, and **Forced** moves are the only legal move.
- **Accuracy** uses the open-source [Lichess accuracy algorithm](https://lichess.org/page/accuracy): per-move accuracy from win-percentage loss, combined with a volatility-weighted mean and a harmonic mean over sliding windows.
- **Estimated performance** maps your game accuracy to an approximate rating, shown only for games with at least 8 non-book moves.
- **Engine:** Stockfish 19 compiled to WebAssembly, either the 2 MB *lite* network or the full 99 MB NNUE network, running in Web Workers so the interface never freezes.
- **Fast review:** an 80-move game is reviewed in about 3 seconds on a modern PC and under 8 seconds on a phone. Positions are analysed in short consecutive runs so each search reuses the previous one's hash table, only one line is searched per position (the second-best move is computed only where a *Great* move is possible), and the runs are spread across up to 8 Stockfish workers (6 on phones). The result does not depend on how many cores your device has; on slow devices the depth adapts so the review still finishes in time.

**Bots** pick moves from Stockfish's top lines (MultiPV) with a softmax temperature, a rating-dependent blunder rate and a style bonus that only applies between near-equal moves. Their strength was calibrated by playing them against each other with `npm run bot-arena`.

---

## 📥 Download

Get the latest version from the **[Releases page](https://github.com/Xyronb1/xchess/releases/latest)**.

| Platform | File | Notes |
|---|---|---|
| **Windows 10/11** (x64) | `XR-Chess.exe` (~187 MB) | One file, nothing to install. Opens in its own app window if Chrome or Edge is installed, otherwise in your default browser. It closes itself when you close the window. |
| **Android 7.0+** | `XR-Chess.apk` (~97 MB) | Allow "install unknown apps" when asked. The game itself is offline; the internet is only used to check for and download updates, and the local network for same-Wi-Fi games. |
| **Any browser** | Run from source | See below. |

> The files are not code-signed, so Windows SmartScreen or your antivirus may ask before the first launch. Everything is built from this repository with the scripts in [`tools/`](tools).

---

## 🛠️ Run from source

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
git clone https://github.com/Xyronb1/xchess.git
cd xchess
npm install      # also copies chess.js, Stockfish and the piece sets into public/vendor
npm start        # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Runs the core tests: review logic, accuracy, bots, puzzles, translations and more |
| `npm run gen-bots` / `node tools/release.mjs` | Renders the bot portraits / prepares the signed update information for a release |
| `npm run build-exe` | Builds `dist/XR-Chess.exe` (a Node single-executable app with every game file embedded) |
| `npm run build-apk` | Builds and signs `dist/XR-Chess.apk` without Gradle (needs a JDK and the Android SDK) |
| `npm run bot-arena` | Plays the bots against each other to check their strength |
| `npm run import-puzzles` / `build-lessons` | Imports the lichess puzzles (needs `lichess_db_puzzle.csv.zst` next to the repo) and builds and verifies the lessons |
| `node tools/capture-screenshots.mjs` | Recreates the screenshots in this README with headless Chrome |

<details>
<summary><b>Project structure</b></summary>

```
public/            The app itself (vanilla JavaScript ES modules, no framework, no build step)
  js/pages/        One module per screen: game, review, puzzles, lessons, analysis...
  js/review.js     Move classification, accuracy and coach comments
  js/botplayer.js  How the bots choose their moves
  js/engine.js     Stockfish 19 (WebAssembly) in a Web Worker
  data/            lichess puzzles (levels + 53 themes) and 234 lessons (verified by tools/)
desktop/           Entry point of the Windows .exe
android/           Android shell: a WebView that serves the app from inside the APK
tools/             Build scripts: exe, apk, puzzles, lessons, bot arena, screenshots
tests/             node --test suite
server.js          Small static server for running in the browser
```
</details>

---

## 🔒 Privacy

XR Chess never sends your data anywhere. There are no analytics, no trackers and no accounts. Playing on the same Wi-Fi connects the two devices directly: the app listens only while a table is open, accepts only local network addresses, and shares just your name and the moves. The only internet access is the updater: when the app opens it reads the latest release information from this GitHub repository, and downloads a new version only when you press *Install*. Your games, ratings and settings live only in your browser's or app's local storage. In the Android app the game page itself is blocked from the network; only the updater and same-Wi-Fi play use the network.

---

## 🙏 Credits & licenses

XR Chess's own code is available under the **[Apache License 2.0](LICENSE-APACHE)**. The app as a whole (web build, .exe and APK) bundles Stockfish, so it is distributed under the **[GNU GPL v3.0 or later](LICENSE)**, the same license as Stockfish. See [NOTICE](NOTICE) for exactly which files fall under which license.

- [Stockfish 19](https://stockfishchess.org) by the Stockfish developers, via the [stockfish.js](https://github.com/nmrugg/stockfish.js) WebAssembly build: GPL-3.0
- [chess.js](https://github.com/jhlywa/chess.js) by Jeff Hlywa: BSD-2-Clause
- *cburnett* pieces by Colin M.L. Burnett: CC BY-SA 3.0. The *gold*, *wood* and *shadow* sets are recolored from them.
- *staunty* pieces by sadsnake1, via [cm-chessboard](https://github.com/shaack/cm-chessboard): CC BY-NC-SA 4.0
- 35 more piece sets from [lichess.org](https://github.com/lichess-org/lila), each under its own license (GPL, AGPL, MIT, Apache 2.0, CC0, CC BY, CC BY-SA, CC BY-NC-SA, freeware): see [assets/pieces/LICENSES.md](assets/pieces/LICENSES.md) for every set and author.
- 12 piece sets (Obsidian, Ruby, Sapphire, Emerald, Coral, Mint, Mustard, Origami, Medallion and variants) are original to XR Chess, generated by `tools/gen-pieces.mjs`.
- The 37 bot portraits are original cartoons drawn in code (`tools/bot-art.mjs`) and rendered by `tools/gen-bots.mjs`. Same license as the project.
- The textured board images are generated procedurally by `tools/gen-boards.mjs` and are distributed with the app under GPL-3.0-or-later.
- Puzzles from the [lichess.org open database](https://database.lichess.org/#puzzles): CC0. Imported with `npm run import-puzzles`.
- [flag-icons](https://github.com/lipis/flag-icons): MIT
- The *Opera Game* (Morphy vs. the Duke of Brunswick and Count Isouard, 1858) shown in the screenshots is in the public domain.

---

<sub>
XR Chess is an independent hobby project. It is <b>not affiliated with, endorsed by or connected to Chess.com</b>; "Chess.com" is a trademark of its owner and is mentioned here only for comparison. Chess.com plan features and prices were checked in November 2026 and may change: see Chess.com's own <a href="https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me">membership page</a> for current details.
</sub>
