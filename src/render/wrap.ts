const ELLIPSIS = '…'

/**
 * Breaks text at spaces into lines no wider than maxWidth, at most maxLines.
 * When the text does not fit, the last line is cut and ends with an ellipsis.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines: number
): string[] {
  const lines: string[] = []
  let current = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${word}` : word
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate
      continue
    }
    lines.push(current)
    current = word
  }
  if (current) lines.push(current)
  if (lines.length <= maxLines) return lines

  const kept = lines.slice(0, maxLines)
  let last = kept[maxLines - 1]
  while (last && measure(last + ELLIPSIS) > maxWidth) last = last.slice(0, -1).trimEnd()
  kept[maxLines - 1] = last + ELLIPSIS
  return kept
}

const BALANCE_STEP_PX = 4

/**
 * Like wrapText, but narrows the width as long as the line count stays the same,
 * so the lines come out about even instead of a long line and a short tail.
 */
export function wrapBalanced(
  text: string,
  maxWidth: number,
  measure: (line: string) => number,
  maxLines: number
): string[] {
  const lines = wrapText(text, maxWidth, measure, maxLines)
  if (lines.length < 2 || lines[lines.length - 1].endsWith(ELLIPSIS)) return lines
  let best = lines
  for (let width = maxWidth - BALANCE_STEP_PX; width > 0; width -= BALANCE_STEP_PX) {
    const next = wrapText(text, width, measure, maxLines)
    if (next.length !== lines.length || next[next.length - 1].endsWith(ELLIPSIS)) break
    best = next
  }
  return best
}
