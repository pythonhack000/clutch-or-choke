import { describe, expect, it } from 'vitest'
import sampleMoments from '../../public/moments.sample.json'
import { parseMoments, parseMomentsFile, type Moment } from './moment'
import { MAP_NAMES } from './maps'

describe('parseMoments and parseMomentsFile', () => {
  const validMoment: Moment = {
    id: 'm-1',
    map: 'Harbor',
    clutcherSide: 'attack',
    opponents: 3,
    spikePlanted: true,
    timeLeftS: 25.5,
    ending: 'fight',
    label: 'Sample moment',
  }

  it('parses a valid list of moments from a bare array', () => {
    const moments = parseMoments([validMoment])
    expect(moments).toHaveLength(1)
    expect(moments[0]).toEqual(validMoment)
  })

  it('parses a valid envelope with moments and reads', () => {
    const moments = parseMoments({
      moments: [validMoment],
      reads: [
        {
          opponents: 3,
          spikePlanted: true,
          clutcherSide: 'attack',
          wins: 10,
          rounds: 50,
        },
      ],
    })
    expect(moments).toHaveLength(1)
    expect(moments[0]).toEqual(validMoment)
  })

  it('parseMomentsFile parses both bare array and envelope', () => {
    const fromArray = parseMomentsFile([validMoment])
    expect(fromArray.moments).toEqual([validMoment])
    expect(fromArray.reads).toEqual([])

    const fromEnvelope = parseMomentsFile({
      moments: [validMoment],
      reads: [
        {
          opponents: 3,
          spikePlanted: true,
          clutcherSide: 'attack',
          wins: 10,
          rounds: 50,
        },
      ],
    })
    expect(fromEnvelope.moments).toEqual([validMoment])
    expect(fromEnvelope.reads).toHaveLength(1)
  })

  it('parses public/moments.sample.json with 12 valid moments covering all four endings', () => {
    const moments = parseMoments(sampleMoments)

    expect(moments).toHaveLength(12)
    for (const m of moments) {
      expect(m.label).toBe('Sample moment')
      expect(MAP_NAMES).toContain(m.map)
      expect(['attack', 'defense']).toContain(m.clutcherSide)
      expect(m.opponents).toBeGreaterThanOrEqual(2)
      expect(m.opponents).toBeLessThanOrEqual(5)
      expect(typeof m.spikePlanted).toBe('boolean')
      expect(m.timeLeftS).toBeGreaterThanOrEqual(0)
    }

    const endings = moments.map((m) => m.ending)
    expect(endings.filter((e) => e === 'fight').length).toBeGreaterThan(0)
    expect(endings.filter((e) => e === 'spike').length).toBeGreaterThan(0)
    expect(endings.filter((e) => e === 'choke').length).toBeGreaterThan(0)
    expect(endings.filter((e) => e === 'save').length).toBeGreaterThan(0)
  })

  it('accepts an empty array', () => {
    expect(parseMoments([])).toEqual([])
  })

  it('rejects non-array and non-object input', () => {
    expect(() => parseMoments(null)).toThrow('expected an array or an object')
    expect(() => parseMoments(undefined)).toThrow('expected an array or an object')
    expect(() => parseMoments('not an array')).toThrow('expected an array or an object')
    expect(() => parseMoments(123)).toThrow('expected an array or an object')
    expect(() => parseMoments(true)).toThrow('expected an array or an object')
  })

  it('rejects objects missing moments or with invalid moments property', () => {
    expect(() => parseMoments({})).toThrow('expected an array or an object with a "moments" property')
    expect(() => parseMoments({ moments: 'not an array' })).toThrow('"moments" property must be an array')
    expect(() => parseMoments({ moments: [validMoment], reads: 'not an array' })).toThrow('Invalid reads data: expected an array')
  })

  it('rejects non-object elements in the array', () => {
    expect(() => parseMoments([null])).toThrow('Invalid moment at index 0: expected an object')
    expect(() => parseMoments([123])).toThrow('Invalid moment at index 0: expected an object')
    expect(() => parseMoments(['string'])).toThrow('Invalid moment at index 0: expected an object')
    expect(() => parseMoments([[]])).toThrow('Invalid moment at index 0: expected an object')
  })

  it('rejects missing or invalid id', () => {
    expect(() => parseMoments([{ ...validMoment, id: undefined }])).toThrow('"id" must be a non-empty string')
    expect(() => parseMoments([{ ...validMoment, id: 123 }])).toThrow('"id" must be a non-empty string')
    expect(() => parseMoments([{ ...validMoment, id: '' }])).toThrow('"id" must be a non-empty string')
    expect(() => parseMoments([{ ...validMoment, id: '   ' }])).toThrow('"id" must be a non-empty string')
  })

  it('rejects invalid or real-game map names', () => {
    expect(() => parseMoments([{ ...validMoment, map: 'Bind' }])).toThrow('"map" must be one of')
    expect(() => parseMoments([{ ...validMoment, map: 'Ascent' }])).toThrow('"map" must be one of')
    expect(() => parseMoments([{ ...validMoment, map: 'Dust2' }])).toThrow('"map" must be one of')
    expect(() => parseMoments([{ ...validMoment, map: 42 }])).toThrow('"map" must be one of')
    expect(() => parseMoments([{ ...validMoment, map: undefined }])).toThrow('"map" must be one of')
  })

  it('rejects invalid clutcherSide', () => {
    expect(() => parseMoments([{ ...validMoment, clutcherSide: 'mid' }])).toThrow('"clutcherSide" must be "attack" or "defense"')
    expect(() => parseMoments([{ ...validMoment, clutcherSide: 'neutral' }])).toThrow('"clutcherSide" must be "attack" or "defense"')
    expect(() => parseMoments([{ ...validMoment, clutcherSide: 1 }])).toThrow('"clutcherSide" must be "attack" or "defense"')
    expect(() => parseMoments([{ ...validMoment, clutcherSide: undefined }])).toThrow('"clutcherSide" must be "attack" or "defense"')
  })

  it('rejects invalid opponents count', () => {
    expect(() => parseMoments([{ ...validMoment, opponents: 1 }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: 6 }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: 0 }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: -2 }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: 2.5 }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: '3' }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: NaN }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: Infinity }])).toThrow('"opponents" must be an integer between 2 and 5')
    expect(() => parseMoments([{ ...validMoment, opponents: undefined }])).toThrow('"opponents" must be an integer between 2 and 5')
  })

  it('rejects invalid spikePlanted', () => {
    expect(() => parseMoments([{ ...validMoment, spikePlanted: 'true' }])).toThrow('"spikePlanted" must be a boolean')
    expect(() => parseMoments([{ ...validMoment, spikePlanted: 1 }])).toThrow('"spikePlanted" must be a boolean')
    expect(() => parseMoments([{ ...validMoment, spikePlanted: null }])).toThrow('"spikePlanted" must be a boolean')
    expect(() => parseMoments([{ ...validMoment, spikePlanted: undefined }])).toThrow('"spikePlanted" must be a boolean')
  })

  it('rejects invalid timeLeftS', () => {
    expect(() => parseMoments([{ ...validMoment, timeLeftS: -1 }])).toThrow('"timeLeftS" must be a non-negative number')
    expect(() => parseMoments([{ ...validMoment, timeLeftS: -0.1 }])).toThrow('"timeLeftS" must be a non-negative number')
    expect(() => parseMoments([{ ...validMoment, timeLeftS: NaN }])).toThrow('"timeLeftS" must be a non-negative number')
    expect(() => parseMoments([{ ...validMoment, timeLeftS: Infinity }])).toThrow('"timeLeftS" must be a non-negative number')
    expect(() => parseMoments([{ ...validMoment, timeLeftS: '20' }])).toThrow('"timeLeftS" must be a non-negative number')
    expect(() => parseMoments([{ ...validMoment, timeLeftS: undefined }])).toThrow('"timeLeftS" must be a non-negative number')
  })

  it('rejects invalid ending', () => {
    expect(() => parseMoments([{ ...validMoment, ending: 'kill' }])).toThrow('"ending" must be one of: fight, spike, choke, save')
    expect(() => parseMoments([{ ...validMoment, ending: 'clutch' }])).toThrow('"ending" must be one of: fight, spike, choke, save')
    expect(() => parseMoments([{ ...validMoment, ending: 123 }])).toThrow('"ending" must be one of: fight, spike, choke, save')
    expect(() => parseMoments([{ ...validMoment, ending: undefined }])).toThrow('"ending" must be one of: fight, spike, choke, save')
  })

  it('rejects invalid label', () => {
    expect(() => parseMoments([{ ...validMoment, label: '' }])).toThrow('"label" must be a non-empty string')
    expect(() => parseMoments([{ ...validMoment, label: '   ' }])).toThrow('"label" must be a non-empty string')
    expect(() => parseMoments([{ ...validMoment, label: 123 }])).toThrow('"label" must be a non-empty string')
    expect(() => parseMoments([{ ...validMoment, label: undefined }])).toThrow('"label" must be a non-empty string')
  })

  it('reports correct index on multi-item arrays', () => {
    expect(() => parseMoments([validMoment, { ...validMoment, id: '' }])).toThrow('Invalid moment at index 1: "id" must be a non-empty string')
  })
})
