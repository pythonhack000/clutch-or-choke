import { COLORS } from './tokens'

export interface SeamOptions {
  readonly cx: number
  readonly startY: number
  readonly endY: number
  readonly bend: number // -1.0 to +1.0
  readonly u: number
}

/**
 * Draws the vertical seam between LEFT and RIGHT halves, bending toward the louder side.
 */
export function drawSeam(
  ctx: CanvasRenderingContext2D,
  options: SeamOptions
): void {
  const { cx, startY, endY, bend, u } = options
  const maxOffset = u * 7
  const offsetX = Math.max(-maxOffset, Math.min(maxOffset, bend * maxOffset))

  ctx.save()
  ctx.strokeStyle = COLORS.hairline
  ctx.lineWidth = Math.max(1.5, u * 0.25)
  ctx.lineCap = 'round'

  ctx.beginPath()
  ctx.moveTo(cx, startY)
  // Smooth cubic bezier curve bending at the center
  ctx.bezierCurveTo(
    cx + offsetX,
    startY + (endY - startY) * 0.35,
    cx + offsetX,
    startY + (endY - startY) * 0.65,
    cx,
    endY
  )
  ctx.stroke()

  ctx.restore()
}
