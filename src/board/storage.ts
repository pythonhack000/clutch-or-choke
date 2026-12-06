import {
  clearDayScores,
  createEmptyDayScores,
  getDayKey,
  recordMatch,
  type DayScores,
  type MatchOutcome,
} from './scores'
import type { ProRun } from '../game/pro'
import { topCrewsToday, type CrewEntry } from './crews'

export const SCORES_CHANNEL_NAME = 'clutch-or-choke-scores'
export const SCORES_DB_NAME = 'clutch-or-choke-scores'
export const SCORES_STORE_NAME = 'scores'
export const PRO_RUN_KEY = 'pro_run_data'
export const CREWS_STORE_KEY_PREFIX = 'crews_'

export interface ScoresMessage {
  readonly type: 'scores-updated' | 'request-scores' | 'pro-run-updated' | 'crews-updated'
  readonly scores?: DayScores
  readonly proRun?: ProRun | null
  readonly crews?: readonly CrewEntry[]
}

let dbPromise: Promise<IDBDatabase | null> | null = null

/**
 * Opens or initializes the IndexedDB database for scores.
 * Gracefully returns null in non-browser or unsupported environments.
 */
export function openScoresDb(): Promise<IDBDatabase | null> {
  const idb = typeof globalThis !== 'undefined' ? globalThis.indexedDB : undefined
  if (!idb) {
    return Promise.resolve(null)
  }

  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const req = idb.open(SCORES_DB_NAME, 1)

        req.onupgradeneeded = () => {
          const db = req.result
          if (!db.objectStoreNames.contains(SCORES_STORE_NAME)) {
            db.createObjectStore(SCORES_STORE_NAME, { keyPath: 'dayKey' })
          }
        }

        req.onsuccess = () => {
          resolve(req.result)
        }

        req.onerror = () => {
          resolve(null)
        }
      } catch {
        resolve(null)
      }
    })
  }

  return dbPromise
}

/**
 * Loads day scores from IndexedDB for the given day key.
 * Returns an empty DayScores object if none is found.
 */
export async function loadDayScores(
  dayKey: string = getDayKey(new Date()),
  nowMs: number = Date.now()
): Promise<DayScores> {
  const db = await openScoresDb()
  if (!db) {
    return createEmptyDayScores(dayKey, nowMs)
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SCORES_STORE_NAME, 'readonly')
      const store = tx.objectStore(SCORES_STORE_NAME)
      const req = store.get(dayKey)

      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result as DayScores)
        } else {
          resolve(createEmptyDayScores(dayKey, nowMs))
        }
      }

      req.onerror = () => {
        resolve(createEmptyDayScores(dayKey, nowMs))
      }
    } catch {
      resolve(createEmptyDayScores(dayKey, nowMs))
    }
  })
}

/**
 * Saves day scores to IndexedDB.
 */
export async function saveDayScores(scores: DayScores): Promise<void> {
  const db = await openScoresDb()
  if (!db) return

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SCORES_STORE_NAME, 'readwrite')
      const store = tx.objectStore(SCORES_STORE_NAME)
      const req = store.put(scores)

      req.onsuccess = () => resolve()
      req.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

let sharedChannel: BroadcastChannel | null = null

/**
 * Returns or creates the shared BroadcastChannel instance.
 */
export function getScoresChannel(): BroadcastChannel | null {
  const BC = typeof globalThis !== 'undefined' ? globalThis.BroadcastChannel : undefined
  if (!BC) {
    return null
  }
  if (!sharedChannel) {
    try {
      sharedChannel = new BC(SCORES_CHANNEL_NAME)
    } catch {
      sharedChannel = null
    }
  }
  return sharedChannel
}

/**
 * Broadcasts score updates to any listening windows/tabs (e.g. board.html).
 */
export function broadcastScores(scores: DayScores): void {
  const channel = getScoresChannel()
  if (!channel) return

  try {
    const message: ScoresMessage = {
      type: 'scores-updated',
      scores,
    }
    channel.postMessage(message)
  } catch {
    // Ignore channel communication errors
  }
}

/**
 * Broadcasts pro run updates to any listening windows/tabs.
 */
export function broadcastProRun(proRun: ProRun | null): void {
  const channel = getScoresChannel()
  if (!channel) return

  try {
    const message: ScoresMessage = {
      type: 'pro-run-updated',
      proRun,
    }
    channel.postMessage(message)
  } catch {
    // Ignore channel communication errors
  }
}

/**
 * Broadcasts crew entries updates to any listening windows/tabs.
 */
export function broadcastCrews(crews: readonly CrewEntry[]): void {
  const channel = getScoresChannel()
  if (!channel) return

  try {
    const message: ScoresMessage = {
      type: 'crews-updated',
      crews,
    }
    channel.postMessage(message)
  } catch {
    // Ignore channel communication errors
  }
}

/**
 * Subscribes to live score updates on the BroadcastChannel.
 * Returns an unsubscribe callback.
 */
export function subscribeToScores(
  onScores: (scores: DayScores) => void
): () => void {
  const channel = getScoresChannel()
  if (!channel) return () => {}

  const listener = (event: MessageEvent<ScoresMessage>) => {
    if (event.data && event.data.type === 'scores-updated' && event.data.scores) {
      onScores(event.data.scores)
    }
  }

  channel.addEventListener('message', listener)

  return () => {
    channel.removeEventListener('message', listener)
  }
}

/**
 * Subscribes to live pro run updates on the BroadcastChannel.
 * Returns an unsubscribe callback.
 */
export function subscribeToProRun(
  onProRun: (proRun: ProRun | null) => void
): () => void {
  const channel = getScoresChannel()
  if (!channel) return () => {}

  const listener = (event: MessageEvent<ScoresMessage>) => {
    if (event.data && event.data.type === 'pro-run-updated') {
      onProRun(event.data.proRun ?? null)
    }
  }

  channel.addEventListener('message', listener)

  return () => {
    channel.removeEventListener('message', listener)
  }
}

/**
 * Subscribes to live crew entries updates on the BroadcastChannel.
 * Returns an unsubscribe callback.
 */
export function subscribeToCrews(
  onCrews: (crews: readonly CrewEntry[]) => void
): () => void {
  const channel = getScoresChannel()
  if (!channel) return () => {}

  const listener = (event: MessageEvent<ScoresMessage>) => {
    if (event.data && event.data.type === 'crews-updated') {
      onCrews(event.data.crews ?? [])
    }
  }

  channel.addEventListener('message', listener)

  return () => {
    channel.removeEventListener('message', listener)
  }
}

/**
 * Loads the active pro run from IndexedDB.
 */
export async function loadProRun(): Promise<ProRun | null> {
  const db = await openScoresDb()
  if (!db) return null

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SCORES_STORE_NAME, 'readonly')
      const store = tx.objectStore(SCORES_STORE_NAME)
      const req = store.get(PRO_RUN_KEY)

      req.onsuccess = () => {
        if (req.result && 'run' in req.result) {
          resolve((req.result as { run: ProRun | null }).run)
        } else {
          resolve(null)
        }
      }

      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

/**
 * Saves a pro run to IndexedDB and broadcasts the update.
 */
export async function saveProRun(run: ProRun): Promise<void> {
  const db = await openScoresDb()
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SCORES_STORE_NAME, 'readwrite')
        const store = tx.objectStore(SCORES_STORE_NAME)
        const req = store.put({ dayKey: PRO_RUN_KEY, run })

        req.onsuccess = () => resolve()
        req.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }
  broadcastProRun(run)
}

/**
 * Clears the active pro run in IndexedDB and broadcasts the clear event.
 */
export async function clearProRun(): Promise<void> {
  const db = await openScoresDb()
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SCORES_STORE_NAME, 'readwrite')
        const store = tx.objectStore(SCORES_STORE_NAME)
        const req = store.delete(PRO_RUN_KEY)

        req.onsuccess = () => resolve()
        req.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }
  broadcastProRun(null)
}

/**
 * Loads all crew entries for the given day key from IndexedDB.
 */
export async function loadCrewEntries(
  dayKey: string = getDayKey(new Date())
): Promise<CrewEntry[]> {
  const db = await openScoresDb()
  if (!db) return []

  const key = `${CREWS_STORE_KEY_PREFIX}${dayKey}`
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(SCORES_STORE_NAME, 'readonly')
      const store = tx.objectStore(SCORES_STORE_NAME)
      const req = store.get(key)

      req.onsuccess = () => {
        if (req.result && Array.isArray((req.result as { entries?: CrewEntry[] }).entries)) {
          resolve((req.result as { entries: CrewEntry[] }).entries)
        } else {
          resolve([])
        }
      }

      req.onerror = () => resolve([])
    } catch {
      resolve([])
    }
  })
}

/**
 * Loads top ranked crews today.
 */
export async function loadTopCrews(
  dayKey: string = getDayKey(new Date()),
  limit: number = 5
): Promise<CrewEntry[]> {
  const entries = await loadCrewEntries(dayKey)
  return topCrewsToday(entries, dayKey, limit)
}

/**
 * Saves a new crew entry and broadcasts updated top crews.
 * The game loop runs on performance.now(), so callers pass the wall clock time as `wallClockMs`;
 * the entry is stamped with it and filed under that day.
 */
export async function saveCrewEntry(rawEntry: CrewEntry, wallClockMs?: number): Promise<void> {
  const entry: CrewEntry = wallClockMs === undefined ? rawEntry : { ...rawEntry, at: wallClockMs }
  const dayKey = getDayKey(entry.at)
  const currentEntries = await loadCrewEntries(dayKey)
  const updatedEntries = [...currentEntries, entry]

  const db = await openScoresDb()
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SCORES_STORE_NAME, 'readwrite')
        const store = tx.objectStore(SCORES_STORE_NAME)
        const key = `${CREWS_STORE_KEY_PREFIX}${dayKey}`
        const req = store.put({ dayKey: key, entries: updatedEntries })

        req.onsuccess = () => resolve()
        req.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }

  broadcastCrews(topCrewsToday(updatedEntries, dayKey))
}

/**
 * Clears today's crew entries in IndexedDB and broadcasts empty crews.
 */
export async function clearTodayCrews(
  dayKey: string = getDayKey(new Date())
): Promise<void> {
  const db = await openScoresDb()
  const key = `${CREWS_STORE_KEY_PREFIX}${dayKey}`
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(SCORES_STORE_NAME, 'readwrite')
        const store = tx.objectStore(SCORES_STORE_NAME)
        const req = store.delete(key)

        req.onsuccess = () => resolve()
        req.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }
  broadcastCrews([])
}

/**
 * Records a match outcome in IndexedDB and broadcasts the updated scores.
 */
export async function recordMatchResult(
  match: MatchOutcome,
  dayKey: string = getDayKey(new Date()),
  nowMs: number = Date.now()
): Promise<DayScores> {
  const current = await loadDayScores(dayKey, nowMs)
  const updated = recordMatch(current, match, nowMs)
  await saveDayScores(updated)
  broadcastScores(updated)
  return updated
}

/**
 * Clears today's scores and crews in IndexedDB and broadcasts the cleared state.
 * The active pro run is preserved.
 */
export async function clearTodayScores(
  dayKey: string = getDayKey(new Date()),
  nowMs: number = Date.now()
): Promise<DayScores> {
  const cleared = clearDayScores(dayKey, nowMs)
  await saveDayScores(cleared)
  await clearTodayCrews(dayKey)
  broadcastScores(cleared)
  return cleared
}

/**
 * Clears cached DB promise and channel for test isolation.
 */
export function _resetStorageForTesting(): void {
  dbPromise = null
  if (sharedChannel) {
    try {
      sharedChannel.close()
    } catch {
      // ignore
    }
    sharedChannel = null
  }
}
