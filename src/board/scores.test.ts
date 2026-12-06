import { describe, expect, it } from 'vitest'
import {
  clearDayScores,
  createEmptyDayScores,
  formatDayKey,
  getDayKey,
  recordMatch,
  type DayScores,
} from './scores'

describe('formatDayKey and getDayKey', () => {
  it('formats dates as YYYY-MM-DD with zero-padding', () => {
    const d1 = new Date(2026, 0, 5) // Jan 5, 2026
    expect(formatDayKey(d1)).toBe('2026-01-05')

    const d2 = new Date(2026, 11, 31) // Dec 31, 2026
    expect(formatDayKey(d2)).toBe('2026-12-31')
  })

  it('getDayKey accepts Date instances or numeric timestamps', () => {
    const date = new Date(2027, 0, 12, 11, 0, 0)
    expect(getDayKey(date)).toBe('2027-01-12')
    expect(getDayKey(date.getTime())).toBe('2027-01-12')
  })
})

describe('createEmptyDayScores', () => {
  it('returns an empty scores structure with all counts at zero', () => {
    const scores = createEmptyDayScores('2026-12-06', 1000)
    expect(scores).toEqual({
      dayKey: '2026-12-06',
      leftWins: 0,
      rightWins: 0,
      draws: 0,
      bestStreak: 0,
      totalMatches: 0,
      sidesBeatPro: 0,
      totalProSides: 0,
      updatedAtMs: 1000,
    })
  })
})

describe('recordMatch', () => {
  it('increments leftWins when left wins', () => {
    const initial = createEmptyDayScores('2026-12-06')
    const updated = recordMatch(
      initial,
      {
        winner: 'left',
        score: { left: 3, right: 1 },
        bestStreak: { left: 3, right: 1 },
      },
      5000
    )

    expect(updated.leftWins).toBe(1)
    expect(updated.rightWins).toBe(0)
    expect(updated.draws).toBe(0)
    expect(updated.bestStreak).toBe(3)
    expect(updated.totalMatches).toBe(1)
    expect(updated.updatedAtMs).toBe(5000)
  })

  it('increments rightWins when right wins', () => {
    const initial = createEmptyDayScores('2026-12-06')
    const updated = recordMatch(
      initial,
      {
        winner: 'right',
        score: { left: 1, right: 4 },
        bestStreak: { left: 1, right: 4 },
      },
      6000
    )

    expect(updated.leftWins).toBe(0)
    expect(updated.rightWins).toBe(1)
    expect(updated.draws).toBe(0)
    expect(updated.bestStreak).toBe(4)
    expect(updated.totalMatches).toBe(1)
  })

  it('increments draws on draw', () => {
    const initial = createEmptyDayScores('2026-12-06')
    const updated = recordMatch(
      initial,
      {
        winner: 'draw',
        score: { left: 2, right: 2 },
        bestStreak: { left: 2, right: 2 },
      },
      7000
    )

    expect(updated.leftWins).toBe(0)
    expect(updated.rightWins).toBe(0)
    expect(updated.draws).toBe(1)
    expect(updated.bestStreak).toBe(2)
    expect(updated.totalMatches).toBe(1)
  })

  it('accumulates multiple matches correctly', () => {
    let state: DayScores = createEmptyDayScores('2026-12-06')

    // Match 1: left wins, best streak 2
    state = recordMatch(state, {
      winner: 'left',
      bestStreak: { left: 2, right: 1 },
    })

    // Match 2: right wins, best streak 4
    state = recordMatch(state, {
      winner: 'right',
      bestStreak: { left: 1, right: 4 },
    })

    // Match 3: left wins, best streak 3 (should not reduce the day best streak of 4)
    state = recordMatch(state, {
      winner: 'left',
      bestStreak: { left: 3, right: 0 },
    })

    // Match 4: draw, best streak 5 (new day best)
    state = recordMatch(state, {
      winner: 'draw',
      bestStreak: 5,
    })

    expect(state.leftWins).toBe(2)
    expect(state.rightWins).toBe(1)
    expect(state.draws).toBe(1)
    expect(state.totalMatches).toBe(4)
    expect(state.bestStreak).toBe(5)
  })

  it('does not mutate previous state', () => {
    const initial = createEmptyDayScores('2026-12-06')
    const next = recordMatch(initial, { winner: 'left', bestStreak: 3 })

    expect(initial.leftWins).toBe(0)
    expect(initial.totalMatches).toBe(0)
    expect(initial.bestStreak).toBe(0)
    expect(next.leftWins).toBe(1)
    expect(next.totalMatches).toBe(1)
    expect(next.bestStreak).toBe(3)
  })
  it('records pro match outcomes and tracks sides that beat the pro', () => {
    let state = createEmptyDayScores('2026-12-06')
    // Match 1: Pro scored 3. Left scored 4 (beats pro), Right scored 2 (loses)
    state = recordMatch(state, {
      winner: 'left',
      score: { left: 4, right: 2 },
      proScore: 3,
    })
    expect(state.sidesBeatPro).toBe(1)
    expect(state.totalProSides).toBe(2)

    // Match 2: Pro scored 2. Left scored 3 (beats pro), Right scored 3 (beats pro)
    state = recordMatch(state, {
      winner: 'draw',
      score: { left: 3, right: 3 },
      proScore: 2,
    })
    expect(state.sidesBeatPro).toBe(3)
    expect(state.totalProSides).toBe(4)
  })
})

describe('clearDayScores', () => {
  it('resets scores to empty for the day', () => {
    const filled: DayScores = {
      dayKey: '2026-12-06',
      leftWins: 10,
      rightWins: 8,
      draws: 2,
      bestStreak: 5,
      totalMatches: 20,
      sidesBeatPro: 15,
      totalProSides: 40,
      updatedAtMs: 123456,
    }

    const cleared = clearDayScores(filled.dayKey, 789000)
    expect(cleared).toEqual({
      dayKey: '2026-12-06',
      leftWins: 0,
      rightWins: 0,
      draws: 0,
      bestStreak: 0,
      totalMatches: 0,
      sidesBeatPro: 0,
      totalProSides: 0,
      updatedAtMs: 789000,
    })
  })
})
