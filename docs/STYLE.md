# Clutch or Choke: style

Every screen follows this file.

## Direction

- **Product.** A crowd game for a Cloud9 x JetBrains booth: the crowd in front of one screen splits in
  two, and each half calls how a real pro moment, one player against several, ends.
- **Character.** Loud, tense, fair.
- **World.** An arena at night: the Cloud9 JetStream palette (the official Cloud9 x JetBrains IDE
  theme), a scoreboard, a spike timer running down.
- **Moments.** Two. The seam: the line between the halves bends toward the side that is pressing
  harder, live, like a rope in a tug of war. The reveal: the moment card turns over to show the real
  ending, and the half that called it floods with its colour for one beat.
- **Signature.** Physical keycaps. Every call is drawn as the real key a player presses
  (A S D F on the left, H J K L on the right), in that side's colour. Nothing else uses keycaps.

## Colour

| Token | Hex | Use |
|---|---|---|
| night | #0A0E14 | background |
| raised | #111820 | the moment card, keycaps at rest |
| hairline | #1A2332 | borders, the scoreboard grid |
| text | #D4E4F7 | primary text |
| text-2 | #AECBEB | secondary text |
| muted | #4A6580 | muted text, a wrong call |
| left | #00D4FF | LEFT side: keycaps, bars, flood |
| right | #FF6B6B | RIGHT side: keycaps, bars, flood |
| spike | #E2B55A | spike icon and the time left, nothing else |

Side colours appear only on their own half. No gradients between them, no glows, no neon outlines.
The flood on reveal is a flat fill of the side colour at 18% opacity.

## Type

- **Big Shoulders Display** for figures, calls and the score; **Big Shoulders Text** for sentences.
  Bundled from `@fontsource` so the booth needs no network. Weights 500 and 700 (700 only for the
  score and the countdown).
- Let `u = height / 100`: countdown 22u, score 12u, calls 5u, moment facts 4u, notes 2.8u minimum.
- Sentence case. No letter-spaced caps labels. No middle-dot meta strings: each moment fact is its own
  chip on the card.

## Copy

- Calls (same on both sides): "Wins the fight", "Spike decides", "Goes down", "Saves, gives up the
  round".
- Moment card facts: "1 vs 3", "Spike planted" or "Spike not planted", "0:28 left", map name.
- Reveal: "He won the fight" style is not allowed (no player names, no gender): "Won the fight",
  "The spike decided", "Went down", "Saved".
- Junie's read, under the card at reveal: "Junie's read: pros win 1 vs 3 after the plant 14% of the time"
  from aggregate statistics only.

## Layout

```
+------------------------------------------------------------------+
|  LEFT 2                    0:07                         RIGHT 1  |
|                   +-----------------------+                      |
|                   | 1 vs 3  Spike planted |                      |
|                   | 0:28 left   Harbor    |                      |
|                   |   (schematic dots)    |                      |
|                   +-----------------------+                      |
|  [A] Wins the fight   ===      )      [H] Wins the fight  =====   |
|  [S] Spike decides    =====    )      [J] Spike decides   ==      |
|  [D] Goes down        =        (      [K] Goes down       ======  |
|  [F] Saves            ==       (      [L] Saves           =       |
+------------------------------------------------------------------+
                              ^ the seam bends toward the louder side
```

- The halves mirror each other; the card and the countdown own the centre.
- Vote bars grow from the keycaps outward. Numbers on the bars are vote counts in tabular figures.

## Motion

- The seam follows the vote share with a short ease (200 ms). The card turns over on reveal (400 ms).
  The countdown ticks; the last 3 seconds scale up slightly with the tick sound.
- One easing curve `cubic-bezier(0.2, 0.8, 0.2, 1)`. No looping glows or pulses.
- Attract loop: the keycaps light up in turn and the seam sways as if a crowd were voting, with the
  line "Left side presses A S D F. Right side presses H J K L. Press any key to start."
- Respect `prefers-reduced-motion`.
