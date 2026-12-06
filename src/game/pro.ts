import type { Ending, Moment } from './moment'
import {
  INTRO_DURATION_MS,
  MOMENTS_PER_MATCH,
  PRO_LOCK_DURATION_MS,
  VOTE_DURATION_MS,
  getKeyBinding,
} from './tuning'
import { pickMoments, type MatchState } from './match'

export interface ProRun {
  readonly name: string
  readonly seed: number
  readonly picks: readonly (Ending | null)[]
}

export const PRO_RECORDING_PHASES = ['intro', 'vote', 'locked', 'name'] as const
export type ProRecordingPhase = (typeof PRO_RECORDING_PHASES)[number]

export interface ProRecordingState {
  readonly phase: ProRecordingPhase
  readonly momentIndex: number
  readonly moments: readonly Moment[]
  readonly currentMoment: Moment
  readonly currentPick: Ending | null
  readonly picks: readonly (Ending | null)[]
  readonly proName: string
  readonly seed: number
  readonly phaseStartedAtMs: number
  readonly nowMs: number
  readonly isCompleted: boolean
  readonly completedRun: ProRun | null
}

/**
 * Initializes a new pro recording session picking 5 moments from the seed.
 */
export function createProRecording(
  moments: readonly Moment[],
  seed: number,
  startMs: number = 0
): ProRecordingState {
  const picked = pickMoments(moments, seed, MOMENTS_PER_MATCH)
  const initialPicks: (Ending | null)[] = new Array(MOMENTS_PER_MATCH).fill(null)

  return {
    phase: 'intro',
    momentIndex: 0,
    moments: picked,
    currentMoment: picked[0],
    currentPick: null,
    picks: initialPicks,
    proName: '',
    seed,
    phaseStartedAtMs: startMs,
    nowMs: startMs,
    isCompleted: false,
    completedRun: null,
  }
}

/**
 * Handles key presses during pro recording:
 * - In 'vote' phase: any of the eight arcade keys sets the pro pick for current moment.
 * - In 'name' phase: letters/digits, backspace, and enter to finalize name (1-3 letters A-Z).
 */
export function proPress(
  state: ProRecordingState,
  rawKey: string,
  repeat: boolean
): ProRecordingState {
  if (repeat || state.isCompleted) {
    return state
  }

  const keyLower = rawKey.toLowerCase()

  // 1. In Vote phase: arcade keys (a, s, d, f, h, j, k, l) set pick
  if (state.phase === 'vote') {
    const binding = getKeyBinding(keyLower)
    if (binding) {
      return {
        ...state,
        currentPick: binding.ending,
      }
    }
    return state
  }

  // 2. In Name phase: typing 1-3 letters A-Z (or digits), backspace, enter
  if (state.phase === 'name') {
    if (keyLower === 'backspace') {
      return {
        ...state,
        proName: state.proName.slice(0, -1),
      }
    }

    if (keyLower === 'enter') {
      const trimmed = state.proName.trim().toUpperCase()
      if (trimmed.length >= 1) {
        const completedRun: ProRun = {
          name: trimmed.slice(0, 3),
          seed: state.seed,
          picks: state.picks,
        }
        return {
          ...state,
          isCompleted: true,
          completedRun,
        }
      }
      return state
    }

    if (rawKey.length === 1 && /^[a-zA-Z0-9]$/.test(rawKey)) {
      if (state.proName.length < 3) {
        return {
          ...state,
          proName: (state.proName + rawKey).toUpperCase(),
        }
      }
    }
  }

  return state
}

/**
 * Advances pro recording time and handles phase transitions.
 */
export function tickProRecording(
  state: ProRecordingState,
  nowMs: number
): ProRecordingState {
  if (state.isCompleted) {
    return state.nowMs === nowMs ? state : { ...state, nowMs }
  }

  const elapsed = Math.max(0, nowMs - state.phaseStartedAtMs)

  switch (state.phase) {
    case 'intro': {
      if (elapsed >= INTRO_DURATION_MS) {
        return {
          ...state,
          phase: 'vote',
          phaseStartedAtMs: state.phaseStartedAtMs + INTRO_DURATION_MS,
          nowMs,
          currentPick: null,
        }
      }
      return state.nowMs === nowMs ? state : { ...state, nowMs }
    }

    case 'vote': {
      if (elapsed >= VOTE_DURATION_MS) {
        const nextPicks = [...state.picks]
        nextPicks[state.momentIndex] = state.currentPick

        return {
          ...state,
          phase: 'locked',
          phaseStartedAtMs: state.phaseStartedAtMs + VOTE_DURATION_MS,
          nowMs,
          picks: nextPicks,
        }
      }
      return state.nowMs === nowMs ? state : { ...state, nowMs }
    }

    case 'locked': {
      if (elapsed >= PRO_LOCK_DURATION_MS) {
        const nextIndex = state.momentIndex + 1
        if (nextIndex < state.moments.length) {
          return {
            ...state,
            phase: 'intro',
            momentIndex: nextIndex,
            currentMoment: state.moments[nextIndex],
            currentPick: null,
            phaseStartedAtMs: state.phaseStartedAtMs + PRO_LOCK_DURATION_MS,
            nowMs,
          }
        }

        // All moments finished: enter name input phase
        return {
          ...state,
          phase: 'name',
          phaseStartedAtMs: state.phaseStartedAtMs + PRO_LOCK_DURATION_MS,
          nowMs,
          proName: '',
        }
      }
      return state.nowMs === nowMs ? state : { ...state, nowMs }
    }

    case 'name': {
      return state.nowMs === nowMs ? state : { ...state, nowMs }
    }
  }
}

/**
 * Computes pro's total score for a match (or moments array).
 */
export function proScore(
  run: ProRun,
  matchOrMoments: MatchState | readonly Moment[]
): number {
  const moments = 'moments' in matchOrMoments ? matchOrMoments.moments : matchOrMoments
  let score = 0
  const count = Math.min(run.picks.length, moments.length)

  for (let i = 0; i < count; i++) {
    const pick = run.picks[i]
    if (pick !== null && pick === moments[i].ending) {
      score++
    }
  }

  return score
}

/**
 * Computes the pro's running score up to the currently revealed moments in a match.
 */
export function proRunningScore(run: ProRun, match: MatchState): number {
  let revealedCount = 0
  if (match.phase === 'reveal') {
    revealedCount = match.momentIndex + 1
  } else if (match.phase === 'final') {
    revealedCount = match.moments.length
  } else {
    revealedCount = match.momentIndex
  }

  let score = 0
  const count = Math.min(revealedCount, run.picks.length, match.moments.length)

  for (let i = 0; i < count; i++) {
    const pick = run.picks[i]
    if (pick !== null && pick === match.moments[i].ending) {
      score++
    }
  }

  return score
}

/**
 * Compares a side's score against the pro's score.
 */
export function compareWithPro(
  sideScore: number,
  proScoreVal: number
): 'beat' | 'tied' | 'lost' {
  if (sideScore > proScoreVal) return 'beat'
  if (sideScore < proScoreVal) return 'lost'
  return 'tied'
}

/**
 * Formats side result against the pro for display on the final screen:
 * e.g. "Left beat the pro 4 to 3", "Right lost to the pro 2 to 3", or "Left tied the pro" / "Left tied the pro 3 to 3".
 */
export function formatProComparison(
  side: 'left' | 'right',
  sideScore: number,
  proScoreVal: number
): string {
  const sideName = side === 'left' ? 'Left' : 'Right'
  const comparison = compareWithPro(sideScore, proScoreVal)

  if (comparison === 'beat') {
    return `${sideName} beat the pro ${sideScore} to ${proScoreVal}`
  }
  if (comparison === 'lost') {
    return `${sideName} lost to the pro ${sideScore} to ${proScoreVal}`
  }
  return `${sideName} tied the pro ${sideScore} to ${proScoreVal}`
}
