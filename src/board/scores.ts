import type { Side } from '../game/tuning'
import type { Score, Streak } from '../game/match'

export interface DayScores {
  readonly dayKey: string
  readonly leftWins: number
  readonly rightWins: number
  readonly draws: number
  readonly bestStreak: number
  readonly totalMatches: number
  readonly sidesBeatPro: number
  readonly totalProSides: number
  readonly updatedAtMs: number
}

export interface MatchOutcome {
  readonly winner: Side | 'draw'
  readonly score?: Score
  readonly bestStreak?: Streak | number
  readonly proScore?: number
}

/**
 * Formats a Date object into a local day key: YYYY-MM-DD.
 */
export function formatDayKey(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Gets the day key for a given Date or timestamp in milliseconds.
 */
export function getDayKey(dateOrMs: Date | number = 0): string {
  const date = typeof dateOrMs === 'number' ? new Date(dateOrMs) : dateOrMs
  return formatDayKey(date)
}

/**
 * Creates an empty DayScores record for a given day key.
 */
export function createEmptyDayScores(
  dayKey: string,
  nowMs: number = 0
): DayScores {
  return {
    dayKey,
    leftWins: 0,
    rightWins: 0,
    draws: 0,
    bestStreak: 0,
    totalMatches: 0,
    sidesBeatPro: 0,
    totalProSides: 0,
    updatedAtMs: nowMs,
  }
}

/**
 * Pure reducer: records a finished match into the day scores,
 * updating win counts, the day's best streak, match count, and pro comparisons.
 */
export function recordMatch(
  current: DayScores,
  match: MatchOutcome,
  nowMs: number = 0
): DayScores {
  const matchStreak =
    typeof match.bestStreak === 'number'
      ? match.bestStreak
      : match.bestStreak
        ? Math.max(match.bestStreak.left, match.bestStreak.right)
        : 0

  const safeStreak = Math.max(0, Math.floor(matchStreak))

  let sidesBeatPro = current.sidesBeatPro ?? 0
  let totalProSides = current.totalProSides ?? 0

  if (match.proScore !== undefined && match.score) {
    const leftBeat = match.score.left > match.proScore
    const rightBeat = match.score.right > match.proScore
    sidesBeatPro += (leftBeat ? 1 : 0) + (rightBeat ? 1 : 0)
    totalProSides += 2
  }

  return {
    dayKey: current.dayKey,
    leftWins: current.leftWins + (match.winner === 'left' ? 1 : 0),
    rightWins: current.rightWins + (match.winner === 'right' ? 1 : 0),
    draws: current.draws + (match.winner === 'draw' ? 1 : 0),
    bestStreak: Math.max(current.bestStreak, safeStreak),
    totalMatches: current.totalMatches + 1,
    sidesBeatPro,
    totalProSides,
    updatedAtMs: nowMs,
  }
}

/**
 * Pure function: resets day scores to zero for the given day key.
 */
export function clearDayScores(
  dayKey: string,
  nowMs: number = 0
): DayScores {
  return createEmptyDayScores(dayKey, nowMs)
}
