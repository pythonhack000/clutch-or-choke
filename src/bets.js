// The question asked at each stop. Every kind has 2 to 4 answers, real odds from the data, and a true answer.

const MIN_PAY = 1.1, MAX_PAY = 25
const pay = (p) => Math.round(Math.min(MAX_PAY, Math.max(MIN_PAY, 1 / Math.max(p, 0.001))) * 10) / 10
const KINDS = ['clutch', 'kills', 'next', 'survive', 'spike']

// Picks a question this moment can answer and the match has not asked yet: the first moment is always
// clutch or choke, the rest rotate through the other kinds so a match never repeats itself.
export function makeBet(moment, stats, used, name, plantedAtStop) {
  const m = moment.m, p = m.props
  const usable = KINDS.filter((k) => (k !== 'spike' || plantedAtStop) && (k !== 'next' || p.next))
  const fresh = usable.filter((k) => !used.includes(k))
  const kind = (fresh.length ? fresh : usable)[0]
  used.push(kind)
  if (kind === 'clutch') {
    const c = moment.chance
    return { kind, ask: `DOES ${name} CLUTCH IT?`, options: [
      { label: 'CLUTCH', sub: `${name} WINS IT`, p: c }, { label: 'CHOKE', sub: `${name} LOSES IT`, p: 1 - c }], answer: m.clutch.won ? 0 : 1 }
  }
  if (kind === 'kills') {
    const dist = stats.kills[String(Math.min(m.clutch.vs, 4))] || [1, 1, 1, 1], total = dist.reduce((a, b) => a + b, 0) || 1
    const max = Math.min(3, m.clutch.vs)
    const options = [0, 1, 2, 3].slice(0, max + 1).map((n) => ({ label: n === 3 ? '3+' : String(n), sub: n === 0 ? 'NO MORE KILLS' : n === 3 ? 'THREE OR MORE' : `${n} MORE KILL${n > 1 ? 'S' : ''}`, p: dist[n] / total }))
    return { kind, ask: `HOW MANY MORE KILLS FOR ${name}?`, options, answer: Math.min(p.kills, max) }
  }
  if (kind === 'next') {
    const pp = stats.nextPro[0] / stats.nextPro[1]
    return { kind, ask: 'WHO DIES NEXT?', options: [
      { label: name, sub: `${name} GOES DOWN FIRST`, p: pp }, { label: 'AN ENEMY', sub: `${name} GETS THE NEXT KILL`, p: 1 - pp }], answer: p.next === 'pro' ? 0 : 1 }
  }
  if (kind === 'survive') {
    const ps = stats.survive[0] / stats.survive[1]
    return { kind, ask: `DOES ${name} SURVIVE THE ROUND?`, options: [
      { label: 'SURVIVES', sub: 'ALIVE AT THE END', p: ps }, { label: 'DIES', sub: 'DOES NOT MAKE IT', p: 1 - ps }], answer: p.survived ? 0 : 1 }
  }
  const pd = stats.defuse[0] / stats.defuse[1]
  return { kind, ask: 'THE SPIKE IS DOWN. IS IT DEFUSED?', options: [
    { label: 'DEFUSED', sub: 'SOMEONE DEFUSES IT', p: pd }, { label: 'NOT DEFUSED', sub: 'NOBODY DEFUSES IT', p: 1 - pd }], answer: p.spike === 'defused' ? 0 : 1 }
}

export const payOf = (option) => pay(option.p)

// Keys map to answers: with two answers the left keys pick the first and the right keys the second;
// with three or four, A/H pick the first, S/J the second, D/K the third, F/L the fourth.
export function answerForKey(key, count) {
  const left = 'asdf'.indexOf(key), right = 'hjkl'.indexOf(key)
  if (left < 0 && right < 0) return null
  if (count === 2) return left >= 0 ? 0 : 1
  const i = left >= 0 ? left : right
  return i < count ? i : null
}
export function keysFor(i, count) {
  if (count === 2) return i === 0 ? ['A', 'S', 'D', 'F'] : ['H', 'J', 'K', 'L']
  return [['A', 'H'], ['S', 'J'], ['D', 'K'], ['F', 'L']][i]
}
