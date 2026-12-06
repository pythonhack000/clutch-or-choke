import { describe, expect, it } from 'vitest'
import { seamBend } from './seam'
import type { Tally, VoteCounts } from './vote'

describe('seamBend', () => {
  it('returns 0 when both sides have 0 votes', () => {
    expect(seamBend(0, 0)).toBe(0)
  })

  it('returns 0 when votes are tied', () => {
    expect(seamBend(10, 10)).toBe(0)
    expect(seamBend(50, 50)).toBe(0)
  })

  it('returns positive bend when right has more votes', () => {
    // 10 right, 0 left -> +1.0
    expect(seamBend(0, 10)).toBe(1)
    // 7 right, 3 left -> (7 - 3) / 10 = +0.4
    expect(seamBend(3, 7)).toBeCloseTo(0.4)
  })

  it('returns negative bend when left has more votes', () => {
    // 10 left, 0 right -> -1.0
    expect(seamBend(10, 0)).toBe(-1)
    // 8 left, 2 right -> (2 - 8) / 10 = -0.6
    expect(seamBend(8, 2)).toBeCloseTo(-0.6)
  })

  it('supports VoteCounts objects', () => {
    const leftCounts: VoteCounts = { fight: 4, spike: 1, choke: 0, save: 0 } // total 5
    const rightCounts: VoteCounts = { fight: 10, spike: 5, choke: 0, save: 0 } // total 15
    // (15 - 5) / 20 = 10 / 20 = +0.5
    expect(seamBend(leftCounts, rightCounts)).toBeCloseTo(0.5)
  })

  it('supports a single Tally object', () => {
    const tally: Tally = {
      left: { fight: 6, spike: 2, choke: 0, save: 0 }, // total 8
      right: { fight: 1, spike: 1, choke: 0, save: 0 }, // total 2
    }
    // (2 - 8) / 10 = -0.6
    expect(seamBend(tally)).toBeCloseTo(-0.6)
  })
})
