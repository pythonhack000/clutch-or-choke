# Clutch or Choke: rules for coding agents

Clutch or Choke replays a real Cloud9 VALORANT round on one booth screen, stops when a Cloud9 player is
the last one alive, lets the crowd call how it ends, then plays it out. README.md explains a match.

## Stack
- Plain JavaScript modules in src/, bundled by esbuild (tools/build.mjs) into one offline HTML file.
- three.js for the top-down replay, GSAP for interface motion, Web Audio for music and synthesised sound.
- Tests: `node --test tests/` for logic, `npm run test:e2e` plays the built game in Chromium.

## Rules
- Never read, copy or commit the GRID data or anything built from it (data/pack.local.json, *.zst, *.jsonl).
  The public build uses data/demo-pack.json, made by tools/make-demo-pack.py. Run `npm run check:data`
  before finishing.
- No Riot Games art, map, agent or ability names, and no player photos. Abilities show as generic kinds.
- Named constants for tuning values. Logic that can be tested without a browser lives in its own module.
- English for code, comments and interface text. Run `npm test` and `npm run build`; both must pass.
