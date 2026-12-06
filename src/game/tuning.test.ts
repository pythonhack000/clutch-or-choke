import { describe, expect, it } from 'vitest'
import {
  CALL_DESCRIPTIONS,
  FINAL_DURATION_MS,
  FINAL_MS,
  FINAL_SCREEN_MS,
  getKeyBinding,
  INTRO_DURATION_MS,
  INTRO_MS,
  KEY_BINDINGS,
  LEFT_KEY_BINDINGS,
  LEFT_KEYS,
  MIN_READ_ROUNDS,
  MIN_ROUNDS_FOR_READ,
  MOMENTS_PER_MATCH,
  MUTE_KEY,
  OPERATOR_CONFIRM_KEY,
  PHASE_DURATIONS_MS,
  REVEAL_DURATION_MS,
  REVEAL_MS,
  RIGHT_KEY_BINDINGS,
  RIGHT_KEYS,
  SIDES,
  VOTE_DURATION_MS,
  VOTE_MS,
  VOTE_SFX_MIN_INTERVAL_MS,
  VOTE_SFX_VOLUME,
  VOTE_TICK_SECONDS,
} from './tuning'

describe('tuning constants', () => {
  it('defines match and phase timing values', () => {
    expect(MOMENTS_PER_MATCH).toBe(5)
    expect(INTRO_DURATION_MS).toBe(3_000)
    expect(VOTE_DURATION_MS).toBe(10_000)
    expect(REVEAL_DURATION_MS).toBe(5_000)
    expect(FINAL_DURATION_MS).toBe(10_000)
    expect(VOTE_TICK_SECONDS).toBe(3)
    expect(MUTE_KEY).toBe('m')
    expect(OPERATOR_CONFIRM_KEY).toBe('y')
    expect(VOTE_SFX_MIN_INTERVAL_MS).toBe(60)
    expect(VOTE_SFX_VOLUME).toBe(0.35)

    expect(INTRO_MS).toBe(3_000)
    expect(VOTE_MS).toBe(10_000)
    expect(REVEAL_MS).toBe(5_000)
    expect(FINAL_MS).toBe(10_000)
    expect(FINAL_SCREEN_MS).toBe(10_000)

    expect(PHASE_DURATIONS_MS).toEqual({
      intro: 3_000,
      vote: 10_000,
      reveal: 5_000,
      final: 10_000,
    })

    expect(MIN_READ_ROUNDS).toBe(20)
    expect(MIN_ROUNDS_FOR_READ).toBe(20)
  })

  it('defines valid sides', () => {
    expect(SIDES).toEqual(['left', 'right'])
  })

  it('maps left side keys (a s d f) to endings in order', () => {
    expect(LEFT_KEYS).toEqual(['a', 's', 'd', 'f'])
    expect(LEFT_KEY_BINDINGS).toEqual({
      a: 'fight',
      s: 'spike',
      d: 'choke',
      f: 'save',
    })
  })

  it('maps right side keys (h j k l) to endings in order', () => {
    expect(RIGHT_KEYS).toEqual(['h', 'j', 'k', 'l'])
    expect(RIGHT_KEY_BINDINGS).toEqual({
      h: 'fight',
      j: 'spike',
      k: 'choke',
      l: 'save',
    })
  })

  it('provides complete KEY_BINDINGS for both sides', () => {
    expect(KEY_BINDINGS).toEqual({
      a: { side: 'left', ending: 'fight' },
      s: { side: 'left', ending: 'spike' },
      d: { side: 'left', ending: 'choke' },
      f: { side: 'left', ending: 'save' },
      h: { side: 'right', ending: 'fight' },
      j: { side: 'right', ending: 'spike' },
      k: { side: 'right', ending: 'choke' },
      l: { side: 'right', ending: 'save' },
    })
  })

  it('resolves key bindings case-insensitively via getKeyBinding', () => {
    expect(getKeyBinding('a')).toEqual({ side: 'left', ending: 'fight' })
    expect(getKeyBinding('A')).toEqual({ side: 'left', ending: 'fight' })
    expect(getKeyBinding('s')).toEqual({ side: 'left', ending: 'spike' })
    expect(getKeyBinding('S')).toEqual({ side: 'left', ending: 'spike' })
    expect(getKeyBinding('d')).toEqual({ side: 'left', ending: 'choke' })
    expect(getKeyBinding('D')).toEqual({ side: 'left', ending: 'choke' })
    expect(getKeyBinding('f')).toEqual({ side: 'left', ending: 'save' })
    expect(getKeyBinding('F')).toEqual({ side: 'left', ending: 'save' })

    expect(getKeyBinding('h')).toEqual({ side: 'right', ending: 'fight' })
    expect(getKeyBinding('H')).toEqual({ side: 'right', ending: 'fight' })
    expect(getKeyBinding('j')).toEqual({ side: 'right', ending: 'spike' })
    expect(getKeyBinding('J')).toEqual({ side: 'right', ending: 'spike' })
    expect(getKeyBinding('k')).toEqual({ side: 'right', ending: 'choke' })
    expect(getKeyBinding('K')).toEqual({ side: 'right', ending: 'choke' })
    expect(getKeyBinding('l')).toEqual({ side: 'right', ending: 'save' })
    expect(getKeyBinding('L')).toEqual({ side: 'right', ending: 'save' })
  })

  it('returns null for unmapped keys in getKeyBinding', () => {
    expect(getKeyBinding('x')).toBeNull()
    expect(getKeyBinding(' ')).toBeNull()
    expect(getKeyBinding('Enter')).toBeNull()
    expect(getKeyBinding('ArrowUp')).toBeNull()
  })

  it('has call descriptions for all 4 endings', () => {
    expect(CALL_DESCRIPTIONS.fight).toEqual({ title: 'CLUTCH', subtitle: 'wins the fight' })
    expect(CALL_DESCRIPTIONS.spike).toEqual({ title: 'CLUTCH', subtitle: 'the spike decides' })
    expect(CALL_DESCRIPTIONS.choke).toEqual({ title: 'CHOKE', subtitle: 'goes down' })
    expect(CALL_DESCRIPTIONS.save).toEqual({ title: 'SAVE', subtitle: 'survives, gives up the round' })
  })
})
