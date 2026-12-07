import { describe, expect, it } from 'vitest'
import { wrapText } from './wrap'

// Every character is 10 px wide, so widths are easy to reason about.
const measure = (text: string): number => text.length * 10

describe('wrapText', () => {
  it('keeps a line that fits as one line', () => {
    expect(wrapText('Junie read', 200, measure, 2)).toEqual(['Junie read'])
  })

  it('breaks at spaces so no line is wider than the limit', () => {
    const lines = wrapText("Junie's read: pros win 1 vs 2 after the plant 44% of the time", 300, measure, 3)
    expect(lines.length).toBeGreaterThan(1)
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(300)
    expect(lines.join(' ')).toBe("Junie's read: pros win 1 vs 2 after the plant 44% of the time")
  })

  it('never returns more than the allowed lines and marks the cut with an ellipsis', () => {
    const lines = wrapText('one two three four five six seven eight', 90, measure, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1].endsWith('…')).toBe(true)
    expect(measure(lines[1])).toBeLessThanOrEqual(90)
  })
})

describe('wrapBalanced', () => {
  it('evens out the lines instead of leaving a short last line', async () => {
    const { wrapBalanced } = await import('./wrap')
    const text = "Junie's read: pros win 1 vs 2 after the plant 44% of the time"
    const lines = wrapBalanced(text, 520, measure, 2)
    expect(lines).toHaveLength(2)
    expect(lines.join(' ')).toBe(text)
    const [a, b] = lines.map(measure)
    expect(Math.abs(a - b)).toBeLessThanOrEqual(100)
  })

  it('keeps a short text on one line', async () => {
    const { wrapBalanced } = await import('./wrap')
    expect(wrapBalanced('Short read', 520, measure, 2)).toEqual(['Short read'])
  })
})
