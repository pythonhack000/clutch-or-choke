import { getDayKey } from './scores'

export interface CrewEntry {
  readonly name: string
  readonly side: 'left' | 'right'
  readonly correct: number
  readonly beatPro: boolean
  readonly at: number
}

/**
 * Validates and normalizes a crew name (1-3 chars A-Z or 0-9).
 * Returns null if invalid.
 */
export function normalizeCrewName(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase()
  if (/^[A-Z0-9]{1,3}$/.test(trimmed)) {
    return trimmed
  }
  return null
}

/**
 * Returns the top crews for the given day key (YYYY-MM-DD),
 * sorted by correct calls descending, then by beatPro first,
 * then by the earlier timestamp (at). Entries from other days are ignored.
 */
export function topCrewsToday(
  entries: readonly CrewEntry[],
  dayKey: string,
  limit: number = 5
): CrewEntry[] {
  const filtered = entries.filter((entry) => getDayKey(entry.at) === dayKey)

  return [...filtered]
    .sort((a, b) => {
      // 1. Correct calls descending (higher is better)
      if (b.correct !== a.correct) {
        return b.correct - a.correct
      }
      // 2. Beat pro first (true before false)
      if (a.beatPro !== b.beatPro) {
        return a.beatPro ? -1 : 1
      }
      // 3. Earlier timestamp first (ascending)
      return a.at - b.at
    })
    .slice(0, limit)
}
