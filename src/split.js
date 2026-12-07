// Formats the crowd press split for the result screen.

export function splitLine(options, counts) {
  if (!options || !counts) return ''
  const total = counts.reduce((a, b) => a + (b || 0), 0)
  if (!total) return ''
  const parts = options.map((opt, i) => {
    const label = typeof opt === 'object' && opt !== null ? opt.label : opt
    const pct = Math.round((100 * (counts[i] || 0)) / total)
    return `${label} ${pct}%`
  })
  return ['CROWD SPLIT', ...parts].join('  ')
}
