import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dayScore, crowdStreaks } from '../src/score.js'
import { encodeCard, decodeCard } from '../src/store.js'

test('the day score counts only matches played against a pro', () => {
  const day = [{ beatPro: true }, { beatPro: false }, { beatPro: false }, { beatPro: null }, {}]
  assert.deepEqual(dayScore(day), { pro: 2, crowds: 1 })
  assert.deepEqual(dayScore([]), { pro: 0, crowds: 0 })
})

test('crowd streaks track the current run and the best run today, skipping non-pro matches', () => {
  assert.deepEqual(crowdStreaks([]), { current: 0, best: 0 })
  assert.deepEqual(crowdStreaks([{ beatPro: false }]), { current: 0, best: 0 })
  assert.deepEqual(crowdStreaks([{ beatPro: true }, { beatPro: true }]), { current: 2, best: 2 })
  assert.deepEqual(crowdStreaks([
    { beatPro: true },
    { beatPro: true },
    { beatPro: true },
    { beatPro: false },
    { beatPro: true }
  ]), { current: 1, best: 3 })
  assert.deepEqual(crowdStreaks([
    { beatPro: true },
    { beatPro: null },
    {},
    { beatPro: true },
    { beatPro: false },
    { beatPro: null },
    { beatPro: true }
  ]), { current: 1, best: 2 })
})

test('a share card survives the round trip through the QR link, names included', () => {
  const card = { p: 1240, c: 3, n: 5, v: ['ÄCE', 620], d: '2026-12-07' }
  assert.deepEqual(decodeCard(encodeCard(card)), card)
})

test('a broken card link decodes to nothing instead of throwing', () => {
  assert.equal(decodeCard('%%%not-base64'), null)
  assert.equal(decodeCard(''), null)
})
