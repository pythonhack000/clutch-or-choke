import { describe, expect, it, vi } from 'vitest'
import { createMatch } from '../game/match'
import { formatProComparison, proScore } from '../game/pro'
import type { Moment } from '../game/moment'
import {
  CALL_LABELS,
  COLORS,
  FONTS,
  GameRenderer,
  REVEAL_LABELS,
  SIZES_U,
  easeCubicBezier,
  renderer,
} from './index'

const sampleMoments: Moment[] = [
  {
    id: 'm1',
    map: 'Harbor',
    clutcherSide: 'attack',
    opponents: 3,
    spikePlanted: true,
    timeLeftS: 28,
    ending: 'fight',
    label: 'Sample moment 1',
  },
  {
    id: 'm2',
    map: 'Foundry',
    clutcherSide: 'defense',
    opponents: 2,
    spikePlanted: false,
    timeLeftS: 45,
    ending: 'spike',
    label: 'Sample moment 2',
  },
  {
    id: 'm3',
    map: 'Canal',
    clutcherSide: 'attack',
    opponents: 4,
    spikePlanted: false,
    timeLeftS: 15,
    ending: 'choke',
    label: 'Sample moment 3',
  },
  {
    id: 'm4',
    map: 'Refinery',
    clutcherSide: 'defense',
    opponents: 5,
    spikePlanted: true,
    timeLeftS: 32,
    ending: 'save',
    label: 'Sample moment 4',
  },
  {
    id: 'm5',
    map: 'Silo',
    clutcherSide: 'attack',
    opponents: 2,
    spikePlanted: true,
    timeLeftS: 10,
    ending: 'fight',
    label: 'Sample moment 5',
  },
]

function createMockContext(): CanvasRenderingContext2D {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    setTransform: vi.fn(),
    measureText: vi.fn(() => ({ width: 100 })),
  } as unknown as CanvasRenderingContext2D
}

describe('Renderer Design Tokens', () => {
  it('matches all color tokens from docs/STYLE.md', () => {
    expect(COLORS.night).toBe('#0A0E14')
    expect(COLORS.raised).toBe('#111820')
    expect(COLORS.hairline).toBe('#1A2332')
    expect(COLORS.text).toBe('#D4E4F7')
    expect(COLORS.text2).toBe('#AECBEB')
    expect(COLORS.muted).toBe('#4A6580')
    expect(COLORS.left).toBe('#00D4FF')
    expect(COLORS.right).toBe('#FF6B6B')
    expect(COLORS.spike).toBe('#E2B55A')
    expect(COLORS.floodLeft).toBe('rgba(0, 212, 255, 0.18)')
    expect(COLORS.floodRight).toBe('rgba(255, 107, 107, 0.18)')
  })

  it('matches typography definitions from docs/STYLE.md', () => {
    expect(FONTS.display).toContain('Big Shoulders Display')
    expect(FONTS.text).toContain('Big Shoulders Text')
  })

  it('matches size ratios u = height / 100 from docs/STYLE.md and Task 12', () => {
    expect(SIZES_U.countdown).toBe(14)
    expect(SIZES_U.score).toBe(12)
    expect(SIZES_U.calls).toBe(4.2)
    expect(SIZES_U.momentFacts).toBe(4)
    expect(SIZES_U.notes).toBe(2.8)
  })

  it('matches exact copy strings from docs/STYLE.md', () => {
    expect(CALL_LABELS.fight).toBe('Wins the fight')
    expect(CALL_LABELS.spike).toBe('Spike decides')
    expect(CALL_LABELS.choke).toBe('Goes down')
    expect(CALL_LABELS.save).toBe('Saves')

    expect(REVEAL_LABELS.fight).toBe('Won the fight')
    expect(REVEAL_LABELS.spike).toBe('The spike decided')
    expect(REVEAL_LABELS.choke).toBe('Went down')
    expect(REVEAL_LABELS.save).toBe('Saved')
  })

  it('computes cubic-bezier(0.2, 0.8, 0.2, 1) easing correctly', () => {
    expect(easeCubicBezier(0)).toBe(0)
    expect(easeCubicBezier(1)).toBe(1)
    const mid = easeCubicBezier(0.5)
    expect(mid).toBeGreaterThan(0.5) // Eases out fast at start
  })
})

describe('GameRenderer Execution', () => {
  it('renders attract screen without error', () => {
    const ctx = createMockContext()
    const r = new GameRenderer()

    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: null,
        isAttract: true,
        isSamplePack: true,
      })
    }).not.toThrow()

    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 1920, 1080)
  })

  it('renders match intro, vote, reveal, and final phases without error', () => {
    const ctx = createMockContext()
    const r = new GameRenderer()
    const match = createMatch(sampleMoments, 42, 1000)

    // Intro phase
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, { state: match })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('Left', expect.any(Number), expect.any(Number))
    expect(ctx.fillText).toHaveBeenCalledWith('Right', expect.any(Number), expect.any(Number))

    // Vote phase with various opponent counts (2..5)
    for (const opp of [2, 3, 4, 5]) {
      const oppState = {
        ...match,
        phase: 'vote' as const,
        nowMs: 4000,
        currentMoment: {
          ...match.currentMoment,
          opponents: opp as 2 | 3 | 4 | 5,
        },
      }
      expect(() => {
        r.render(ctx, 1920, 1080, 10.8, { state: oppState })
      }).not.toThrow()
    }

    // Reveal phase with round results
    const revealState = {
      ...match,
      phase: 'reveal' as const,
      nowMs: 14000,
      lastRound: {
        left: { call: 'fight' as const, correct: true },
        right: { call: 'choke' as const, correct: false },
      },
    }
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: revealState,
        reads: [
          {
            opponents: 3,
            spikePlanted: true,
            clutcherSide: 'attack',
            wins: 14,
            rounds: 100,
          },
        ],
      })
    }).not.toThrow()

    // Final phase
    const finalState = {
      ...match,
      phase: 'final' as const,
      winner: 'left' as const,
      score: { left: 3, right: 1 },
      bestStreak: { left: 3, right: 1 },
      nowMs: 20000,
    }
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, { state: finalState })
    }).not.toThrow()

    // Operator confirm dialog overlay
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, { state: finalState, operatorConfirm: true })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('OPERATOR RESET', expect.any(Number), expect.any(Number))
    expect(ctx.fillText).toHaveBeenCalledWith("CLEAR TODAY'S TALLY?", expect.any(Number), expect.any(Number))
  })

  it('renders pro mode elements on attract, match, reveal, final, and pro recording', () => {
    const ctx = createMockContext()
    const r = new GameRenderer()
    const proRun = {
      name: 'V1C',
      seed: 42,
      picks: ['fight' as const, 'spike' as const, 'choke' as const, 'save' as const, 'fight' as const],
    }

    // 1. Attract screen with pro run
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: null,
        isAttract: true,
        proRun,
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('Play the pro: V1C', expect.any(Number), expect.any(Number))

    // 2. Match with pro run (pro score in header)
    const match = createMatch(sampleMoments, 42, 1000)
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: match,
        proRun,
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('Pro 0', expect.any(Number), expect.any(Number))

    // 3. Reveal with pro run (pro call line on card)
    const revealState = {
      ...match,
      phase: 'reveal' as const,
      momentIndex: 0,
      nowMs: 14000,
      lastRound: {
        left: { call: 'fight' as const, correct: true },
        right: { call: 'choke' as const, correct: false },
      },
    }
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: revealState,
        proRun,
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('V1C called: Wins the fight', expect.any(Number), expect.any(Number))

    // 4. Final screen with pro comparisons
    const finalState = {
      ...match,
      phase: 'final' as const,
      winner: 'left' as const,
      score: { left: 4, right: 2 },
      bestStreak: { left: 4, right: 2 },
      nowMs: 20000,
    }
    const expectedProScore = proScore(proRun, finalState)
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: finalState,
        proRun,
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith(
      formatProComparison('left', 4, expectedProScore),
      expect.any(Number),
      expect.any(Number)
    )
    expect(ctx.fillText).toHaveBeenCalledWith(
      formatProComparison('right', 2, expectedProScore),
      expect.any(Number),
      expect.any(Number)
    )

    // 5. Pro recording screen in vote, locked, and name entry phases
    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: null,
        proRecording: {
          phase: 'vote',
          momentIndex: 0,
          moments: sampleMoments,
          currentMoment: sampleMoments[0],
          currentPick: 'fight',
          picks: [null, null, null, null, null],
          proName: '',
          seed: 42,
          phaseStartedAtMs: 0,
          nowMs: 5000,
          isCompleted: false,
          completedRun: null,
        },
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('Pro picks', expect.any(Number), expect.any(Number))

    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: null,
        proRecording: {
          phase: 'locked',
          momentIndex: 0,
          moments: sampleMoments,
          currentMoment: sampleMoments[0],
          currentPick: 'fight',
          picks: ['fight', null, null, null, null],
          proName: '',
          seed: 42,
          phaseStartedAtMs: 0,
          nowMs: 14000,
          isCompleted: false,
          completedRun: null,
        },
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('Pick locked', expect.any(Number), expect.any(Number))

    expect(() => {
      r.render(ctx, 1920, 1080, 10.8, {
        state: null,
        proRecording: {
          phase: 'name',
          momentIndex: 4,
          moments: sampleMoments,
          currentMoment: sampleMoments[4],
          currentPick: 'fight',
          picks: ['fight', 'spike', 'choke', 'save', 'fight'],
          proName: 'V1C',
          seed: 42,
          phaseStartedAtMs: 0,
          nowMs: 70000,
          isCompleted: false,
          completedRun: null,
        },
      })
    }).not.toThrow()
    expect(ctx.fillText).toHaveBeenCalledWith('V1C', expect.any(Number), expect.any(Number))
  })

  it('exports singleton renderer', () => {
    expect(renderer).toBeInstanceOf(GameRenderer)
  })
})
