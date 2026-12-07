import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const pack = JSON.parse(readFileSync(new URL('../data/demo-pack.json', import.meta.url)))
const generator = readFileSync(new URL('../tools/make-demo-pack.py', import.meta.url), 'utf8')

test('the public pack is marked as made-up demo rounds', () => {
  assert.equal(pack.demo, true)
  for (const m of pack.moments) assert.match(m.event, /DEMO/)
})

test('every player and team name in the public pack comes from the generator, not from match data', () => {
  for (const m of pack.moments) {
    for (const name of [...Object.values(m.names), m.teamName, m.enemyName]) assert.ok(generator.includes(`"${name}"`), `${name} is not a generator name`)
  }
})

test('the public pack only uses the generated maps', () => {
  assert.deepEqual(Object.keys(pack.maps).sort(), ['demo1', 'demo2'])
})
