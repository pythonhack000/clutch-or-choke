import type { Tally, VoteCounts } from './vote'

export type TallyInput = number | VoteCounts | Tally

function extractVotes(input: TallyInput, side?: 'left' | 'right'): number {
  if (typeof input === 'number') {
    return Math.max(0, input)
  }
  if ('left' in input && 'right' in input) {
    const s = side ?? 'left'
    const counts = input[s]
    return counts.fight + counts.spike + counts.choke + counts.save
  }
  return input.fight + input.spike + input.choke + input.save
}

/**
 * Calculates the seam bend factor between -1.0 (full left bend) and +1.0 (full right bend).
 * A positive value means the seam bends toward the right (right side is louder / has more votes).
 * A negative value means the seam bends toward the left (left side is louder / has more votes).
 * Returns 0 when votes are tied or both sides have 0 votes.
 */
export function seamBend(
  tallyLeft: TallyInput,
  tallyRight?: TallyInput
): number {
  let leftVotes: number
  let rightVotes: number

  if (tallyRight === undefined && typeof tallyLeft === 'object' && 'left' in tallyLeft && 'right' in tallyLeft) {
    leftVotes = extractVotes(tallyLeft, 'left')
    rightVotes = extractVotes(tallyLeft, 'right')
  } else {
    leftVotes = extractVotes(tallyLeft, 'left')
    rightVotes = tallyRight !== undefined ? extractVotes(tallyRight, 'right') : 0
  }

  const total = leftVotes + rightVotes
  if (total <= 0) {
    return 0
  }

  // Bend toward the side with more votes: positive toward right, negative toward left
  const diff = rightVotes - leftVotes
  return diff / total
}
