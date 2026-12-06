export interface Viewport {
  readonly width: number
  readonly height: number
  readonly u: number
  readonly dpr: number
}

/**
 * Resizes the canvas backing buffer for devicePixelRatio and scales the 2D context.
 * Returns the CSS dimensions and standard scale unit `u = height / 100`.
 */
export function resizeCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D
): Viewport {
  const dpr = Math.max(1, window.devicePixelRatio || 1)
  const rect = canvas.getBoundingClientRect()
  const width = rect.width || window.innerWidth || 1280
  const height = rect.height || window.innerHeight || 720

  const bufferWidth = Math.floor(width * dpr)
  const bufferHeight = Math.floor(height * dpr)

  if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
    canvas.width = bufferWidth
    canvas.height = bufferHeight
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  const u = height / 100

  return {
    width,
    height,
    u,
    dpr,
  }
}

/**
 * Checks if the user prefers reduced motion.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  }
  return false
}
