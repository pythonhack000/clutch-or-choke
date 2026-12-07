import { test } from 'node:test'
import assert from 'node:assert/strict'
import { makeBet, payOf, answerForKey, keysFor } from '../src/bets.js'

const stats = { kills: { 2: [10, 5, 2, 0], 3: [10, 5, 2, 1], 4: [10, 5, 2, 1] }, nextPro: [5, 10], survive: [2, 10], defuse: [3, 10] }
const moment = (over = {}) => ({
  chance: 0.3,
  m: { clutch: { vs: 3, won: true }, props: { kills: 3, next: 'enemy', survived: true, spike: 'defused' }, ...over },
})

test('a match asks a different kind of question at every stop while kinds are left', () => {
  const used = []
  const kinds = [0, 1, 2, 3, 4].map(() => makeBet(moment(), stats, used, 'ACE', true).kind)
  assert.deepEqual(kinds, ['clutch', 'kills', 'next', 'survive', 'spike'])
})

test('the spike question is only asked when the spike is down at the stop', () => {
  const used = ['clutch', 'kills', 'next', 'survive']
  assert.notEqual(makeBet(moment(), stats, used, 'ACE', false).kind, 'spike')
})

test('every question has a true answer among its options', () => {
  const used = []
  for (let i = 0; i < 5; i++) {
    const bet = makeBet(moment(), stats, used, 'ACE', true)
    assert.ok(bet.answer >= 0 && bet.answer < bet.options.length, `${bet.kind} answer out of range`)
  }
})

test('kill answers cap at the number of enemies left', () => {
  const bet = makeBet(moment({ clutch: { vs: 2, won: true }, props: { kills: 2, next: 'enemy', survived: true, spike: 'none' } }), stats, ['clutch'], 'ACE', false)
  assert.equal(bet.kind, 'kills')
  assert.equal(bet.options.length, 3)
  assert.equal(bet.answer, 2)
})

test('points multipliers stay between 1.1 and 25', () => {
  assert.equal(payOf({ p: 0.99 }), 1.1)
  assert.equal(payOf({ p: 0 }), 25)
  assert.equal(payOf({ p: 0.5 }), 2)
})

test('left keys pick the first of two answers and right keys the second', () => {
  for (const k of 'asdf') assert.equal(answerForKey(k, 2), 0)
  for (const k of 'hjkl') assert.equal(answerForKey(k, 2), 1)
  assert.equal(answerForKey('q', 2), null)
})

test('with four answers each pair of keys picks one answer in order', () => {
  assert.deepEqual(['a', 's', 'd', 'f'].map((k) => answerForKey(k, 4)), [0, 1, 2, 3])
  assert.deepEqual(['h', 'j', 'k', 'l'].map((k) => answerForKey(k, 4)), [0, 1, 2, 3])
  assert.equal(answerForKey('f', 3), null)
  assert.deepEqual(keysFor(2, 4), ['D', 'K'])
})
