import { describe, expect, it } from 'vitest'
import { parseMoments, type Moment } from './moment'
import {
  FINAL_DURATION_MS,
  INTRO_DURATION_MS,
  MOMENTS_PER_MATCH,
  REVEAL_DURATION_MS,
  VOTE_DURATION_MS,
} from './tuning'
import {
  createMatch,
  createRng,
  keyPress,
  phaseElapsedMs,
  phaseRemainingMs,
  pickMoments,
  seededShuffle,
  tick,
} from './match'
import sampleMomentsJson from '../../public/moments.sample.json'

const SAMPLE_MOMENTS: Moment[] = parseMoments(sampleMomentsJson)

describe('seeded PRNG and moment selection', () => {
  it('creates deterministic random numbers for the same seed', () => {
    const rng1 = createRng(12345)
    const rng2 = createRng(12345)

    const seq1 = [rng1(), rng1(), rng1(), rng1()]
    const seq2 = [rng2(), rng2(), rng2(), rng2()]

    expect(seq1).toEqual(seq2)
  })

  it('produces different sequences for different seeds', () => {
    const rng1 = createRng(12345)
    const rng2 = createRng(54321)

    expect(rng1()).not.toEqual(rng2())
  })

  it('shuffles elements deterministically without mutating source', () => {
    const original = [1, 2, 3, 4, 5, 6, 7, 8]
    const shuffled1 = seededShuffle(original, 42)
    const shuffled2 = seededShuffle(original, 42)

    expect(shuffled1).toEqual(shuffled2)
    expect(original).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(shuffled1).not.toBe(original)
    expect(shuffled1.sort()).toEqual([...original].sort())
  })

  it('picks exact number of moments without duplicates', () => {
    const picked = pickMoments(SAMPLE_MOMENTS, 99, MOMENTS_PER_MATCH)

    expect(picked).toHaveLength(5)
    const ids = picked.map((m) => m.id)
    const uniqueIds = new Set(ids)
    expect(uniqueIds.size).toBe(5)
  })

  it('throws an error if fewer moments are provided than requested', () => {
    const fewMoments = SAMPLE_MOMENTS.slice(0, 3)

    expect(() => pickMoments(fewMoments, 42, 5)).toThrowError(
      /Cannot pick 5 moments: only 3 provided/
    )
  })
})

describe('createMatch', () => {
  it('initializes a fresh match state in intro phase', () => {
    const match = createMatch(SAMPLE_MOMENTS, 100, 0)

    expect(match.phase).toBe('intro')
    expect(match.momentIndex).toBe(0)
    expect(match.moments).toHaveLength(MOMENTS_PER_MATCH)
    expect(match.currentMoment).toBe(match.moments[0])
    expect(match.score).toEqual({ left: 0, right: 0 })
    expect(match.streak).toEqual({ left: 0, right: 0 })
    expect(match.bestStreak).toEqual({ left: 0, right: 0 })
    expect(match.tally).toEqual({
      left: { fight: 0, spike: 0, choke: 0, save: 0 },
      right: { fight: 0, spike: 0, choke: 0, save: 0 },
    })
    expect(match.winner).toBeNull()
    expect(match.lastRound).toBeNull()
    expect(match.phaseStartedAtMs).toBe(0)
    expect(match.nowMs).toBe(0)
    expect(match.isEnded).toBe(false)
  })

  it('respects custom start time', () => {
    const match = createMatch(SAMPLE_MOMENTS, 100, 5000)

    expect(match.phaseStartedAtMs).toBe(5000)
    expect(match.nowMs).toBe(5000)
  })
})

describe('keyPress', () => {
  it('registers votes only during the vote phase', () => {
    let match = createMatch(SAMPLE_MOMENTS, 100, 0)

    // In intro phase: key presses must be ignored
    match = keyPress(match, 'a', false)
    expect(match.tally.left.fight).toBe(0)

    // Advance to vote phase
    match = tick(match, INTRO_DURATION_MS)
    expect(match.phase).toBe('vote')

    // Key presses count in vote phase
    match = keyPress(match, 'a', false)
    match = keyPress(match, 's', false)
    match = keyPress(match, 'h', false)
    expect(match.tally.left.fight).toBe(1)
    expect(match.tally.left.spike).toBe(1)
    expect(match.tally.right.fight).toBe(1)

    // Advance to reveal phase
    match = tick(match, INTRO_DURATION_MS + VOTE_DURATION_MS)
    expect(match.phase).toBe('reveal')

    // Key presses in reveal phase are ignored
    const revealTally = match.tally
    match = keyPress(match, 'a', false)
    expect(match.tally).toBe(revealTally)
  })

  it('ignores auto-repeat presses and invalid keys', () => {
    let match = createMatch(SAMPLE_MOMENTS, 100, 0)
    match = tick(match, INTRO_DURATION_MS)

    const before = match
    match = keyPress(match, 'a', true) // repeated
    match = keyPress(match, 'z', false) // unbound
    expect(match).toBe(before)
    expect(match.tally.left.fight).toBe(0)
  })
})

describe('tick and phase transitions', () => {
  it('advances through intro -> vote -> reveal on tuning timings', () => {
    let match = createMatch(SAMPLE_MOMENTS, 42, 0)

    // At 2 999 ms: still in intro
    match = tick(match, 2999)
    expect(match.phase).toBe('intro')
    expect(match.momentIndex).toBe(0)
    expect(phaseElapsedMs(match)).toBe(2999)
    expect(phaseRemainingMs(match)).toBe(1)

    // At 3 000 ms: transitions to vote
    match = tick(match, 3000)
    expect(match.phase).toBe('vote')
    expect(match.phaseStartedAtMs).toBe(3000)
    expect(phaseElapsedMs(match)).toBe(0)
    expect(phaseRemainingMs(match)).toBe(VOTE_DURATION_MS)

    // At 12 999 ms: still in vote
    match = tick(match, 12999)
    expect(match.phase).toBe('vote')

    // At 13 000 ms: transitions to reveal
    match = tick(match, 13000)
    expect(match.phase).toBe('reveal')
    expect(match.phaseStartedAtMs).toBe(13000)
    expect(phaseRemainingMs(match)).toBe(REVEAL_DURATION_MS)

    // At 18 000 ms: transitions to moment 1 intro
    match = tick(match, 18000)
    expect(match.phase).toBe('intro')
    expect(match.momentIndex).toBe(1)
    expect(match.currentMoment).toBe(match.moments[1])
  })

  it('scores correct calls and updates streaks on reveal', () => {
    let match = createMatch(SAMPLE_MOMENTS, 1, 0)
    const ending = match.currentMoment.ending

    // Map ending to left and right keys
    const endingToLeftKey = { fight: 'a', spike: 's', choke: 'd', save: 'f' } as const
    const wrongEndingToLeftKey = { fight: 'd', spike: 'a', choke: 's', save: 'd' } as const
    const endingToRightKey = { fight: 'h', spike: 'j', choke: 'k', save: 'l' } as const

    const leftCorrectKey = endingToLeftKey[ending]
    const rightCorrectKey = endingToRightKey[ending]

    // Move to vote
    match = tick(match, INTRO_DURATION_MS)

    // Left votes correct, Right votes correct
    match = keyPress(match, leftCorrectKey, false)
    match = keyPress(match, rightCorrectKey, false)

    // Move to reveal
    match = tick(match, INTRO_DURATION_MS + VOTE_DURATION_MS)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 1, right: 1 })
    expect(match.streak).toEqual({ left: 1, right: 1 })
    expect(match.bestStreak).toEqual({ left: 1, right: 1 })
    expect(match.lastRound).toEqual({
      left: { call: ending, correct: true },
      right: { call: ending, correct: true },
    })

    // Advance to next moment intro -> vote
    const round1EndTime = INTRO_DURATION_MS + VOTE_DURATION_MS + REVEAL_DURATION_MS
    match = tick(match, round1EndTime + INTRO_DURATION_MS)
    expect(match.phase).toBe('vote')
    expect(match.momentIndex).toBe(1)

    const nextEnding = match.currentMoment.ending
    const wrongKey = wrongEndingToLeftKey[nextEnding]

    // Left votes wrong, Right does not vote
    match = keyPress(match, wrongKey, false)

    // Move to reveal of moment 1
    match = tick(match, round1EndTime + INTRO_DURATION_MS + VOTE_DURATION_MS)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 1, right: 1 }) // No change
    expect(match.streak).toEqual({ left: 0, right: 0 }) // Reset
    expect(match.bestStreak).toEqual({ left: 1, right: 1 }) // Preserved
  })

  it('resets streak on ties or empty calls', () => {
    let match = createMatch(SAMPLE_MOMENTS, 1, 0)
    match = tick(match, INTRO_DURATION_MS)

    // Left creates a tie between fight (a) and spike (s)
    match = keyPress(match, 'a', false)
    match = keyPress(match, 's', false)

    match = tick(match, INTRO_DURATION_MS + VOTE_DURATION_MS)
    expect(match.lastRound?.left.call).toBeNull()
    expect(match.lastRound?.left.correct).toBe(false)
    expect(match.streak.left).toBe(0)
  })

  it('handles multiple moments and reaches final phase with a winner', () => {
    let match = createMatch(SAMPLE_MOMENTS, 777, 0)
    let time = 0

    // Moment 0: Left scores
    time += INTRO_DURATION_MS
    match = tick(match, time)
    if (match.currentMoment.ending === 'fight') {
      match = keyPress(match, 'a', false)
    } else if (match.currentMoment.ending === 'spike') {
      match = keyPress(match, 's', false)
    } else if (match.currentMoment.ending === 'choke') {
      match = keyPress(match, 'd', false)
    } else {
      match = keyPress(match, 'f', false)
    }
    time += VOTE_DURATION_MS
    match = tick(match, time)
    expect(match.score.left).toBe(1)
    expect(match.score.right).toBe(0)

    time += REVEAL_DURATION_MS
    match = tick(match, time)

    // Moment 1..4: No votes
    for (let i = 1; i < MOMENTS_PER_MATCH; i++) {
      expect(match.momentIndex).toBe(i)
      time += INTRO_DURATION_MS + VOTE_DURATION_MS + REVEAL_DURATION_MS
      match = tick(match, time)
    }

    // After 5th reveal -> final phase
    expect(match.phase).toBe('final')
    expect(match.winner).toBe('left')
    expect(match.isEnded).toBe(false)

    // Final duration passes
    time += FINAL_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('final')
    expect(match.isEnded).toBe(true)
  })

  it('declares draw when scores are tied', () => {
    let match = createMatch(SAMPLE_MOMENTS, 777, 0)
    const fullMatchTime = MOMENTS_PER_MATCH * (INTRO_DURATION_MS + VOTE_DURATION_MS + REVEAL_DURATION_MS)

    match = tick(match, fullMatchTime)
    expect(match.phase).toBe('final')
    expect(match.score).toEqual({ left: 0, right: 0 })
    expect(match.winner).toBe('draw')
  })

  it('declares right as winner when right scores more points', () => {
    let match = createMatch(SAMPLE_MOMENTS, 777, 0)
    let time = 0

    // Moment 0: Right scores
    time += INTRO_DURATION_MS
    match = tick(match, time)
    const ending = match.currentMoment.ending
    const rightKey = ending === 'fight' ? 'h' : ending === 'spike' ? 'j' : ending === 'choke' ? 'k' : 'l'
    match = keyPress(match, rightKey, false)

    time += VOTE_DURATION_MS + REVEAL_DURATION_MS
    match = tick(match, time)

    // Skip remaining moments
    const remainingTime = (MOMENTS_PER_MATCH - 1) * (INTRO_DURATION_MS + VOTE_DURATION_MS + REVEAL_DURATION_MS)
    match = tick(match, time + remainingTime)

    expect(match.phase).toBe('final')
    expect(match.score).toEqual({ left: 0, right: 1 })
    expect(match.winner).toBe('right')
  })
})

describe('full scripted match flow', () => {
  it('drives a full match with a fixed seed and scripted presses', () => {
    const SEED = 2026
    let match = createMatch(SAMPLE_MOMENTS, SEED, 0)
    let time = 0

    const endingToLeftKey = { fight: 'a', spike: 's', choke: 'd', save: 'f' } as const
    const endingToRightKey = { fight: 'h', spike: 'j', choke: 'k', save: 'l' } as const
    const wrongLeftKey = { fight: 'd', spike: 'a', choke: 's', save: 'd' } as const
    const wrongRightKey = { fight: 'k', spike: 'h', choke: 'j', save: 'k' } as const

    // Round 0: Left correct, Right wrong
    time += INTRO_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('vote')
    expect(match.momentIndex).toBe(0)
    match = keyPress(match, endingToLeftKey[match.currentMoment.ending])
    match = keyPress(match, wrongRightKey[match.currentMoment.ending])
    time += VOTE_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 1, right: 0 })
    expect(match.streak).toEqual({ left: 1, right: 0 })

    time += REVEAL_DURATION_MS
    match = tick(match, time)

    // Round 1: Left correct, Right correct
    time += INTRO_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('vote')
    expect(match.momentIndex).toBe(1)
    match = keyPress(match, endingToLeftKey[match.currentMoment.ending])
    match = keyPress(match, endingToRightKey[match.currentMoment.ending])
    time += VOTE_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 2, right: 1 })
    expect(match.streak).toEqual({ left: 2, right: 1 })

    time += REVEAL_DURATION_MS
    match = tick(match, time)

    // Round 2: Left tie (null), Right correct
    time += INTRO_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('vote')
    expect(match.momentIndex).toBe(2)
    match = keyPress(match, 'a')
    match = keyPress(match, 's')
    match = keyPress(match, endingToRightKey[match.currentMoment.ending])
    time += VOTE_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 2, right: 2 })
    expect(match.streak).toEqual({ left: 0, right: 2 }) // Left streak reset, Right streak = 2

    time += REVEAL_DURATION_MS
    match = tick(match, time)

    // Round 3: Left wrong, Right empty
    time += INTRO_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('vote')
    expect(match.momentIndex).toBe(3)
    match = keyPress(match, wrongLeftKey[match.currentMoment.ending])
    time += VOTE_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 2, right: 2 })
    expect(match.streak).toEqual({ left: 0, right: 0 }) // Right streak reset due to empty call

    time += REVEAL_DURATION_MS
    match = tick(match, time)

    // Round 4: Left correct, Right wrong
    time += INTRO_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('vote')
    expect(match.momentIndex).toBe(4)
    match = keyPress(match, endingToLeftKey[match.currentMoment.ending])
    match = keyPress(match, wrongRightKey[match.currentMoment.ending])
    time += VOTE_DURATION_MS
    match = tick(match, time)
    expect(match.phase).toBe('reveal')
    expect(match.score).toEqual({ left: 3, right: 2 })
    expect(match.streak).toEqual({ left: 1, right: 0 })

    time += REVEAL_DURATION_MS
    match = tick(match, time)

    // Final Screen
    expect(match.phase).toBe('final')
    expect(match.score).toEqual({ left: 3, right: 2 })
    expect(match.bestStreak).toEqual({ left: 2, right: 2 })
    expect(match.winner).toBe('left')
    expect(match.isEnded).toBe(false)

    time += FINAL_DURATION_MS
    match = tick(match, time)
    expect(match.isEnded).toBe(true)
  })
})
