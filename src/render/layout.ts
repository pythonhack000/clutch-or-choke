import { CALL_LABELS, ENDINGS_ORDER, REVEAL_U, SIZES_U, type Ending } from './tokens'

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
    readonly proScore: Rect
  }
  readonly card: {
    readonly bounds: Rect
    readonly chips: readonly [Rect, Rect, Rect, Rect]
    readonly schematic: Rect
    readonly revealTitle: Rect
    readonly revealEnding: Rect
    readonly revealProLine: Rect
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

export interface FinalLayout {
  readonly width: number
  readonly height: number
  readonly u: number
  readonly winnerTitle: Rect
  readonly finalScore: Rect
  readonly bestStreak: Rect
  readonly leftProResult: Rect
  readonly rightProResult: Rect
  readonly returnPrompt: Rect
}

export interface AttractLayout {
  readonly width: number
  readonly height: number
  readonly u: number
  readonly title: Rect
  readonly subtitle: Rect
  readonly playProPrompt: Rect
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

export interface CrewNameLayout {
  readonly width: number
  readonly height: number
  readonly u: number
  readonly title: Rect
  readonly slots: readonly [Rect, Rect, Rect]
  readonly prompt: Rect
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
 * All positions follow docs/STYLE.md and Task 12 & 15 rules:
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

  const countdownWidth = estimateTextWidth('0:10', 12 * u)
  const countdown: Rect = {
    x: seamX - countdownWidth / 2,
    y: 2.5 * u,
    width: countdownWidth,
    height: 11 * u,
  }

  const proScoreWidth = estimateTextWidth('Pro 5', 3.2 * u)
  const proScore: Rect = {
    x: seamX - proScoreWidth / 2,
    y: 13.8 * u,
    width: proScoreWidth,
    height: 3.2 * u,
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
  const revealX = cardX + REVEAL_U.padX * u
  const revealW = cardW - 2 * REVEAL_U.padX * u
  const revealTitle: Rect = { x: revealX, y: cardY + REVEAL_U.titleTop * u, width: revealW, height: REVEAL_U.titleHeight * u }
  const revealEnding: Rect = { x: revealX, y: cardY + REVEAL_U.endingTop * u, width: revealW, height: REVEAL_U.endingHeight * u }
  const revealProLine: Rect = { x: revealX, y: cardY + REVEAL_U.proTop * u, width: revealW, height: SIZES_U.revealProLine * u }
  const revealJunieRead: Rect = {
    x: revealX,
    y: cardY + REVEAL_U.junieTop * u,
    width: revealW,
    height: REVEAL_U.junieMaxLines * REVEAL_U.junieLinePitch * u,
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

    const barY = rowY + 6.0 * u
    const maxBarRight = halfWidth - centerMargin
    const barWidth = Math.max(10 * u, maxBarRight - labelX - countWidth - 1.5 * u)
    const bar: Rect = {
      x: labelX,
      y: barY,
      width: barWidth,
      height: barHeight,
    }

    const count: Rect = {
      x: labelX + barWidth + 1.5 * u,
      y: barY - 0.5 * u,
      width: countWidth,
      height: 2.6 * u,
    }

    return { ending, keycap, label, bar, count }
  })

  const rightCalls: CallRowLayout[] = ENDINGS_ORDER.map((ending, i) => {
    const rowY = callRowStart + i * callRowPitch
    const keycapX = width - margin - keycapSize
    const keycap: Rect = {
      x: keycapX,
      y: rowY + 1.25 * u,
      width: keycapSize,
      height: keycapSize,
    }

    const labelText = CALL_LABELS[ending]
    const labelW = estimateTextWidth(labelText, labelFontSize)
    const labelX = width - margin - keycapSize - labelGap - labelW
    const label: Rect = {
      x: labelX,
      y: rowY + 0.8 * u,
      width: labelW,
      height: labelFontSize,
    }

    const minBarLeft = halfWidth + centerMargin
    const barTrackStartX = minBarLeft + countWidth + 1.5 * u
    const barWidth = Math.max(10 * u, labelX + labelW - barTrackStartX)
    const barY = rowY + 6.0 * u

    const count: Rect = {
      x: minBarLeft,
      y: barY - 0.5 * u,
      width: countWidth,
      height: 2.6 * u,
    }

    const bar: Rect = {
      x: barTrackStartX,
      y: barY,
      width: barWidth,
      height: barHeight,
    }

    return { ending, keycap, label, bar, count }
  })

  // 4. Seam bounds: 47u..100u, width 0.8u
  const restBounds: Rect = {
    x: seamX - 0.4 * u,
    y: 47 * u,
    width: 0.8 * u,
    height: 53 * u,
  }

  const sweptBounds: Rect = {
    x: seamX - maxSeamShift - 0.4 * u,
    y: 47 * u,
    width: 2 * maxSeamShift + 0.8 * u,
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
      proScore,
    },
    card: {
      bounds: cardBounds,
      chips: [chip00, chip01, chip10, chip11],
      schematic,
      revealTitle,
      revealEnding,
      revealProLine,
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
 * Computes layout for final match screen elements.
 */
export function computeFinalLayout(width: number, height: number): FinalLayout {
  const u = height / 100
  const cx = width / 2

  const titleW = estimateTextWidth('MATCH DRAW', 12 * u)
  const winnerTitle: Rect = {
    x: cx - titleW / 2,
    y: 24 * u,
    width: titleW,
    height: 12 * u,
  }

  const scoreW = estimateTextWidth('3 to 2', 8 * u)
  const finalScore: Rect = {
    x: cx - scoreW / 2,
    y: 38 * u,
    width: scoreW,
    height: 8 * u,
  }

  const streakW = estimateTextWidth('Best streak: Left 3   Right 2', 4 * u)
  const bestStreak: Rect = {
    x: cx - streakW / 2,
    y: 50 * u,
    width: streakW,
    height: 4.5 * u,
  }

  const leftProW = estimateTextWidth('Left beat the pro 4 to 3', 3.6 * u)
  const leftProResult: Rect = {
    x: cx - leftProW / 2,
    y: 59 * u,
    width: leftProW,
    height: 4 * u,
  }

  const rightProW = estimateTextWidth('Right lost to the pro 2 to 3', 3.6 * u)
  const rightProResult: Rect = {
    x: cx - rightProW / 2,
    y: 66 * u,
    width: rightProW,
    height: 4 * u,
  }

  const returnW = estimateTextWidth('Next match in 10s', 3 * u)
  const returnPrompt: Rect = {
    x: cx - returnW / 2,
    y: 76 * u,
    width: returnW,
    height: 3.5 * u,
  }

  return {
    width,
    height,
    u,
    winnerTitle,
    finalScore,
    bestStreak,
    leftProResult,
    rightProResult,
    returnPrompt,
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
  rects.push({ id: 'topBarProScore', role: 'text', ...layout.topBar.proScore })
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
    y: 23 * u,
    width: subtitleW,
    height: 4 * u,
  }

  const playProText = 'Play the pro: V1C'
  const playProW = estimateTextWidth(playProText, 3.6 * u)
  const playProPrompt: Rect = {
    x: cx - playProW / 2,
    y: 30 * u,
    width: playProW,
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

  const startW = estimateTextWidth('Press any key to start', 3.6 * u)
  const startPrompt: Rect = {
    x: cx - startW / 2,
    y: 82 * u,
    width: startW,
    height: 4 * u,
  }

  const packW = estimateTextWidth('Pro moments from real matches', 2.8 * u)
  const packStatus: Rect = {
    x: cx - packW / 2,
    y: 88 * u,
    width: packW,
    height: 3.5 * u,
  }

  const maxSeamShift = 0.45 * (width / 2) * 0.18
  const restBounds: Rect = {
    x: cx - 0.4 * u,
    y: 35 * u,
    width: 0.8 * u,
    height: 46 * u,
  }

  const sweptBounds: Rect = {
    x: cx - maxSeamShift - 0.4 * u,
    y: 35 * u,
    width: 2 * maxSeamShift + 0.8 * u,
    height: 46 * u,
  }

  return {
    width,
    height,
    u,
    title,
    subtitle,
    playProPrompt,
    leftHeader,
    rightHeader,
    leftKeycaps,
    rightKeycaps,
    startPrompt,
    packStatus,
    seam: {
      restBounds,
      sweptBounds,
    },
  }
}

/**
 * Computes exact layout for "Name your crew" screen for any viewport width and height:
 * - "Left side won. Type a crew name" at 5u
 * - Three letter slots at 9u
 * - "Enter to save" at 2.8u
 */
export function computeCrewNameLayout(width: number, height: number): CrewNameLayout {
  const u = height / 100
  const cx = width / 2

  const titleW = estimateTextWidth('Left side won. Type a crew name', 5 * u)
  const title: Rect = {
    x: cx - titleW / 2,
    y: 28 * u,
    width: titleW,
    height: 6 * u,
  }

  const slotSize = 9 * u
  const slotGap = 2 * u
  const totalSlotsW = 3 * slotSize + 2 * slotGap
  const slotsStartX = cx - totalSlotsW / 2

  const slots: readonly [Rect, Rect, Rect] = [
    { x: slotsStartX + 0 * (slotSize + slotGap), y: 44 * u, width: slotSize, height: slotSize },
    { x: slotsStartX + 1 * (slotSize + slotGap), y: 44 * u, width: slotSize, height: slotSize },
    { x: slotsStartX + 2 * (slotSize + slotGap), y: 44 * u, width: slotSize, height: slotSize },
  ]

  const promptW = estimateTextWidth('Enter to save', 2.8 * u)
  const prompt: Rect = {
    x: cx - promptW / 2,
    y: 62 * u,
    width: promptW,
    height: 3.5 * u,
  }

  return {
    width,
    height,
    u,
    title,
    slots,
    prompt,
  }
}
