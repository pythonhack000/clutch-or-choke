import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearSfxBuffers,
  ensureAudioContext,
  getAudioContext,
  getSfxBuffer,
  isMuted,
  loadSfxBuffers,
  playCrowdSwell,
  playLowBuzz,
  playReveal,
  playRevealSting,
  playRight,
  playStart,
  playTick,
  playVote,
  playWrong,
  setAudioContext,
  setMuted,
  setSfxBuffer,
  SFX_URLS,
  SoundManager,
  toggleMute,
} from './sfx'
import type { MatchState } from '../game/match'
import type { Moment } from '../game/moment'
import { createTally, press } from '../game/vote'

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
    decodeAudioData: vi.fn(
      (
        _data: ArrayBuffer,
        success?: (buf: AudioBuffer) => void
      ): Promise<AudioBuffer> => {
        const dummyBuffer = {
          numberOfChannels: 2,
          length: 44100,
          sampleRate: 44100,
          duration: 1.0,
          getChannelData: vi.fn(() => new Float32Array(44100)),
          copyFromChannel: vi.fn(),
          copyToChannel: vi.fn(),
        } as unknown as AudioBuffer
        if (success) {
          success(dummyBuffer)
        }
        return Promise.resolve(dummyBuffer)
      }
    ),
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

describe('SFX & Sampled sound effects', () => {
  let mockCtx: AudioContext
  let mockBuffer: AudioBuffer

  beforeEach(() => {
    vi.restoreAllMocks()
    clearSfxBuffers()
    setMuted(false)
    mockCtx = createMockAudioContext()
    setAudioContext(mockCtx)

    mockBuffer = {
      numberOfChannels: 1,
      length: 1000,
      sampleRate: 44100,
      duration: 0.1,
      getChannelData: vi.fn(() => new Float32Array(1000)),
      copyFromChannel: vi.fn(),
      copyToChannel: vi.fn(),
    } as unknown as AudioBuffer

    // Prepopulate buffers for sound tests
    setSfxBuffer('start', mockBuffer)
    setSfxBuffer('vote', mockBuffer)
    setSfxBuffer('tick', mockBuffer)
    setSfxBuffer('reveal', mockBuffer)
    setSfxBuffer('right', mockBuffer)
    setSfxBuffer('wrong', mockBuffer)
  })

  afterEach(() => {
    setAudioContext(null)
    setMuted(false)
    clearSfxBuffers()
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

  it('instantiates AudioContext and starts loading buffers on ensureAudioContext call', () => {
    setAudioContext(null)
    clearSfxBuffers()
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

  it('fetches and decodes all CC0 audio buffers once via loadSfxBuffers', async () => {
    clearSfxBuffers()
    const mockArrayBuffer = new ArrayBuffer(8)
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      arrayBuffer: () => Promise.resolve(mockArrayBuffer),
    })
    vi.stubGlobal('fetch', mockFetch)

    await loadSfxBuffers(mockCtx)

    expect(mockFetch).toHaveBeenCalledTimes(Object.keys(SFX_URLS).length)
    expect(mockCtx.decodeAudioData).toHaveBeenCalledTimes(Object.keys(SFX_URLS).length)
    expect(getSfxBuffer('start')).not.toBeNull()
    expect(getSfxBuffer('vote')).not.toBeNull()
    expect(getSfxBuffer('tick')).not.toBeNull()
    expect(getSfxBuffer('reveal')).not.toBeNull()
    expect(getSfxBuffer('right')).not.toBeNull()
    expect(getSfxBuffer('wrong')).not.toBeNull()

    // Second call should not refetch
    await loadSfxBuffers(mockCtx)
    expect(mockFetch).toHaveBeenCalledTimes(Object.keys(SFX_URLS).length)
  })

  it('plays start.mp3 buffer when playStart is called', () => {
    const source = playStart()
    expect(source).not.toBeNull()
    expect(mockCtx.createBufferSource).toHaveBeenCalled()
    expect(source?.start).toHaveBeenCalled()
  })

  it('plays vote.mp3 buffer with volume 0.35 and throttles to at most 1 per 60 ms', () => {
    clearSfxBuffers()
    setSfxBuffer('vote', mockBuffer)

    // First vote plays at volume 0.35
    const source1 = playVote(100)
    expect(source1).not.toBeNull()
    expect(mockCtx.createGain).toHaveBeenCalled()
    expect(mockCtx.createBufferSource).toHaveBeenCalled()

    // Immediate second vote within 60ms is throttled
    const source2 = playVote(130)
    expect(source2).toBeNull()

    // Third vote at 161ms (>= 60ms later) plays
    const source3 = playVote(161)
    expect(source3).not.toBeNull()
  })

  it('plays tick.mp3 buffer without synthesised oscillators', () => {
    const source = playTick(3)
    expect(source).not.toBeNull()
    expect(mockCtx.createBufferSource).toHaveBeenCalled()
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('plays reveal.mp3 buffer on playReveal and playRevealSting without synthesised oscillators', () => {
    const source1 = playReveal()
    expect(source1).not.toBeNull()
    const source2 = playRevealSting()
    expect(source2).not.toBeNull()
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('plays right.mp3 buffer and layers synthesised crowd swell under it', () => {
    const source = playRight()
    expect(source).not.toBeNull()
    expect(mockCtx.createBufferSource).toHaveBeenCalled()
    expect(mockCtx.createBuffer).toHaveBeenCalled()
    expect(mockCtx.createBiquadFilter).toHaveBeenCalled()
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('plays wrong.mp3 buffer on playWrong and playLowBuzz without synthesised oscillators', () => {
    const source1 = playWrong()
    expect(source1).not.toBeNull()
    const source2 = playLowBuzz()
    expect(source2).not.toBeNull()
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('synthesises crowd swell using noise buffer and bandpass filter without oscillators', () => {
    playCrowdSwell()
    expect(mockCtx.createBuffer).toHaveBeenCalled()
    expect(mockCtx.createBiquadFilter).toHaveBeenCalled()
    expect(mockCtx.createOscillator).not.toHaveBeenCalled()
  })

  it('releases the crowd swell nodes on a wall clock timer even when the audio clock never runs', () => {
    // A booth PC without an audio device keeps currentTime frozen, so onended never fires.
    vi.useFakeTimers()
    try {
      playCrowdSwell()
      const source = vi.mocked(mockCtx.createBufferSource).mock.results.at(-1)!.value
      expect(source.onended).toBeNull()
      expect(source.disconnect).not.toHaveBeenCalled()
      vi.advanceTimersByTime(1000)
      expect(source.disconnect).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not play sounds when muted', () => {
    setMuted(true)

    expect(playStart()).toBeNull()
    expect(playVote(200)).toBeNull()
    expect(playTick(1)).toBeNull()
    expect(playReveal()).toBeNull()
    expect(playRight()).toBeNull()
    expect(playWrong()).toBeNull()

    expect(mockCtx.createBufferSource).not.toHaveBeenCalled()
  })

  describe('SoundManager state tracking', () => {
    let soundManager: SoundManager
    let startSpy: any
    let voteSpy: any
    let tickSpy: any
    let revealSpy: any
    let rightSpy: any
    let wrongSpy: any

    beforeEach(() => {
      soundManager = new SoundManager()
      startSpy = vi.spyOn(soundManager, 'playStart').mockImplementation(() => null)
      voteSpy = vi.spyOn(soundManager, 'playVote').mockImplementation(() => null)
      tickSpy = vi.spyOn(soundManager, 'playTick').mockImplementation(() => null)
      revealSpy = vi.spyOn(soundManager, 'playReveal').mockImplementation(() => null)
      rightSpy = vi.spyOn(soundManager, 'playRight').mockImplementation(() => null)
      wrongSpy = vi.spyOn(soundManager, 'playWrong').mockImplementation(() => null)
    })

    it('plays start.mp3 when a match starts', () => {
      const match = createTestMatchState({
        phase: 'intro',
        phaseStartedAtMs: 0,
        nowMs: 0,
      })

      soundManager.update(match)
      expect(startSpy).toHaveBeenCalledTimes(1)

      // Subsequent update during same match does not re-trigger start
      soundManager.update(match)
      expect(startSpy).toHaveBeenCalledTimes(1)
    })

    it('plays vote.mp3 when votes are registered during vote phase', () => {
      let match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 1000,
        tally: createTally(),
      })

      soundManager.update(match)
      expect(voteSpy).not.toHaveBeenCalled()

      // A vote is pressed
      match = {
        ...match,
        tally: press(match.tally, 'a'),
        nowMs: 1100,
      }
      soundManager.update(match)
      expect(voteSpy).toHaveBeenCalledTimes(1)
      expect(voteSpy).toHaveBeenCalledWith(1100)
    })

    it('plays ticks for the last 3 vote seconds (3s, 2s, 1s)', () => {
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
        nowMs: 8000,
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
        nowMs: 9000,
      })
      soundManager.update(match)
      expect(tickSpy).toHaveBeenCalledWith(2)
      expect(tickSpy).toHaveBeenCalledTimes(2)

      // 1s remaining (triggers tick for sec 1)
      match = createTestMatchState({
        phase: 'vote',
        phaseStartedAtMs: 1000,
        nowMs: 10000,
      })
      soundManager.update(match)
      expect(tickSpy).toHaveBeenCalledWith(1)
      expect(tickSpy).toHaveBeenCalledTimes(3)
    })

    it('triggers reveal sound and right/wrong sounds on reveal phase transition', () => {
      const match = createTestMatchState({
        phase: 'reveal',
        lastRound: {
          left: { call: 'fight', correct: true },
          right: { call: 'choke', correct: false },
        },
      })

      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
      expect(rightSpy).toHaveBeenCalledTimes(1)
      expect(wrongSpy).toHaveBeenCalledTimes(1)

      // Same phase tick does not re-trigger
      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
    })

    it('triggers reveal sound and wrong sound when only wrong calls are made', () => {
      const match = createTestMatchState({
        phase: 'reveal',
        lastRound: {
          left: { call: 'save', correct: false },
          right: { call: 'choke', correct: false },
        },
      })

      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
      expect(rightSpy).not.toHaveBeenCalled()
      expect(wrongSpy).toHaveBeenCalledTimes(1)
    })

    it('triggers only reveal sound when neither side voted', () => {
      const match = createTestMatchState({
        phase: 'reveal',
        lastRound: {
          left: { call: null, correct: false },
          right: { call: null, correct: false },
        },
      })

      soundManager.update(match)
      expect(revealSpy).toHaveBeenCalledTimes(1)
      expect(rightSpy).not.toHaveBeenCalled()
      expect(wrongSpy).not.toHaveBeenCalled()
    })

    it('resets tracking when match is null', () => {
      soundManager.update(null)
      expect(startSpy).not.toHaveBeenCalled()
      expect(tickSpy).not.toHaveBeenCalled()
    })
  })
})
