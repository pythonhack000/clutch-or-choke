import {
  VOTE_DURATION_MS,
  VOTE_SFX_MIN_INTERVAL_MS,
  VOTE_SFX_VOLUME,
  VOTE_TICK_SECONDS,
} from '../game/tuning'
import type { MatchState } from '../game/match'
import { totalVotes } from '../game/vote'

export type SfxName = 'start' | 'vote' | 'tick' | 'reveal' | 'right' | 'wrong'

export const SFX_URLS: Record<SfxName, string> = {
  start: '/sfx/start.mp3',
  vote: '/sfx/vote.mp3',
  tick: '/sfx/tick.mp3',
  reveal: '/sfx/reveal.mp3',
  right: '/sfx/right.mp3',
  wrong: '/sfx/wrong.mp3',
} as const

export interface SfxController {
  readonly ensureAudioContext: () => AudioContext | null
  readonly getAudioContext: () => AudioContext | null
  readonly setAudioContext: (ctx: AudioContext | null) => void
  readonly isMuted: () => boolean
  readonly setMuted: (muted: boolean) => void
  readonly toggleMute: () => boolean
  readonly loadBuffers: () => Promise<void>
  readonly setBuffer: (name: SfxName, buffer: AudioBuffer | null) => void
  readonly getBuffer: (name: SfxName) => AudioBuffer | null
  readonly clearBuffers: () => void
  readonly playStart: () => AudioBufferSourceNode | null
  readonly playVote: (nowMs?: number) => AudioBufferSourceNode | null
  readonly playTick: (second?: number) => AudioBufferSourceNode | null
  readonly playReveal: () => AudioBufferSourceNode | null
  readonly playRevealSting: () => AudioBufferSourceNode | null
  readonly playRight: () => AudioBufferSourceNode | null
  readonly playWrong: () => AudioBufferSourceNode | null
  readonly playCheerSwell: () => AudioBufferSourceNode | null
  readonly playLowBuzz: () => AudioBufferSourceNode | null
  readonly playCrowdSwell: () => void
  readonly update: (match: MatchState | null, nowMs?: number) => void
  readonly reset: () => void
}

let globalAudioCtx: AudioContext | null = null
let masterGainNode: GainNode | null = null
let isMutedState = false

const sfxBuffers: Partial<Record<SfxName, AudioBuffer>> = {}
let buffersLoadStarted = false
let buffersPromise: Promise<void> | null = null
let lastVoteTimeMs = -Infinity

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

export function getSfxBuffer(name: SfxName): AudioBuffer | null {
  return sfxBuffers[name] ?? null
}

export function setSfxBuffer(name: SfxName, buffer: AudioBuffer | null): void {
  if (buffer) {
    sfxBuffers[name] = buffer
  } else {
    delete sfxBuffers[name]
  }
}

export function clearSfxBuffers(): void {
  const names = Object.keys(sfxBuffers) as SfxName[]
  for (const name of names) {
    delete sfxBuffers[name]
  }
  buffersLoadStarted = false
  buffersPromise = null
  lastVoteTimeMs = -Infinity
}

async function decodeAudioDataSafe(ctx: AudioContext, arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    try {
      const result = ctx.decodeAudioData(
        arrayBuffer,
        (buffer) => resolve(buffer),
        (err) => reject(err)
      )
      if (result && typeof (result as Promise<AudioBuffer>).then === 'function') {
        (result as Promise<AudioBuffer>).then(resolve).catch(reject)
      }
    } catch (err) {
      reject(err)
    }
  })
}

export async function loadSfxBuffers(ctx: AudioContext | null = globalAudioCtx): Promise<void> {
  if (!ctx) return
  buffersLoadStarted = true
  if (buffersPromise) return buffersPromise

  buffersPromise = (async () => {
    if (typeof fetch === 'undefined') return
    const names = Object.keys(SFX_URLS) as SfxName[]
    await Promise.all(
      names.map(async (name) => {
        if (sfxBuffers[name]) return
        try {
          const res = await fetch(SFX_URLS[name])
          if (!res.ok) return
          const arrayBuffer = await res.arrayBuffer()
          const decoded = await decodeAudioDataSafe(ctx, arrayBuffer)
          sfxBuffers[name] = decoded
        } catch {
          // Ignore decoding or fetch errors
        }
      })
    )
  })()

  return buffersPromise
}

/**
 * Initializes or returns the active Web Audio context.
 * AudioContext is instantiated and buffers are decoded once after the first key press.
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

  if (globalAudioCtx && !buffersLoadStarted) {
    loadSfxBuffers(globalAudioCtx).catch(() => {
      // Ignore background decoding errors
    })
  }

  return globalAudioCtx
}

export function playSample(name: SfxName, volume: number = 1.0): AudioBufferSourceNode | null {
  const output = getMasterOutput()
  if (!output) return null
  const buffer = sfxBuffers[name]
  if (!buffer) return null

  const { ctx, destination } = output
  const now = ctx.currentTime

  const source = ctx.createBufferSource()
  source.buffer = buffer

  if (volume !== 1.0) {
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(volume, now)
    source.connect(gain)
    gain.connect(destination)
  } else {
    source.connect(destination)
  }

  source.start(now)
  return source
}

export function playStart(): AudioBufferSourceNode | null {
  return playSample('start', 1.0)
}

export function playVote(nowMs?: number): AudioBufferSourceNode | null {
  const currentTimeMs =
    nowMs ?? (typeof performance !== 'undefined' ? performance.now() : Date.now())
  if (currentTimeMs - lastVoteTimeMs < VOTE_SFX_MIN_INTERVAL_MS) {
    return null
  }
  lastVoteTimeMs = currentTimeMs
  return playSample('vote', VOTE_SFX_VOLUME)
}

export function playTick(_second?: number): AudioBufferSourceNode | null {
  return playSample('tick', 1.0)
}

export function playReveal(): AudioBufferSourceNode | null {
  return playSample('reveal', 1.0)
}

export function playRevealSting(): AudioBufferSourceNode | null {
  return playReveal()
}

/** Extra time after the swell's end before its nodes are disconnected. */
const SWELL_RELEASE_MARGIN_S = 0.1

/**
 * Synthesises a crowd noise swell layered under right.mp3.
 */
export function playCrowdSwell(): void {
  const output = getMasterOutput()
  if (!output) return

  const { ctx, destination } = output
  const now = ctx.currentTime
  const duration = 0.85

  const bufferSize = Math.floor(ctx.sampleRate * duration)
  if (bufferSize <= 0) return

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

    // Release on a wall clock timer: without an audio device currentTime can stay frozen,
    // onended then never fires and the nodes would pile up for the whole booth day.
    setTimeout(() => {
      noiseSource.disconnect()
      noiseFilter.disconnect()
      noiseGain.disconnect()
    }, (duration + SWELL_RELEASE_MARGIN_S) * 1000)
  } catch {
    // In case buffer creation fails in mock environments
  }
}

export function playRight(): AudioBufferSourceNode | null {
  playCrowdSwell()
  return playSample('right', 1.0)
}

export function playCheerSwell(): AudioBufferSourceNode | null {
  return playRight()
}

export function playWrong(): AudioBufferSourceNode | null {
  return playSample('wrong', 1.0)
}

export function playLowBuzz(): AudioBufferSourceNode | null {
  return playWrong()
}

/**
 * Sound state tracker across match ticks.
 */
export class SoundManager implements SfxController {
  private lastPhase: string | null = null
  private lastMomentIndex: number = -1
  private lastVoteTickSec: number = -1
  private lastTotalVotes: number = -1
  private isMatchActive: boolean = false

  readonly ensureAudioContext = ensureAudioContext
  readonly getAudioContext = getAudioContext
  readonly setAudioContext = setAudioContext
  readonly isMuted = isMuted
  readonly setMuted = setMuted
  readonly toggleMute = toggleMute
  readonly loadBuffers = loadSfxBuffers
  readonly setBuffer = setSfxBuffer
  readonly getBuffer = getSfxBuffer
  readonly clearBuffers = clearSfxBuffers
  readonly playStart = playStart
  readonly playVote = playVote
  readonly playTick = playTick
  readonly playReveal = playReveal
  readonly playRevealSting = playRevealSting
  readonly playRight = playRight
  readonly playWrong = playWrong
  readonly playCheerSwell = playCheerSwell
  readonly playLowBuzz = playLowBuzz
  readonly playCrowdSwell = playCrowdSwell

  reset(): void {
    this.lastPhase = null
    this.lastMomentIndex = -1
    this.lastVoteTickSec = -1
    this.lastTotalVotes = -1
    this.isMatchActive = false
  }

  update(match: MatchState | null, nowMs?: number): void {
    if (!match) {
      this.reset()
      return
    }

    const { phase, momentIndex, phaseStartedAtMs, lastRound } = match
    const currentNowMs = nowMs ?? match.nowMs

    // Detect match start (transition from no active match)
    if (!this.isMatchActive) {
      this.isMatchActive = true
      this.playStart()
    }

    // If moment changed or phase changed away from vote, reset vote tick & vote tracker
    if (momentIndex !== this.lastMomentIndex || phase !== 'vote') {
      this.lastVoteTickSec = -1
      this.lastTotalVotes = -1
    }

    // Vote phase sounds: countdown ticks and vote presses
    if (phase === 'vote') {
      const votes = totalVotes(match.tally)
      if (this.lastTotalVotes >= 0 && votes > this.lastTotalVotes) {
        this.playVote(currentNowMs)
      }
      this.lastTotalVotes = votes

      const timeRemainingMs = Math.max(0, VOTE_DURATION_MS - (currentNowMs - phaseStartedAtMs))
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
      this.playReveal()

      if (lastRound) {
        const hasCorrect = lastRound.left.correct || lastRound.right.correct
        const hasWrong =
          (lastRound.left.call !== null && !lastRound.left.correct) ||
          (lastRound.right.call !== null && !lastRound.right.correct)

        if (hasCorrect) {
          this.playRight()
        }
        if (hasWrong) {
          this.playWrong()
        }
      }
    }

    this.lastPhase = phase
    this.lastMomentIndex = momentIndex
  }
}

export const sfx = new SoundManager()
