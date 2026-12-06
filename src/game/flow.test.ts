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

  it('draw skips crew name screen and returns directly to attract', () => {
    let flow = createFlow(0)
    flow = startMatchFlow(flow, SAMPLE_MOMENTS, 777, 0)

    let currentTime = 0
    // Run through 5 moments with no votes (0-0 draw)
    for (let momentIndex = 0; momentIndex < 5; momentIndex++) {
      currentTime += INTRO_DURATION_MS + VOTE_DURATION_MS + REVEAL_DURATION_MS
      flow = tickFlow(flow, currentTime)
    }

    // Now in final phase
    expect(flow.screen).toBe('match')
    expect(flow.match?.phase).toBe('final')

    // Advance past final duration
    currentTime += FINAL_DURATION_MS
    flow = tickFlow(flow, currentTime)

    // Draw -> directly to attract, crewEntry is null
    expect(flow.screen).toBe('attract')
    expect(flow.crewEntry).toBeNull()
    expect(flow.pendingCrewSave).toBeNull()
  })

  it('match with a winner enters crew_name screen, vote keys type letters, and Enter saves', () => {
    let flow = createFlow(0)
    flow = setProRun(flow, {
      name: 'V1C',
      seed: 777,
      picks: ['save', 'save', 'save', 'save', 'save'], // Pro scores 0 if no endings are 'save'
    })
    flow = startMatchFlow(flow, SAMPLE_MOMENTS, 777, 0)

    let currentTime = 0
    // Play through 5 moments: Left votes correctly for each moment
    for (let momentIndex = 0; momentIndex < 5; momentIndex++) {
      const moment = flow.match!.moments[momentIndex]
      currentTime += INTRO_DURATION_MS
      flow = tickFlow(flow, currentTime)

      // Find left key for moment.ending
      const leftKey = moment.ending === 'fight' ? 'a' : moment.ending === 'spike' ? 's' : moment.ending === 'choke' ? 'd' : 'f'
      flow = keyPressFlow(flow, leftKey, false, SAMPLE_MOMENTS, 777, currentTime + 10)

      currentTime += VOTE_DURATION_MS
      flow = tickFlow(flow, currentTime)

      currentTime += REVEAL_DURATION_MS
      flow = tickFlow(flow, currentTime)
    }

    expect(flow.match?.score.left).toBeGreaterThan(0)
    expect(flow.match?.score.right).toBe(0)
    expect(flow.match?.winner).toBe('left')

    // Tick past final phase
    currentTime += FINAL_DURATION_MS
    flow = tickFlow(flow, currentTime)

    // Should transition to crew_name screen for left side!
    expect(flow.screen).toBe('crew_name')
    expect(flow.crewEntry).not.toBeNull()
    expect(flow.crewEntry?.side).toBe('left')
    expect(flow.crewEntry?.name).toBe('')
    expect(flow.crewEntry?.correct).toBe(flow.crewEntry!.correct)
    expect(flow.crewEntry?.beatPro).toBe(true)

    // Vote keys 'a' and 's' and digit '1' type ordinary letters/digits
    flow = keyPressFlow(flow, 'a', false, SAMPLE_MOMENTS, 777, currentTime + 100)
    expect(flow.crewEntry?.name).toBe('A')

    flow = keyPressFlow(flow, 's', false, SAMPLE_MOMENTS, 777, currentTime + 200)
    expect(flow.crewEntry?.name).toBe('AS')

    flow = keyPressFlow(flow, '1', false, SAMPLE_MOMENTS, 777, currentTime + 300)
    expect(flow.crewEntry?.name).toBe('AS1')

    // 4th char is ignored (max 3 chars)
    flow = keyPressFlow(flow, 'd', false, SAMPLE_MOMENTS, 777, currentTime + 400)
    expect(flow.crewEntry?.name).toBe('AS1')

    // Backspace removes last char
    flow = keyPressFlow(flow, 'backspace', false, SAMPLE_MOMENTS, 777, currentTime + 500)
    expect(flow.crewEntry?.name).toBe('AS')

    flow = keyPressFlow(flow, '9', false, SAMPLE_MOMENTS, 777, currentTime + 600)
    expect(flow.crewEntry?.name).toBe('AS9')

    // Press Enter to save
    flow = keyPressFlow(flow, 'enter', false, SAMPLE_MOMENTS, 777, currentTime + 700)
    expect(flow.screen).toBe('attract')
    expect(flow.crewEntry).toBeNull()
    expect(flow.pendingCrewSave).toEqual({
      name: 'AS9',
      side: 'left',
      correct: 5,
      beatPro: true,
      at: currentTime + 700,
    })
  })

  it('crew_name screen returns to attract after 10 s timeout saving nothing', () => {
    let flow = createFlow(0)
    flow = startMatchFlow(flow, SAMPLE_MOMENTS, 777, 0)

    let currentTime = 0
    for (let momentIndex = 0; momentIndex < 5; momentIndex++) {
      const moment = flow.match!.moments[momentIndex]
      currentTime += INTRO_DURATION_MS
      flow = tickFlow(flow, currentTime)

      // Right votes correctly
      const rightKey = moment.ending === 'fight' ? 'h' : moment.ending === 'spike' ? 'j' : moment.ending === 'choke' ? 'k' : 'l'
      flow = keyPressFlow(flow, rightKey, false, SAMPLE_MOMENTS, 777, currentTime + 10)

      currentTime += VOTE_DURATION_MS
      flow = tickFlow(flow, currentTime)

      currentTime += REVEAL_DURATION_MS
      flow = tickFlow(flow, currentTime)
    }

    currentTime += FINAL_DURATION_MS
    flow = tickFlow(flow, currentTime)

    expect(flow.screen).toBe('crew_name')
    expect(flow.crewEntry?.side).toBe('right')

    // Type 1 letter
    flow = keyPressFlow(flow, 'c', false, SAMPLE_MOMENTS, 777, currentTime + 1000)
    expect(flow.crewEntry?.name).toBe('C')

    // Advance 9 seconds from last interaction -> still on crew_name
    flow = tickFlow(flow, currentTime + 1000 + 9000)
    expect(flow.screen).toBe('crew_name')

    // Advance 10 seconds from last interaction -> timeout to attract, saves nothing
    flow = tickFlow(flow, currentTime + 1000 + 10000)
    expect(flow.screen).toBe('attract')
    expect(flow.crewEntry).toBeNull()
    expect(flow.pendingCrewSave).toBeNull()
  })

  function playToCrewScreen(): { flow: ReturnType<typeof createFlow>; at: number } {
    let flow = createFlow(0)
    flow = startMatchFlow(flow, SAMPLE_MOMENTS, 777, 0)
    let at = 0
    for (let momentIndex = 0; momentIndex < 5; momentIndex++) {
      const moment = flow.match!.moments[momentIndex]
      at += INTRO_DURATION_MS
      flow = tickFlow(flow, at)
      const rightKey = { fight: 'h', spike: 'j', choke: 'k', save: 'l' }[moment.ending]
      flow = keyPressFlow(flow, rightKey, false, SAMPLE_MOMENTS, 777, at + 10)
      at += VOTE_DURATION_MS
      flow = tickFlow(flow, at)
      at += REVEAL_DURATION_MS
      flow = tickFlow(flow, at)
    }
    at += FINAL_DURATION_MS
    flow = tickFlow(flow, at)
    return { flow, at }
  }

  it('letters typed after the crew name is full do not keep the screen open', () => {
    let { flow, at } = playToCrewScreen()
    for (const [i, key] of ['a', 'b', 'c'].entries()) {
      flow = keyPressFlow(flow, key, false, SAMPLE_MOMENTS, 777, at + 100 * (i + 1))
    }
    // A crowd still mashing the vote keys after the name is full
    for (let t = 1000; t < 10_300; t += 250) {
      flow = keyPressFlow(flow, 'd', false, SAMPLE_MOMENTS, 777, at + t)
    }
    flow = tickFlow(flow, at + 300 + 10_000)
    expect(flow.screen).toBe('attract')
    expect(flow.pendingCrewSave).toBeNull()
  })

  it('the crew name screen closes 20 s after it opened even while people keep typing', () => {
    let { flow, at } = playToCrewScreen()
    let closedAt = -1
    for (let t = 500; t < 25_000 && closedAt < 0; t += 500) {
      flow = keyPressFlow(flow, t % 1000 === 0 ? 'Backspace' : 'x', false, SAMPLE_MOMENTS, 777, at + t)
      flow = tickFlow(flow, at + t)
      if (flow.screen !== 'crew_name') closedAt = t
    }
    expect(closedAt).toBe(20_000)
    expect(flow.screen).toBe('attract')
    expect(flow.pendingCrewSave).toBeNull()
  })

  it('a pro recording never shows the crew name screen', () => {
    let flow = createFlow(0)
    flow = startProRecordingFlow(flow, SAMPLE_MOMENTS, 777, 0)
    expect(flow.screen).toBe('pro_recording')

    let currentTime = 0
    for (let i = 0; i < 5; i++) {
      currentTime += INTRO_DURATION_MS
      flow = tickFlow(flow, currentTime)

      // Pick fight
      flow = keyPressFlow(flow, 'a', false, SAMPLE_MOMENTS, 777, currentTime + 10)
      currentTime += VOTE_DURATION_MS
      flow = tickFlow(flow, currentTime)

      currentTime += 2000 // lock duration
      flow = tickFlow(flow, currentTime)
    }

    expect(flow.proRecording?.phase).toBe('name')

    // Type pro name V1C and press enter
    flow = keyPressFlow(flow, 'v', false, SAMPLE_MOMENTS, 777, currentTime + 100)
    flow = keyPressFlow(flow, '1', false, SAMPLE_MOMENTS, 777, currentTime + 200)
    flow = keyPressFlow(flow, 'c', false, SAMPLE_MOMENTS, 777, currentTime + 300)
    flow = keyPressFlow(flow, 'enter', false, SAMPLE_MOMENTS, 777, currentTime + 400)

    // Transitions directly to attract with proRun set; crewEntry is never shown
    expect(flow.screen).toBe('attract')
    expect(flow.proRun?.name).toBe('V1C')
    expect(flow.crewEntry).toBeNull()
    expect(flow.pendingCrewSave).toBeNull()
  })
})
