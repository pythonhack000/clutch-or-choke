# Clutch or Choke

A crowd game for one screen at an esports booth. The crowd splits into a left half and a right half,
each half calls how a pro's clutch ended, and the reveal shows the real ending, the pro's own call and
Junie's read of the odds.

Built for the Cloud9 x JetBrains "Sky's The Limit" hackathon, category 3 (Event Mini Game).

- Play: https://pythonhack000.github.io/clutch-or-choke/
- Second screen: https://pythonhack000.github.io/clutch-or-choke/board.html
- How it was built with Junie: [AI_SHOWCASE.md](AI_SHOWCASE.md)

The online build uses a sample pack of 12 hand-written moments. At the booth the game reads a pack of
real pro clutches extracted locally from GRID data (see below), which is never committed or published.

## A match

1. Any key starts a match of five moments, under two minutes.
2. Each moment shows a 1 vs N clutch: opponents left, time left, spike state, an original map name.
3. For 10 seconds each side mashes its four keys. The most pressed key is that side's call; the seam
   between the halves leans toward the louder side.
4. The card flips: the real ending, the pro's call if a pro recorded one, and Junie's read
   ("pros win 1 vs 2 after the plant 44% of the time").
5. The side that called more endings wins and names its crew in three letters.
6. The second screen keeps the day: matches won per side, best streak, best crews, sides that beat
   the pro.

## Controls

| Key | What it does |
|---|---|
| A S D F | Left side: wins the fight, spike decides, goes down, saves |
| H J K L | Right side: the same four calls |
| Any key | Start a match from the attract screen |
| M | Mute or unmute |
| Ctrl+Shift+O | Operator: record a pro run. The pro calls the next five moments alone, then signs with initials. The crowd then plays the same moments against those calls. Press it twice in a row on the attract screen to clear the pro run |
| Ctrl+Shift+R, then Y | Operator: clear today's tally. Any other key cancels |

Cheap USB arcade buttons that type these letters work without any setup.

## Running at a booth

One PC, two windows, no network needed after the first load.

```
npm install
npm run build
npm run preview          # serves dist on http://localhost:4173
```

- Main screen: `http://localhost:4173/`
- Second screen: `http://localhost:4173/board.html`

Both windows share IndexedDB and talk over BroadcastChannel, so the board updates the moment a match
ends. A service worker caches the game, the board, the sounds and the fonts, so the booth keeps
running if the Wi-Fi drops.

Kiosk launch (Chrome, one command per screen):

```bash
google-chrome --kiosk --app=http://localhost:4173/ --window-position=0,0 \
  --autoplay-policy=no-user-gesture-required --no-first-run
google-chrome --kiosk --app=http://localhost:4173/board.html --window-position=1920,0 --no-first-run
```

On macOS use `/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome` instead of `google-chrome`.

## Real pro moments from GRID data

`tools/extract-moments.py` reads a local copy of the hackathon's GRID starter data from outside this
repository and writes `public/moments.local.json`, which is gitignored. It keeps only the facts the
card needs (opponents, time left, spike state, the clutcher's side, the ending) and aggregate win rates
for Junie's read. No player or team names, no coordinates, no raw events.

```
python3 tools/extract-moments.py --data-dir ../stl-hackathon-2026-grid-starter
python3 tools/test_extract_moments.py
```

When the file is present the game uses it and the attract screen says "Pro moments from real matches";
otherwise it falls back to the sample pack.

## Development

```
npm run dev      # http://localhost:5173
npm test         # Vitest, 193 tests
npm run build
```

Plain TypeScript, Vite, Canvas 2D and Web Audio. Game logic is pure and lives in `src/game/`;
`src/render/` only draws. Design: [docs/DESIGN.md](docs/DESIGN.md), style: [docs/STYLE.md](docs/STYLE.md),
the task list Junie built from: [docs/TASKS.md](docs/TASKS.md).

## Credits and licence

Sounds by Kenney (CC0), fonts Big Shoulders (OFL), see [CREDITS.md](CREDITS.md). Code under the MIT
licence.
