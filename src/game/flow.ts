import type { Moment } from './moment'
import { createMatch, keyPress, tick, type MatchState } from './match'
import {
  createProRecording,
  proPress,
  tickProRecording,
  type ProRecordingState,
  type ProRun,
} from './pro'

export type FlowScreen = 'attract' | 'match' | 'pro_recording'

export interface FlowState {
  readonly screen: FlowScreen
  readonly match: MatchState | null
  readonly proRecording: ProRecordingState | null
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
      nowMs,
    }
  }

  if (flow.screen === 'pro_recording') {
    if (!flow.proRecording) {
      return {
        ...flow,
        screen: 'attract',
        proRecording: null,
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
      nowMs,
    }
  }

  const nextMatch = tick(flow.match, nowMs)

  if (nextMatch.isEnded) {
    return {
      ...flow,
      screen: 'attract',
      match: null,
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
