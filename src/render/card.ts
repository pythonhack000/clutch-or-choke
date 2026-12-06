import type { Moment } from '../game/moment'
import { drawDotSchematic, drawFactChip, roundedRect } from './primitives'
import { COLORS, FONTS, REVEAL_LABELS, easeCubicBezier } from './tokens'

export interface CardOptions {
  readonly cx: number
  readonly cy: number
  readonly width: number
  readonly height: number
  readonly moment: Moment
  readonly isReveal: boolean
  readonly revealElapsedMs: number
  readonly junieReadText: string | null
  readonly reducedMotion: boolean
  readonly u: number
}

function formatTimeLeft(seconds: number): string {
  const mins = Math.floor(seconds / 60)
  const secs = Math.floor(seconds % 60)
  return `${mins}:${secs.toString().padStart(2, '0')} left`
}

/**
 * Draws the moment card with fact chips, dot schematic, and flip-to-reveal animation.
 */
export function drawMomentCard(
  ctx: CanvasRenderingContext2D,
  options: CardOptions
): void {
  const {
    cx,
    cy,
    width,
    height,
    moment,
    isReveal,
    revealElapsedMs,
    junieReadText,
    reducedMotion,
    u,
  } = options

  const flipDuration = 400 // ms
  let scaleX = 1
  let showBackFace = false

  if (isReveal) {
    if (reducedMotion) {
      showBackFace = true
      scaleX = 1
    } else {
      const progress = Math.min(1, Math.max(0, revealElapsedMs / flipDuration))
      const eased = easeCubicBezier(progress)
      if (eased < 0.5) {
        scaleX = 1 - eased * 2
        showBackFace = false
      } else {
        scaleX = (eased - 0.5) * 2
        showBackFace = true
      }
    }
  }

  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(Math.max(0.001, scaleX), 1)

  const halfW = width / 2
  const halfH = height / 2
  const cardR = Math.max(4, u * 1.2)

  // Card Background
  ctx.fillStyle = COLORS.raised
  roundedRect(ctx, -halfW, -halfH, width, height, cardR)
  ctx.fill()

  // Card Border
  ctx.strokeStyle = COLORS.hairline
  ctx.lineWidth = Math.max(1.5, u * 0.25)
  ctx.stroke()

  if (!showBackFace) {
    // Front Face: Fact chips (2x2 grid) + Dot Schematic
    const chipPadX = u * 1.5
    const chipPadY = u * 1.4
    const chipGapX = u * 1.2
    const chipGapY = u * 0.8
    const chipW = (width - 2 * chipPadX - chipGapX) / 2
    const chipH = u * 3.6

    const chipY1 = -halfH + chipPadY
    const chipY2 = chipY1 + chipH + chipGapY
    const chipLeftX = -halfW + chipPadX
    const chipRightX = chipLeftX + chipW + chipGapX

    // Chip 1 (Row 0, Col 0): Opponents ("1 vs N")
    drawFactChip(ctx, chipLeftX, chipY1, chipW, chipH, `1 vs ${moment.opponents}`, false, u)

    // Chip 2 (Row 0, Col 1): Spike state ("Spike planted" or "Spike not planted")
    drawFactChip(
      ctx,
      chipRightX,
      chipY1,
      chipW,
      chipH,
      moment.spikePlanted ? 'Spike planted' : 'Spike not planted',
      moment.spikePlanted,
      u
    )

    // Chip 3 (Row 1, Col 0): Time left ("0:28 left")
    drawFactChip(
      ctx,
      chipLeftX,
      chipY2,
      chipW,
      chipH,
      formatTimeLeft(moment.timeLeftS),
      true,
      u
    )

    // Chip 4 (Row 1, Col 1): Map name (e.g. "Harbor")
    drawFactChip(ctx, chipRightX, chipY2, chipW, chipH, moment.map, false, u)

    // Center: Dot Schematic below chips
    const schematicCenterY = chipY2 + chipH + (halfH - (chipY2 + chipH)) / 2
    drawDotSchematic(ctx, 0, schematicCenterY, moment.opponents, moment.spikePlanted, moment.clutcherSide, u)
  } else {
    // Back Face: Reveal Outcome inside card
    const outcomeText = REVEAL_LABELS[moment.ending]

    // Title label: "Real ending"
    ctx.font = `500 ${Math.round(u * 3.2)}px ${FONTS.text}`
    ctx.fillStyle = COLORS.text2
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('Real ending', 0, -halfH + u * 4.5)

    // Main Reveal Ending in 7u type
    ctx.font = `700 ${Math.round(u * 7.0)}px ${FONTS.display}`
    ctx.fillStyle = moment.ending === 'choke' ? COLORS.muted : COLORS.text
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(outcomeText, 0, -halfH + u * 12.0)

    // Junie's read as the last line inside the card
    if (junieReadText) {
      ctx.font = `500 ${Math.round(u * 2.8)}px ${FONTS.text}`
      ctx.fillStyle = COLORS.text2
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(junieReadText, 0, halfH - u * 4.5)
    }
  }

  ctx.restore()
}
