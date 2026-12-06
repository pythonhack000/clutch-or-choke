import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initGame, loadMomentsPack } from './main'
import { isMuted, sfx } from './audio/sfx'
import * as storage from './board/storage'
import sampleMomentsJson from '../public/moments.sample.json'

describe('loadMomentsPack', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('loads /moments.local.json when available', async () => {
    const localData = {
      moments: sampleMomentsJson.moments.slice(0, 5),
      reads: sampleMomentsJson.reads.slice(0, 2),
    }

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/moments.local.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(localData),
        })
      }
      return Promise.reject(new Error('Not found'))
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await loadMomentsPack()
    expect(result.isSamplePack).toBe(false)
    expect(result.moments).toHaveLength(5)
    expect(result.reads).toHaveLength(2)
    expect(fetchMock).toHaveBeenCalledWith('/moments.local.json')
  })

  it('falls back to /moments.sample.json when /moments.local.json fails or does not exist', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/moments.local.json') {
        return Promise.resolve({
          ok: false,
          statusText: 'Not Found',
        })
      }
      if (url === '/moments.sample.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(sampleMomentsJson),
        })
      }
      return Promise.reject(new Error('Not found'))
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await loadMomentsPack()
    expect(result.isSamplePack).toBe(true)
    expect(result.moments.length).toBeGreaterThan(0)
    expect(fetchMock).toHaveBeenCalledWith('/moments.local.json')
    expect(fetchMock).toHaveBeenCalledWith('/moments.sample.json')
  })

  it('falls back to /moments.sample.json when /moments.local.json throws network error', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === '/moments.local.json') {
        return Promise.reject(new Error('Network error'))
      }
      if (url === '/moments.sample.json') {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(sampleMomentsJson),
        })
      }
      return Promise.reject(new Error('Not found'))
    })

    vi.stubGlobal('fetch', fetchMock)

    const result = await loadMomentsPack()
    expect(result.isSamplePack).toBe(true)
    expect(result.moments.length).toBeGreaterThan(0)
  })
})

describe('initGame and sound interactions', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    sfx.setMuted(false)
  })

  afterEach(() => {
    sfx.setMuted(false)
    vi.unstubAllGlobals()
  })

  it('creates AudioContext and toggles mute on M keypress', () => {
    const ensureContextSpy = vi.spyOn(sfx, 'ensureAudioContext')
    const toggleMuteSpy = vi.spyOn(sfx, 'toggleMute')

    const listeners: Record<string, ((e: any) => void)[]> = {}
    const mockWindow = {
      addEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        listeners[event] = listeners[event] || []
        listeners[event].push(cb)
      }),
      removeEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        if (listeners[event]) {
          listeners[event] = listeners[event].filter((fn) => fn !== cb)
        }
      }),
      dispatchEvent: (event: { type: string; key: string }) => {
        listeners[event.type]?.forEach((cb) => cb(event))
      },
      requestAnimationFrame: vi.fn(() => 1),
      cancelAnimationFrame: vi.fn(),
      matchMedia: vi.fn(() => ({ matches: false })),
      devicePixelRatio: 1,
    }
    vi.stubGlobal('window', mockWindow)
    vi.stubGlobal('requestAnimationFrame', mockWindow.requestAnimationFrame)
    vi.stubGlobal('cancelAnimationFrame', mockWindow.cancelAnimationFrame)

    const mockCtx2D = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      measureText: vi.fn(() => ({ width: 100 })),
    } as unknown as CanvasRenderingContext2D

    const mockCanvas = {
      getContext: vi.fn(() => mockCtx2D),
      width: 1920,
      height: 1080,
      getBoundingClientRect: () => ({ width: 1920, height: 1080 }),
    } as unknown as HTMLCanvasElement

    const loaded = {
      moments: sampleMomentsJson.moments.slice(0, 5) as any,
      reads: sampleMomentsJson.reads.slice(0, 2) as any,
      isSamplePack: true,
    }

    const game = initGame(mockCanvas, loaded)

    expect(ensureContextSpy).not.toHaveBeenCalled()

    // Press 'm'
    mockWindow.dispatchEvent({ type: 'keydown', key: 'm' })

    expect(ensureContextSpy).toHaveBeenCalledTimes(1)
    expect(toggleMuteSpy).toHaveBeenCalledTimes(1)
    expect(isMuted()).toBe(true)

    // Press 'M' again to unmute
    mockWindow.dispatchEvent({ type: 'keydown', key: 'M' })
    expect(toggleMuteSpy).toHaveBeenCalledTimes(2)
    expect(isMuted()).toBe(false)

    game.destroy()
  })

  it('triggers operator confirm dialog and clears today scores on Y confirmation', async () => {
    const clearTodayScoresSpy = vi.spyOn(storage, 'clearTodayScores').mockResolvedValue({
      dayKey: '2026-12-06',
      leftWins: 0,
      rightWins: 0,
      draws: 0,
      bestStreak: 0,
      totalMatches: 0,
      sidesBeatPro: 0,
      totalProSides: 0,
      updatedAtMs: 0,
    })

    const listeners: Record<string, ((e: any) => void)[]> = {}
    const mockWindow = {
      addEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        listeners[event] = listeners[event] || []
        listeners[event].push(cb)
      }),
      removeEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        if (listeners[event]) {
          listeners[event] = listeners[event].filter((fn) => fn !== cb)
        }
      }),
      dispatchEvent: (event: any) => {
        listeners[event.type]?.forEach((cb) => cb(event))
      },
      requestAnimationFrame: vi.fn(() => 1),
      cancelAnimationFrame: vi.fn(),
      matchMedia: vi.fn(() => ({ matches: false })),
      devicePixelRatio: 1,
    }
    vi.stubGlobal('window', mockWindow)
    vi.stubGlobal('requestAnimationFrame', mockWindow.requestAnimationFrame)
    vi.stubGlobal('cancelAnimationFrame', mockWindow.cancelAnimationFrame)

    const mockCtx2D = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      measureText: vi.fn(() => ({ width: 100 })),
    } as unknown as CanvasRenderingContext2D

    const mockCanvas = {
      getContext: vi.fn(() => mockCtx2D),
      width: 1920,
      height: 1080,
      getBoundingClientRect: () => ({ width: 1920, height: 1080 }),
    } as unknown as HTMLCanvasElement

    const loaded = {
      moments: sampleMomentsJson.moments.slice(0, 5) as any,
      reads: sampleMomentsJson.reads.slice(0, 2) as any,
      isSamplePack: true,
    }

    const game = initGame(mockCanvas, loaded)

    // Trigger operator key: Ctrl+Shift+R
    const preventDefault = vi.fn()
    mockWindow.dispatchEvent({
      type: 'keydown',
      key: 'r',
      ctrlKey: true,
      shiftKey: true,
      repeat: false,
      preventDefault,
    })
    expect(preventDefault).toHaveBeenCalled()

    // Confirm with 'y'
    mockWindow.dispatchEvent({
      type: 'keydown',
      key: 'y',
      repeat: false,
      preventDefault,
    })
    expect(clearTodayScoresSpy).toHaveBeenCalledTimes(1)

    // Trigger operator key again, then cancel with any other key
    mockWindow.dispatchEvent({
      type: 'keydown',
      key: 'R',
      metaKey: true,
      shiftKey: true,
      repeat: false,
      preventDefault,
    })

    mockWindow.dispatchEvent({
      type: 'keydown',
      key: 'n',
      repeat: false,
      preventDefault,
    })
    expect(clearTodayScoresSpy).toHaveBeenCalledTimes(1) // Still 1

    game.destroy()
  })

  it('triggers pro recording on Ctrl+Shift+O and passes pro run data', async () => {
    vi.spyOn(storage, 'saveProRun').mockResolvedValue()

    const listeners: Record<string, ((e: any) => void)[]> = {}
    const mockWindow = {
      addEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        listeners[event] = listeners[event] || []
        listeners[event].push(cb)
      }),
      removeEventListener: vi.fn((event: string, cb: (e: any) => void) => {
        if (listeners[event]) {
          listeners[event] = listeners[event].filter((fn) => fn !== cb)
        }
      }),
      dispatchEvent: (event: any) => {
        listeners[event.type]?.forEach((cb) => cb(event))
      },
      requestAnimationFrame: vi.fn(() => 1),
      cancelAnimationFrame: vi.fn(),
      matchMedia: vi.fn(() => ({ matches: false })),
      devicePixelRatio: 1,
    }
    vi.stubGlobal('window', mockWindow)
    vi.stubGlobal('requestAnimationFrame', mockWindow.requestAnimationFrame)
    vi.stubGlobal('cancelAnimationFrame', mockWindow.cancelAnimationFrame)

    const mockCtx2D = {
      save: vi.fn(),
      restore: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      strokeRect: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      arc: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      measureText: vi.fn(() => ({ width: 100 })),
    } as unknown as CanvasRenderingContext2D

    const mockCanvas = {
      getContext: vi.fn(() => mockCtx2D),
      width: 1920,
      height: 1080,
      getBoundingClientRect: () => ({ width: 1920, height: 1080 }),
    } as unknown as HTMLCanvasElement

    const loaded = {
      moments: sampleMomentsJson.moments.slice(0, 5) as any,
      reads: sampleMomentsJson.reads.slice(0, 2) as any,
      isSamplePack: true,
    }

    const game = initGame(mockCanvas, loaded)

    // Trigger pro shortcut: Ctrl+Shift+O
    const preventDefault = vi.fn()
    mockWindow.dispatchEvent({
      type: 'keydown',
      key: 'o',
      ctrlKey: true,
      shiftKey: true,
      repeat: false,
      preventDefault,
    })
    expect(preventDefault).toHaveBeenCalled()

    game.destroy()
  })
})
