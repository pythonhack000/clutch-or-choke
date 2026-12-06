import { type Ending, type Moment } from './moment'
import {
  MOMENTS_PER_MATCH,
  PHASE_DURATIONS_MS,
  type Side,
} from './tuning'
import { createTally, press, sideCall, type Tally } from './vote'

export const MATCH_PHASES = ['intro', 'vote', 'reveal', 'final'] as const
export type MatchPhase = (typeof MATCH_PHASES)[number]

export interface Score {
  readonly left: number
  readonly right: number
}

export interface Streak {
  readonly left: number
  readonly right: number
}

export interface RoundCall {
  readonly call: Ending | null
  readonly correct: boolean
}

export interface RoundResult {
  readonly left: RoundCall
  readonly right: RoundCall
}

export type Winner = Side | 'draw' | null

export interface MatchState {
  readonly phase: MatchPhase
  readonly momentIndex: number
  readonly moments: readonly Moment[]
  readonly currentMoment: Moment
  readonly tally: Tally
  readonly score: Score
  readonly streak: Streak
  readonly bestStreak: Streak
  readonly lastRound: RoundResult | null
  readonly winner: Winner
  readonly phaseStartedAtMs: number
  readonly nowMs: number
  readonly isEnded: boolean
}

/**
 * Deterministic pseudo-random number generator (Mulberry32).
 */
export function createRng(seed: number): () => number {
  let s = Math.floor(seed) >>> 0
  return function next(): number {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Seeded Fisher-Yates shuffle returning a new array.
 */
export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const rng = createRng(seed)
  const pool = [...items]
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const temp = pool[i]
    pool[i] = pool[j]
    pool[j] = temp
  }
  return pool
}

/**
 * Picks N moments without repetition using a seeded shuffle.
 */
export function pickMoments(
  moments: readonly Moment[],
  seed: number,
  count: number = MOMENTS_PER_MATCH
): Moment[] {
  if (moments.length < count) {
    throw new Error(
      `Cannot pick ${count} moments: only ${moments.length} provided`
    )
  }
  const shuffled = seededShuffle(moments, seed)
  return shuffled.slice(0, count)
}

function resolveWinner(score: Score): Side | 'draw' {
  if (score.left > score.right) {
    return 'left'
  }
  if (score.right > score.left) {
    return 'right'
  }
  return 'draw'
}

/**
 * Initializes a new match state with 5 shuffled moments starting in the 'intro' phase.
 */
export function createMatch(
  moments: readonly Moment[],
  seed: number,
  startMs: number = 0
): MatchState {
  const picked = pickMoments(moments, seed, MOMENTS_PER_MATCH)

  return {
    phase: 'intro',
    momentIndex: 0,
    moments: picked,
    currentMoment: picked[0],
    tally: createTally(),
    score: { left: 0, right: 0 },
    streak: { left: 0, right: 0 },
    bestStreak: { left: 0, right: 0 },
    lastRound: null,
    winner: null,
    phaseStartedAtMs: startMs,
    nowMs: startMs,
    isEnded: false,
  }
}

function advancePhase(state: MatchState, phaseEndTime: number): MatchState {
  switch (state.phase) {
    case 'intro': {
      return {
        ...state,
        phase: 'vote',
        phaseStartedAtMs: phaseEndTime,
        tally: createTally(),
      }
    }

    case 'vote': {
      const leftCall = sideCall(state.tally, 'left')
      const rightCall = sideCall(state.tally, 'right')
      const actualEnding = state.currentMoment.ending

      const leftCorrect = leftCall !== null && leftCall === actualEnding
      const rightCorrect = rightCall !== null && rightCall === actualEnding

      const newScore: Score = {
        left: state.score.left + (leftCorrect ? 1 : 0),
        right: state.score.right + (rightCorrect ? 1 : 0),
      }

      const newStreak: Streak = {
        left: leftCorrect ? state.streak.left + 1 : 0,
        right: rightCorrect ? state.streak.right + 1 : 0,
      }

      const newBestStreak: Streak = {
        left: Math.max(state.bestStreak.left, newStreak.left),
        right: Math.max(state.bestStreak.right, newStreak.right),
      }

      const lastRound: RoundResult = {
        left: { call: leftCall, correct: leftCorrect },
        right: { call: rightCall, correct: rightCorrect },
      }

      return {
        ...state,
        phase: 'reveal',
        phaseStartedAtMs: phaseEndTime,
        score: newScore,
        streak: newStreak,
        bestStreak: newBestStreak,
        lastRound,
      }
    }

    case 'reveal': {
      const nextIndex = state.momentIndex + 1
      if (nextIndex < state.moments.length) {
        return {
          ...state,
          phase: 'intro',
          momentIndex: nextIndex,
          currentMoment: state.moments[nextIndex],
          phaseStartedAtMs: phaseEndTime,
          tally: createTally(),
        }
      }

      return {
        ...state,
        phase: 'final',
        phaseStartedAtMs: phaseEndTime,
        winner: resolveWinner(state.score),
      }
    }

    case 'final': {
      return {
        ...state,
        isEnded: true,
      }
    }
  }
}

/**
 * Pure reducer step advancing match time. Transitions phases when duration thresholds are reached.
 */
export function tick(state: MatchState, nowMs: number): MatchState {
  if (state.isEnded) {
    if (nowMs === state.nowMs) return state
    return { ...state, nowMs: Math.max(state.nowMs, nowMs) }
  }

  if (nowMs < state.phaseStartedAtMs) {
    return state
  }

  let current = state

  while (!current.isEnded) {
    const duration = PHASE_DURATIONS_MS[current.phase]
    const phaseEnd = current.phaseStartedAtMs + duration

    if (nowMs < phaseEnd) {
      break
    }

    current = advancePhase(current, phaseEnd)
  }

  if (current.nowMs === nowMs && current === state) {
    return state
  }

  return {
    ...current,
    nowMs,
  }
}

/**
 * Registers a key press during the vote phase. Presses during other phases are ignored.
 */
export function keyPress(
  state: MatchState,
  key: string,
  repeat: boolean = false
): MatchState {
  if (state.phase !== 'vote' || repeat) {
    return state
  }

  const nextTally = press(state.tally, key, repeat)
  if (nextTally === state.tally) {
    return state
  }

  return {
    ...state,
    tally: nextTally,
  }
}

/**
 * Helper to get elapsed milliseconds inside the active phase.
 */
export function phaseElapsedMs(state: MatchState, nowMs: number = state.nowMs): number {
  return Math.max(0, nowMs - state.phaseStartedAtMs)
}

/**
 * Helper to get remaining milliseconds inside the active phase.
 */
export function phaseRemainingMs(state: MatchState, nowMs: number = state.nowMs): number {
  const duration = PHASE_DURATIONS_MS[state.phase]
  const elapsed = phaseElapsedMs(state, nowMs)
  return Math.max(0, duration - elapsed)
}
