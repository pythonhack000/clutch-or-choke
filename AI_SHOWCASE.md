# How Clutch or Choke was built with Junie

16 commits in this repository were written by Junie, the JetBrains coding agent, through
its CLI. Every one of them is marked "Task N by Junie" in the commit message. The rest are the
scaffold, the design documents and the fixes found while testing the game the way a booth would run it.

## The loop

1. **Design before code.** [docs/DESIGN.md](docs/DESIGN.md) says what the game is and what judges and
   a booth need. [docs/STYLE.md](docs/STYLE.md) fixes colours, type, copy and layout in units of the
   screen height, so the agent never has to guess what "looks right" means.
2. **Rules for the agent.** [.junie/guidelines.md](.junie/guidelines.md): pure logic in `src/game/`,
   drawing only in `src/render/`, named constants for every tuning value, no mutation, time passed in
   instead of read from the clock, and never any licensed GRID data in the repository.
3. **One task, one run.** [docs/TASKS.md](docs/TASKS.md) is a list of 16 small tasks, each with exact
   names, values and the tests it must add. [tools/run-task.sh](tools/run-task.sh) sends one task to
   Junie and then gates it:
   - `npm test` and `npm run build` must pass, or Junie gets the failure output once more and is told
     to fix it without weakening the tests;
   - still red, and the change stays uncommitted for review;
   - green, and the script commits it, unless a GRID data file is staged, in which case it commits
     nothing;
   - a timeout stops a run that hangs.
4. **Review by playing.** After each batch the game was driven in a real browser by scripts and
   screenshotted. What looked wrong became the next tasks: "Fixes from the visual review" (tasks 12
   and 13) and the sampled sound pass (task 14).
5. **Ideas become tasks.** "Play the pro" (task 15) and "Best crews today" (task 16) started as ideas
   during play testing and went through the same loop.

## What the agent built

The moment model and validator, the vote tally, the match reducer, Junie's read from aggregate win
rates, the renderer, the game loop, sound, the board with its live sync, the operator key, the offline
service worker, the local GRID extractor, play the pro and best crews. 193 TypeScript tests and 9
Python tests guard it.

## What review caught

Each of these passed the tests at the time. They were found by running the game for an hour at a time
with a bot crowd and a second agent (Claude Code) reviewing the screenshots and the code, then fixed by
hand with a test that fails on the old code:

- **Ctrl+Shift+O started a normal match.** The Control key press counted as "any key". Fix: a pure
  `isGameKey` check (`src/game/keys.ts`).
- **Crews were filed under 1970.** Entries were stamped with page time, not wall clock time, so the
  board never showed them.
- **The crew name screen could stay open forever.** Every key press restarted its timer, and a crowd
  never stops pressing keys. Fix: a hard 20 s cap.
- **Audio nodes piled up on a PC without sound.** The crowd swell cleaned up in `onended`, which never
  fires when the audio clock does not run. Fix: release on a wall clock timer. Found by counting event
  listeners over a one-hour soak.
- **The extractor read every clutch as 100 s left and on attack.** In the real GRID feed the
  timestamp sits on the envelope and the side on the player state. Fix plus tests in the real feed
  shape.
- **The reveal card was too small to read from the back of a booth.** The pro's call and Junie's
  read went from 2.8 to 4.2 and 3.4 units of screen height, balanced over two lines.

## Keeping the data rules

GRID data is licensed and stays out of the repository. Before any Junie run the local moment pack is
moved out of the project, so the agent never reads real data; it built the extractor against tests
in the feed's shape. The runner refuses to commit `*.jsonl`, `*.zst`, the starter folder or
`moments.local.json`, and `.gitignore` lists them too.

## Tools

Junie CLI for the build tasks, WebStorm for the project (the `.idea` folder is committed), Playwright
for the play tests and the video, Vitest for the tests.
