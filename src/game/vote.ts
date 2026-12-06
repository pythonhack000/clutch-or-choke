import type { Ending } from './moment'
import { ENDINGS } from './moment'
import { getKeyBinding, type Side } from './tuning'

export type VoteCounts = Record<Ending, number>

export interface Tally {
  readonly left: VoteCounts
  readonly right: VoteCounts
}

function createEmptyCounts(): VoteCounts {
  return {
    fight: 0,
    spike: 0,
    choke: 0,
    save: 0,
  }
}

export function createTally(): Tally {
  return {
    left: createEmptyCounts(),
    right: createEmptyCounts(),
  }
}

export function press(tally: Tally, key: string, repeat: boolean = false): Tally {
  if (repeat) {
    return tally
  }

  const binding = getKeyBinding(key)
  if (!binding) {
    return tally
  }

  const { side, ending } = binding
  return {
    ...tally,
    [side]: {
      ...tally[side],
      [ending]: tally[side][ending] + 1,
    },
  }
}

export function sideCall(tally: Tally, side: Side): Ending | null {
  const counts = tally[side]
  let maxCount = 0
  let topEnding: Ending | null = null
  let isTie = false

  for (const ending of ENDINGS) {
    const count = counts[ending]
    if (count > maxCount) {
      maxCount = count
      topEnding = ending
      isTie = false
    } else if (count > 0 && count === maxCount) {
      isTie = true
    }
  }

  if (maxCount === 0 || isTie) {
    return null
  }

  return topEnding
}

export function totalVotes(tally: Tally, side?: Side): number {
  if (side) {
    const counts = tally[side]
    return counts.fight + counts.spike + counts.choke + counts.save
  }
  return totalVotes(tally, 'left') + totalVotes(tally, 'right')
}
