import { describe, expect, it } from 'vitest'
import {
  compareWithPro,
  createProRecording,
  formatProComparison,
  proPress,
  proRunningScore,
  proScore,
  tickProRecording,
  type ProRun,
} from './pro'
import { type Moment } from './moment'
import { createMatch } from './match'
import { INTRO_DURATION_MS, PRO_LOCK_DURATION_MS, VOTE_DURATION_MS } from './tuning'

const sampleMoments: Moment[] = [
  {
    id: 'm1',
    map: 'Harbor',
    clutcherSide: 'attack',
    opponents: 2,
    spikePlanted: true,
    timeLeftS: 25,
    ending: 'fight',
    label: 'Moment 1',
  },
  {
    id: 'm2',
    map: 'Foundry',
    clutcherSide: 'defense',
    opponents: 3,
    spikePlanted: false,
    timeLeftS: 40,
    ending: 'spike',
    label: 'Moment 2',
  },
  {
    id: 'm3',
    map: 'Canal',
    clutcherSide: 'attack',
    opponents: 4,
    spikePlanted: true,
    timeLeftS: 15,
    ending: 'choke',
    label: 'Moment 3',
  },
  {
    id: 'm4',
    map: 'Silo',
    clutcherSide: 'defense',
    opponents: 2,
    spikePlanted: false,
    timeLeftS: 30,
    ending: 'save',
    label: 'Moment 4',
  },
  {
    id: 'm5',
    map: 'Terminal',
    clutcherSide: 'attack',
    opponents: 5,
    spikePlanted: true,
    timeLeftS: 10,
    ending: 'fight',
    label: 'Moment 5',
  },
]

describe('Pro Module (src/game/pro.ts)', () => {
  it('creates a pro recording state picking 5 moments deterministically from seed', () => {
    const state = createProRecording(sampleMoments, 42, 0)
    expect(state.phase).toBe('intro')
    expect(state.momentIndex).toBe(0)
    expect(state.moments).toHaveLength(5)
    expect(state.currentMoment).toBeDefined()
    expect(state.picks).toEqual([null, null, null, null, null])
    expect(state.isCompleted).toBe(false)
  })

  it('records picks from any of the eight keys during vote phase (last press counts)', () => {
    let state = createProRecording(sampleMoments, 42, 0)
    // Advance from intro to vote
    state = tickProRecording(state, INTRO_DURATION_MS)
    expect(state.phase).toBe('vote')

    // Press 'a' (fight on left)
    state = proPress(state, 'a', false)
    expect(state.currentPick).toBe('fight')

    // Press 'j' (spike on right) -> last press overrides
    state = proPress(state, 'j', false)
    expect(state.currentPick).toBe('spike')

    // Auto-repeat is ignored
    state = proPress(state, 'd', true)
    expect(state.currentPick).toBe('spike')

    // Press 'k' (choke on right)
    state = proPress(state, 'k', false)
    expect(state.currentPick).toBe('choke')

    // Advance through vote to locked
    state = tickProRecording(state, INTRO_DURATION_MS + VOTE_DURATION_MS)
    expect(state.phase).toBe('locked')
    expect(state.picks[0]).toBe('choke')
  })

  it('progresses through 5 moments with intro, vote, and locked phases to name phase', () => {
    let state = createProRecording(sampleMoments, 100, 0)
    let time = 0

    for (let i = 0; i < 5; i++) {
      expect(state.phase).toBe('intro')
      expect(state.momentIndex).toBe(i)

      time += INTRO_DURATION_MS
      state = tickProRecording(state, time)
      expect(state.phase).toBe('vote')

      // Set a pick for each moment: moments 0..4 get fight, spike, choke, save, fight
      const keys = ['a', 's', 'd', 'f', 'h']
      state = proPress(state, keys[i], false)

      time += VOTE_DURATION_MS
      state = tickProRecording(state, time)
      expect(state.phase).toBe('locked')

      time += PRO_LOCK_DURATION_MS
      state = tickProRecording(state, time)
    }

    expect(state.phase).toBe('name')
    expect(state.picks).toEqual(['fight', 'spike', 'choke', 'save', 'fight'])
    expect(state.isCompleted).toBe(false)

    // Name input: type V, 1, C, and backspace / edit
    state = proPress(state, 'v', false)
    state = proPress(state, '1', false)
    state = proPress(state, 'c', false)
    expect(state.proName).toBe('V1C')

    // Max 3 letters: extra char ignored
    state = proPress(state, 'x', false)
    expect(state.proName).toBe('V1C')

    // Test backspace
    state = proPress(state, 'backspace', false)
    expect(state.proName).toBe('V1')
    state = proPress(state, 'c', false)
    expect(state.proName).toBe('V1C')

    // Press Enter to finalize
    state = proPress(state, 'enter', false)
    expect(state.isCompleted).toBe(true)
    expect(state.completedRun).toEqual({
      name: 'V1C',
      seed: 100,
      picks: ['fight', 'spike', 'choke', 'save', 'fight'],
    })
  })

  it('computes proScore correctly against match state or moment array', () => {
    const run: ProRun = {
      name: 'V1C',
      seed: 42,
      picks: ['fight', 'spike', 'choke', 'save', 'fight'],
    }

    const testMoments: Moment[] = [
      { ...sampleMoments[0], ending: 'fight' },
      { ...sampleMoments[1], ending: 'fight' }, // pro had spike -> wrong
      { ...sampleMoments[2], ending: 'choke' },
      { ...sampleMoments[3], ending: 'save' },
      { ...sampleMoments[4], ending: 'save' },  // pro had fight -> wrong
    ]

    const score = proScore(run, testMoments)
    expect(score).toBe(3) // moments 0, 2, 3 matched
  })

  it('computes proRunningScore properly through match phases', () => {
    const run: ProRun = {
      name: 'V1C',
      seed: 42,
      picks: ['fight', 'spike', 'choke', 'save', 'fight'],
    }

    const testMoments: Moment[] = [
      { ...sampleMoments[0], ending: 'fight' },
      { ...sampleMoments[1], ending: 'spike' },
      { ...sampleMoments[2], ending: 'choke' },
      { ...sampleMoments[3], ending: 'save' },
      { ...sampleMoments[4], ending: 'fight' },
    ]

    const match = createMatch(testMoments, 42, 0)
    // Intro of moment 0: revealed count 0
    expect(proRunningScore(run, match)).toBe(0)

    // Reveal of moment 0: revealed count 1
    const matchReveal = { ...match, phase: 'reveal' as const, momentIndex: 0 }
    expect(proRunningScore(run, matchReveal)).toBe(1)
  })

  it('compares side score against pro score accurately', () => {
    expect(compareWithPro(4, 3)).toBe('beat')
    expect(compareWithPro(2, 3)).toBe('lost')
    expect(compareWithPro(3, 3)).toBe('tied')
  })

  it('formats pro comparison text correctly for final screen', () => {
    expect(formatProComparison('left', 4, 3)).toBe('Left beat the pro 4 to 3')
    expect(formatProComparison('right', 2, 3)).toBe('Right lost to the pro 2 to 3')
    expect(formatProComparison('left', 3, 3)).toContain('tied the pro')
  })
})
