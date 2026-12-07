// A clutch moment as playable data: player tracks that follow the map's corridors, deaths, damage, odds.

const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
const MAX_SEARCH = 40000
const MAX_RUN = 9           // metres per second; faster than this nobody can run, it was a teleport or a dash

export function makeGrid(cells) {
  const set = new Set(cells.map(([x, y]) => x * 100000 + y))
  return { has: (x, y) => set.has(x * 100000 + y), cells }
}

// Cells on the straight line between two cells, inclusive.
function line(x0, y0, x1, y1) {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1), out = []
  for (let i = 0; i <= n; i++) out.push([Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n)])
  return out
}

// A* over walkable cells with a binary heap; returns a list of cells or null when there is no route.
function route(grid, from, to) {
  const key = (x, y) => x * 100000 + y
  const heap = [], push = (n) => { heap.push(n); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p } }
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m } } return top }
  const came = new Map(), cost = new Map([[key(...from), 0]]), done = new Set()
  push([0, from[0], from[1]])
  let steps = 0
  while (heap.length && steps++ < MAX_SEARCH) {
    const [, x, y] = pop(), k = key(x, y)
    if (done.has(k)) continue; done.add(k)
    if (x === to[0] && y === to[1]) {
      const path = [[x, y]]; let c = k
      while (came.has(c)) { const p = came.get(c); path.unshift(p); c = key(...p) }
      return path
    }
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = x + dx, ny = y + dy
      if (!grid.has(nx, ny)) continue
      if (dx && dy && (!grid.has(x + dx, y) || !grid.has(x, y + dy))) continue
      const c = cost.get(k) + (dx && dy ? 1.414 : 1), nk = key(nx, ny)
      if (c < (cost.get(nk) ?? Infinity)) { cost.set(nk, c); came.set(nk, [x, y]); push([c + Math.hypot(to[0] - nx, to[1] - ny), nx, ny]) }
    }
  }
  return null
}

export function makeMoment(m, grid, cellSize, odds) {
  const tracks = {}
  for (const [t, snap] of m.snaps) for (const [id, p] of Object.entries(snap)) (tracks[id] ??= []).push([t, p[0] / cellSize, -p[1] / cellSize])
  const deaths = {}
  for (const e of m.events) if (e.k === 'kill' && deaths[e.on] === undefined) deaths[e.on] = e.t
  const paths = new Map()

  // Position at time t, walking the corridor between two snapshots instead of cutting through walls.
  function posAt(id, t) {
    const tr = tracks[id]; if (!tr) return null
    if (t <= tr[0][0]) return [tr[0][1], tr[0][2]]
    if (t >= tr[tr.length - 1][0]) { const l = tr[tr.length - 1]; return [l[1], l[2]] }
    let i = 0; while (tr[i + 1][0] < t) i++
    const a = tr[i], b = tr[i + 1], k = (t - a[0]) / (b[0] - a[0])
    const dist = Math.hypot(b[1] - a[1], b[2] - a[2])
    if (dist / Math.max(0.05, b[0] - a[0]) > MAX_RUN) return k < 0.5 ? [a[1], a[2]] : [b[1], b[2]]
    const pk = id + ':' + i
    if (!paths.has(pk)) {
      const ca = [Math.round(a[1]), Math.round(-a[2])], cb = [Math.round(b[1]), Math.round(-b[2])]
      const clear = line(...ca, ...cb).every(([x, y]) => grid.has(x, y))
      paths.set(pk, clear ? null : route(grid, ca, cb))
    }
    const path = paths.get(pk)
    if (!path || path.length < 3) return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
    const pts = [[a[1], a[2]], ...path.slice(1, -1).map(([x, y]) => [x, -y]), [b[1], b[2]]]
    const seg = []; let total = 0
    for (let j = 1; j < pts.length; j++) { const d = Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); seg.push(d); total += d }
    let want = total * k
    for (let j = 0; j < seg.length; j++) {
      if (want <= seg[j] || j === seg.length - 1) { const f = seg[j] ? want / seg[j] : 0; return [pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f] }
      want -= seg[j]
    }
    return [b[1], b[2]]
  }

  const teleports = []
  for (const [id, tr] of Object.entries(tracks)) for (let i = 1; i < tr.length; i++) {
    const d = Math.hypot(tr[i][1] - tr[i - 1][1], tr[i][2] - tr[i - 1][2]), dt = Math.max(0.05, tr[i][0] - tr[i - 1][0])
    if (d > 3 && d / dt > MAX_RUN) teleports.push({ t: (tr[i][0] + tr[i - 1][0]) / 2, id, from: [tr[i - 1][1], tr[i - 1][2]], to: [tr[i][1], tr[i][2]] })
  }
  const ids = Object.keys(m.teams)
  const pro = m.clutch.clutcher
  const enemies = ids.filter((id) => m.teams[id] !== m.clutch.team)
  const mates = ids.filter((id) => m.teams[id] === m.clutch.team && id !== pro)
  const isAlive = (id, t) => deaths[id] === undefined || deaths[id] > t
  const aliveCount = (list, t) => list.filter((id) => isAlive(id, t)).length
  function hpAt(id, t) { let hp = 100; for (const e of m.events) { if (e.t > t) break; if (e.on === id && e.k === 'dmg' && e.hp != null) hp = e.hp; if (e.on === id && e.k === 'kill') hp = 0 } return hp }

  // Odds from how often pros really win this situation, across every clutch in the data.
  const o = odds[`${Math.min(m.clutch.vs, 4)}-${m.clutch.planted ? 1 : 0}`] || { wins: 1, rounds: 3 }
  const chance = Math.max(0.02, Math.min(0.9, (o.wins + 0.5) / (o.rounds + 1)))
  const pays = { clutch: Math.round(Math.min(25, 1 / chance) * 10) / 10, choke: Math.max(1.1, Math.round((1 / (1 - chance)) * 10) / 10) }

  return { m, posAt, teleports, deaths, ids, pro, enemies, mates, isAlive, aliveCount, hpAt, chance, pays, odds: o }
}
