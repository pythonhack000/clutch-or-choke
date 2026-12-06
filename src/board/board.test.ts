import { afterEach, describe, expect, it, vi } from 'vitest'
import { queryBoardElements, renderBoard, type BoardElements } from './board'
import type { DayScores } from './scores'

describe('board UI', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders DayScores data into DOM elements', () => {
    const elements: BoardElements = {
      leftScore: { textContent: '' } as HTMLElement,
      rightScore: { textContent: '' } as HTMLElement,
      bestStreak: { textContent: '' } as HTMLElement,
      dayLabel: { textContent: '' } as HTMLElement,
    }

    const scores: DayScores = {
      dayKey: '2026-12-06',
      leftWins: 14,
      rightWins: 9,
      draws: 2,
      bestStreak: 6,
      totalMatches: 25,
      updatedAtMs: 12345,
    }

    renderBoard(scores, elements)

    expect(elements.leftScore.textContent).toBe('14')
    expect(elements.rightScore.textContent).toBe('9')
    expect(elements.bestStreak.textContent).toBe('6')
    expect(elements.dayLabel.textContent).toBe('2026-12-06')
  })

  it('queries DOM elements using document.querySelector', () => {
    const mockElements: Record<string, HTMLElement> = {
      '#left-score': { id: 'left-score' } as HTMLElement,
      '#right-score': { id: 'right-score' } as HTMLElement,
      '#best-streak': { id: 'best-streak' } as HTMLElement,
      '#day-label': { id: 'day-label' } as HTMLElement,
    }

    vi.stubGlobal('document', {
      querySelector: vi.fn((sel: string) => mockElements[sel] ?? null),
    })

    const queried = queryBoardElements()
    expect(queried).not.toBeNull()
    expect(queried?.leftScore.id).toBe('left-score')
    expect(queried?.rightScore.id).toBe('right-score')
    expect(queried?.bestStreak.id).toBe('best-streak')
    expect(queried?.dayLabel.id).toBe('day-label')
  })

  it('queryBoardElements returns null when any element is missing', () => {
    vi.stubGlobal('document', {
      querySelector: vi.fn(() => null),
    })

    expect(queryBoardElements()).toBeNull()
  })
})
