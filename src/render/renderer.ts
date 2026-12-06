import type { MatchState } from '../game/match'
import type { Read } from '../game/read'
import { readFor } from '../game/read'
import { seamBend } from '../game/seam'
import {
  LEFT_KEYS,
  LEFT_KEY_BINDINGS,
  PHASE_DURATIONS_MS,
  RIGHT_KEYS,
  RIGHT_KEY_BINDINGS,
  type Side,
} from '../game/tuning'
import { drawMomentCard } from './card'
import {
  drawBackground,
  drawKeycap,
  drawSideFlood,
  drawVoteBar,
} from './primitives'
import { drawSeam, drawVoteShareTint } from './seam'
import { CALL_LABELS, COLORS, FONTS, SIZES_U } from './tokens'

export interface RenderOptions {
  readonly state: MatchState | null
  readonly reads?: readonly Read[]
  readonly isAttract?: boolean
  readonly isSamplePack?: boolean
  readonly reducedMotion?: boolean
  readonly operatorConfirm?: boolean
}

export class GameRenderer {
  private lastSeamBend: number = 0
  private lastBendUpdateMs: number = 0

  /**
   * Main render function that draws the entire frame to the canvas context.
   */
  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    u: number,
    options: RenderOptions
  ): void {
    const {
      state,
      reads = [],
      isAttract = false,
      isSamplePack = false,
      reducedMotion = false,
      operatorConfirm = false,
    } = options
    const nowMs = state?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0)

    // 1. Background
    drawBackground(ctx, width, height)

    // 2. Attract Screen or Match Screens (Intro, Vote, Reveal, Final)
    if (isAttract || !state) {
      this.renderAttractScreen(ctx, width, height, u, nowMs, isSamplePack, reducedMotion)
    } else {
      this.renderMatchScreen(ctx, width, height, u, state, reads, reducedMotion)
    }

    // 3. Operator Confirmation Dialog
    if (operatorConfirm) {
      this.renderOperatorConfirmDialog(ctx, width, height, u)
    }
  }

  private renderMatchScreen(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    u: number,
    state: MatchState,
    reads: readonly Read[],
    reducedMotion: boolean
  ): void {
    const { phase, nowMs, phaseStartedAtMs, currentMoment, tally, lastRound } = state
    const elapsedPhaseMs = Math.max(0, nowMs - phaseStartedAtMs)
    const phaseDuration = PHASE_DURATIONS_MS[phase] ?? 10_000
    const timeRemainingMs = Math.max(0, phaseDuration - elapsedPhaseMs)

    // Leading vote share background tint (up to 6% opacity on leading half during vote phase)
    const targetBend = phase === 'vote' ? seamBend(tally) : 0
    const seamBendVal = reducedMotion ? targetBend : this.smoothBend(targetBend, nowMs)

    if (phase === 'vote') {
      drawVoteShareTint(ctx, width, height, seamBendVal)
    }

    // Flat 18% flood on reveal for sides that called correctly
    if (phase === 'reveal' && lastRound) {
      if (lastRound.left.correct) {
        drawSideFlood(ctx, width, height, 'left')
      }
      if (lastRound.right.correct) {
        drawSideFlood(ctx, width, height, 'right')
      }
    }

    // Header: Scores and Countdown in 3u..17u
    this.renderHeader(ctx, width, u, state, timeRemainingMs)

    // Final Screen Overrides
    if (phase === 'final') {
      this.renderFinalScreen(ctx, width, height, u, state, timeRemainingMs)
      return
    }

    // Center Moment Card: 36% of W, 19u..47u
    const cardW = width * 0.36
    const cardH = u * 28
    const cardCx = width / 2
    const cardCy = u * 33
    const isReveal = phase === 'reveal'
    const junieRead = isReveal ? readFor(reads, currentMoment) : null

    drawMomentCard(ctx, {
      cx: cardCx,
      cy: cardCy,
      width: cardW,
      height: cardH,
      moment: currentMoment,
      isReveal,
      revealElapsedMs: elapsedPhaseMs,
      junieReadText: junieRead,
      reducedMotion,
      u,
    })

    // Center Seam from 47u (card bottom) to 100u (screen bottom)
    drawSeam(ctx, {
      cx: width / 2,
      startY: u * 47,
      endY: height,
      bend: seamBendVal,
      u,
      halfWidth: width / 2,
    })

    // Lower Half: Calls and Vote Bars in 51.5u..93u
    this.renderCallsAndVotes(ctx, width, u, state)
  }

  private renderHeader(
    ctx: CanvasRenderingContext2D,
    width: number,
    u: number,
    state: MatchState,
    timeRemainingMs: number
  ): void {
    const { score, phase } = state
    const cy = u * 10
    const margin = u * 4

    ctx.save()

    // Left Score at left edge
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = COLORS.text2
    ctx.font = `500 ${Math.round(u * 4)}px ${FONTS.display}`
    ctx.fillText('Left', margin, cy)

    ctx.fillStyle = COLORS.left
    ctx.font = `700 ${Math.round(u * SIZES_U.score)}px ${FONTS.display}`
    ctx.fillText(String(score.left), margin + u * 9, cy)

    // Right Score at right edge
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.text2
    ctx.font = `500 ${Math.round(u * 4)}px ${FONTS.display}`
    ctx.fillText('Right', width - margin, cy)

    ctx.fillStyle = COLORS.right
    ctx.font = `700 ${Math.round(u * SIZES_U.score)}px ${FONTS.display}`
    ctx.fillText(String(score.right), width - margin - u * 11, cy)

    // Center Countdown: 14u type with whole glyph height on screen within 3u..17u
    let timeText = '0:10'
    let countdownScale = 1.0

    if (phase === 'vote') {
      const secs = Math.ceil(timeRemainingMs / 1000)
      timeText = `0:${secs.toString().padStart(2, '0')}`

      // Last 3 seconds scale up slightly on the tick
      if (timeRemainingMs <= 3000 && timeRemainingMs > 0) {
        const tickProgress = ((3000 - timeRemainingMs) % 1000) / 1000
        countdownScale = 1.0 + 0.08 * (1 - tickProgress) ** 2
      }
    } else if (phase === 'intro') {
      timeText = '0:10'
    } else if (phase === 'reveal') {
      timeText = '0:00'
    }

    ctx.save()
    ctx.translate(width / 2, cy)
    ctx.scale(countdownScale, countdownScale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = phase === 'vote' && timeRemainingMs <= 3000 ? COLORS.spike : COLORS.text
    ctx.font = `700 ${Math.round(u * SIZES_U.countdown)}px ${FONTS.display}`
    ctx.fillText(timeText, 0, 0)
    ctx.restore()

    ctx.restore()
  }

  private renderCallsAndVotes(
    ctx: CanvasRenderingContext2D,
    width: number,
    u: number,
    state: MatchState
  ): void {
    const { tally, currentMoment, phase, lastRound } = state
    const startY = u * 51.5
    const rowPitch = u * 10.5
    const keycapSize = u * 7.5
    const margin = u * 4
    const labelGap = u * 1.5
    const seamX = width / 2
    const halfWidth = width / 2
    const centerMargin = 0.13 * halfWidth
    const countWidth = u * 3.6

    const totalLeftVotes = tally.left.fight + tally.left.spike + tally.left.choke + tally.left.save
    const totalRightVotes = tally.right.fight + tally.right.spike + tally.right.choke + tally.right.save

    // Render Left Calls: A S D F
    LEFT_KEYS.forEach((key, index) => {
      const ending = LEFT_KEY_BINDINGS[key]
      const rowTop = startY + index * rowPitch
      const votes = tally.left[ending]
      const isCorrectEnding = ending === currentMoment.ending
      const isReveal = phase === 'reveal'
      const isLeftCorrectCall = isReveal && lastRound?.left.call === ending && lastRound.left.correct

      // Keycap 7.5u square at outer edge
      const keycapX = margin
      const keycapY = rowTop + u * 1.25
      drawKeycap(ctx, keycapX + keycapSize / 2, keycapY + keycapSize / 2, keycapSize, key, 'left', isLeftCorrectCall, u)

      // Call label at 4.2u next to keycap
      const labelX = margin + keycapSize + labelGap
      const labelY = rowTop + u * 0.8
      ctx.save()
      ctx.font = `500 ${Math.round(u * SIZES_U.calls)}px ${FONTS.display}`
      ctx.textBaseline = 'top'
      ctx.textAlign = 'left'

      if (isReveal) {
        ctx.fillStyle = isLeftCorrectCall ? COLORS.left : isCorrectEnding ? COLORS.text : COLORS.muted
      } else {
        ctx.fillStyle = votes > 0 ? COLORS.text : COLORS.text2
      }

      ctx.fillText(CALL_LABELS[ending], labelX, labelY)
      ctx.restore()

      // Vote bar on its own line under label, 1.6u tall, ending 13% of half width before centre
      const barY = rowTop + u * 6.0
      const barTrackWidth = Math.max(u * 10, seamX - centerMargin - labelX - countWidth - u * 1.5)
      drawVoteBar(ctx, labelX, barY, barTrackWidth, u * SIZES_U.barHeight, votes, totalLeftVotes, 'left', u)
    })

    // Render Right Calls: H J K L
    RIGHT_KEYS.forEach((key, index) => {
      const ending = RIGHT_KEY_BINDINGS[key]
      const rowTop = startY + index * rowPitch
      const votes = tally.right[ending]
      const isCorrectEnding = ending === currentMoment.ending
      const isReveal = phase === 'reveal'
      const isRightCorrectCall = isReveal && lastRound?.right.call === ending && lastRound.right.correct

      // Keycap 7.5u square at outer edge
      const keycapX = width - margin - keycapSize
      const keycapY = rowTop + u * 1.25
      drawKeycap(ctx, keycapX + keycapSize / 2, keycapY + keycapSize / 2, keycapSize, key, 'right', isRightCorrectCall, u)

      // Call label at 4.2u next to keycap
      const labelRightX = width - margin - keycapSize - labelGap
      const labelY = rowTop + u * 0.8
      ctx.save()
      ctx.font = `500 ${Math.round(u * SIZES_U.calls)}px ${FONTS.display}`
      ctx.textBaseline = 'top'
      ctx.textAlign = 'right'

      if (isReveal) {
        ctx.fillStyle = isRightCorrectCall ? COLORS.right : isCorrectEnding ? COLORS.text : COLORS.muted
      } else {
        ctx.fillStyle = votes > 0 ? COLORS.text : COLORS.text2
      }

      ctx.fillText(CALL_LABELS[ending], labelRightX, labelY)
      ctx.restore()

      // Vote bar on its own line under label, 1.6u tall, starting 13% of half width after centre
      const barY = rowTop + u * 6.0
      const barTrackStartX = seamX + centerMargin + countWidth + u * 1.5
      const barTrackWidth = Math.max(u * 10, labelRightX - barTrackStartX)
      drawVoteBar(ctx, barTrackStartX, barY, barTrackWidth, u * SIZES_U.barHeight, votes, totalRightVotes, 'right', u)
    })
  }

  private renderFinalScreen(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    u: number,
    state: MatchState,
    timeRemainingMs: number
  ): void {
    const { score, winner, bestStreak } = state
    const cx = width / 2

    ctx.save()

    // Outcome Title
    let winnerTitle = 'MATCH DRAW'
    let titleColor: string = COLORS.text

    if (winner === 'left') {
      winnerTitle = 'LEFT WINS!'
      titleColor = COLORS.left
    } else if (winner === 'right') {
      winnerTitle = 'RIGHT WINS!'
      titleColor = COLORS.right
    }

    ctx.font = `700 ${Math.round(u * 14)}px ${FONTS.display}`
    ctx.fillStyle = titleColor
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(winnerTitle, cx, height * 0.38)

    // Final Score
    ctx.font = `700 ${Math.round(u * 8)}px ${FONTS.display}`
    ctx.fillStyle = COLORS.text
    ctx.fillText(`${score.left} — ${score.right}`, cx, height * 0.52)

    // Streaks (no middle dot)
    ctx.font = `500 ${Math.round(u * 4)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.text2
    ctx.fillText(`Best streak: Left ${bestStreak.left}   Right ${bestStreak.right}`, cx, height * 0.64)

    // Returning to attract note
    const returnSecs = Math.ceil(timeRemainingMs / 1000)
    ctx.font = `500 ${Math.round(u * 3)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.muted
    ctx.fillText(`Next match in ${returnSecs}s`, cx, height * 0.78)

    ctx.restore()
  }

  private renderAttractScreen(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    u: number,
    nowMs: number,
    isSamplePack: boolean,
    reducedMotion: boolean
  ): void {
    const cx = width / 2
    const leftCx = width / 4
    const rightCx = (3 * width) / 4

    ctx.save()

    // 1. Visibly split screen with 6% tint on each half
    ctx.fillStyle = 'rgba(0, 212, 255, 0.06)'
    ctx.fillRect(0, 0, cx, height)

    ctx.fillStyle = 'rgba(255, 107, 107, 0.06)'
    ctx.fillRect(cx, 0, cx, height)

    // 2. Swaying seam between them (drawn only below instruction line and above start prompt)
    const seamBendAmount = reducedMotion ? 0 : Math.sin(nowMs / 800) * 0.45
    drawSeam(ctx, {
      cx,
      startY: u * 29,
      endY: u * 81,
      bend: seamBendAmount,
      u,
      halfWidth: cx,
    })

    // 3. "Clutch or Choke" at 12u centred at the top
    ctx.font = `700 ${Math.round(u * SIZES_U.attractTitle)}px ${FONTS.display}`
    ctx.fillStyle = COLORS.text
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CLUTCH OR CHOKE', cx, height * 0.16)

    // 4. One line at 3.6u: "Split the crowd. Call how the pro's clutch ends."
    ctx.font = `500 ${Math.round(u * SIZES_U.attractSubtitle)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.text2
    ctx.fillText("Split the crowd. Call how the pro's clutch ends.", cx, height * 0.26)

    // 5. Each half shows its four keycaps at 9u in a row with "Left side" / "Right side" above them, lighting in turn
    const allKeys: { key: string; side: Side }[] = [
      { key: 'a', side: 'left' },
      { key: 's', side: 'left' },
      { key: 'd', side: 'left' },
      { key: 'f', side: 'left' },
      { key: 'h', side: 'right' },
      { key: 'j', side: 'right' },
      { key: 'k', side: 'right' },
      { key: 'l', side: 'right' },
    ]

    const activeIndex = reducedMotion ? -1 : Math.floor((nowMs / 250) % allKeys.length)
    const keycapSize = u * SIZES_U.attractKeycap
    const gap = u * 1.8
    const groupW = 4 * keycapSize + 3 * gap

    // Left side header & keycaps
    ctx.font = `500 ${Math.round(u * 4.0)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.left
    ctx.textAlign = 'center'
    ctx.fillText('Left side', leftCx, height * 0.43)

    const leftStartKeyX = leftCx - groupW / 2 + keycapSize / 2
    for (let i = 0; i < 4; i++) {
      const item = allKeys[i]
      const isLit = i === activeIndex
      const keyX = leftStartKeyX + i * (keycapSize + gap)
      drawKeycap(ctx, keyX, height * 0.54, keycapSize, item.key, item.side, isLit, u)
    }

    // Right side header & keycaps
    ctx.font = `500 ${Math.round(u * 4.0)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.right
    ctx.textAlign = 'center'
    ctx.fillText('Right side', rightCx, height * 0.43)

    const rightStartKeyX = rightCx - groupW / 2 + keycapSize / 2
    for (let i = 0; i < 4; i++) {
      const item = allKeys[4 + i]
      const isLit = 4 + i === activeIndex
      const keyX = rightStartKeyX + i * (keycapSize + gap)
      drawKeycap(ctx, keyX, height * 0.54, keycapSize, item.key, item.side, isLit, u)
    }

    // 6. "Press any key to start" at 3.6u near the bottom
    ctx.font = `500 ${Math.round(u * SIZES_U.attractStart)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.text
    ctx.textAlign = 'center'
    ctx.fillText('Press any key to start', cx, height * 0.84)

    // 7. "Sample moments" at 2.8u under it
    const packText = isSamplePack ? 'Sample moments' : 'Pro moments from real matches'
    ctx.font = `500 ${Math.round(u * SIZES_U.attractPack)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.muted
    ctx.fillText(packText, cx, height * 0.90)

    ctx.restore()
  }

  private renderOperatorConfirmDialog(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    u: number
  ): void {
    ctx.save()

    // 1. Semi-transparent dark backdrop scrim
    ctx.fillStyle = 'rgba(10, 14, 20, 0.85)'
    ctx.fillRect(0, 0, width, height)

    // 2. Centered dialog box
    const boxW = Math.min(width * 0.72, u * 74)
    const boxH = u * 28
    const boxX = (width - boxW) / 2
    const boxY = (height - boxH) / 2
    const cx = width / 2

    // Background panel: raised
    ctx.fillStyle = COLORS.raised
    ctx.fillRect(boxX, boxY, boxW, boxH)

    // Border: hairline
    ctx.strokeStyle = COLORS.hairline
    ctx.lineWidth = Math.max(1, Math.round(u * 0.25))
    ctx.strokeRect(boxX, boxY, boxW, boxH)

    // Header badge: Operator
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = COLORS.spike
    ctx.font = `700 ${Math.round(u * 2.8)}px ${FONTS.display}`
    ctx.fillText('OPERATOR RESET', cx, boxY + u * 5)

    // Main Question
    ctx.fillStyle = COLORS.text
    ctx.font = `700 ${Math.round(u * 5.2)}px ${FONTS.display}`
    ctx.fillText("CLEAR TODAY'S TALLY?", cx, boxY + u * 11)

    // Primary Action instruction
    ctx.fillStyle = COLORS.text2
    ctx.font = `500 ${Math.round(u * 3.4)}px ${FONTS.text}`
    ctx.fillText('Press Y to confirm reset', cx, boxY + u * 17.5)

    // Cancel instruction
    ctx.fillStyle = COLORS.muted
    ctx.font = `500 ${Math.round(u * 2.8)}px ${FONTS.text}`
    ctx.fillText('Press any other key to cancel', cx, boxY + u * 22.5)

    ctx.restore()
  }

  private smoothBend(targetBend: number, nowMs: number): number {
    if (this.lastBendUpdateMs === 0) {
      this.lastSeamBend = targetBend
      this.lastBendUpdateMs = nowMs
      return targetBend
    }

    const dt = Math.max(0, Math.min(200, nowMs - this.lastBendUpdateMs))
    this.lastBendUpdateMs = nowMs
    const alpha = Math.min(1, dt / 200)
    this.lastSeamBend = this.lastSeamBend + (targetBend - this.lastSeamBend) * alpha
    return this.lastSeamBend
  }
}

/**
 * Singleton renderer instance.
 */
export const renderer = new GameRenderer()
