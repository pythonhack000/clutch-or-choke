import type { Moment } from './moment'
import { createMatch, keyPress, tick, type MatchState } from './match'

export type FlowScreen = 'attract' | 'match'

export interface FlowState {
  readonly screen: FlowScreen
  readonly match: MatchState | null
  readonly nowMs: number
  readonly operatorConfirm?: boolean
}

/**
 * Creates the initial flow state starting on the attract screen.
 */
export function createFlow(initialNowMs: number = 0): FlowState {
  return {
    screen: 'attract',
    match: null,
    nowMs: initialNowMs,
    operatorConfirm: false,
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
 * Returns whether the operator confirmation dialog is currently active.
 */
export function isOperatorConfirmActive(flow: FlowState): boolean {
  return Boolean(flow.operatorConfirm)
}

/**
 * Transitions from attract into a new match with the given moments and PRNG seed.
 */
export function startMatchFlow(
  _flow: FlowState,
  moments: readonly Moment[],
  seed: number,
  nowMs: number
): FlowState {
  const match = createMatch(moments, seed, nowMs)
  return {
    screen: 'match',
    match,
    nowMs,
  }
}

/**
 * Advances the flow state to the given timestamp.
 * When a match completes its final phase (isEnded is true), transitions back to the attract screen.
 */
export function tickFlow(flow: FlowState, nowMs: number): FlowState {
  if (flow.screen === 'attract' || !flow.match) {
    return {
      screen: 'attract',
      match: null,
      nowMs,
    }
  }

  const nextMatch = tick(flow.match, nowMs)

  if (nextMatch.isEnded) {
    return {
      screen: 'attract',
      match: null,
      nowMs,
    }
  }

  return {
    screen: 'match',
    match: nextMatch,
    nowMs,
  }
}

/**
 * Handles a key press in the current flow state.
 * Any non-repeat key on the attract screen starts a new match.
 * During a match, key presses are forwarded to the match reducer.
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
    screen: 'match',
    match: updatedMatch,
    nowMs,
  }
}
