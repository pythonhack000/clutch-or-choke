# Clutch or Choke: build tasks

Each task is one Junie run. After every run `npm test` and `npm run build` must pass before the change
is committed. Design: docs/DESIGN.md (Game A). Rules: .junie/guidelines.md.

## The idea in one screen

The big screen shows a real pro moment: one player left alive against two or more. The crowd in front
of the screen is split: LEFT presses A S D F, RIGHT presses H J K L. In 10 seconds each side calls how
the moment ends:

| Key (LEFT / RIGHT) | Call | True when |
|---|---|---|
| A / H | CLUTCH: wins the fight | the lone player's team wins by eliminating the opponents |
| S / J | CLUTCH: the spike decides | the lone player's team wins by spike detonation, defuse or time |
| D / K | CHOKE: goes down | the lone player's team loses and the lone player dies |
| F / L | SAVE: survives, gives up the round | the lone player's team loses and the lone player is alive at the end |

The side whose call matches the real ending scores a point. A match is 5 moments, about 2 minutes.

## Game logic (pure, tested)

1. **Moments.** `src/game/moment.ts`: types and a validator.
   `Moment = {id, map, clutcherSide: 'attack' | 'defense', opponents: 2..5, spikePlanted: boolean,
   timeLeftS: number, ending: 'fight' | 'spike' | 'choke' | 'save', label: string}`.
   `parseMoments(json: unknown): Moment[]` rejects anything malformed with a clear error.
   `map` is a name from our own made-up map list in `src/game/maps.ts` (6 original names, e.g.
   "Harbor", "Foundry"); never a real game's map name. Add `public/moments.sample.json` with 12
   hand-written sample moments covering all four endings and labelled "Sample moment". Tests for the
   validator, including every rejection.
2. **Tuning.** `src/game/tuning.ts`: moments per match 5; intro 3 000 ms; vote 10 000 ms;
   reveal 5 000 ms; final screen 10 000 ms; keys for LEFT `a s d f` and RIGHT `h j k l` mapped to the
   endings in the table above in that order.
3. **Votes.** `src/game/vote.ts`: `createTally()`, `press(tally, key, repeat: boolean)`,
   `sideCall(tally, side): Ending | null`. Each key press counts one vote for its side and ending;
   auto-repeat presses (held keys) are ignored. A side's call is the ending with the most votes; a tie
   at the top or no votes gives null. Tests for mapping, repeats, ties and empty sides.
4. **Match.** `src/game/match.ts`: a pure reducer over phases `intro | vote | reveal | final`.
   `createMatch(moments, seed)` picks 5 moments with a seeded shuffle (no repeats within a match),
   `tick(state, nowMs)` moves through the phases on the tuning timings, `keyPress(state, key, repeat)`
   counts votes only in the vote phase. On reveal each side whose call equals the moment's ending gets
   1 point and extends its streak; a wrong or empty call resets that side's streak. The final phase
   names the winner (or a draw). Tests drive a full match with a fixed seed and scripted presses.

## Game on screen

5. **Renderer.** `src/render/`: the screen is split down the middle, LEFT in #2fa7ff and RIGHT in
   #ff5a5f, on a dark navy background. Top centre: the moment card (map name, "1 vs N", spike planted
   or not, time left) and a simple schematic: N enemy dots against 1 dot, an original spike icon.
   Each half shows its four calls with their keys and live vote bars. Reveal: the true ending
   highlighted, each side marked RIGHT CALL or WRONG CALL, the score and streaks. Scale for
   devicePixelRatio.
6. **Game loop and screens.** `src/main.ts`: requestAnimationFrame loop over the match reducer.
   Attract screen with "Press any key to start" and the two key groups; intro; vote with a big
   countdown; reveal; final screen with the winning side, returning to attract after 10 s. Keyboard
   only. Keep screen flow in `src/game/flow.ts` with tests. Moments load from
   `/moments.local.json` if it exists, otherwise from `/moments.sample.json`, and the attract screen
   says which ("Sample moments" or "Pro moments").
7. **Sound.** `src/audio/sfx.ts`: Web Audio synthesised tick for the last 3 vote seconds, a reveal
   sting, a cheer for a right call and a low buzz for a wrong one. No audio files. M toggles mute.

## Booth

8. **Scores and the board.** `src/board/` like Cloud Burst: a pure module (day key, today's LEFT vs
   RIGHT match wins, best streak of the day, with tests) and IndexedDB + BroadcastChannel
   "clutch-or-choke-scores". `board.html` shows today's LEFT vs RIGHT tally and the best streak in
   large type, updating live.
9. **Operator key and offline.** Ctrl+Shift+R clears today's tally after a confirm on the canvas
   (press Y). A hand-written service worker caches the build for offline use. README section
   "Running at a booth" (kiosk flags, two windows, arcade buttons that type the keys, operator key).

## Pro moments from GRID data (local only)

10. **Extractor.** `tools/extract-moments.py` (Python 3, standard library plus the `zstd` command
    line tool). It reads a local clone of the GRID starter repository from `STL_DATA_DIR`
    (default `../stl-hackathon-2026-grid-starter`), never from inside this repo, and writes
    `public/moments.local.json`, which is git-ignored. The file holds only moment facts in the
    `Moment` format: no player, team or tournament names, no IDs, no coordinates, no raw events.
    The detection rules are in "Extractor notes" below. Tests in `tools/test_extract_moments.py`
    use a small synthetic feed written by hand in the test, never real data.

### Extractor notes

- Feeds are `val/events_{seriesId}_grid.jsonl.zst`; one JSON envelope per line with `events[]`.
  Event `type` is `{actor.type}-{action}-{target.type}`.
- A round starts at `game-started-round` and ends at `team-won-round`; the winning team is the
  actor and `actor.stateDelta.round.winType` is one of `opponentEliminated`, `bombExploded`,
  `bombDefused`, `timeExpired`.
- Players: build the roster of each game from the first event whose `actor.state.teams[].players`
  (or any player state with `teamId`) lists them; every player is alive at round start.
  Deaths: target of `player-killed-player` and `player-teamkilled-player`, actor of
  `player-selfkilled-player`. `player-selfrevived-player` brings the actor back.
- A moment starts at the first death in a round after which one team has exactly 1 player alive and
  the other has 2 or more. Record the opponents alive, whether the spike is planted
  (`player-completed-plantBomb` earlier in the round), the clutcher's side from the player's
  `state.side`, and time left: 100 s minus the seconds since the round's freeze time ended
  (`round-ended-freezetime`), or 45 s minus the seconds since the plant if planted, from
  `occurredAt`.
- Ending: clutcher's team won by `opponentEliminated` gives `fight`; won by any other winType gives
  `spike`; lost with the clutcher dead gives `choke`; lost with the clutcher alive gives `save`.
- Skip rounds with an invalid session (`meta/games.csv` `session_valid` False).
- Options: `--series N` (how many feeds to scan, newest first from `val/series.csv`),
  `--per-ending N` (cap per ending so the pack stays balanced).
