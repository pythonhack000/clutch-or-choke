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

5. **Junie's read.** `src/game/read.ts`: aggregate pro win rates by situation, the only statistics
   shown from data. The moments file becomes `{ moments: Moment[], reads: Read[] }` with
   `Read = {opponents: 2..5, spikePlanted: boolean, clutcherSide, wins: number, rounds: number}`;
   `parseMoments` accepts it (and still accepts a bare array for old files, with no reads).
   `readFor(reads, moment): string | null` returns e.g.
   "Junie's read: pros win 1 vs 3 after the plant 14% of the time" (wording in docs/STYLE.md "Copy"),
   or null when fewer than 20 rounds back the number. Add plausible reads to
   `public/moments.sample.json` (they are sample figures and the attract screen says the pack is a
   sample). Tests.
6. **Renderer.** `src/render/`, following docs/STYLE.md exactly: colour tokens, Big Shoulders type
   bundled from `@fontsource/big-shoulders-display` and `@fontsource/big-shoulders-text`, sizes from
   `u = height / 100`, the mirrored layout, keycaps as the signature, the seam that bends toward the
   side with more votes in the last 2 seconds (pure function `seamBend(tallyLeft, tallyRight)` in
   `src/game/seam.ts` with tests), the moment card with fact chips and a dot schematic (N dots
   against 1, an original spike icon), the reveal card turn and the flat 18% flood on the side that
   called it. Scale for devicePixelRatio. Draw helpers stay small.
7. **Game loop and screens.** `src/main.ts`: requestAnimationFrame loop over the match reducer.
   Attract screen as in docs/STYLE.md "Motion" (keycaps lighting in turn, the seam swaying, the one
   line of instructions); intro; vote with the big countdown; reveal with Junie's read; final screen
   with the winning side, returning to attract after 10 s. Keyboard only, the mouse cursor hidden.
   Keep screen flow in `src/game/flow.ts` with tests. Moments load from `/moments.local.json` if it
   exists, otherwise `/moments.sample.json`; the attract screen says "Sample moments" or
   "Pro moments from real matches".
8. **Sound.** `src/audio/sfx.ts`: Web Audio synthesised tick for the last 3 vote seconds, a reveal
   sting, a cheer swell for a right call and a low buzz for a wrong one. No audio files. M toggles mute.

## Booth

9. **Scores and the board.** `src/board/` like Cloud Burst: a pure module (day key, today's LEFT vs
   RIGHT match wins, best streak of the day, with tests) and IndexedDB + BroadcastChannel
   "clutch-or-choke-scores". `board.html` shows today's LEFT vs RIGHT tally and the best streak in
   large type, updating live.
10. **Operator key and offline.** Ctrl+Shift+R clears today's tally after a confirm on the canvas
   (press Y). A hand-written service worker caches the build for offline use. README section
   "Running at a booth" (kiosk flags, two windows, arcade buttons that type the keys, operator key).

## Pro moments from GRID data (local only)

11. **Extractor.** `tools/extract-moments.py` (Python 3, standard library plus the `zstd` command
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
- Real map names are never written: map each real map to one of the names in `src/game/maps.ts`
  with a fixed lookup table in the script.
- The extractor also writes `reads`: wins and rounds for every (opponents, spikePlanted, side)
  situation seen across the scanned feeds.
- Skip rounds with an invalid session (`meta/games.csv` `session_valid` False).
- Options: `--series N` (how many feeds to scan, newest first from `val/series.csv`),
  `--per-ending N` (cap per ending so the pack stays balanced).

## Fixes from the visual review

12. **Layout and signature fixes.** All sizes in `u = height / 100`, `W` = width. No text may overlap
    a bar, another text or the seam at 16:9 and 16:10 (add a pure layout module
    `src/render/layout.ts` that returns every rectangle, with tests that check no rectangles
    overlap at 1920x1080, 1600x900 and 1680x1050).
    - Top bar 3u..17u: "Left" and its score at the left edge, "Right" and its score at the right
      edge, the countdown centred at 14u type with its whole glyph height on screen.
    - Moment card: centred, 36% of W wide, 19u..47u. Facts are four separate chips in a 2x2 grid
      (no "·" anywhere on any screen). The schematic below them with dots of radius 1.8u.
      On reveal the card shows "Real ending", the ending in 7u type, and Junie's read as the last
      line inside the card.
    - Calls: 51u..93u, four rows of 10u. Each row: a keycap 7.5u square (letter 4.5u) at the outer
      edge, the label at 4.2u next to it, and the vote bar on its own line under the label, 1.6u
      tall, running from the label start to 4u before the seam, with the count at its end.
    - The fourth call's label is "Saves" on both sides (STYLE copy: "Saves" means the lone player
      stays alive and gives up the round, the usual esports meaning).
    - The seam: a band 0.8u wide in #AECBEB at 45% opacity from the card bottom to the screen
      bottom, drawn as a quadratic curve whose middle shifts toward the side with more votes in the
      last 2 seconds, up to 18% of the half width. The half with more recent votes gets a flat
      background tint of its side colour at up to 6% opacity, scaled by its share.
    - Attract: the screen is visibly split: left half tinted #00D4FF at 6%, right half #FF6B6B at
      6%, the seam swaying between them. "Clutch or Choke" at 12u centred at the top, then one
      line at 3.6u: "Split the crowd. Call how the pro's clutch ends." Each half shows its four
      keycaps at 9u in a row with "Left side" / "Right side" above them, lighting in turn. "Press
      any key to start" at 3.6u near the bottom, "Sample moments" at 2.8u under it.
    Update docs/STYLE.md copy for "Saves" and keep every behaviour and test.
13. **Second review fixes.**
    - The seam never crosses text. On attract it is drawn only below the instruction line and above
      "Press any key to start", or the texts get a background panel in the night colour; pick the
      first. In the vote and reveal phases the bars and counts end 13% of the half width before the
      centre, and the seam's maximum bend is 10% of the half width, so the seam can never touch a
      count. Add the seam's swept area to the layout overlap tests.
    - Schematic: opponent dots in one row (or two rows for 4-5) spaced 4.4u apart, never touching.
    - "Left" and "Right" in sentence case next to the scores.
14. **Sampled sound effects.** Use the CC0 files in `public/sfx/` (see CREDITS.md): `start.mp3` when
    a match starts, `vote.mp3` on each counted vote (at most one play per 60 ms, volume 0.35),
    `tick.mp3` for each of the last 3 vote seconds, `reveal.mp3` when the card turns, `right.mp3`
    for a side's right call and `wrong.mp3` for a wrong one. Decode them once into AudioBuffers
    after the first key press. Keep the synthesised crowd swell layered under `right.mp3`. M still
    toggles mute. Remove the other synthesised sounds.

## Crowd vs pro

15. **Play the pro.** A pro (for example a Cloud9 player at the booth) records picks for one match,
    then the crowd plays that same match against the pro.
    - Pure logic in `src/game/pro.ts` with tests: `ProRun = {name: string (1-3 letters A-Z), seed:
      number, picks: (Ending | null)[]}` (one pick per moment, 5 picks), `createProRecording(moments,
      seed)`, `proPress(state, key, repeat)` (any of the eight keys sets the pro's pick for the
      current moment to that key's ending; the last press in the vote phase counts),
      `proScore(run, match)` and `compareWithPro(sideScore, proScore): 'beat' | 'tied' | 'lost'`.
    - Ctrl+Shift+O on the attract screen starts a pro recording: the same intro and vote timings,
      a "Pro picks" header instead of the scores, no vote bars and no reveal (each moment shows only
      "Pick locked" after the vote) so the crowd does not learn the endings. At the end the pro
      types 1-3 letters (A-Z, Backspace, Enter) and the run is saved next to the tally (IndexedDB),
      replacing any earlier one. Ctrl+Shift+O pressed twice in a row on attract with no match in
      between clears it.
    - While a pro run exists, every match uses its seed (so the crowd sees the pro's moments), the
      attract screen adds "Play the pro: V1C" at 3.6u, the top bar shows "Pro" and the pro's running
      score centred under the countdown, and on reveal the card's last line before Junie's read is
      "V1C called: Goes down" (muted #4A6580 when wrong, #D4E4F7 when right). The final screen
      shows each side's result against the pro: "Left beat the pro 4 to 3", "Right lost to the pro
      2 to 3", or "tied the pro".
    - The board (board.html) shows "Play the pro: V1C" and today's count "Sides that beat the pro:
      N of M" while a pro run exists. The operator clear (Ctrl+Shift+R) keeps the pro run.
    - Add the new rectangles (pro score, pro line on the card, final lines) to the layout overlap
      tests at 1920x1080, 1600x900 and 1680x1050. README "Running at a booth" gets the pro steps.
16. **Best crews today.** Individual players cannot be told apart on one shared keyboard, so the
    board ranks crews: the side that wins a match names itself.
    - Pure logic in `src/board/crews.ts` with tests: `CrewEntry = {name: string (1-3 chars A-Z or
      0-9), side: 'left' | 'right', correct: number (0..5), beatPro: boolean, at: number}`;
      `topCrewsToday(entries, dayKey, limit = 5)` sorted by `correct` descending, then by `beatPro`
      first, then by the earlier `at`; entries from other days are ignored.
    - After the final screen of a match with a winner (not a draw, and not a pro recording), a
      "Name your crew" screen in the winning side's colour: "Left side won. Type a crew name" at 5u,
      three letter slots at 9u, "Enter to save" at 2.8u. Letters A-Z and digits 0-9, Backspace,
      Enter. Any other key is ignored. It saves after Enter, or after 10 s without a key press it
      returns to attract without saving (no "???" entries). Vote keys are ordinary letters here.
      Keep the flow pure in `src/game/flow.ts` with tests for: draw skips it; Enter saves; timeout
      saves nothing; a pro recording never shows it.
    - Persist entries next to the tally (IndexedDB, BroadcastChannel "clutch-or-choke-scores").
      Ctrl+Shift+R clears today's crews with the tally; the pro run stays.
    - board.html: a "Best crews today" list between the halves and the footer: rank, crew name,
      "4 of 5" in tabular figures, the side's colour on the name, and "beat the pro" in muted text
      when true. At most 5 rows, at 4u, sentence case, no cards or badges, following docs/STYLE.md.
      Hidden when there are no entries.
    - Add the crew screen rectangles to the layout overlap tests at 1920x1080, 1600x900 and
      1680x1050. README "Running at a booth" mentions the crew names.
