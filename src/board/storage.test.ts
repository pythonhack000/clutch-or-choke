import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  _resetStorageForTesting,
  clearProRun,
  clearTodayScores,
  loadDayScores,
  loadProRun,
  recordMatchResult,
  saveDayScores,
  saveProRun,
  subscribeToProRun,
  subscribeToScores,
} from './storage'
import { createEmptyDayScores, type DayScores } from './scores'
import type { ProRun } from '../game/pro'

describe('storage module', () => {
  let fakeStore: Record<string, any> = {}
  let listeners: ((event: any) => void)[] = []
  let postedMessages: any[] = []

  beforeEach(() => {
    fakeStore = {}
    listeners = []
    postedMessages = []
    _resetStorageForTesting()

    const mockIDB = {
      open: vi.fn(() => {
        const req: any = {
          result: {
            objectStoreNames: {
              contains: vi.fn(() => true),
            },
            transaction: vi.fn(() => ({
              objectStore: vi.fn(() => ({
                get: vi.fn((key: string) => {
                  const getReq: any = { result: fakeStore[key] }
                  queueMicrotask(() => getReq.onsuccess?.())
                  return getReq
                }),
                put: vi.fn((data: any) => {
                  fakeStore[data.dayKey] = data
                  const putReq: any = {}
                  queueMicrotask(() => putReq.onsuccess?.())
                  return putReq
                }),
                delete: vi.fn((key: string) => {
                  delete fakeStore[key]
                  const delReq: any = {}
                  queueMicrotask(() => delReq.onsuccess?.())
                  return delReq
                }),
              })),
            })),
          },
        }
        queueMicrotask(() => {
          req.onupgradeneeded?.()
          req.onsuccess?.()
        })
        return req
      }),
    }

    class MockBroadcastChannel {
      name: string
      constructor(name: string) {
        this.name = name
      }
      postMessage(msg: any) {
        postedMessages.push(msg)
        listeners.forEach((l) => l({ data: msg }))
      }
      addEventListener(event: string, cb: any) {
        if (event === 'message') listeners.push(cb)
      }
      removeEventListener(event: string, cb: any) {
        if (event === 'message') {
          listeners = listeners.filter((l) => l !== cb)
        }
      }
      close() {}
    }

    vi.stubGlobal('indexedDB', mockIDB)
    vi.stubGlobal('BroadcastChannel', MockBroadcastChannel)
  })

  afterEach(() => {
    _resetStorageForTesting()
    vi.unstubAllGlobals()
  })

  it('loads empty scores when nothing is in storage', async () => {
    const scores = await loadDayScores('2026-12-06', 1000)
    expect(scores).toEqual(createEmptyDayScores('2026-12-06', 1000))
  })

  it('saves and loads day scores', async () => {
    const data: DayScores = {
      dayKey: '2026-12-06',
      leftWins: 3,
      rightWins: 2,
      draws: 1,
      bestStreak: 4,
      totalMatches: 6,
      sidesBeatPro: 1,
      totalProSides: 2,
      updatedAtMs: 2000,
    }

    await saveDayScores(data)
    const loaded = await loadDayScores('2026-12-06')
    expect(loaded).toEqual(data)
  })

  it('recordMatchResult updates storage and broadcasts', async () => {
    const received: DayScores[] = []
    const unsub = subscribeToScores((scores) => {
      received.push(scores)
    })

    const updated = await recordMatchResult(
      {
        winner: 'left',
        bestStreak: { left: 4, right: 1 },
      },
      '2026-12-06',
      3000
    )

    expect(updated.leftWins).toBe(1)
    expect(updated.bestStreak).toBe(4)
    expect(updated.totalMatches).toBe(1)

    // Check broadcast message
    expect(postedMessages).toHaveLength(1)
    expect(postedMessages[0].type).toBe('scores-updated')
    expect(postedMessages[0].scores).toEqual(updated)
    expect(received).toEqual([updated])

    unsub()
  })

  it('clearTodayScores resets scores and broadcasts', async () => {
    // Populate scores
    await saveDayScores({
      dayKey: '2026-12-06',
      leftWins: 5,
      rightWins: 4,
      draws: 0,
      bestStreak: 5,
      totalMatches: 9,
      sidesBeatPro: 2,
      totalProSides: 4,
      updatedAtMs: 1000,
    })

    const cleared = await clearTodayScores('2026-12-06', 5000)
    expect(cleared.leftWins).toBe(0)
    expect(cleared.rightWins).toBe(0)
    expect(cleared.bestStreak).toBe(0)
    expect(cleared.totalMatches).toBe(0)
    expect(cleared.updatedAtMs).toBe(5000)

    const loaded = await loadDayScores('2026-12-06')
    expect(loaded).toEqual(cleared)
  })

  it('saves, loads, clears and broadcasts pro runs', async () => {
    const proRun: ProRun = {
      name: 'V1C',
      seed: 42,
      picks: ['fight', 'spike', 'choke', 'save', 'fight'],
    }

    const received: (ProRun | null)[] = []
    const unsub = subscribeToProRun((run) => {
      received.push(run)
    })

    // 1. Initial state is null
    expect(await loadProRun()).toBeNull()

    // 2. Save pro run
    await saveProRun(proRun)
    expect(await loadProRun()).toEqual(proRun)
    expect(received).toEqual([proRun])

    // 3. Clear pro run
    await clearProRun()
    expect(await loadProRun()).toBeNull()
    expect(received).toEqual([proRun, null])

    unsub()
  })

  it('operator clearTodayScores does not clear the pro run', async () => {
    const proRun: ProRun = {
      name: 'V1C',
      seed: 42,
      picks: ['fight', 'spike', 'choke', 'save', 'fight'],
    }

    await saveProRun(proRun)
    await saveDayScores({
      dayKey: '2026-12-06',
      leftWins: 5,
      rightWins: 4,
      draws: 0,
      bestStreak: 5,
      totalMatches: 9,
      sidesBeatPro: 3,
      totalProSides: 8,
      updatedAtMs: 1000,
    })

    await clearTodayScores('2026-12-06', 5000)

    // Scores are cleared
    const scores = await loadDayScores('2026-12-06')
    expect(scores.totalMatches).toBe(0)
    expect(scores.sidesBeatPro).toBe(0)

    // Pro run is preserved
    const loadedPro = await loadProRun()
    expect(loadedPro).toEqual(proRun)
  })
})
