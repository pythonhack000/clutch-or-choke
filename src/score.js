// The day's running score: the pro against every crowd that played against the pro's calls.
export function dayScore(day) {
  const vs = day.filter((x) => x.beatPro !== null && x.beatPro !== undefined)
  const crowds = vs.filter((x) => x.beatPro).length
  return { pro: vs.length - crowds, crowds }
}

export function crowdStreaks(day) {
  let current = 0, best = 0
  for (const x of day) {
    if (x.beatPro === null || x.beatPro === undefined) continue
    if (x.beatPro) {
      current += 1
      if (current > best) best = current
    } else {
      current = 0
    }
  }
  return { current, best }
}
