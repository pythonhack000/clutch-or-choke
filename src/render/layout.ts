import { CALL_LABELS, ENDINGS_ORDER, type Ending } from './tokens'

export interface Rect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface NamedRect extends Rect {
  readonly id: string
  readonly role?: 'text' | 'bar' | 'keycap' | 'card' | 'seam' | 'chip' | 'schematic'
}

export interface CallRowLayout {
  readonly ending: Ending
  readonly keycap: Rect
  readonly label: Rect
  readonly bar: Rect
  readonly count: Rect
}

export interface MatchLayout {
  readonly width: number
  readonly height: number
  readonly u: number
  readonly topBar: {
    readonly bounds: Rect
    readonly leftLabel: Rect
    readonly leftScore: Rect
    readonly rightLabel: Rect
    readonly rightScore: Rect
    readonly countdown: Rect
  }
  readonly card: {
    readonly bounds: Rect
    readonly chips: readonly [Rect, Rect, Rect, Rect]
    readonly schematic: Rect
    readonly revealTitle: Rect
    readonly revealEnding: Rect
    readonly revealJunieRead: Rect
  }
  readonly calls: {
    readonly left: readonly CallRowLayout[]
    readonly right: readonly CallRowLayout[]
  }
  readonly seam: {
    readonly restBounds: Rect
    readonly sweptBounds: Rect
  }
}

export interface AttractLayout {
  readonly width: number
  readonly height: number
  readonly u: number
  readonly title: Rect
  readonly subtitle: Rect
  readonly leftHeader: Rect
  readonly rightHeader: Rect
  readonly leftKeycaps: readonly Rect[]
  readonly rightKeycaps: readonly Rect[]
  readonly startPrompt: Rect
  readonly packStatus: Rect
  readonly seam: {
    readonly restBounds: Rect
    readonly sweptBounds: Rect
  }
}

/**
 * Checks whether two rectangles strictly overlap in 2D space.
 * Touching edges (e.g. r1.x + r1.width === r2.x) do not count as overlap.
 */
export function rectsOverlap(r1: Rect, r2: Rect): boolean {
  return (
    r1.x < r2.x + r2.width &&
    r1.x + r1.width > r2.x &&
    r1.y < r2.y + r2.height &&
    r1.y + r1.height > r2.y
  )
}

/**
 * Estimates text width given string length and font size in condensed Big Shoulders font.
 */
function estimateTextWidth(text: string, fontSize: number): number {
  return text.length * fontSize * 0.48
}

/**
 * Computes exact match screen layout for any viewport width and height.
 * All positions follow docs/STYLE.md and Task 12 rules:
 * - u = height / 100
 * - Top bar: 3u..17u
 * - Moment card: centred, 36% of W, 19u..47u
 * - Calls: 51.5u..93u, four rows of 10u
 * - Seam: 47u..100u, band width 0.8u
 */
export function computeMatchLayout(width: number, height: number): MatchLayout {
  const u = height / 100
  const margin = 4 * u
  const seamX = width / 2

  // 1. Top bar: 3u..17u
  const topBarBounds: Rect = {
    x: 0,
    y: 3 * u,
    width,
    height: 14 * u,
  }

  const leftLabelWidth = estimateTextWidth('Left', 4 * u)
  const leftLabel: Rect = {
    x: margin,
    y: 4 * u,
    width: leftLabelWidth,
    height: 4 * u,
  }

  const leftScore: Rect = {
    x: margin + leftLabelWidth + 1.5 * u,
    y: 3.5 * u,
    width: 6 * u,
    height: 12 * u,
  }

  const rightLabelWidth = estimateTextWidth('Right', 4 * u)
  const rightLabel: Rect = {
    x: width - margin - rightLabelWidth,
    y: 4 * u,
    width: rightLabelWidth,
    height: 4 * u,
  }

  const rightScore: Rect = {
    x: width - margin - rightLabelWidth - 1.5 * u - 6 * u,
    y: 3.5 * u,
    width: 6 * u,
    height: 12 * u,
  }

  const countdownWidth = estimateTextWidth('0:10', 14 * u)
  const countdown: Rect = {
    x: seamX - countdownWidth / 2,
    y: 3 * u,
    width: countdownWidth,
    height: 14 * u,
  }

  // 2. Moment Card: 19u..47u, 36% of W
  const cardW = width * 0.36
  const cardH = 28 * u
  const cardX = (width - cardW) / 2
  const cardY = 19 * u

  const cardBounds: Rect = {
    x: cardX,
    y: cardY,
    width: cardW,
    height: cardH,
  }

  const chipPadX = 1.5 * u
  const chipPadY = 1.4 * u
  const chipGapX = 1.2 * u
  const chipGapY = 0.8 * u
  const chipW = (cardW - 2 * chipPadX - chipGapX) / 2
  const chipH = 3.6 * u

  const chip00: Rect = {
    x: cardX + chipPadX,
    y: cardY + chipPadY,
    width: chipW,
    height: chipH,
  }
  const chip01: Rect = {
    x: cardX + chipPadX + chipW + chipGapX,
    y: cardY + chipPadY,
    width: chipW,
    height: chipH,
  }
  const chip10: Rect = {
    x: cardX + chipPadX,
    y: cardY + chipPadY + chipH + chipGapY,
    width: chipW,
    height: chipH,
  }
  const chip11: Rect = {
    x: cardX + chipPadX + chipW + chipGapX,
    y: cardY + chipPadY + chipH + chipGapY,
    width: chipW,
    height: chipH,
  }

  const schematicY = chip10.y + chipH + 0.8 * u
  const schematicH = cardY + cardH - schematicY - 1.0 * u
  const schematic: Rect = {
    x: cardX + chipPadX,
    y: schematicY,
    width: cardW - 2 * chipPadX,
    height: schematicH,
  }

  // Card Reveal elements
  const revealTitle: Rect = {
    x: cardX + 2 * u,
    y: cardY + 2.5 * u,
    width: cardW - 4 * u,
    height: 3.5 * u,
  }
  const revealEnding: Rect = {
    x: cardX + 2 * u,
    y: cardY + 7.5 * u,
    width: cardW - 4 * u,
    height: 8.0 * u,
  }
  const revealJunieRead: Rect = {
    x: cardX + 2 * u,
    y: cardY + 18.0 * u,
    width: cardW - 4 * u,
    height: 7.0 * u,
  }

  // 3. Calls: 51.5u..93.0u, four rows of 10u
  const callRowStart = 51.5 * u
  const callRowPitch = 10.5 * u
  const keycapSize = 7.5 * u
  const labelFontSize = 4.2 * u
  const barHeight = 1.6 * u
  const labelGap = 1.5 * u
  const countWidth = 3.6 * u
  const halfWidth = width / 2
  const centerMargin = 0.13 * halfWidth
  const maxSeamShift = 0.10 * halfWidth

  const leftCalls: CallRowLayout[] = ENDINGS_ORDER.map((ending, i) => {
    const rowY = callRowStart + i * callRowPitch
    const keycap: Rect = {
      x: margin,
      y: rowY + 1.25 * u,
      width: keycapSize,
      height: keycapSize,
    }

    const labelX = margin + keycapSize + labelGap
    const labelText = CALL_LABELS[ending]
    const labelW = estimateTextWidth(labelText, labelFontSize)
    const label: Rect = {
      x: labelX,
      y: rowY + 0.8 * u,
      width: labelW,
      height: labelFontSize,
    }

    const barStartX = labelX
    const barEndX = seamX - centerMargin - countWidth - 1.0 * u
    const barWidth = Math.max(10 * u, barEndX - barStartX)
    const bar: Rect = {
      x: barStartX,
      y: rowY + 6.0 * u,
      width: barWidth,
      height: barHeight,
    }

    const count: Rect = {
      x: barStartX + barWidth + 0.8 * u,
      y: rowY + 5.0 * u,
      width: countWidth,
      height: 3.5 * u,
    }

    return { ending, keycap, label, bar, count }
  })

  const rightCalls: CallRowLayout[] = ENDINGS_ORDER.map((ending, i) => {
    const rowY = callRowStart + i * callRowPitch
    const keycap: Rect = {
      x: width - margin - keycapSize,
      y: rowY + 1.25 * u,
      width: keycapSize,
      height: keycapSize,
    }

    const labelRightX = width - margin - keycapSize - labelGap
    const labelText = CALL_LABELS[ending]
    const labelW = estimateTextWidth(labelText, labelFontSize)
    const label: Rect = {
      x: labelRightX - labelW,
      y: rowY + 0.8 * u,
      width: labelW,
      height: labelFontSize,
    }

    const barRightEndX = labelRightX
    const barLeftStartX = seamX + centerMargin + countWidth + 1.0 * u
    const barWidth = Math.max(10 * u, barRightEndX - barLeftStartX)
    const bar: Rect = {
      x: barRightEndX - barWidth,
      y: rowY + 6.0 * u,
      width: barWidth,
      height: barHeight,
    }

    const count: Rect = {
      x: barRightEndX - barWidth - countWidth - 0.8 * u,
      y: rowY + 5.0 * u,
      width: countWidth,
      height: 3.5 * u,
    }

    return { ending, keycap, label, bar, count }
  })

  // 4. Seam: 47u..100u, width 0.8u, max bend 10% of half width
  const seamBandWidth = 0.8 * u
  const restBounds: Rect = {
    x: seamX - seamBandWidth / 2,
    y: 47 * u,
    width: seamBandWidth,
    height: 53 * u,
  }
  const sweptBounds: Rect = {
    x: seamX - maxSeamShift - seamBandWidth / 2,
    y: 47 * u,
    width: 2 * maxSeamShift + seamBandWidth,
    height: 53 * u,
  }

  return {
    width,
    height,
    u,
    topBar: {
      bounds: topBarBounds,
      leftLabel,
      leftScore,
      rightLabel,
      rightScore,
      countdown,
    },
    card: {
      bounds: cardBounds,
      chips: [chip00, chip01, chip10, chip11],
      schematic,
      revealTitle,
      revealEnding,
      revealJunieRead,
    },
    calls: {
      left: leftCalls,
      right: rightCalls,
    },
    seam: {
      restBounds,
      sweptBounds,
    },
  }
}

/**
 * Returns all distinct, non-container visual rectangles on the match screen
 * to test for zero unwanted overlaps.
 */
export function getMatchVisualRectangles(layout: MatchLayout): NamedRect[] {
  const rects: NamedRect[] = []

  // Top Bar elements
  rects.push({ id: 'topBarLeftLabel', role: 'text', ...layout.topBar.leftLabel })
  rects.push({ id: 'topBarLeftScore', role: 'text', ...layout.topBar.leftScore })
  rects.push({ id: 'topBarCountdown', role: 'text', ...layout.topBar.countdown })
  rects.push({ id: 'topBarRightScore', role: 'text', ...layout.topBar.rightScore })
  rects.push({ id: 'topBarRightLabel', role: 'text', ...layout.topBar.rightLabel })

  // Moment Card
  rects.push({ id: 'momentCard', role: 'card', ...layout.card.bounds })

  // Left Calls
  layout.calls.left.forEach((row, i) => {
    rects.push({ id: `leftKeycap_${i}`, role: 'keycap', ...row.keycap })
    rects.push({ id: `leftLabel_${i}`, role: 'text', ...row.label })
    rects.push({ id: `leftBar_${i}`, role: 'bar', ...row.bar })
    rects.push({ id: `leftCount_${i}`, role: 'text', ...row.count })
  })

  // Right Calls
  layout.calls.right.forEach((row, i) => {
    rects.push({ id: `rightKeycap_${i}`, role: 'keycap', ...row.keycap })
    rects.push({ id: `rightLabel_${i}`, role: 'text', ...row.label })
    rects.push({ id: `rightBar_${i}`, role: 'bar', ...row.bar })
    rects.push({ id: `rightCount_${i}`, role: 'text', ...row.count })
  })

  // Seam swept area (covers maximum bend)
  rects.push({ id: 'seamSweptArea', role: 'seam', ...layout.seam.sweptBounds })

  return rects
}

/**
 * Computes exact attract screen layout for any viewport width and height.
 */
export function computeAttractLayout(width: number, height: number): AttractLayout {
  const u = height / 100
  const cx = width / 2
  const leftCx = width / 4
  const rightCx = (3 * width) / 4

  const titleW = estimateTextWidth('CLUTCH OR CHOKE', 12 * u)
  const title: Rect = {
    x: cx - titleW / 2,
    y: 10 * u,
    width: titleW,
    height: 12 * u,
  }

  const subtitleText = "Split the crowd. Call how the pro's clutch ends."
  const subtitleW = estimateTextWidth(subtitleText, 3.6 * u)
  const subtitle: Rect = {
    x: cx - subtitleW / 2,
    y: 24 * u,
    width: subtitleW,
    height: 4 * u,
  }

  const leftHeaderW = estimateTextWidth('Left side', 4 * u)
  const leftHeader: Rect = {
    x: leftCx - leftHeaderW / 2,
    y: 41 * u,
    width: leftHeaderW,
    height: 4.5 * u,
  }

  const rightHeaderW = estimateTextWidth('Right side', 4 * u)
  const rightHeader: Rect = {
    x: rightCx - rightHeaderW / 2,
    y: 41 * u,
    width: rightHeaderW,
    height: 4.5 * u,
  }

  const keycapSize = 9 * u
  const gap = 1.8 * u
  const groupW = 4 * keycapSize + 3 * gap

  const leftStartKeyX = leftCx - groupW / 2
  const leftKeycaps: Rect[] = [0, 1, 2, 3].map((i) => ({
    x: leftStartKeyX + i * (keycapSize + gap),
    y: 49 * u,
    width: keycapSize,
    height: keycapSize,
  }))

  const rightStartKeyX = rightCx - groupW / 2
  const rightKeycaps: Rect[] = [0, 1, 2, 3].map((i) => ({
    x: rightStartKeyX + i * (keycapSize + gap),
    y: 49 * u,
    width: keycapSize,
    height: keycapSize,
  }))

  const startText = 'Press any key to start'
  const startW = estimateTextWidth(startText, 3.6 * u)
  const startPrompt: Rect = {
    x: cx - startW / 2,
    y: 82 * u,
    width: startW,
    height: 4 * u,
  }

  const packText = 'Sample moments'
  const packW = estimateTextWidth(packText, 2.8 * u)
  const packStatus: Rect = {
    x: cx - packW / 2,
    y: 89 * u,
    width: packW,
    height: 3.5 * u,
  }

  // Seam on attract is drawn only below instruction line and above start prompt
  const seamBandWidth = 0.8 * u
  const seamStartY = 29 * u
  const seamEndY = 81 * u
  const attractHalfWidth = width / 2
  const attractMaxSeamShift = 0.10 * attractHalfWidth

  const seamRestBounds: Rect = {
    x: cx - seamBandWidth / 2,
    y: seamStartY,
    width: seamBandWidth,
    height: seamEndY - seamStartY,
  }
  const seamSweptBounds: Rect = {
    x: cx - attractMaxSeamShift - seamBandWidth / 2,
    y: seamStartY,
    width: 2 * attractMaxSeamShift + seamBandWidth,
    height: seamEndY - seamStartY,
  }

  return {
    width,
    height,
    u,
    title,
    subtitle,
    leftHeader,
    rightHeader,
    leftKeycaps,
    rightKeycaps,
    startPrompt,
    packStatus,
    seam: {
      restBounds: seamRestBounds,
      sweptBounds: seamSweptBounds,
    },
  }
}
