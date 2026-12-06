# Cloud9 x JetBrains "Sky's The Limit": two booth games (Category 3)

Deadline: Jan 12 2027 11:00 PT (Jan 13 00:00 Dushanbe). Rules: cloud9.devpost.com/rules and /details/submission-specifics.

## Why
Category 3 wants a fast booth mini game for Cloud9 and JetBrains events. Judges check a complete loop
(start, play, end screen with score) and booth readiness (clean reset between players, responsive under
sustained play). Extras that score: a mechanic that trains a real gamer skill, and a local live leaderboard
on a second monitor that works without Wi-Fi. Two substantially different games, two submissions.

## Shared decisions (both games)
- Plain TypeScript, Vite, Canvas 2D, Web Audio for sound. No engine, no network at runtime.
- Offline first: a service worker caches the whole game; after one load it runs with no network.
- Second monitor: open `/board` in a second window on the same machine. The game and the board talk over
  BroadcastChannel and keep scores in IndexedDB, so the leaderboard needs no Wi-Fi. Daily board resets at
  local midnight; an all-time top 3 stays.
- Booth mode: attract loop when idle, every session resets all state, a 10 s end screen returns to attract.
  A hidden operator key (Ctrl+Shift+R) clears the day. Kiosk launch notes in the README.
- Original names, art and sound. No Riot assets, maps, agents, logos or UI copies.
- Built in WebStorm with JetBrains Air (agent) and Junie where useful; `.idea` and the agent folders are
  committed as evidence. AI_SHOWCASE.md in each repo for the Best AI-Powered Workflow Story bonus.
- Public demo on GitHub Pages; repo public with an MIT licence.

## Game A: Clutch or Choke (crowd game)
the crowd in front of the screen splits into parts; each part calls what the pro should do;
the part that matched the pro wins.

- Two sides, LEFT and RIGHT. Each side has four options mapped to keys (LEFT: A S D F, RIGHT: H J K L);
  cheap USB arcade buttons that type those keys work out of the box.
- A round: the big screen shows a real pro clutch situation as a schematic on an original, made-up map
  (zones, not real map art): "1 v 2, 0:25 left, spike down at B". 10 s vote with live bars per side.
  Options: HOLD, PEEK, RETAKE / DEFUSE, SAVE (exact set chosen per moment from the data).
- Reveal: dots animate what the pro actually did, then CLUTCH or CHOKE. A side that matched scores;
  bonus when the side also called the outcome.
- Session: 5 moments, about 2 minutes, final screen with the winning side; board keeps the day's best
  "calls in a row".
- Data (licence-driven): GRID data may not be committed or published, except aggregate
  results. A local script (`tools/extract-moments`) reads the GRID starter repo from outside the project
  and writes only moment facts: situation (alive counts, time, spike state), zone names of our own
  schematic, the pro's action category and the outcome. No coordinates, no team or player names, no
  raw events. The output file is generated, small, and reviewed before commit. If the licence reading is
  in doubt, the fallback is a hand-written moment pack inspired by the data.

## Game B: Cloud Burst (solo aim and reaction)
- 45 s drill, mouse only. Clouds appear anywhere on screen with a shrinking life time; flick and click to
  burst them. Score per hit = base x reaction bonus (faster is more) x flick bonus (longer jump from the
  last hit is more); misses break the combo.
- End screen: score, average reaction in ms, accuracy, best flick, and a 3-letter arcade name; the daily
  board shows on the second monitor at once.
- The skill is real: reaction time and flick accuracy, the two numbers aim trainers measure.
- Difficulty ramps every 15 s; a calm first 5 s so anyone can start without a tutorial.

## Non-goals
- No accounts, no online leaderboard, no phones, no analytics.
- No 3D, no reproduction of any Riot game screen.

## Anti-goals (failure even if it "works")
- Any network dependency at the booth.
- Any GRID-derived file in git that is not an aggregate result.
- A session longer than 3 minutes or one that needs explaining.
