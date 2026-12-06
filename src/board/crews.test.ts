import { describe, expect, it } from 'vitest'
import { normalizeCrewName, topCrewsToday, type CrewEntry } from './crews'

describe('crews module (src/board/crews.ts)', () => {
  const day1 = '2026-12-06'
  const day2 = '2026-12-07'

  // Timestamps corresponding to day1 (2026-12-06)
  const t1 = new Date('2026-12-06T10:00:00').getTime()
  const t2 = new Date('2026-12-06T11:00:00').getTime()
  const t3 = new Date('2026-12-06T12:00:00').getTime()
  const t4 = new Date('2026-12-06T13:00:00').getTime()
  const t5 = new Date('2026-12-06T14:00:00').getTime()
  const t6 = new Date('2026-12-06T15:00:00').getTime()

  // Timestamp on day2 (2026-12-07)
  const tDay2 = new Date('2026-12-07T10:00:00').getTime()

  it('normalizes and validates crew names (1-3 chars A-Z or 0-9)', () => {
    expect(normalizeCrewName('c9')).toBe('C9')
    expect(normalizeCrewName(' A ')).toBe('A')
    expect(normalizeCrewName('123')).toBe('123')
    expect(normalizeCrewName('AB1')).toBe('AB1')
    expect(normalizeCrewName('')).toBeNull()
    expect(normalizeCrewName('ABCD')).toBeNull()
    expect(normalizeCrewName('A-B')).toBeNull()
    expect(normalizeCrewName('!@#')).toBeNull()
  })

  it('returns empty array when given no entries', () => {
    expect(topCrewsToday([], day1)).toEqual([])
  })

  it('ignores entries from other days', () => {
    const entries: CrewEntry[] = [
      { name: 'C9', side: 'left', correct: 5, beatPro: true, at: tDay2 },
    ]
    expect(topCrewsToday(entries, day1)).toEqual([])
    expect(topCrewsToday(entries, day2)).toHaveLength(1)
  })

  it('sorts primarily by correct calls descending', () => {
    const entries: CrewEntry[] = [
      { name: 'LOW', side: 'left', correct: 2, beatPro: false, at: t1 },
      { name: 'TOP', side: 'right', correct: 5, beatPro: false, at: t2 },
      { name: 'MID', side: 'left', correct: 4, beatPro: false, at: t3 },
    ]

    const result = topCrewsToday(entries, day1)
    expect(result.map((e) => e.name)).toEqual(['TOP', 'MID', 'LOW'])
  })

  it('breaks ties in correct score with beatPro first', () => {
    const entries: CrewEntry[] = [
      { name: 'NOB', side: 'left', correct: 4, beatPro: false, at: t1 },
      { name: 'PRO', side: 'right', correct: 4, beatPro: true, at: t2 },
    ]

    const result = topCrewsToday(entries, day1)
    expect(result.map((e) => e.name)).toEqual(['PRO', 'NOB'])
  })

  it('breaks further ties with earlier timestamp first', () => {
    const entries: CrewEntry[] = [
      { name: 'LATE', side: 'right', correct: 4, beatPro: true, at: t3 },
      { name: 'EARLY', side: 'left', correct: 4, beatPro: true, at: t1 },
      { name: 'MID', side: 'left', correct: 4, beatPro: true, at: t2 },
    ]

    const result = topCrewsToday(entries, day1)
    expect(result.map((e) => e.name)).toEqual(['EARLY', 'MID', 'LATE'])
  })

  it('limits result to 5 entries by default and supports custom limit', () => {
    const entries: CrewEntry[] = [
      { name: 'E1', side: 'left', correct: 5, beatPro: true, at: t1 },
      { name: 'E2', side: 'right', correct: 4, beatPro: true, at: t2 },
      { name: 'E3', side: 'left', correct: 3, beatPro: false, at: t3 },
      { name: 'E4', side: 'right', correct: 3, beatPro: false, at: t4 },
      { name: 'E5', side: 'left', correct: 2, beatPro: false, at: t5 },
      { name: 'E6', side: 'right', correct: 1, beatPro: false, at: t6 },
    ]

    const top5 = topCrewsToday(entries, day1)
    expect(top5).toHaveLength(5)
    expect(top5.map((e) => e.name)).toEqual(['E1', 'E2', 'E3', 'E4', 'E5'])

    const top3 = topCrewsToday(entries, day1, 3)
    expect(top3).toHaveLength(3)
    expect(top3.map((e) => e.name)).toEqual(['E1', 'E2', 'E3'])
  })

  it('does not mutate input array', () => {
    const entries: CrewEntry[] = [
      { name: 'B', side: 'left', correct: 2, beatPro: false, at: t2 },
      { name: 'A', side: 'right', correct: 5, beatPro: true, at: t1 },
    ]
    const entriesCopy = [...entries]
    topCrewsToday(entries, day1)
    expect(entries).toEqual(entriesCopy)
  })
})
