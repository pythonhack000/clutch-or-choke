# Clutch or Choke

A crowd game for an esports event booth: two sides of the crowd call the pro's play.

Built for the Cloud9 x JetBrains "Sky's The Limit" hackathon, category 3 (Event Mini Game).
Work in progress.

## Run

```
npm install
npm run dev
```

## Running at a booth

### 1. Two-window setup
- **Main screen (Screen 1):** Open `http://localhost:5173/` (or the production build) for the main crowd game.
- **Leaderboard (Screen 2):** Open `http://localhost:5173/board` (or `/board.html`) on a side display or banner. Scores sync instantly via `BroadcastChannel` and `localStorage`.

### 2. Chrome / Chromium Kiosk Mode
Launch Chrome with kiosk flags for dedicated, full-screen booth displays:

```bash
google-chrome --kiosk --noerrdialogs --disable-infobars --check-for-update-interval=31536000 --disable-pinch --overscroll-history-navigation=0 --autoplay-policy=no-user-gesture-required http://localhost:5173/
```

### 3. Controls & Arcade Buttons
The game is controlled entirely by keyboard inputs configured on arcade buttons:
- **Left side:** `A` (Wins the fight), `S` (Spike decides), `D` (Goes down), `F` (Saves)
- **Right side:** `H` (Wins the fight), `J` (Spike decides), `K` (Goes down), `L` (Saves)
- **Mute / Unmute audio:** `M`
- **Start match (Attract screen):** Any key

### 4. Operator Reset Key
- Press `Ctrl+Shift+R` (or `Cmd+Shift+R` on macOS) to bring up the operator reset confirmation dialog.
- Press `Y` to clear today's win/loss tally.
- Press any other key to cancel.

### 5. Offline Operation
- All assets, fonts, sounds (`/sfx/*.mp3`), and HTML pages are cached locally by a service worker.
- Once loaded, the game works 100% offline without network connectivity.

## License

MIT
