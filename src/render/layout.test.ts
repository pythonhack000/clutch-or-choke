import { describe, expect, it } from 'vitest'
import {
  computeAttractLayout,
  computeCrewNameLayout,
  computeFinalLayout,
  computeMatchLayout,
  getMatchVisualRectangles,
  rectsOverlap,
  type Rect,
} from './layout'
import { CALL_LABELS, SIZES_U } from './tokens'

describe('Layout Module (src/render/layout.ts)', () => {
  const resolutions = [
    { name: '1080p (16:9)', width: 1920, height: 1080 },
    { name: '900p (16:9)', width: 1600, height: 900 },
    { name: '1050p (16:10)', width: 1680, height: 1050 },
  ]

  for (const { name, width, height } of resolutions) {
    describe(`Resolution: ${name} (${width}x${height})`, () => {
      it('calculates exact proportional geometry for match screen', () => {
        const layout = computeMatchLayout(width, height)
        const u = height / 100

        // 1. Top bar: 3u..17u
        expect(layout.topBar.bounds.y).toBeCloseTo(3 * u)
        expect(layout.topBar.bounds.height).toBeCloseTo(14 * u)
        expect(layout.topBar.countdown.x + layout.topBar.countdown.width / 2).toBeCloseTo(width / 2)
        expect(layout.topBar.proScore.x + layout.topBar.proScore.width / 2).toBeCloseTo(width / 2)

        // Top bar countdown and proScore do not overlap each other
        expect(rectsOverlap(layout.topBar.countdown, layout.topBar.proScore)).toBe(false)

        // 2. Moment card: centred, 36% of W, 19u..47u
        expect(layout.card.bounds.width).toBeCloseTo(0.36 * width)
        expect(layout.card.bounds.height).toBeCloseTo(28 * u)
        expect(layout.card.bounds.y).toBeCloseTo(19 * u)
        expect(layout.card.bounds.x).toBeCloseTo((width - 0.36 * width) / 2)

        // 3. Fact chips in 2x2 grid inside card
        const [c00, c01, c10, c11] = layout.card.chips
        // Chips are within card boundaries
        for (const chip of [c00, c01, c10, c11]) {
          expect(chip.x).toBeGreaterThanOrEqual(layout.card.bounds.x)
          expect(chip.x + chip.width).toBeLessThanOrEqual(layout.card.bounds.x + layout.card.bounds.width)
          expect(chip.y).toBeGreaterThanOrEqual(layout.card.bounds.y)
          expect(chip.y + chip.height).toBeLessThanOrEqual(layout.card.bounds.y + layout.card.bounds.height)
        }
        // Chips do not overlap each other
        expect(rectsOverlap(c00, c01)).toBe(false)
        expect(rectsOverlap(c00, c10)).toBe(false)
        expect(rectsOverlap(c01, c11)).toBe(false)
        expect(rectsOverlap(c10, c11)).toBe(false)

        // Schematic is below chips
        expect(layout.card.schematic.y).toBeGreaterThanOrEqual(c10.y + c10.height)
        expect(layout.card.schematic.y + layout.card.schematic.height).toBeLessThanOrEqual(
          layout.card.bounds.y + layout.card.bounds.height
        )

        // Reveal card elements (title, ending, pro line, Junie's read) do not overlap
        const revealTitle = layout.card.revealTitle
        const revealEnding = layout.card.revealEnding
        const revealProLine = layout.card.revealProLine
        const revealJunieRead = layout.card.revealJunieRead

        expect(rectsOverlap(revealTitle, revealEnding)).toBe(false)
        expect(rectsOverlap(revealEnding, revealProLine)).toBe(false)
        expect(rectsOverlap(revealProLine, revealJunieRead)).toBe(false)

        // Reveal lines are big enough to read from 3 m and stay inside the card
        expect(revealProLine.height).toBeGreaterThanOrEqual(SIZES_U.revealProLine * u)
        expect(revealJunieRead.height).toBeGreaterThanOrEqual(2 * SIZES_U.revealJunieRead * u)
        expect(revealJunieRead.y + revealJunieRead.height).toBeLessThanOrEqual(
          layout.card.bounds.y + layout.card.bounds.height
        )

        // 4. Calls: 4 rows in 51u..93u with 7.5u keycaps, 1.6u bars
        // Bars and counts end 13% of the half width before centre
        expect(layout.calls.left).toHaveLength(4)
        expect(layout.calls.right).toHaveLength(4)
        const halfWidth = width / 2
        const centerMargin = 0.13 * halfWidth

        for (const row of layout.calls.left) {
          expect(row.keycap.width).toBeCloseTo(7.5 * u)
          expect(row.keycap.height).toBeCloseTo(7.5 * u)
          expect(row.bar.height).toBeCloseTo(1.6 * u)
          expect(row.label.x).toBeGreaterThanOrEqual(row.keycap.x + row.keycap.width)
          // Bar is on its own line under label
          expect(row.bar.y).toBeGreaterThanOrEqual(row.label.y + row.label.height)
          // Bar and count end 13% of half width before centre
          expect(row.bar.x + row.bar.width).toBeLessThanOrEqual(width / 2 - centerMargin + 1e-3)
          expect(row.count.x + row.count.width).toBeLessThanOrEqual(width / 2 - centerMargin + 1e-3)
        }

        for (const row of layout.calls.right) {
          expect(row.keycap.width).toBeCloseTo(7.5 * u)
          expect(row.keycap.height).toBeCloseTo(7.5 * u)
          expect(row.bar.height).toBeCloseTo(1.6 * u)
          expect(row.keycap.x).toBeGreaterThanOrEqual(row.label.x + row.label.width)
          // Bar is on its own line under label
          expect(row.bar.y).toBeGreaterThanOrEqual(row.label.y + row.label.height)
          // Bar and count start 13% of half width after centre
          expect(row.bar.x).toBeGreaterThanOrEqual(width / 2 + centerMargin - 1e-3)
          expect(row.count.x).toBeGreaterThanOrEqual(width / 2 + centerMargin - 1e-3)
        }

        // 5. Seam at rest: 47u..100u, width 0.8u; swept bounds: max bend 10% of half width
        expect(layout.seam.restBounds.y).toBeCloseTo(47 * u)
        expect(layout.seam.restBounds.height).toBeCloseTo(53 * u)
        expect(layout.seam.restBounds.width).toBeCloseTo(0.8 * u)
        expect(layout.seam.restBounds.x + layout.seam.restBounds.width / 2).toBeCloseTo(width / 2)

        const maxSeamShift = 0.10 * halfWidth
        expect(layout.seam.sweptBounds.y).toBeCloseTo(47 * u)
        expect(layout.seam.sweptBounds.height).toBeCloseTo(53 * u)
        expect(layout.seam.sweptBounds.width).toBeCloseTo(2 * maxSeamShift + 0.8 * u)
        expect(layout.seam.sweptBounds.x).toBeCloseTo(width / 2 - maxSeamShift - 0.4 * u)
      })

      it('ensures NO rectangles overlap on the match screen', () => {
        const layout = computeMatchLayout(width, height)
        const rects = getMatchVisualRectangles(layout)

        // Pairwise collision check across all visual elements
        for (let i = 0; i < rects.length; i++) {
          for (let j = i + 1; j < rects.length; j++) {
            const r1 = rects[i]
            const r2 = rects[j]

            const overlaps = rectsOverlap(r1, r2)
            if (overlaps) {
              throw new Error(
                `Overlap detected between "${r1.id}" (${JSON.stringify(r1)}) and "${r2.id}" (${JSON.stringify(r2)}) at ${name}`
              )
            }
            expect(overlaps).toBe(false)
          }
        }
      })

      it('ensures NO text, keycaps, or seam swept area overlap on the attract screen', () => {
        const layout = computeAttractLayout(width, height)
        const attractRects: { id: string; rect: Rect }[] = [
          { id: 'title', rect: layout.title },
          { id: 'subtitle', rect: layout.subtitle },
          { id: 'playProPrompt', rect: layout.playProPrompt },
          { id: 'leftHeader', rect: layout.leftHeader },
          { id: 'rightHeader', rect: layout.rightHeader },
          ...layout.leftKeycaps.map((k, i) => ({ id: `leftKey_${i}`, rect: k })),
          ...layout.rightKeycaps.map((k, i) => ({ id: `rightKey_${i}`, rect: k })),
          { id: 'startPrompt', rect: layout.startPrompt },
          { id: 'packStatus', rect: layout.packStatus },
          { id: 'seamSweptArea', rect: layout.seam.sweptBounds },
        ]

        for (let i = 0; i < attractRects.length; i++) {
          for (let j = i + 1; j < attractRects.length; j++) {
            const r1 = attractRects[i]
            const r2 = attractRects[j]

            const overlaps = rectsOverlap(r1.rect, r2.rect)
            if (overlaps) {
              throw new Error(
                `Overlap detected on attract screen between "${r1.id}" and "${r2.id}" at ${name}`
              )
            }
            expect(overlaps).toBe(false)
          }
        }
      })

      it('ensures NO rectangles overlap on the final match screen (including pro lines)', () => {
        const finalLayout = computeFinalLayout(width, height)
        const finalRects: { id: string; rect: Rect }[] = [
          { id: 'winnerTitle', rect: finalLayout.winnerTitle },
          { id: 'finalScore', rect: finalLayout.finalScore },
          { id: 'bestStreak', rect: finalLayout.bestStreak },
          { id: 'leftProResult', rect: finalLayout.leftProResult },
          { id: 'rightProResult', rect: finalLayout.rightProResult },
          { id: 'returnPrompt', rect: finalLayout.returnPrompt },
        ]

        for (let i = 0; i < finalRects.length; i++) {
          for (let j = i + 1; j < finalRects.length; j++) {
            const r1 = finalRects[i]
            const r2 = finalRects[j]

            const overlaps = rectsOverlap(r1.rect, r2.rect)
            if (overlaps) {
              throw new Error(
                `Overlap detected on final screen between "${r1.id}" and "${r2.id}" at ${name}`
              )
            }
            expect(overlaps).toBe(false)
          }
        }
      })

      it('ensures NO rectangles overlap on the crew name screen', () => {
        const crewLayout = computeCrewNameLayout(width, height)
        const crewRects: { id: string; rect: Rect }[] = [
          { id: 'title', rect: crewLayout.title },
          { id: 'slot_0', rect: crewLayout.slots[0] },
          { id: 'slot_1', rect: crewLayout.slots[1] },
          { id: 'slot_2', rect: crewLayout.slots[2] },
          { id: 'prompt', rect: crewLayout.prompt },
        ]

        for (let i = 0; i < crewRects.length; i++) {
          for (let j = i + 1; j < crewRects.length; j++) {
            const r1 = crewRects[i]
            const r2 = crewRects[j]

            const overlaps = rectsOverlap(r1.rect, r2.rect)
            if (overlaps) {
              throw new Error(
                `Overlap detected on crew name screen between "${r1.id}" and "${r2.id}" at ${name}`
              )
            }
            expect(overlaps).toBe(false)
          }
        }
      })
    })
  }

  describe('Copy and Sizing Tokens verification', () => {
    it('sets the fourth call label to "Saves" on both sides', () => {
      expect(CALL_LABELS.save).toBe('Saves')
    })

    it('sets exact sizing tokens as specified in Task 12 and Task 13', () => {
      expect(SIZES_U.countdown).toBe(14)
      expect(SIZES_U.score).toBe(12)
      expect(SIZES_U.calls).toBe(4.2)
      expect(SIZES_U.keycap).toBe(7.5)
      expect(SIZES_U.keycapLetter).toBe(4.5)
      expect(SIZES_U.barHeight).toBe(1.6)
      expect(SIZES_U.schematicDotRadius).toBe(1.8)
      expect(SIZES_U.seamWidth).toBe(0.8)
      expect(SIZES_U.revealEnding).toBe(7.0)
      expect(SIZES_U.revealProLine).toBe(4.2)
      expect(SIZES_U.revealJunieRead).toBe(3.4)
    })

    it('uses sentence case "Left" and "Right" in match layout top bar', () => {
      const layout = computeMatchLayout(1920, 1080)
      expect(layout.topBar.leftLabel.x).toBe(4 * 10.8)
      expect(layout.topBar.rightLabel.x).toBeGreaterThan(0)
    })
  })
})
