import { describe, expect, it } from 'vitest'
import { parseMoments, type Moment } from './moment'
import {
  FINAL_DURATION_MS,
  INTRO_DURATION_MS,
  REVEAL_DURATION_MS,
  VOTE_DURATION_MS,
} from './tuning'
import {
  cancelProRecordingFlow,
  createFlow,
  isOperatorConfirmActive,
  keyPressFlow,
  setOperatorConfirm,
  setProRun,
  startMatchFlow,
  startProRecordingFlow,
  tickFlow,
} from './flow'
import sampleMomentsJson from '../../public/moments.sample.json'

const SAMPLE_MOMENTS: Moment[] = parseMoments(sampleMomentsJson)

describe('Screen flow', () => {
  it('creates an initial flow state in attract screen', () => {
    const flow = createFlow(100)

    expect(flow.screen).toBe('attract')
    expect(flow.match).toBeNull()
    expect(flow.nowMs).toBe(100)
  })

  it('ticks while in attract mode without starting a match', () => {
    let flow = createFlow(0)
    flow = tickFlow(flow, 5000)

    expect(flow.screen).toBe('attract')
    expect(flow.match).toBeNull()
    expect(flow.nowMs).toBe(5000)
  })

  it('starts a match on startMatchFlow', () => {
    const flow = createFlow(0)
    const matchFlow = startMatchFlow(flow, SAMPLE_MOMENTS, 42, 1000)

    expect(matchFlow.screen).toBe('match')
    expect(matchFlow.match).not.toBeNull()
    expect(matchFlow.match?.phase).toBe('intro')
    expect(matchFlow.match?.moments).toHaveLength(5)
    expect(matchFlow.nowMs).toBe(1000)
  })

  it('starts a match when any key is pressed in attract mode', () => {
    let flow = createFlow(500)
    flow = keyPressFlow(flow, 'a', false, SAMPLE_MOMENTS, 123, 1000)

    expect(flow.screen).toBe('match')
    expect(flow.match).not.toBeNull()
    expect(flow.match?.phase).toBe('intro')
    expect(flow.nowMs).toBe(1000)
  })

  it('ignores repeat key presses when in attract mode', () => {
    let flow = createFlow(500)
    flow = keyPressFlow(flow, 'a', true, SAMPLE_MOMENTS, 123, 1000)

    expect(flow.screen).toBe('attract')
    expect(flow.match).toBeNull()
    expect(flow.nowMs).toBe(1000)
  })

  it('forwards key presses to the active match during vote phase', () => {
    let flow = createFlow(0)
    flow = keyPressFlow(flow, 'space', false, SAMPLE_MOMENTS, 42, 0)
    expect(flow.screen).toBe('match')

    // Advance to vote phase
    flow = tickFlow(flow, INTRO_DURATION_MS)
    expect(flow.match?.phase).toBe('vote')

    // Press LEFT 'a' (fight) and RIGHT 'j' (spike)
    flow = keyPressFlow(flow, 'a', false, SAMPLE_MOMENTS, 42, INTRO_DURATION_MS + 100)
    flow = keyPressFlow(flow, 'j', false, SAMPLE_MOMENTS, 42, INTRO_DURATION_MS + 200)

    expect(flow.match?.tally.left.fight).toBe(1)
    expect(flow.match?.tally.right.spike).toBe(1)
  })

  it('advances through all 5 moments and final phase, then returns to attract screen', () => {
    let flow = createFlow(0)
    flow = startMatchFlow(flow, SAMPLE_MOMENTS, 777, 0)

    let currentTime = 0

    // Moment 1..5
    for (let momentIndex = 0; momentIndex < 5; momentIndex++) {
      expect(flow.screen).toBe('match')
      expect(flow.match?.momentIndex).toBe(momentIndex)
      expect(flow.match?.phase).toBe('intro')

      // Tick to vote
      currentTime += INTRO_DURATION_MS
      flow = tickFlow(flow, currentTime)
      expect(flow.match?.phase).toBe('vote')

      // Tick to reveal
      currentTime += VOTE_DURATION_MS
      flow = tickFlow(flow, currentTime)
      expect(flow.match?.phase).toBe('reveal')

      // Tick to next moment or final
      currentTime += REVEAL_DURATION_MS
      flow = tickFlow(flow, currentTime)
    }

    // Now in final phase
    expect(flow.screen).toBe('match')
    expect(flow.match?.phase).toBe('final')
    expect(flow.match?.isEnded).toBe(false)

    // Tick within final phase (e.g. 5s in)
    currentTime += 5000
    flow = tickFlow(flow, currentTime)
    expect(flow.screen).toBe('match')
    expect(flow.match?.phase).toBe('final')

    // Tick past final phase (10s total)
    currentTime += (FINAL_DURATION_MS - 5000)
    flow = tickFlow(flow, currentTime)

    // Should return to attract screen
    expect(flow.screen).toBe('attract')
    expect(flow.match).toBeNull()
    expect(flow.nowMs).toBe(currentTime)
  })

  it('handles operator confirm state transitions', () => {
    let flow = createFlow(0)
    expect(isOperatorConfirmActive(flow)).toBe(false)

    flow = setOperatorConfirm(flow, true)
    expect(isOperatorConfirmActive(flow)).toBe(true)

    // While operator confirm is active, key presses do not start a match
    const nextFlow = keyPressFlow(flow, 'a', false, SAMPLE_MOMENTS, 123, 100)
    expect(nextFlow.screen).toBe('attract')
    expect(nextFlow.match).toBeNull()

    flow = setOperatorConfirm(flow, false)
    expect(isOperatorConfirmActive(flow)).toBe(false)
  })

  it('uses proRun seed when a pro run exists', () => {
    let flow = createFlow(0)
    flow = setProRun(flow, {
      name: 'V1C',
      seed: 99999,
      picks: ['fight', 'spike', 'choke', 'save', 'fight'],
    })

    flow = keyPressFlow(flow, 'a', false, SAMPLE_MOMENTS, 12345, 100)
    expect(flow.screen).toBe('match')
    expect(flow.match).not.toBeNull()
    // Moments picked in match correspond to seed 99999, not 12345
    const expectedMatch = startMatchFlow(createFlow(0), SAMPLE_MOMENTS, 99999, 100)
    expect(flow.match?.moments.map((m) => m.id)).toEqual(expectedMatch.match?.moments.map((m) => m.id))
  })

  it('handles pro recording session and clears pro run on consecutive double shortcut', () => {
    let flow = createFlow(0)
    flow = setProRun(flow, {
      name: 'V1C',
      seed: 42,
      picks: [],
    })

    // First shortcut press on attract enters pro recording
    flow = startProRecordingFlow(flow, SAMPLE_MOMENTS, 100, 0)
    expect(flow.screen).toBe('pro_recording')
    expect(flow.proRecording).not.toBeNull()

    // Cancel back to attract
    flow = cancelProRecordingFlow(flow, 100)
    expect(flow.screen).toBe('attract')

    // Second shortcut press on attract with no match in between clears the pro run
    flow = startProRecordingFlow(flow, SAMPLE_MOMENTS, 100, 200)
    expect(flow.screen).toBe('attract')
    expect(flow.proRun).toBeNull()
  })
})
