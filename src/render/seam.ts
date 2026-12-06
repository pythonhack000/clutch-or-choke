import { COLORS } from './tokens'

export interface SeamOptions {
  readonly cx: number
  readonly startY: number
  readonly endY: number
  readonly bend: number // -1.0 to +1.0
  readonly u: number
  readonly halfWidth?: number
}

/**
 * Draws the vertical seam between LEFT and RIGHT halves as a quadratic curve
 * in #AECBEB at 45% opacity, shifting toward the louder side up to 18% of the half width.
 */
export function drawSeam(
  ctx: CanvasRenderingContext2D,
  options: SeamOptions
): void {
  const { cx, startY, endY, bend, u, halfWidth = cx } = options
  const maxShift = 0.18 * halfWidth
  const shift = Math.max(-maxShift, Math.min(maxShift, bend * maxShift))
  const midY = (startY + endY) / 2

  ctx.save()
  ctx.strokeStyle = COLORS.seam
  ctx.lineWidth = Math.max(1, u * 0.8)
  ctx.lineCap = 'round'

  ctx.beginPath()
  ctx.moveTo(cx, startY)
  // Quadratic bezier curve whose middle shifts by `shift` at t = 0.5
  ctx.quadraticCurveTo(cx + 2 * shift, midY, cx, endY)
  ctx.stroke()

  ctx.restore()
}

/**
 * Draws a flat background tint of up to 6% opacity on the half with more recent votes.
 */
export function drawVoteShareTint(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bend: number
): void {
  if (Math.abs(bend) < 0.001) {
    return
  }

  ctx.save()
  const halfWidth = width / 2

  if (bend < 0) {
    // Left side leads
    const share = Math.min(1, Math.abs(bend))
    const opacity = 0.06 * share
    ctx.fillStyle = `rgba(0, 212, 255, ${opacity.toFixed(4)})`
    ctx.fillRect(0, 0, halfWidth, height)
  } else {
    // Right side leads
    const share = Math.min(1, bend)
    const opacity = 0.06 * share
    ctx.fillStyle = `rgba(255, 107, 107, ${opacity.toFixed(4)})`
    ctx.fillRect(halfWidth, 0, halfWidth, height)
  }

  ctx.restore()
}
