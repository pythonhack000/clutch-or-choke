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
import { drawSeam } from './seam'
import { CALL_LABELS, COLORS, FONTS, SIZES_U } from './tokens'

export interface RenderOptions {
  readonly state: MatchState | null
  readonly reads?: readonly Read[]
  readonly isAttract?: boolean
  readonly isSamplePack?: boolean
  readonly reducedMotion?: boolean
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
    const { state, reads = [], isAttract = false, isSamplePack = false, reducedMotion = false } = options
    const nowMs = state?.nowMs ?? (typeof performance !== 'undefined' ? performance.now() : 0)

    // 1. Background
    drawBackground(ctx, width, height)

    // 2. Attract Screen
    if (isAttract || !state) {
      this.renderAttractScreen(ctx, width, height, u, nowMs, isSamplePack, reducedMotion)
      return
    }

    // 3. Match Screens (Intro, Vote, Reveal, Final)
    this.renderMatchScreen(ctx, width, height, u, state, reads, reducedMotion)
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

    // Flat 18% flood on reveal for sides that called correctly
    if (phase === 'reveal' && lastRound) {
      if (lastRound.left.correct) {
        drawSideFlood(ctx, width, height, 'left')
      }
      if (lastRound.right.correct) {
        drawSideFlood(ctx, width, height, 'right')
      }
    }

    // Header: Scores and Countdown
    this.renderHeader(ctx, width, u, state, timeRemainingMs)

    // Final Screen Overrides
    if (phase === 'final') {
      this.renderFinalScreen(ctx, width, height, u, state, timeRemainingMs)
      return
    }

    // Center Moment Card
    const cardW = Math.min(width * 0.42, u * 50)
    const cardH = u * 27
    const cardCx = width / 2
    const cardCy = u * 32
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

    // Center Seam
    const targetBend = phase === 'vote' ? seamBend(tally) : 0
    const seamBendVal = reducedMotion ? targetBend : this.smoothBend(targetBend, nowMs)

    drawSeam(ctx, {
      cx: width / 2,
      startY: u * 48,
      endY: height - u * 4,
      bend: seamBendVal,
      u,
    })

    // Lower Half: Calls and Vote Bars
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
    const topY = u * 12

    ctx.save()

    // Left Score
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = COLORS.text2
    ctx.font = `500 ${Math.round(u * 4)}px ${FONTS.display}`
    ctx.fillText('LEFT', u * 5, topY - u * 2)

    ctx.fillStyle = COLORS.left
    ctx.font = `700 ${Math.round(u * SIZES_U.score)}px ${FONTS.display}`
    ctx.fillText(String(score.left), u * 13, topY)

    // Right Score
    ctx.textAlign = 'right'
    ctx.fillStyle = COLORS.text2
    ctx.font = `500 ${Math.round(u * 4)}px ${FONTS.display}`
    ctx.fillText('RIGHT', width - u * 13, topY - u * 2)

    ctx.fillStyle = COLORS.right
    ctx.font = `700 ${Math.round(u * SIZES_U.score)}px ${FONTS.display}`
    ctx.fillText(String(score.right), width - u * 5, topY)

    // Center Countdown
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
    ctx.translate(width / 2, topY)
    ctx.scale(countdownScale, countdownScale)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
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
    const startY = u * 54
    const rowGap = u * 10
    const keycapSize = u * 5.8
    const totalLeftVotes = tally.left.fight + tally.left.spike + tally.left.choke + tally.left.save
    const totalRightVotes = tally.right.fight + tally.right.spike + tally.right.choke + tally.right.save

    // Render Left Calls: A S D F
    const leftMargin = u * 5
    const leftBarWidth = width * 0.16

    LEFT_KEYS.forEach((key, index) => {
      const ending = LEFT_KEY_BINDINGS[key]
      const y = startY + index * rowGap
      const votes = tally.left[ending]
      const isCorrectEnding = ending === currentMoment.ending
      const isReveal = phase === 'reveal'
      const isLeftCorrectCall = isReveal && lastRound?.left.call === ending && lastRound.left.correct

      // Keycap
      drawKeycap(ctx, leftMargin + keycapSize / 2, y, keycapSize, key, 'left', isLeftCorrectCall, u)

      // Call label
      ctx.save()
      ctx.font = `500 ${Math.round(u * SIZES_U.calls)}px ${FONTS.display}`
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'

      if (isReveal) {
        ctx.fillStyle = isLeftCorrectCall ? COLORS.left : isCorrectEnding ? COLORS.text : COLORS.muted
      } else {
        ctx.fillStyle = votes > 0 ? COLORS.text : COLORS.text2
      }

      ctx.fillText(CALL_LABELS[ending], leftMargin + keycapSize + u * 2, y)
      ctx.restore()

      // Vote bar
      const barX = width * 0.28
      const barY = y - u * 1.8
      drawVoteBar(ctx, barX, barY, leftBarWidth, u * 3.6, votes, totalLeftVotes, 'left', u)
    })

    // Render Right Calls: H J K L
    const rightMargin = width - u * 5
    const rightBarWidth = width * 0.16

    RIGHT_KEYS.forEach((key, index) => {
      const ending = RIGHT_KEY_BINDINGS[key]
      const y = startY + index * rowGap
      const votes = tally.right[ending]
      const isCorrectEnding = ending === currentMoment.ending
      const isReveal = phase === 'reveal'
      const isRightCorrectCall = isReveal && lastRound?.right.call === ending && lastRound.right.correct

      // Keycap
      drawKeycap(ctx, rightMargin - keycapSize / 2, y, keycapSize, key, 'right', isRightCorrectCall, u)

      // Call label
      ctx.save()
      ctx.font = `500 ${Math.round(u * SIZES_U.calls)}px ${FONTS.display}`
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'right'

      if (isReveal) {
        ctx.fillStyle = isRightCorrectCall ? COLORS.right : isCorrectEnding ? COLORS.text : COLORS.muted
      } else {
        ctx.fillStyle = votes > 0 ? COLORS.text : COLORS.text2
      }

      ctx.fillText(CALL_LABELS[ending], rightMargin - keycapSize - u * 2, y)
      ctx.restore()

      // Vote bar
      const barX = width * 0.56
      const barY = y - u * 1.8
      drawVoteBar(ctx, barX, barY, rightBarWidth, u * 3.6, votes, totalRightVotes, 'right', u)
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

    // Streaks
    ctx.font = `500 ${Math.round(u * 4)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.text2
    ctx.fillText(`Best streak: Left ${bestStreak.left} • Right ${bestStreak.right}`, cx, height * 0.64)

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

    ctx.save()

    // Title
    ctx.font = `700 ${Math.round(u * 12)}px ${FONTS.display}`
    ctx.fillStyle = COLORS.text
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('CLUTCH OR CHOKE', cx, height * 0.22)

    // Subtitle / instructions
    ctx.font = `500 ${Math.round(u * 4.2)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.text2
    ctx.fillText('Left side presses A S D F. Right side presses H J K L. Press any key to start.', cx, height * 0.34)

    // Attract Keycap Wave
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
    const keycapSize = u * 6.5
    const totalKeycapsWidth = allKeys.length * (keycapSize + u * 2)
    let keyX = cx - totalKeycapsWidth / 2 + keycapSize / 2

    allKeys.forEach((item, idx) => {
      const isLit = idx === activeIndex
      drawKeycap(ctx, keyX, height * 0.52, keycapSize, item.key, item.side, isLit, u)
      keyX += keycapSize + u * 2
    })

    // Swaying Seam
    const seamBendAmount = reducedMotion ? 0 : Math.sin(nowMs / 800) * 0.45
    drawSeam(ctx, {
      cx,
      startY: height * 0.62,
      endY: height * 0.82,
      bend: seamBendAmount,
      u,
    })

    // Pack Status Indicator
    const packText = isSamplePack ? 'Sample moments' : 'Pro moments from real matches'
    ctx.font = `500 ${Math.round(u * 3)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.muted
    ctx.textAlign = 'center'
    ctx.fillText(packText, cx, height * 0.90)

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
