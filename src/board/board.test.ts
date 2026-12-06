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
      sidesBeatPro: 0,
      totalProSides: 0,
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

  it('renders pro information when a pro run is provided', () => {
    const banner = { style: { display: 'none' } } as unknown as HTMLElement
    const proTitle = { textContent: '' } as HTMLElement
    const proCount = { textContent: '' } as HTMLElement

    const elements: BoardElements = {
      leftScore: { textContent: '' } as HTMLElement,
      rightScore: { textContent: '' } as HTMLElement,
      bestStreak: { textContent: '' } as HTMLElement,
      dayLabel: { textContent: '' } as HTMLElement,
      proBanner: banner,
      proTitle,
      proCount,
    }

    const scores: DayScores = {
      dayKey: '2026-12-06',
      leftWins: 14,
      rightWins: 9,
      draws: 2,
      bestStreak: 6,
      totalMatches: 25,
      sidesBeatPro: 12,
      totalProSides: 20,
      updatedAtMs: 12345,
    }

    renderBoard(scores, elements, { name: 'V1C', seed: 42, picks: [] })
    expect(banner.style.display).toBe('flex')
    expect(proTitle.textContent).toBe('Play the pro: V1C')
    expect(proCount.textContent).toBe('Sides that beat the pro: 12 of 20')

    // If proRun is null, hides banner
    renderBoard(scores, elements, null)
    expect(banner.style.display).toBe('none')
  })
})
