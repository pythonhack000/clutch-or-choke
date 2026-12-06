# Clutch or Choke: rules for the agent

Clutch or Choke is a crowd game for a Cloud9 / JetBrains event booth: the crowd in front of one screen
splits into LEFT and RIGHT, each side calls what a pro did in a real clutch moment, and the side that
matched the pro scores. The full design is in docs/DESIGN.md ("Shared decisions" and "Game A").
Read it before any task. Every screen follows docs/STYLE.md exactly (colours, type, copy, layout, motion).

## Stack
- Plain TypeScript, Vite, Canvas 2D, Web Audio. No game engine, no UI framework.
- No network at runtime. Everything ships in the build and is cached by a service worker.
- Input is the keyboard only: LEFT side A S D F, RIGHT side H J K L (arcade buttons type these keys).
- Tests: Vitest. Game logic lives in pure modules under src/game/ and is tested without a canvas.

## Rules
- Keep logic and rendering apart: src/game/* has no DOM or canvas access; src/render/* only draws.
- Pure functions, no mutation of inputs. Time is passed in, never read from Date.now() inside logic.
- Named constants for every tuning value in src/game/tuning.ts.
- Moments come from data/moments.json. Never commit raw GRID data, coordinates, team or player names.
- The map is an original schematic of zones. Never use Riot Games, VALORANT or League of Legends assets, map art, agent names or UI.
- English for all code, comments and UI text.
- One task, one small change. Run `npm test` and `npm run build` before you finish; both must pass.
