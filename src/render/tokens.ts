import type { Ending } from '../game/moment'

export type { Ending }

export const ENDINGS_ORDER: readonly Ending[] = ['fight', 'spike', 'choke', 'save']

export const COLORS = {
  night: '#0A0E14',
  raised: '#111820',
  hairline: '#1A2332',
  text: '#D4E4F7',
  text2: '#AECBEB',
  muted: '#4A6580',
  left: '#00D4FF',
  right: '#FF6B6B',
  spike: '#E2B55A',
  floodLeft: 'rgba(0, 212, 255, 0.18)',
  floodRight: 'rgba(255, 107, 107, 0.18)',
  seam: 'rgba(174, 203, 235, 0.45)',
} as const

export const FONTS = {
  display: '"Big Shoulders Display", sans-serif',
  text: '"Big Shoulders Text", sans-serif',
} as const

/**
 * Base sizing in units of `u = height / 100`
 */
export const SIZES_U = {
  countdown: 14,
  score: 12,
  calls: 4.2,
  keycap: 7.5,
  keycapLetter: 4.5,
  barHeight: 1.6,
  momentFacts: 4,
  schematicDotRadius: 1.8,
  revealEnding: 7.0,
  revealProLine: 4.2,
  revealJunieRead: 3.4,
  notes: 2.8,
  seamWidth: 0.8,
  attractTitle: 12.0,
  attractSubtitle: 3.6,
  attractKeycap: 9.0,
  attractStart: 3.6,
  attractPack: 2.8,
} as const

/**
 * Back face of the moment card, in u from the card's top edge. Shared by the layout and the drawing.
 * Junie's read may take two lines.
 */
export const REVEAL_U = {
  padX: 2,
  titleTop: 2.0,
  titleHeight: 3.2,
  endingTop: 6.0,
  endingHeight: 7.2,
  proTop: 14.1,
  junieTop: 19.4,
  junieLinePitch: 3.7,
  junieMaxLines: 2,
} as const

export const CALL_LABELS: Record<Ending, string> = {
  fight: 'Wins the fight',
  spike: 'Spike decides',
  choke: 'Goes down',
  save: 'Saves',
} as const

export const REVEAL_LABELS: Record<Ending, string> = {
  fight: 'Won the fight',
  spike: 'The spike decided',
  choke: 'Went down',
  save: 'Saved',
} as const

/**
 * Evaluates the cubic bezier curve (0.2, 0.8, 0.2, 1) for a given progress t in [0, 1].
 */
export function easeCubicBezier(t: number): number {
  const clamped = Math.max(0, Math.min(1, t))
  // Solve for x(t) = (1-s)^3*0 + 3*(1-s)^2*s*x1 + 3*(1-s)*s^2*x2 + s^3*1 = t
  // With x1 = 0.2, x2 = 0.2, y1 = 0.8, y2 = 1.0
  const x1 = 0.2
  const x2 = 0.2
  const y1 = 0.8
  const y2 = 1.0

  // Standard Newton-Raphson approximation
  let s = clamped
  for (let i = 0; i < 5; i++) {
    const currentX = 3 * (1 - s) * (1 - s) * s * x1 + 3 * (1 - s) * s * s * x2 + s * s * s
    const dx = 3 * (1 - s) * (1 - s) * x1 + 6 * (1 - s) * s * (x2 - x1) + 3 * s * s * (1 - x2)
    if (Math.abs(currentX - clamped) < 1e-5 || Math.abs(dx) < 1e-5) break
    s = s - (currentX - clamped) / dx
  }
  s = Math.max(0, Math.min(1, s))
  return 3 * (1 - s) * (1 - s) * s * y1 + 3 * (1 - s) * s * s * y2 + s * s * s
}
