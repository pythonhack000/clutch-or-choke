import { describe, expect, it } from 'vitest'
import { createTally, press, sideCall, totalVotes } from './vote'

describe('createTally', () => {
  it('creates an empty tally with zero votes for all endings on both sides', () => {
    const tally = createTally()

    expect(tally).toEqual({
      left: { fight: 0, spike: 0, choke: 0, save: 0 },
      right: { fight: 0, spike: 0, choke: 0, save: 0 },
    })
  })
})

describe('press (key mapping & repeats)', () => {
  it('maps left side keys (A, S, D, F) to their respective endings', () => {
    let tally = createTally()

    tally = press(tally, 'a', false)
    expect(tally.left.fight).toBe(1)

    tally = press(tally, 's', false)
    expect(tally.left.spike).toBe(1)

    tally = press(tally, 'd', false)
    expect(tally.left.choke).toBe(1)

    tally = press(tally, 'f', false)
    expect(tally.left.save).toBe(1)

    // Right side should remain untouched
    expect(tally.right).toEqual({ fight: 0, spike: 0, choke: 0, save: 0 })
  })

  it('maps right side keys (H, J, K, L) to their respective endings', () => {
    let tally = createTally()

    tally = press(tally, 'h', false)
    expect(tally.right.fight).toBe(1)

    tally = press(tally, 'j', false)
    expect(tally.right.spike).toBe(1)

    tally = press(tally, 'k', false)
    expect(tally.right.choke).toBe(1)

    tally = press(tally, 'l', false)
    expect(tally.right.save).toBe(1)

    // Left side should remain untouched
    expect(tally.left).toEqual({ fight: 0, spike: 0, choke: 0, save: 0 })
  })

  it('handles uppercase key inputs identically', () => {
    let tally = createTally()

    tally = press(tally, 'A', false)
    tally = press(tally, 'H', false)

    expect(tally.left.fight).toBe(1)
    expect(tally.right.fight).toBe(1)
  })

  it('ignores auto-repeat key presses (repeat = true)', () => {
    const initial = createTally()
    const next = press(initial, 'a', true)

    expect(next).toBe(initial)
    expect(next.left.fight).toBe(0)
  })

  it('ignores unbound keys', () => {
    const initial = createTally()
    const next = press(initial, 'x', false)

    expect(next).toBe(initial)
    expect(next).toEqual({
      left: { fight: 0, spike: 0, choke: 0, save: 0 },
      right: { fight: 0, spike: 0, choke: 0, save: 0 },
    })
  })

  it('does not mutate input tally', () => {
    const original = createTally()
    const updated = press(original, 'a', false)

    expect(original.left.fight).toBe(0)
    expect(updated.left.fight).toBe(1)
    expect(original).not.toBe(updated)
  })
})

describe('sideCall', () => {
  it('returns null when a side has no votes', () => {
    const tally = createTally()

    expect(sideCall(tally, 'left')).toBeNull()
    expect(sideCall(tally, 'right')).toBeNull()
  })

  it('returns the ending with the most votes when there is a clear winner', () => {
    let tally = createTally()

    // Left side votes: fight x2, spike x1
    tally = press(tally, 'a', false)
    tally = press(tally, 'a', false)
    tally = press(tally, 's', false)

    // Right side votes: choke x3, save x1
    tally = press(tally, 'k', false)
    tally = press(tally, 'k', false)
    tally = press(tally, 'k', false)
    tally = press(tally, 'l', false)

    expect(sideCall(tally, 'left')).toBe('fight')
    expect(sideCall(tally, 'right')).toBe('choke')
  })

  it('returns null on a tie at the top between two endings', () => {
    let tally = createTally()

    tally = press(tally, 'a', false)
    tally = press(tally, 's', false)

    expect(sideCall(tally, 'left')).toBeNull()
  })

  it('returns null on a multi-way tie at the top', () => {
    let tally = createTally()

    // 3-way tie
    tally = press(tally, 'a', false)
    tally = press(tally, 's', false)
    tally = press(tally, 'd', false)
    expect(sideCall(tally, 'left')).toBeNull()

    // 4-way tie
    tally = press(tally, 'f', false)
    expect(sideCall(tally, 'left')).toBeNull()
  })

  it('resolves the leader correctly even when lower-ranked endings are tied', () => {
    let tally = createTally()

    // fight x3, spike x1, choke x1, save x0
    tally = press(tally, 'a', false)
    tally = press(tally, 'a', false)
    tally = press(tally, 'a', false)
    tally = press(tally, 's', false)
    tally = press(tally, 'd', false)

    expect(sideCall(tally, 'left')).toBe('fight')
  })

  it('keeps sides completely independent', () => {
    let tally = createTally()

    tally = press(tally, 'a', false)
    tally = press(tally, 'a', false)

    expect(sideCall(tally, 'left')).toBe('fight')
    expect(sideCall(tally, 'right')).toBeNull()
  })
})

describe('totalVotes', () => {
  it('counts votes per side and across both sides', () => {
    let tally = createTally()
    expect(totalVotes(tally)).toBe(0)
    expect(totalVotes(tally, 'left')).toBe(0)
    expect(totalVotes(tally, 'right')).toBe(0)

    tally = press(tally, 'a', false)
    tally = press(tally, 's', false)
    tally = press(tally, 'h', false)

    expect(totalVotes(tally, 'left')).toBe(2)
    expect(totalVotes(tally, 'right')).toBe(1)
    expect(totalVotes(tally)).toBe(3)
  })
})
