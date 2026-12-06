import type { Side } from '../game/tuning'
import { COLORS, FONTS } from './tokens'

/**
 * Fills the canvas background with the night token.
 */
export function drawBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): void {
  ctx.fillStyle = COLORS.night
  ctx.fillRect(0, 0, width, height)
}

/**
 * Draws a flat flood fill of 18% opacity on the winning/correct side.
 */
export function drawSideFlood(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  side: Side
): void {
  ctx.fillStyle = side === 'left' ? COLORS.floodLeft : COLORS.floodRight
  if (side === 'left') {
    ctx.fillRect(0, 0, width / 2, height)
  } else {
    ctx.fillRect(width / 2, 0, width / 2, height)
  }
}

/**
 * Draws an original geometric spike icon.
 */
export function drawSpikeIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string = COLORS.spike
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = Math.max(1.5, size * 0.12)
  ctx.lineJoin = 'miter'

  const half = size / 2
  // Outer diamond
  ctx.beginPath()
  ctx.moveTo(0, -half)
  ctx.lineTo(half, 0)
  ctx.lineTo(0, half)
  ctx.lineTo(-half, 0)
  ctx.closePath()
  ctx.stroke()

  // Inner core
  const inner = size * 0.22
  ctx.beginPath()
  ctx.moveTo(0, -inner)
  ctx.lineTo(inner, 0)
  ctx.lineTo(0, inner)
  ctx.lineTo(-inner, 0)
  ctx.closePath()
  ctx.fill()

  ctx.restore()
}

/**
 * Draws a physical keycap, the signature visual element of the game.
 */
export function drawKeycap(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  label: string,
  side: Side,
  highlighted: boolean = false,
  u: number
): void {
  ctx.save()
  const sideColor = side === 'left' ? COLORS.left : COLORS.right
  const r = Math.max(3, u * 0.8)
  const half = size / 2

  // Keycap base shadow / bottom rim
  const rimOffset = Math.max(2, u * 0.4)
  ctx.fillStyle = COLORS.hairline
  roundedRect(ctx, cx - half, cy - half + rimOffset, size, size, r)
  ctx.fill()

  // Keycap top face
  ctx.fillStyle = highlighted ? COLORS.hairline : COLORS.raised
  roundedRect(ctx, cx - half, cy - half, size, size, r)
  ctx.fill()

  // Border: side colored when highlighted, hairline otherwise
  ctx.strokeStyle = highlighted ? sideColor : COLORS.hairline
  ctx.lineWidth = highlighted ? Math.max(2, u * 0.3) : Math.max(1, u * 0.15)
  ctx.stroke()

  // Keycap letter
  ctx.fillStyle = highlighted ? sideColor : COLORS.text
  ctx.font = `700 ${Math.round(size * 0.55)}px ${FONTS.display}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.toUpperCase(), cx, cy + u * 0.1)

  ctx.restore()
}

/**
 * Draws a rounded rectangle chip for moment facts.
 */
export function drawFactChip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  highlightSpike: boolean = false,
  u: number
): void {
  ctx.save()
  const r = Math.max(2, u * 0.6)

  // Chip background
  ctx.fillStyle = COLORS.hairline
  roundedRect(ctx, x, y, width, height, r)
  ctx.fill()

  // Chip text
  ctx.fillStyle = highlightSpike ? COLORS.spike : COLORS.text2
  ctx.font = `500 ${Math.round(u * 3.4)}px ${FONTS.display}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label, x + width / 2, y + height / 2 + u * 0.1)

  ctx.restore()
}

/**
 * Draws the schematic dots: N opponents (2..5) vs 1 clutcher, plus spike.
 */
export function drawDotSchematic(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  opponents: number,
  spikePlanted: boolean,
  _clutcherSide: 'attack' | 'defense',
  u: number
): void {
  ctx.save()
  const dotR = Math.max(3, u * 1.0)
  const spreadX = u * 7
  const spreadY = u * 3.5

  // Clutcher position (Left side of schematic)
  const clutcherX = cx - spreadX
  const clutcherY = cy

  // Draw Clutcher Dot (solid primary text color)
  ctx.fillStyle = COLORS.text
  ctx.beginPath()
  ctx.arc(clutcherX, clutcherY, dotR, 0, Math.PI * 2)
  ctx.fill()

  // Clutcher label '1'
  ctx.font = `700 ${Math.round(u * 2.2)}px ${FONTS.display}`
  ctx.fillStyle = COLORS.text2
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  ctx.fillText('1', clutcherX, clutcherY - dotR - u * 0.4)

  // Center: Spike icon (or neutral marker)
  if (spikePlanted) {
    drawSpikeIcon(ctx, cx, cy, u * 3.8, COLORS.spike)
  } else {
    // Subtle map zone center divider or plant site zone circle
    ctx.strokeStyle = COLORS.hairline
    ctx.lineWidth = Math.max(1, u * 0.15)
    ctx.beginPath()
    ctx.arc(cx, cy, u * 2.2, 0, Math.PI * 2)
    ctx.stroke()
  }

  // Opponents positions (Right side of schematic, spread vertically based on count)
  const oppX = cx + spreadX
  const count = Math.max(2, Math.min(5, opponents))
  const oppYs: number[] = []

  if (count === 2) {
    oppYs.push(cy - spreadY * 0.6, cy + spreadY * 0.6)
  } else if (count === 3) {
    oppYs.push(cy - spreadY, cy, cy + spreadY)
  } else if (count === 4) {
    oppYs.push(cy - spreadY * 1.2, cy - spreadY * 0.4, cy + spreadY * 0.4, cy + spreadY * 1.2)
  } else {
    oppYs.push(cy - spreadY * 1.4, cy - spreadY * 0.7, cy, cy + spreadY * 0.7, cy + spreadY * 1.4)
  }

  ctx.fillStyle = COLORS.muted
  for (const y of oppYs) {
    ctx.beginPath()
    ctx.arc(oppX, y, dotR, 0, Math.PI * 2)
    ctx.fill()
  }

  // Opponents count label
  ctx.font = `700 ${Math.round(u * 2.2)}px ${FONTS.display}`
  ctx.fillStyle = COLORS.muted
  ctx.textAlign = 'center'
  ctx.textBaseline = 'bottom'
  ctx.fillText(String(count), oppX, oppYs[0] - dotR - u * 0.4)

  ctx.restore()
}

/**
 * Draws a vote bar growing outward from the keycap row with tabular figure vote counts.
 */
export function drawVoteBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  maxWidth: number,
  height: number,
  votes: number,
  totalVotesOnSide: number,
  side: Side,
  u: number
): void {
  ctx.save()
  const sideColor = side === 'left' ? COLORS.left : COLORS.right
  const r = Math.max(2, u * 0.4)

  // Track background
  ctx.fillStyle = COLORS.raised
  roundedRect(ctx, x, y, maxWidth, height, r)
  ctx.fill()

  // Filled bar proportion
  const fraction = totalVotesOnSide > 0 ? Math.min(1, votes / Math.max(1, totalVotesOnSide)) : 0
  const fillWidth = Math.max(0, maxWidth * fraction)

  if (fillWidth > 0) {
    ctx.fillStyle = sideColor
    roundedRect(ctx, x, y, fillWidth, height, r)
    ctx.fill()
  }

  // Tabular figure vote count
  ctx.font = `700 ${Math.round(u * 3.5)}px ${FONTS.display}`
  ctx.fillStyle = votes > 0 ? COLORS.text : COLORS.muted
  ctx.textBaseline = 'middle'

  if (side === 'left') {
    ctx.textAlign = 'left'
    ctx.fillText(String(votes), x + maxWidth + u * 1.5, y + height / 2)
  } else {
    ctx.textAlign = 'right'
    ctx.fillText(String(votes), x - u * 1.5, y + height / 2)
  }

  ctx.restore()
}

/**
 * Helper to construct rounded rectangle paths.
 */
export function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}
