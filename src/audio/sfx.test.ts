import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  ensureAudioContext,
  getAudioContext,
  isMuted,
  playCheerSwell,
  playLowBuzz,
  playRevealSting,
  playTick,
  setAudioContext,
  setMuted,
  SoundManager,
  toggleMute,
} from './sfx'
import type { MatchState } from '../game/match'
import type { Moment } from '../game/moment'
import { createTally } from '../game/vote'

function createMockAudioContext(): AudioContext {
  const destination = {} as AudioNode
  const mockContext = {
    currentTime: 10,
    sampleRate: 44100,
    state: 'running',
    destination,
    createGain: vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createOscillator: vi.fn(() => ({
      type: 'sine',
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    })),
    createBiquadFilter: vi.fn(() => ({
      type: 'lowpass',
      frequency: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      Q: {
        setValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => ({
      numberOfChannels: channels,
      length,
      sampleRate,
      getChannelData: vi.fn(() => new Float32Array(length)),
    })),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
      onended: null,
    })),
    resume: vi.fn().mockResolvedValue(undefined),
  } as unknown as AudioContext

  return mockContext
}

const sampleMoment: Moment = {
  id: 'm1',
  map: 'Harbor',
  clutcherSide: 'attack',
  opponents: 3,
  spikePlanted: true,
  timeLeftS: 28,
  ending: 'fight',
  label: 'Sample moment',
}

function createTestMatchState(overrides: Partial<MatchState> = {}): MatchState {
  return {
    phase: 'intro',
    momentIndex: 0,
    moments: [sampleMoment],
    currentMoment: sampleMoment,
    tally: createTally(),
    score: { left: 0, right: 0 },
    streak: { left: 0, right: 0 },
    bestStreak: { left: 0, right: 0 },
    lastRound: null,
    winner: null,
    phaseStartedAtMs: 0,
    nowMs: 0,
    isEnded: false,
    ...overrides,
  }
}

describe('SFX & Web Audio synthesizer', () => {
  let mockCtx: AudioContext

  beforeEach(() => {
    vi.restoreAllMocks()
    setMuted(false)
    mockCtx = createMockAudioContext()
    setAudioContext(mockCtx)
  })

  afterEach(() => {
    setAudioContext(null)
    setMuted(false)
    vi.unstubAllGlobals()
  })

  it('manages mute state via isMuted, setMuted, and toggleMute', () => {
    expect(isMuted()).toBe(false)

    setMuted(true)
    expect(isMuted()).toBe(true)

    const toggled = toggleMute()
    expect(toggled).toBe(false)
    expect(isMuted()).toBe(false)

    toggleMute()
    expect(isMuted()).toBe(true)
  })

  it('instantiates AudioContext only on ensureAudioContext call', () => {
    setAudioContext(null)
    expect(getAudioContext()).toBeNull()

    const mockConstructor = vi.fn(function (this: any) {
      return createMockAudioContext()
    })
    vi.stubGlobal('AudioContext', mockConstructor)

    const ctx = ensureAudioContext()
    expect(mockConstructor).toHaveBeenCalledTimes(1)
    expect(ctx).not.toBeNull()
  })

  it('resumes suspended AudioContext in ensureAudioContext', () => {
    const suspendedCtx = createMockAudioContext()
    Object.defineProperty(suspendedCtx, 'state', { value: 'suspended' })
    setAudioContext(suspendedCtx)

    ensureAudioContext()
    expect(suspendedCtx.resume).toHaveBeenCalled()
  })

  it('plays tick sound with oscillator and filter', () => {
    playTick(3)
    expect(mockCtx.createOscillator).toHaveBeenCalled()
    expect(mockCtx.createBiquadFilter).toHaveBeenCalled()
    expect(mockCtx.createGain).toHaveBeenCalled()
  })

  it('plays tick sound with higher frequency for final second', () => {
    playTick(1)
    expect(mockCtx.createOscillator).toHaveBeenCalled()
  })

  it('plays reveal sting with multiple harmonic oscillators', () => {
    playRevealSting()
    // 4 chord oscillators + 1 sub oscillator = 5 oscillators
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(5)
    expect(mockCtx.createBiquadFilter).toHaveBeenCalled()
  })

  it('plays cheer swell with synthesized noise and chord tones', () => {
    playCheerSwell()
    expect(mockCtx.createBuffer).toHaveBeenCalled()
    expect(mockCtx.createBufferSource).toHaveBeenCalled()
    expect(mockCtx.createOscillator).toHaveBeenCalled()
  })

  it('plays low buzz with detuned dual oscillators', () => {
    playLowBuzz()
    expect(mockCtx.createOscillator).toHaveBeenCalledTimes(2)
    expect(mockCtx.createBiquadFilter).toHaveBeenCalled()
  })

  it('does not play sounds when muted', () => {
    setMuted(true)

    playTick()
    playRevealSting()
    playCheerSwell()
    playLowBuzz()

    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  describe('SoundManager state tracking', () => {
    let soundManager: SoundManager
    let tickSpy: any
    let revealSpy: any
    let cheerSpy: any
    let buzzSpy: any

    beforeEach(() => {
      soundManager = new SoundManager()
      tickSpy = vi.spyOn(soundManager, 'playTick').mockImplementation(() => {})
      revealSpy = vi.spyOn(soundManager, 'playRevealSting').mockImplementation(() => {})
      cheerSpy = vi.spyOn(soundManager, 'playCheerSwell').mockImplementation(() => {})
      buzzSpy = vi.spyOn(soundManager, 'playLowBuzz').mockImplementation(() => {})
    })

    it('plays ticks for the last 3 vote seconds (3s, 2s, 1s)', () => {
      // Vote phase starts (10s total)
      let match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 1000,
      })

      // 10s remaining (no tick)
      soundManager.update(match)
      expect(tickSpy).not.toHaveBeenCalled()

      // 4s remaining (no tick)
      match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 7000,
      })
      soundManager.update(match)
      expect(tickSpy).not.toHaveBeenCalled()

      // 3s remaining (triggers tick for sec 3)
      match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 8000, // 3000ms remaining => Math.ceil = 3s remaining
      })
      soundManager.update(match)
      expect(tickSpy).toHaveBeenCalledWith(3)

      // Same second repeated does not trigger duplicate tick
      soundManager.update(match)
      expect(tickSpy).toHaveBeenCalledTimes(1)

      // 2s remaining (triggers tick for sec 2)
      match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 9000, // 2000ms remaining => 2s
      })
      soundManager.update(match)
      expect(tickSpy).toHaveBeenCalledWith(2)
      expect(tickSpy).toHaveBeenCalledTimes(2)

      // 1s remaining (triggers tick for sec 1)
      match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 10000, // 1000ms remaining => 1s
      })
      soundManager.update(match)
      expect(tickSpy).toHaveBeenCalledWith(1)
      expect(tickSpy).toHaveBeenCalledTimes(3)
    })

    it('triggers reveal sting and cheer swell on correct call reveal', () => {
      const match = createTestMatchState({
        phase: 'reveal',
        lastRound: {
          left: { call: 'fight', correct: true },
          right: { call: 'choke', correct: false },
        },
      })

      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
      expect(cheerSpy).toHaveBeenCalledTimes(1)
      expect(buzzSpy).toHaveBeenCalledTimes(1)

      // Same phase tick does not re-trigger
      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
    })

    it('triggers reveal sting and low buzz when only wrong calls are made', () => {
      const match = createTestMatchState({
        phase: 'reveal',
        lastRound: {
          left: { call: 'save', correct: false },
          right: { call: 'choke', correct: false },
        },
      })

      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
      expect(cheerSpy).not.toHaveBeenCalled()
      expect(buzzSpy).toHaveBeenCalledTimes(1)
    })

    it('triggers only reveal sting when neither side voted', () => {
      const match = createTestMatchState({
        phase: 'reveal',
        lastRound: {
          left: { call: null, correct: false },
          right: { call: null, correct: false },
        },
      })

      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
      expect(cheerSpy).not.toHaveBeenCalled()
      expect(buzzSpy).not.toHaveBeenCalled()
    })

    it('resets tracking when match is null', () => {
      soundManager.update(null)
      expect(tickSpy).not.toHaveBeenCalled()
    })
  })
})
