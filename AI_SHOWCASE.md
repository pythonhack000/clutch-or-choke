# How Clutch or Choke was built with AI

The game was built twice, both times by AI agents with a human directing and play testing.

- **Version 1** (November 2026): a 2D schematic with two crowd halves, written task by task by Junie,
  the JetBrains coding agent. Its 16 commits are marked "Task N by Junie". How that loop worked is below.
- **Version 2** (December 2026, this code): play testing showed v1 was hard to follow from across a
  booth, so the game was rebuilt as a 3D replay of the real round, written by Claude Code (Anthropic's
  coding agent) in one long session driven by the owner's feedback, with new features added by Junie
  through the same gated loop as v1.

## Version 2: building by watching

1. **Feedback in plain words.** The owner played each build and said what was wrong in one line: "I don't
   see why he ran there", "they shoot through walls", "why does everyone have the same rifle". Each line
   became a change.
2. **Measure before fixing.** "They shoot through walls" became a script that counts every shot in the
   pack whose line crosses a wall (14%), then a fix (walls rebuilt from where shots flew, not only where
   players walked) and the same count again (1%, the rest are real wallbangs, now drawn dashed).
3. **Bots play every build.** Playwright scripts play a pro run and a full crowd match, screenshot every
   screen and fail on any page error. The agent reads the screenshots like a reviewer and fixes what
   reads badly from three metres away (text overlapping, tiny icons, a repeated question).
4. **The licence as a hard rule.** The agent read the GRID licence and kept the data out of git: the real
   pack is built locally and ignored, the public page uses generated demo rounds, and
   `npm run check:data` blocks a push that tracks anything built from the data.


## Version 2 with Junie

The v1 loop came back for v2: `tools/run-task.sh` sends one task to the Junie CLI and commits it only if
`npm test` and `npm run build` pass (one retry with the failure output; a staged GRID data file blocks the
commit). The real GRID pack was moved out of the working copy before Junie ran, so the agent never saw it.

| Task | What Junie built | Commit |
|---|---|---|
| 1 | `crowdStreaks()` in `src/score.js` with tests, and the crowd's streak against the pro on the board | "crowd streaks against the pro on the board" |
| 2 | `splitLine()` in `src/split.js` with tests, and how the crowd split its presses on the result screen | "how the crowd voted on the result screen" |
| 3 | Every finding from WebStorm's inspections (below), with tests for the new card encoding | "fix the WebStorm inspection findings" |

All three passed the gate on the first try. Review then caught two things the tests did not: the split
line also showed in the pro's run, where one person presses once ("CLUTCH 100%"); it now shows in crowd
matches only. And in task 3 Junie followed a false positive: WebStorm reads
`Number.toLocaleString('en-US')` as a call with too many arguments, and dropping the locale would print
scores with the separators of whatever machine runs the booth. That line was put back by hand.

## WebStorm finds, Junie fixes

WebStorm's code inspections run headless over the whole project
(`inspect.sh . .idea/inspectionProfiles/Project_Default.xml out -format json`, profile committed in
`.idea`). The report is read like a review: real problems become one Junie task with the exact file,
line and expected fix; false positives (three.js example imports it cannot resolve, CSS classes added
from JavaScript) are left alone. What it found here:

- **A visible bug.** The STOP word's entrance animation used `transform: none scale(2.4)`, which is not
  valid CSS, so the browser dropped it and the word never slammed in. It is the most important moment
  of the game.
- **Invalid HTML in the booth launcher.** Each game card is a `<button>` that held `<div>` elements.
- **A promise left unhandled** when the audio context resumes, deprecated `escape`/`unescape` in the
  phone card encoding (rewritten with `TextEncoder`, tested byte for byte against the old output so
  printed QR codes keep working), dead code and wrong argument counts.

## Version 1: one task, one Junie run

The version 1 code and documents are kept at the [`v1` tag](https://github.com/pythonhack000/clutch-or-choke/tree/v1).


1. **Design before code.** [docs/DESIGN.md](https://github.com/pythonhack000/clutch-or-choke/blob/v1/docs/DESIGN.md) says what the game is and what judges and
   a booth need. [docs/STYLE.md](https://github.com/pythonhack000/clutch-or-choke/blob/v1/docs/STYLE.md) fixes colours, type, copy and layout in units of the
   screen height, so the agent never has to guess what "looks right" means.
2. **Rules for the agent.** [.junie/guidelines.md](https://github.com/pythonhack000/clutch-or-choke/blob/v1/.junie/guidelines.md): pure logic in `src/game/`,
   drawing only in `src/render/`, named constants for every tuning value, no mutation, time passed in
   instead of read from the clock, and never any licensed GRID data in the repository.
3. **One task, one run.** [docs/TASKS.md](https://github.com/pythonhack000/clutch-or-choke/blob/v1/docs/TASKS.md) is a list of 16 small tasks, each with exact
   names, values and the tests it must add. [tools/run-task.sh](https://github.com/pythonhack000/clutch-or-choke/blob/v1/tools/run-task.sh) sends one task to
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

Junie CLI for the build tasks, WebStorm for the project and its code inspections (the `.idea` folder
and the inspection profile are committed), Claude Code for version 2, Playwright for the play tests and
the video, the Node test runner for the unit tests (Vitest in version 1).
