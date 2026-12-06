import { describe, expect, it } from 'vitest'
import sampleMomentsJson from '../../public/moments.sample.json'
import type { Moment } from './moment'
import { parseMoments, parseMomentsFile } from './moment'
import { formatRead, parseReads, readFor, type Read } from './read'
import { MIN_READ_ROUNDS } from './tuning'

describe("Junie's read", () => {
  const validRead: Read = {
    opponents: 3,
    spikePlanted: true,
    clutcherSide: 'attack',
    wins: 14,
    rounds: 100,
  }

  const sampleMoment: Moment = {
    id: 'm-test',
    map: 'Harbor',
    clutcherSide: 'attack',
    opponents: 3,
    spikePlanted: true,
    timeLeftS: 25,
    ending: 'fight',
    label: 'Test moment',
  }

  describe('parseReads', () => {
    it('parses a valid list of reads', () => {
      const parsed = parseReads([validRead])
      expect(parsed).toHaveLength(1)
      expect(parsed[0]).toEqual(validRead)
    })

    it('accepts an empty array', () => {
      expect(parseReads([])).toEqual([])
    })

    it('rejects non-array input', () => {
      expect(() => parseReads(null)).toThrow('expected an array')
      expect(() => parseReads(undefined)).toThrow('expected an array')
      expect(() => parseReads({})).toThrow('expected an array')
      expect(() => parseReads('reads')).toThrow('expected an array')
      expect(() => parseReads(123)).toThrow('expected an array')
    })

    it('rejects non-object elements in array', () => {
      expect(() => parseReads([null])).toThrow('Invalid read at index 0: expected an object')
      expect(() => parseReads([123])).toThrow('Invalid read at index 0: expected an object')
      expect(() => parseReads(['read'])).toThrow('Invalid read at index 0: expected an object')
      expect(() => parseReads([[]])).toThrow('Invalid read at index 0: expected an object')
    })

    it('rejects invalid opponents count', () => {
      expect(() => parseReads([{ ...validRead, opponents: 1 }])).toThrow('"opponents" must be an integer between 2 and 5')
      expect(() => parseReads([{ ...validRead, opponents: 6 }])).toThrow('"opponents" must be an integer between 2 and 5')
      expect(() => parseReads([{ ...validRead, opponents: 2.5 }])).toThrow('"opponents" must be an integer between 2 and 5')
      expect(() => parseReads([{ ...validRead, opponents: '3' }])).toThrow('"opponents" must be an integer between 2 and 5')
      expect(() => parseReads([{ ...validRead, opponents: NaN }])).toThrow('"opponents" must be an integer between 2 and 5')
    })

    it('rejects invalid spikePlanted', () => {
      expect(() => parseReads([{ ...validRead, spikePlanted: 'true' }])).toThrow('"spikePlanted" must be a boolean')
      expect(() => parseReads([{ ...validRead, spikePlanted: null }])).toThrow('"spikePlanted" must be a boolean')
      expect(() => parseReads([{ ...validRead, spikePlanted: 1 }])).toThrow('"spikePlanted" must be a boolean')
    })

    it('rejects invalid clutcherSide', () => {
      expect(() => parseReads([{ ...validRead, clutcherSide: 'mid' }])).toThrow('"clutcherSide" must be "attack" or "defense"')
      expect(() => parseReads([{ ...validRead, clutcherSide: null }])).toThrow('"clutcherSide" must be "attack" or "defense"')
      expect(() => parseReads([{ ...validRead, clutcherSide: 123 }])).toThrow('"clutcherSide" must be "attack" or "defense"')
    })

    it('rejects invalid wins', () => {
      expect(() => parseReads([{ ...validRead, wins: -1 }])).toThrow('"wins" must be a non-negative integer')
      expect(() => parseReads([{ ...validRead, wins: 1.5 }])).toThrow('"wins" must be a non-negative integer')
      expect(() => parseReads([{ ...validRead, wins: '14' }])).toThrow('"wins" must be a non-negative integer')
      expect(() => parseReads([{ ...validRead, wins: NaN }])).toThrow('"wins" must be a non-negative integer')
    })

    it('rejects invalid rounds', () => {
      expect(() => parseReads([{ ...validRead, rounds: -10 }])).toThrow('"rounds" must be a non-negative integer')
      expect(() => parseReads([{ ...validRead, rounds: 20.5 }])).toThrow('"rounds" must be a non-negative integer')
      expect(() => parseReads([{ ...validRead, rounds: '100' }])).toThrow('"rounds" must be a non-negative integer')
    })

    it('rejects when wins exceed rounds', () => {
      expect(() => parseReads([{ ...validRead, wins: 50, rounds: 40 }])).toThrow('"wins" cannot exceed "rounds"')
    })
  })

  describe('formatRead and readFor', () => {
    it('formats after-plant read accurately per docs/STYLE.md copy', () => {
      const read: Read = {
        opponents: 3,
        spikePlanted: true,
        clutcherSide: 'attack',
        wins: 14,
        rounds: 100,
      }
      expect(formatRead(read)).toBe("Junie's read: pros win 1 vs 3 after the plant 14% of the time")
    })

    it('formats before-plant read accurately', () => {
      const read: Read = {
        opponents: 2,
        spikePlanted: false,
        clutcherSide: 'defense',
        wins: 70,
        rounds: 200,
      }
      expect(formatRead(read)).toBe("Junie's read: pros win 1 vs 2 before the plant 35% of the time")
    })

    it('rounds percentage to the nearest integer', () => {
      const readRoundDown: Read = {
        opponents: 3,
        spikePlanted: true,
        clutcherSide: 'attack',
        wins: 1,
        rounds: 30, // 3.33% -> 3%
      }
      expect(formatRead(readRoundDown)).toBe("Junie's read: pros win 1 vs 3 after the plant 3% of the time")

      const readRoundUp: Read = {
        opponents: 2,
        spikePlanted: false,
        clutcherSide: 'attack',
        wins: 2,
        rounds: 30, // 6.67% -> 7%
      }
      expect(formatRead(readRoundUp)).toBe("Junie's read: pros win 1 vs 2 before the plant 7% of the time")
    })

    it('returns formatted string when matching read has >= 20 rounds', () => {
      const reads: Read[] = [
        {
          opponents: 3,
          spikePlanted: true,
          clutcherSide: 'attack',
          wins: 14,
          rounds: MIN_READ_ROUNDS,
        },
      ]
      expect(readFor(reads, sampleMoment)).toBe("Junie's read: pros win 1 vs 3 after the plant 70% of the time")
    })

    it('returns null when matching read has fewer than 20 rounds', () => {
      const reads: Read[] = [
        {
          opponents: 3,
          spikePlanted: true,
          clutcherSide: 'attack',
          wins: 5,
          rounds: 19,
        },
      ]
      expect(readFor(reads, sampleMoment)).toBeNull()
    })

    it('returns null when no matching read exists for the situation', () => {
      const reads: Read[] = [
        {
          opponents: 4,
          spikePlanted: true,
          clutcherSide: 'attack',
          wins: 10,
          rounds: 50,
        },
        {
          opponents: 3,
          spikePlanted: false,
          clutcherSide: 'attack',
          wins: 10,
          rounds: 50,
        },
        {
          opponents: 3,
          spikePlanted: true,
          clutcherSide: 'defense',
          wins: 10,
          rounds: 50,
        },
      ]
      expect(readFor(reads, sampleMoment)).toBeNull()
    })

    it('returns null when reads list is empty or not an array', () => {
      expect(readFor([], sampleMoment)).toBeNull()
      expect(readFor(null as unknown as Read[], sampleMoment)).toBeNull()
    })
  })

  describe('sample moments data integration', () => {
    it('parses public/moments.sample.json with both moments and reads', () => {
      const fileData = parseMomentsFile(sampleMomentsJson)
      expect(fileData.moments).toHaveLength(12)
      expect(fileData.reads.length).toBeGreaterThanOrEqual(12)

      const moments = parseMoments(sampleMomentsJson)
      expect(moments).toHaveLength(12)

      for (const moment of moments) {
        const text = readFor(fileData.reads, moment)
        expect(text).not.toBeNull()
        expect(text).toMatch(/^Junie's read: pros win 1 vs \d (?:after|before) the plant \d+% of the time$/)
      }
    })
  })
})
