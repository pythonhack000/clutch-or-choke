import type { Ending } from './moment'

export const MOMENTS_PER_MATCH = 5

export const INTRO_DURATION_MS = 3_000
export const VOTE_DURATION_MS = 10_000
export const REVEAL_DURATION_MS = 5_000
export const FINAL_DURATION_MS = 10_000

export const VOTE_TICK_SECONDS = 3
export const MUTE_KEY = 'm'
export const OPERATOR_CONFIRM_KEY = 'y'
export const PRO_RECORD_SHORTCUT_KEY = 'o'
export const PRO_LOCK_DURATION_MS = 2_000
export const PRO_NAME_MAX_LENGTH = 3
export const CREW_NAME_TIMEOUT_MS = 10_000
/** The crew name screen never stays longer than this, even while a crowd keeps pressing keys. */
export const CREW_NAME_MAX_OPEN_MS = 20_000
export const CREW_NAME_MAX_LENGTH = 3

export const VOTE_SFX_MIN_INTERVAL_MS = 60
export const VOTE_SFX_VOLUME = 0.35

// Short aliases
export const INTRO_MS = INTRO_DURATION_MS
export const VOTE_MS = VOTE_DURATION_MS
export const REVEAL_MS = REVEAL_DURATION_MS
export const FINAL_MS = FINAL_DURATION_MS
export const FINAL_SCREEN_MS = FINAL_DURATION_MS

export const MIN_READ_ROUNDS = 20
export const MIN_ROUNDS_FOR_READ = MIN_READ_ROUNDS

export const PHASE_DURATIONS_MS = {
  intro: INTRO_DURATION_MS,
  vote: VOTE_DURATION_MS,
  reveal: REVEAL_DURATION_MS,
  final: FINAL_DURATION_MS,
} as const

export const SIDES = ['left', 'right'] as const
export type Side = (typeof SIDES)[number]

export const LEFT_KEYS = ['a', 's', 'd', 'f'] as const
export type LeftKey = (typeof LEFT_KEYS)[number]

export const RIGHT_KEYS = ['h', 'j', 'k', 'l'] as const
export type RightKey = (typeof RIGHT_KEYS)[number]

export type Key = LeftKey | RightKey

export const LEFT_KEY_BINDINGS: Record<LeftKey, Ending> = {
  a: 'fight',
  s: 'spike',
  d: 'choke',
  f: 'save',
} as const

export const RIGHT_KEY_BINDINGS: Record<RightKey, Ending> = {
  h: 'fight',
  j: 'spike',
  k: 'choke',
  l: 'save',
} as const

export interface KeyBinding {
  readonly side: Side
  readonly ending: Ending
}

export const KEY_BINDINGS: Record<Key, KeyBinding> = {
  a: { side: 'left', ending: 'fight' },
  s: { side: 'left', ending: 'spike' },
  d: { side: 'left', ending: 'choke' },
  f: { side: 'left', ending: 'save' },
  h: { side: 'right', ending: 'fight' },
  j: { side: 'right', ending: 'spike' },
  k: { side: 'right', ending: 'choke' },
  l: { side: 'right', ending: 'save' },
} as const

export const CALL_DESCRIPTIONS: Record<Ending, { title: string; subtitle: string }> = {
  fight: { title: 'CLUTCH', subtitle: 'wins the fight' },
  spike: { title: 'CLUTCH', subtitle: 'the spike decides' },
  choke: { title: 'CHOKE', subtitle: 'goes down' },
  save: { title: 'SAVE', subtitle: 'survives, gives up the round' },
} as const

export function getKeyBinding(rawKey: string): KeyBinding | null {
  const normalized = rawKey.toLowerCase()
  if (normalized in KEY_BINDINGS) {
    return KEY_BINDINGS[normalized as Key]
  }
  return null
}
