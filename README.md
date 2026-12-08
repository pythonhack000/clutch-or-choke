# Clutch or Choke

A crowd game for one screen at the Cloud9 booth. The screen replays a real Cloud9 VALORANT round from
VCT. The moment a Cloud9 player is the last one alive, the replay stops, the whole crowd calls how it
ends by mashing keys, and then the round plays out.

Built for the Cloud9 x JetBrains "Sky's The Limit" hackathon, category 3 (Event Mini Game).
Its sister game is [Peek](https://github.com/pythonhack000/peek), a solo reaction drill; the booth
launcher in this repository opens both.

- Play (demo rounds): https://pythonhack000.github.io/clutch-or-choke/
- Booth launcher: https://pythonhack000.github.io/clutch-or-choke/hub.html
- Second screen: https://pythonhack000.github.io/clutch-or-choke/?board
- Video (real rounds from the booth build): https://youtu.be/Y3xCIzM_z6c
- How it was built with AI (Junie, WebStorm inspections, Claude Code): [AI_SHOWCASE.md](AI_SHOWCASE.md)

**About the data.** At the booth the game plays real rounds extracted locally from the GRID data of the
hackathon. Its licence does not allow publishing that data, so the public page plays made-up demo rounds
in exactly the same format (two invented maps, invented teams and players, simulated movement). The odds
shown are aggregate results over 883 real pro clutches, which the licence allows to publish. To play the
real rounds, build locally from your own copy of the data (below).

## A match

1. The replay starts: every player on a top-down map, with their gun, health and abilities (smoke,
   flash, wall, recon, fire, dash, heal). A caster line calls the action.
2. The moment one player is alone, everything freezes: **STOP**. A question appears, with points
   from how often pros really pull it off. Five kinds rotate through a match: does the player clutch it,
   how many more kills, who dies next, does the player survive, is the spike defused.
3. For 10 seconds everyone presses the key under their answer. The most pressed answer is the crowd's call.
4. The round plays out. Right calls score their points.
5. After five moments the crowd gets a score, a QR code with a phone card, and a place on the board.

**Play the pro.** A Cloud9 player or a host records a run first (Ctrl+Shift+O). Every crowd after that
plays the same moments against the pro's calls, and the second screen keeps the day's score:
"PRO 3 : 2 CROWDS".

## Controls

| Key | What it does |
|---|---|
| Any key | Start a match |
| A S D F / H J K L | Answer keys. With two answers the left four pick the first, the right four the second. With three or four answers A/H, S/J, D/K, F/L pick them in order |
| Tab | Back to the booth launcher (when opened from it) |
| Ctrl+Shift+O | Operator: record a pro run, then type 3 initials and Enter |
| Ctrl+Shift+X | Operator: clear the pro run |

Cheap USB arcade buttons that type these letters work without any setup.

## Run it

```bash
npm ci
npm run build          # dist/index.html: one file with code, font, model, music and the demo pack
npm test               # unit tests
npm run test:e2e       # plays a pro run and a full crowd match in Chromium (npx playwright install chromium once)
```

`dist/index.html` runs straight from the disk, no server and no internet, so the booth PC can run it from
a USB stick. Open `dist/index.html?board` on a second screen; both windows stay in sync.

### Real rounds from the GRID data

```bash
git clone https://github.com/cloud9esports/stl-hackathon-2026-grid-starter ../stl-hackathon-2026-grid-starter
npm run pack:local     # writes data/pack.local.json (git-ignored)
npm run build:local    # dist/index.html with the real rounds
```

`tools/build-pack.py` finds every 1 vs N clutch in the VALORANT feeds, rebuilds each map from where
players walked and where shots flew, and keeps the round around the clutch. `npm run check:data` fails if
anything built from the data is tracked by git; run it before every push.

### Booth launcher with both games

Build Peek too and put the two `dist` folders side by side as `clutch-or-choke/` and `peek/`, then open
`clutch-or-choke/hub.html`. Keys 1 and 2 pick a game, Tab inside a game comes back.

## Credits and licence

Code: MIT. Assets and fonts: see [CREDITS.md](CREDITS.md). Match data is provided by GRID. VALORANT is a
trademark of Riot Games, Inc. This project is not endorsed by Riot Games; it shows no Riot art, map, agent
or ability names, and no player photos.
