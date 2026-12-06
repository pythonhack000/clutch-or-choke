import { VOTE_DURATION_MS, VOTE_TICK_SECONDS } from '../game/tuning'
import type { MatchState } from '../game/match'

export interface SfxController {
  readonly ensureAudioContext: () => AudioContext | null
  readonly getAudioContext: () => AudioContext | null
  readonly setAudioContext: (ctx: AudioContext | null) => void
  readonly isMuted: () => boolean
  readonly setMuted: (muted: boolean) => void
  readonly toggleMute: () => boolean
  readonly playTick: (second?: number) => void
  readonly playRevealSting: () => void
  readonly playCheerSwell: () => void
  readonly playLowBuzz: () => void
  readonly update: (match: MatchState | null) => void
  readonly reset: () => void
}

let globalAudioCtx: AudioContext | null = null
let masterGainNode: GainNode | null = null
let isMutedState = false

function getAudioContextClass(): typeof AudioContext | undefined {
  if (typeof window !== 'undefined') {
    const winCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (winCtx) return winCtx
  }
  if (typeof globalThis !== 'undefined') {
    const globalCtx = globalThis as unknown as {
      AudioContext?: typeof AudioContext
      webkitAudioContext?: typeof AudioContext
    }
    if (globalCtx.AudioContext) return globalCtx.AudioContext
    if (globalCtx.webkitAudioContext) return globalCtx.webkitAudioContext
  }
  return undefined
}

/**
 * Initializes or returns the active Web Audio context.
 * AudioContext is instantiated only when this function is called (e.g. after the first key press).
 */
export function ensureAudioContext(): AudioContext | null {
  if (!globalAudioCtx) {
    const AudioCtxClass = getAudioContextClass()
    if (AudioCtxClass) {
      try {
        globalAudioCtx = new AudioCtxClass()
        masterGainNode = globalAudioCtx.createGain()
        masterGainNode.gain.setValueAtTime(isMutedState ? 0 : 1, globalAudioCtx.currentTime)
        masterGainNode.connect(globalAudioCtx.destination)
      } catch {
        globalAudioCtx = null
        masterGainNode = null
      }
    }
  }

  if (globalAudioCtx && globalAudioCtx.state === 'suspended') {
    globalAudioCtx.resume().catch(() => {
      // Ignore autoplay policy rejections if context cannot be resumed yet
    })
  }

  return globalAudioCtx
}

export function getAudioContext(): AudioContext | null {
  return globalAudioCtx
}

export function setAudioContext(ctx: AudioContext | null): void {
  globalAudioCtx = ctx
  if (ctx) {
    try {
      masterGainNode = ctx.createGain()
      masterGainNode.gain.setValueAtTime(isMutedState ? 0 : 1, ctx.currentTime)
      masterGainNode.connect(ctx.destination)
    } catch {
      masterGainNode = null
    }
  } else {
    masterGainNode = null
  }
}

export function isMuted(): boolean {
  return isMutedState
}

export function setMuted(muted: boolean): void {
  isMutedState = muted
  if (masterGainNode && globalAudioCtx) {
    masterGainNode.gain.setValueAtTime(isMutedState ? 0 : 1, globalAudioCtx.currentTime)
  }
}

export function toggleMute(): boolean {
  setMuted(!isMutedState)
  return isMutedState
}

function getMasterOutput(): { ctx: AudioContext; destination: AudioNode } | null {
  if (!globalAudioCtx) return null
  if (isMutedState) return null
  const destination = masterGainNode || globalAudioCtx.destination
  return { ctx: globalAudioCtx, destination }
}

/**
 * Synthesises a crisp countdown tick for the last 3 vote seconds.
 */
export function playTick(second: number = 1): void {
  const output = getMasterOutput()
  if (!output) return

  const { ctx, destination } = output
  const now = ctx.currentTime

  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const filter = ctx.createBiquadFilter()

  // High pitch tick, slightly higher for the final second
  const baseFreq = second === 1 ? 1100 : 900
  osc.type = 'sine'
  osc.frequency.setValueAtTime(baseFreq, now)
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.5, now + 0.035)

  filter.type = 'highpass'
  filter.frequency.setValueAtTime(350, now)

  gain.gain.setValueAtTime(0.4, now)
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045)

  osc.connect(filter)
  filter.connect(gain)
  gain.connect(destination)

  osc.start(now)
  osc.stop(now + 0.05)

  osc.onended = () => {
    osc.disconnect()
    filter.disconnect()
    gain.disconnect()
  }
}

/**
 * Synthesises a dramatic reveal sting chord as the card turns over.
 */
export function playRevealSting(): void {
  const output = getMasterOutput()
  if (!output) return

  const { ctx, destination } = output
  const now = ctx.currentTime
  const duration = 0.55

  // Tense dramatic chord (D3, A3, D4, F4)
  const freqs = [146.83, 220.0, 293.66, 349.23]
  const chordGain = ctx.createGain()
  const filter = ctx.createBiquadFilter()

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(3200, now)
  filter.frequency.exponentialRampToValueAtTime(450, now + duration)

  chordGain.gain.setValueAtTime(0.01, now)
  chordGain.gain.linearRampToValueAtTime(0.35, now + 0.015)
  chordGain.gain.exponentialRampToValueAtTime(0.001, now + duration)

  filter.connect(chordGain)
  chordGain.connect(destination)

  const oscs = freqs.map((freq, i) => {
    const osc = ctx.createOscillator()
    osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    osc.connect(filter)
    osc.start(now)
    osc.stop(now + duration)
    return osc
  })

  // Impact sub thump
  const subOsc = ctx.createOscillator()
  const subGain = ctx.createGain()
  subOsc.type = 'sine'
  subOsc.frequency.setValueAtTime(90, now)
  subOsc.frequency.exponentialRampToValueAtTime(35, now + 0.2)
  subGain.gain.setValueAtTime(0.4, now)
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)

  subOsc.connect(subGain)
  subGain.connect(destination)
  subOsc.start(now)
  subOsc.stop(now + 0.25)

  subOsc.onended = () => {
    subOsc.disconnect()
    subGain.disconnect()
    oscs.forEach((osc) => osc.disconnect())
    filter.disconnect()
    chordGain.disconnect()
  }
}

/**
 * Synthesises an uplifting cheer swell for a right call.
 */
export function playCheerSwell(): void {
  const output = getMasterOutput()
  if (!output) return

  const { ctx, destination } = output
  const now = ctx.currentTime
  const duration = 0.85

  // Synthesised crowd noise swell
  const bufferSize = Math.floor(ctx.sampleRate * duration)
  if (bufferSize > 0) {
    try {
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate)
      const data = noiseBuffer.getChannelData(0)
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1
      }

      const noiseSource = ctx.createBufferSource()
      noiseSource.buffer = noiseBuffer

      const noiseFilter = ctx.createBiquadFilter()
      noiseFilter.type = 'bandpass'
      noiseFilter.frequency.setValueAtTime(800, now)
      noiseFilter.frequency.exponentialRampToValueAtTime(2200, now + 0.3)
      noiseFilter.frequency.exponentialRampToValueAtTime(1200, now + duration)
      noiseFilter.Q.setValueAtTime(2.0, now)

      const noiseGain = ctx.createGain()
      noiseGain.gain.setValueAtTime(0.01, now)
      noiseGain.gain.linearRampToValueAtTime(0.25, now + 0.22)
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration)

      noiseSource.connect(noiseFilter)
      noiseFilter.connect(noiseGain)
      noiseGain.connect(destination)

      noiseSource.start(now)
      noiseSource.stop(now + duration)

      noiseSource.onended = () => {
        noiseSource.disconnect()
        noiseFilter.disconnect()
        noiseGain.disconnect()
      }
    } catch {
      // In case buffer creation fails in mock environments
    }
  }

  // Harmonic chord swell (C4, E4, G4, C5)
  const freqs = [261.63, 329.63, 392.0, 523.25]
  const chordGain = ctx.createGain()
  chordGain.gain.setValueAtTime(0.01, now)
  chordGain.gain.linearRampToValueAtTime(0.28, now + 0.2)
  chordGain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  chordGain.connect(destination)

  const oscs = freqs.map((freq) => {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    osc.connect(chordGain)
    osc.start(now)
    osc.stop(now + duration)
    return osc
  })

  setTimeout(() => {
    oscs.forEach((osc) => {
      try {
        osc.disconnect()
      } catch {
        // Ignore disconnect errors
      }
    })
    try {
      chordGain.disconnect()
    } catch {
      // Ignore disconnect errors
    }
  }, duration * 1000 + 50)
}

/**
 * Synthesises a low buzzer sound for a wrong call.
 */
export function playLowBuzz(): void {
  const output = getMasterOutput()
  if (!output) return

  const { ctx, destination } = output
  const now = ctx.currentTime
  const duration = 0.28

  const buzzGain = ctx.createGain()
  const filter = ctx.createBiquadFilter()

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(650, now)

  buzzGain.gain.setValueAtTime(0.01, now)
  buzzGain.gain.linearRampToValueAtTime(0.3, now + 0.01)
  buzzGain.gain.setValueAtTime(0.28, now + duration - 0.05)
  buzzGain.gain.exponentialRampToValueAtTime(0.001, now + duration)

  filter.connect(buzzGain)
  buzzGain.connect(destination)

  // Two slightly detuned oscillators for gritty buzzer sound
  const osc1 = ctx.createOscillator()
  const osc2 = ctx.createOscillator()

  osc1.type = 'sawtooth'
  osc1.frequency.setValueAtTime(115, now)

  osc2.type = 'square'
  osc2.frequency.setValueAtTime(118.5, now)

  osc1.connect(filter)
  osc2.connect(filter)

  osc1.start(now)
  osc2.start(now)

  osc1.stop(now + duration)
  osc2.stop(now + duration)

  osc1.onended = () => {
    osc1.disconnect()
    osc2.disconnect()
    filter.disconnect()
    buzzGain.disconnect()
  }
}

/**
 * Sound state tracker across match ticks.
 */
export class SoundManager implements SfxController {
  private lastPhase: string | null = null
  private lastMomentIndex: number = -1
  private lastVoteTickSec: number = -1

  readonly ensureAudioContext = ensureAudioContext
  readonly getAudioContext = getAudioContext
  readonly setAudioContext = setAudioContext
  readonly isMuted = isMuted
  readonly setMuted = setMuted
  readonly toggleMute = toggleMute
  readonly playTick = playTick
  readonly playRevealSting = playRevealSting
  readonly playCheerSwell = playCheerSwell
  readonly playLowBuzz = playLowBuzz

  reset(): void {
    this.lastPhase = null
    this.lastMomentIndex = -1
    this.lastVoteTickSec = -1
  }

  update(match: MatchState | null): void {
    if (!match) {
      this.reset()
      return
    }

    const { phase, momentIndex, phaseStartedAtMs, nowMs, lastRound } = match

    // If moment changed or phase changed away from vote, reset vote tick tracker
    if (momentIndex !== this.lastMomentIndex || phase !== 'vote') {
      this.lastVoteTickSec = -1
    }

    // Vote countdown ticks for last 3 seconds (3, 2, 1)
    if (phase === 'vote') {
      const timeRemainingMs = Math.max(0, VOTE_DURATION_MS - (nowMs - phaseStartedAtMs))
      const secRemaining = Math.ceil(timeRemainingMs / 1000)

      if (
        secRemaining <= VOTE_TICK_SECONDS &&
        secRemaining >= 1 &&
        secRemaining !== this.lastVoteTickSec
      ) {
        this.lastVoteTickSec = secRemaining
        this.playTick(secRemaining)
      }
    }

    // Phase transition to 'reveal'
    if (phase === 'reveal' && this.lastPhase !== 'reveal') {
      this.playRevealSting()

      if (lastRound) {
        const hasCorrect = lastRound.left.correct || lastRound.right.correct
        const hasWrong =
          (lastRound.left.call !== null && !lastRound.left.correct) ||
          (lastRound.right.call !== null && !lastRound.right.correct)

        if (hasCorrect) {
          this.playCheerSwell()
        }
        if (hasWrong) {
          this.playLowBuzz()
        }
      }
    }

    this.lastPhase = phase
    this.lastMomentIndex = momentIndex
  }
}

export const sfx = new SoundManager()
