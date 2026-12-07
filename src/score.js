// The day's running score: the pro against every crowd that played against the pro's calls.
export function dayScore(day) {
  const vs = day.filter((x) => x.beatPro !== null && x.beatPro !== undefined)
  const crowds = vs.filter((x) => x.beatPro).length
  return { pro: vs.length - crowds, crowds }
}
