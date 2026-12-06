import type { ClutcherSide, Moment } from './moment'
import { MIN_READ_ROUNDS } from './tuning'

export interface Read {
  readonly opponents: number
  readonly spikePlanted: boolean
  readonly clutcherSide: ClutcherSide
  readonly wins: number
  readonly rounds: number
}

/**
 * Formats aggregate pro clutch win statistics as Junie's read copy.
 * E.g. "Junie's read: pros win 1 vs 3 after the plant 14% of the time"
 */
export function formatRead(read: Read): string {
  const winRate = Math.round((read.wins / read.rounds) * 100)
  const plantPhrase = read.spikePlanted ? 'after the plant' : 'before the plant'
  return `Junie's read: pros win 1 vs ${read.opponents} ${plantPhrase} ${winRate}% of the time`
}

/**
 * Finds the aggregate read matching the given moment situation and returns the formatted read,
 * or null if no matching read exists or if fewer than MIN_READ_ROUNDS back the number.
 */
export function readFor(reads: readonly Read[], moment: Moment): string | null {
  if (!Array.isArray(reads)) {
    return null
  }

  const matching = reads.find(
    (r) =>
      r.opponents === moment.opponents &&
      r.spikePlanted === moment.spikePlanted &&
      r.clutcherSide === moment.clutcherSide
  )

  if (!matching || matching.rounds < MIN_READ_ROUNDS) {
    return null
  }

  return formatRead(matching)
}

/**
 * Parses and validates an array of Read objects.
 */
export function parseReads(json: unknown): Read[] {
  if (!Array.isArray(json)) {
    throw new Error('Invalid reads data: expected an array')
  }

  return json.map((item, index) => parseReadItem(item, index))
}

export function parseReadItem(item: unknown, index: number): Read {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    throw new Error(`Invalid read at index ${index}: expected an object`)
  }

  const record = item as Record<string, unknown>

  if (
    typeof record.opponents !== 'number' ||
    !Number.isInteger(record.opponents) ||
    record.opponents < 2 ||
    record.opponents > 5
  ) {
    throw new Error(
      `Invalid read at index ${index}: "opponents" must be an integer between 2 and 5 (got ${JSON.stringify(record.opponents)})`
    )
  }

  if (typeof record.spikePlanted !== 'boolean') {
    throw new Error(
      `Invalid read at index ${index}: "spikePlanted" must be a boolean (got ${JSON.stringify(record.spikePlanted)})`
    )
  }

  if (record.clutcherSide !== 'attack' && record.clutcherSide !== 'defense') {
    throw new Error(
      `Invalid read at index ${index}: "clutcherSide" must be "attack" or "defense" (got ${JSON.stringify(record.clutcherSide)})`
    )
  }

  if (
    typeof record.wins !== 'number' ||
    !Number.isInteger(record.wins) ||
    record.wins < 0
  ) {
    throw new Error(
      `Invalid read at index ${index}: "wins" must be a non-negative integer (got ${JSON.stringify(record.wins)})`
    )
  }

  if (
    typeof record.rounds !== 'number' ||
    !Number.isInteger(record.rounds) ||
    record.rounds < 0
  ) {
    throw new Error(
      `Invalid read at index ${index}: "rounds" must be a non-negative integer (got ${JSON.stringify(record.rounds)})`
    )
  }

  if (record.wins > record.rounds) {
    throw new Error(
      `Invalid read at index ${index}: "wins" cannot exceed "rounds" (got wins=${record.wins}, rounds=${record.rounds})`
    )
  }

  return {
    opponents: record.opponents,
    spikePlanted: record.spikePlanted,
    clutcherSide: record.clutcherSide,
    wins: record.wins,
    rounds: record.rounds,
  }
}
