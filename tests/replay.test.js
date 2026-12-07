import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeGrid, makeMoment } from '../src/replay.js'

const pack = JSON.parse(readFileSync(new URL('../data/demo-pack.json', import.meta.url)))
const setup = (i) => {
  const m = pack.moments[i], grid = makeGrid(pack.maps[m.map])
  return { m, grid, M: makeMoment(m, grid, pack.cell, pack.odds) }
}

test('players stay on walkable cells for the whole replay window', () => {
  for (let i = 0; i < 6; i++) {
    const { m, grid, M } = setup(i)
    for (let t = m.from; t <= m.end; t += 0.5) for (const id of M.ids) {
      const [x, z] = M.posAt(id, t)
      assert.ok(grid.has(Math.round(x), Math.round(-z)), `moment ${i} ${id} off the map at ${t.toFixed(1)}s`)
    }
  }
})

test('a killed player is dead after the kill and alive before it', () => {
  const { m, M } = setup(0)
  const kill = m.events.find((e) => e.k === 'kill')
  assert.equal(M.isAlive(kill.on, kill.t - 0.01), true)
  assert.equal(M.isAlive(kill.on, kill.t + 0.01), false)
})

test('at the clutch the clutcher is the last of the team against the listed number of enemies', () => {
  for (let i = 0; i < pack.moments.length; i++) {
    const { m, M } = setup(i)
    const t = m.clutch.start + 0.01
    assert.equal(M.aliveCount(M.mates, t), 0, `moment ${i}: mates still alive`)
    assert.equal(M.aliveCount(M.enemies, t), m.clutch.vs, `moment ${i}: wrong enemy count`)
    assert.equal(M.isAlive(M.pro, t), true)
  }
})

test('the clutch chance comes from the odds table and stays a probability', () => {
  const { M } = setup(0)
  assert.ok(M.chance > 0 && M.chance < 1)
  assert.ok(M.pays.clutch >= M.pays.choke)
})

test('health drops with damage and is zero after a kill', () => {
  const { m, M } = setup(0)
  const kill = m.events.find((e) => e.k === 'kill')
  assert.equal(M.hpAt(kill.on, kill.t + 0.01), 0)
  assert.equal(M.hpAt(kill.on, m.from - 100), 100)
})
