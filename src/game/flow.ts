import type { Moment } from './moment'
import { createMatch, keyPress, tick, type MatchState } from './match'
import {
  createProRecording,
  proPress,
  proScore,
  tickProRecording,
  type ProRecordingState,
  type ProRun,
} from './pro'
import { CREW_NAME_MAX_LENGTH, CREW_NAME_MAX_OPEN_MS, CREW_NAME_TIMEOUT_MS } from './tuning'
import type { CrewEntry } from '../board/crews'

export type FlowScreen = 'attract' | 'match' | 'pro_recording' | 'crew_name'

export interface CrewEntryState {
  readonly side: 'left' | 'right'
  readonly name: string
  readonly correct: number
  readonly beatPro: boolean
  readonly phaseStartedAtMs: number
  readonly lastInteractionMs: number
}

export interface FlowState {
  readonly screen: FlowScreen
  readonly match: MatchState | null
  readonly proRecording: ProRecordingState | null
  readonly crewEntry: CrewEntryState | null
  readonly pendingCrewSave: CrewEntry | null
  readonly proRun: ProRun | null
  readonly nowMs: number
  readonly operatorConfirm?: boolean
  readonly proClearArmed?: boolean
}

/**
 * Creates the initial flow state starting on the attract screen.
 */
export function createFlow(
  initialNowMs: number = 0,
  initialProRun: ProRun | null = null
): FlowState {
  return {
    screen: 'attract',
    match: null,
    proRecording: null,
    crewEntry: null,
    pendingCrewSave: null,
    proRun: initialProRun,
    nowMs: initialNowMs,
    operatorConfirm: false,
    proClearArmed: false,
  }
}

/**
 * Sets the operator confirmation prompt active/inactive.
 */
export function setOperatorConfirm(flow: FlowState, active: boolean): FlowState {
  return {
    ...flow,
    operatorConfirm: active,
  }
}

/**
 * Sets or updates the active pro run.
 */
export function setProRun(flow: FlowState, proRun: ProRun | null): FlowState {
  return {
    ...flow,
    proRun,
    proClearArmed: false,
  }
}

/**
 * Returns whether the operator confirmation dialog is currently active.
 */
export function isOperatorConfirmActive(flow: FlowState): boolean {
  return Boolean(flow.operatorConfirm)
}

/**
 * Transitions from attract into a new match with the given moments and PRNG seed.
 * If a pro run exists, uses the pro run's seed so the crowd sees the pro's moments.
 */
export function startMatchFlow(
  flow: FlowState,
  moments: readonly Moment[],
  seed: number,
  nowMs: number
): FlowState {
  const effectiveSeed = flow.proRun ? flow.proRun.seed : seed
  const match = createMatch(moments, effectiveSeed, nowMs)
  return {
    ...flow,
    screen: 'match',
    match,
    proRecording: null,
    crewEntry: null,
    pendingCrewSave: null,
    proClearArmed: false,
    nowMs,
  }
}

/**
 * Starts a pro recording session or clears an existing pro run if shortcut was pressed twice in a row.
 */
export function startProRecordingFlow(
  flow: FlowState,
  moments: readonly Moment[],
  seed: number,
  nowMs: number
): FlowState {
  // If a pro run exists and shortcut was armed by a previous press on attract with no match in between -> clear it!
  if (flow.proRun && flow.proClearArmed) {
    return {
      ...flow,
      screen: 'attract',
      match: null,
      proRecording: null,
      crewEntry: null,
      pendingCrewSave: null,
      proRun: null,
      proClearArmed: false,
      nowMs,
    }
  }

  const recording = createProRecording(moments, seed, nowMs)
  return {
    ...flow,
    screen: 'pro_recording',
    match: null,
    proRecording: recording,
    crewEntry: null,
    pendingCrewSave: null,
    proClearArmed: Boolean(flow.proRun),
    nowMs,
  }
}

/**
 * Cancels an in-progress pro recording and returns to the attract screen.
 */
export function cancelProRecordingFlow(flow: FlowState, nowMs: number): FlowState {
  return {
    ...flow,
    screen: 'attract',
    proRecording: null,
    crewEntry: null,
    pendingCrewSave: null,
    nowMs,
  }
}

/**
 * Advances the flow state to the given timestamp.
 */
export function tickFlow(flow: FlowState, nowMs: number): FlowState {
  if (flow.screen === 'attract') {
    return {
      ...flow,
      match: null,
      proRecording: null,
      crewEntry: null,
      pendingCrewSave: null,
      nowMs,
    }
  }

  if (flow.screen === 'crew_name') {
    if (!flow.crewEntry) {
      return {
        ...flow,
        screen: 'attract',
        match: null,
        proRecording: null,
        crewEntry: null,
        pendingCrewSave: null,
        nowMs,
      }
    }

    const idleMs = nowMs - flow.crewEntry.lastInteractionMs
    const openMs = nowMs - flow.crewEntry.phaseStartedAtMs
    if (idleMs >= CREW_NAME_TIMEOUT_MS || openMs >= CREW_NAME_MAX_OPEN_MS) {
      // 10 s without a name change, or 20 s in all: return to attract without saving
      return {
        ...flow,
        screen: 'attract',
        match: null,
        proRecording: null,
        crewEntry: null,
        pendingCrewSave: null,
        nowMs,
      }
    }

    return {
      ...flow,
      nowMs,
    }
  }

  if (flow.screen === 'pro_recording') {
    if (!flow.proRecording) {
      return {
        ...flow,
        screen: 'attract',
        proRecording: null,
        crewEntry: null,
        pendingCrewSave: null,
        nowMs,
      }
    }

    const nextRecording = tickProRecording(flow.proRecording, nowMs)
    if (nextRecording.isCompleted && nextRecording.completedRun) {
      return {
        ...flow,
        screen: 'attract',
        proRun: nextRecording.completedRun,
        proRecording: null,
        crewEntry: null,
        pendingCrewSave: null,
        proClearArmed: false,
        nowMs,
      }
    }

    return {
      ...flow,
      proRecording: nextRecording,
      nowMs,
    }
  }

  if (!flow.match) {
    return {
      ...flow,
      screen: 'attract',
      match: null,
      crewEntry: null,
      pendingCrewSave: null,
      nowMs,
    }
  }

  const nextMatch = tick(flow.match, nowMs)

  if (nextMatch.isEnded) {
    // If there is a winner (not a draw and not pro recording), transition to crew name screen
    if (nextMatch.winner === 'left' || nextMatch.winner === 'right') {
      const winningSide = nextMatch.winner
      const correct = nextMatch.score[winningSide]
      const proScoreVal = flow.proRun ? proScore(flow.proRun, nextMatch) : null
      const beatPro = proScoreVal !== null ? correct > proScoreVal : false

      return {
        ...flow,
        screen: 'crew_name',
        match: null,
        crewEntry: {
          side: winningSide,
          name: '',
          correct,
          beatPro,
          phaseStartedAtMs: nowMs,
          lastInteractionMs: nowMs,
        },
        pendingCrewSave: null,
        nowMs,
      }
    }

    // Draw -> return to attract screen
    return {
      ...flow,
      screen: 'attract',
      match: null,
      crewEntry: null,
      pendingCrewSave: null,
      nowMs,
    }
  }

  return {
    ...flow,
    screen: 'match',
    match: nextMatch,
    nowMs,
  }
}

/**
 * Handles a key press in the current flow state.
 */
export function keyPressFlow(
  flow: FlowState,
  key: string,
  repeat: boolean,
  moments: readonly Moment[],
  seed: number,
  nowMs: number
): FlowState {
  if (flow.operatorConfirm) {
    return { ...flow, nowMs }
  }

  if (flow.screen === 'crew_name') {
    if (!flow.crewEntry || repeat) {
      return { ...flow, nowMs }
    }

    const keyLower = key.toLowerCase()

    if (keyLower === 'backspace') {
      return {
        ...flow,
        crewEntry: {
          ...flow.crewEntry,
          name: flow.crewEntry.name.slice(0, -1),
          lastInteractionMs: nowMs,
        },
        nowMs,
      }
    }

    if (keyLower === 'enter') {
      const trimmed = flow.crewEntry.name.trim().toUpperCase()
      if (trimmed.length >= 1) {
        const savedEntry: CrewEntry = {
          name: trimmed.slice(0, CREW_NAME_MAX_LENGTH),
          side: flow.crewEntry.side,
          correct: flow.crewEntry.correct,
          beatPro: flow.crewEntry.beatPro,
          at: nowMs,
        }
        return {
          ...flow,
          screen: 'attract',
          match: null,
          crewEntry: null,
          pendingCrewSave: savedEntry,
          nowMs,
        }
      }
      return { ...flow, nowMs }
    }

    if (/^[a-zA-Z0-9]$/.test(key)) {
      if (flow.crewEntry.name.length < CREW_NAME_MAX_LENGTH) {
        return {
          ...flow,
          crewEntry: {
            ...flow.crewEntry,
            name: (flow.crewEntry.name + key).toUpperCase(),
            lastInteractionMs: nowMs,
          },
          nowMs,
        }
      }
      // The name is full: more letters change nothing and do not keep the screen open
      return { ...flow, nowMs }
    }

    // Any other key is ignored
    return { ...flow, nowMs }
  }

  if (flow.screen === 'pro_recording') {
    if (!flow.proRecording) {
      return { ...flow, nowMs }
    }
    const nextRecording = proPress(flow.proRecording, key, repeat)
    if (nextRecording.isCompleted && nextRecording.completedRun) {
      return {
        ...flow,
        screen: 'attract',
        proRun: nextRecording.completedRun,
        proRecording: null,
        crewEntry: null,
        pendingCrewSave: null,
        proClearArmed: false,
        nowMs,
      }
    }
    return {
      ...flow,
      proRecording: nextRecording,
      nowMs,
    }
  }

  if (flow.screen === 'attract') {
    if (repeat) {
      return { ...flow, nowMs }
    }
    return startMatchFlow(flow, moments, seed, nowMs)
  }

  if (!flow.match) {
    return { ...flow, nowMs }
  }

  const updatedMatch = keyPress(flow.match, key, repeat)
  return {
    ...flow,
    screen: 'match',
    match: updatedMatch,
    nowMs,
  }
}
