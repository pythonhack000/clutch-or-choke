import { isMapName, MAP_NAMES, type MapName } from './maps'
import { parseReads, type Read } from './read'

export const CLUTCHER_SIDES = ['attack', 'defense'] as const
export type ClutcherSide = (typeof CLUTCHER_SIDES)[number]

export const ENDINGS = ['fight', 'spike', 'choke', 'save'] as const
export type Ending = (typeof ENDINGS)[number]

export interface Moment {
  readonly id: string
  readonly map: MapName
  readonly clutcherSide: ClutcherSide
  readonly opponents: number
  readonly spikePlanted: boolean
  readonly timeLeftS: number
  readonly ending: Ending
  readonly label: string
}

export interface MomentsFile {
  readonly moments: Moment[]
  readonly reads: Read[]
}

export function parseMoments(json: unknown): Moment[] {
  if (Array.isArray(json)) {
    return json.map((item, index) => parseMomentItem(item, index))
  }

  if (typeof json === 'object' && json !== null) {
    const record = json as Record<string, unknown>
    if (!('moments' in record)) {
      throw new Error(
        'Invalid moments data: expected an array or an object with a "moments" property'
      )
    }
    if (!Array.isArray(record.moments)) {
      throw new Error('Invalid moments data: "moments" property must be an array')
    }
    if (record.reads !== undefined) {
      parseReads(record.reads)
    }
    return record.moments.map((item, index) => parseMomentItem(item, index))
  }

  throw new Error('Invalid moments data: expected an array or an object with a "moments" property')
}

export function parseMomentsFile(json: unknown): MomentsFile {
  if (Array.isArray(json)) {
    return {
      moments: json.map((item, index) => parseMomentItem(item, index)),
      reads: [],
    }
  }

  if (typeof json === 'object' && json !== null) {
    const record = json as Record<string, unknown>
    if (!('moments' in record)) {
      throw new Error(
        'Invalid moments data: expected an array or an object with a "moments" property'
      )
    }
    if (!Array.isArray(record.moments)) {
      throw new Error('Invalid moments data: "moments" property must be an array')
    }
    const moments = record.moments.map((item, index) => parseMomentItem(item, index))
    const reads = record.reads !== undefined ? parseReads(record.reads) : []
    return { moments, reads }
  }

  throw new Error('Invalid moments data: expected an array or an object with a "moments" property')
}

function parseMomentItem(item: unknown, index: number): Moment {
  if (typeof item !== 'object' || item === null || Array.isArray(item)) {
    throw new Error(`Invalid moment at index ${index}: expected an object`)
  }

  const record = item as Record<string, unknown>

  if (typeof record.id !== 'string' || record.id.trim() === '') {
    throw new Error(`Invalid moment at index ${index}: "id" must be a non-empty string`)
  }

  if (!isMapName(record.map)) {
    throw new Error(
      `Invalid moment at index ${index}: "map" must be one of: ${MAP_NAMES.join(', ')} (got ${JSON.stringify(record.map)})`
    )
  }

  if (record.clutcherSide !== 'attack' && record.clutcherSide !== 'defense') {
    throw new Error(
      `Invalid moment at index ${index}: "clutcherSide" must be "attack" or "defense" (got ${JSON.stringify(record.clutcherSide)})`
    )
  }

  if (
    typeof record.opponents !== 'number' ||
    !Number.isInteger(record.opponents) ||
    record.opponents < 2 ||
    record.opponents > 5
  ) {
    throw new Error(
      `Invalid moment at index ${index}: "opponents" must be an integer between 2 and 5 (got ${JSON.stringify(record.opponents)})`
    )
  }

  if (typeof record.spikePlanted !== 'boolean') {
    throw new Error(
      `Invalid moment at index ${index}: "spikePlanted" must be a boolean (got ${JSON.stringify(record.spikePlanted)})`
    )
  }

  if (
    typeof record.timeLeftS !== 'number' ||
    !Number.isFinite(record.timeLeftS) ||
    record.timeLeftS < 0
  ) {
    throw new Error(
      `Invalid moment at index ${index}: "timeLeftS" must be a non-negative number (got ${JSON.stringify(record.timeLeftS)})`
    )
  }

  if (
    typeof record.ending !== 'string' ||
    !ENDINGS.includes(record.ending as Ending)
  ) {
    throw new Error(
      `Invalid moment at index ${index}: "ending" must be one of: ${ENDINGS.join(', ')} (got ${JSON.stringify(record.ending)})`
    )
  }

  if (typeof record.label !== 'string' || record.label.trim() === '') {
    throw new Error(`Invalid moment at index ${index}: "label" must be a non-empty string`)
  }

  return {
    id: record.id,
    map: record.map,
    clutcherSide: record.clutcherSide,
    opponents: record.opponents,
    spikePlanted: record.spikePlanted,
    timeLeftS: record.timeLeftS,
    ending: record.ending as Ending,
    label: record.label,
  }
}
