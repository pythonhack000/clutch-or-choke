import { test } from 'node:test'
import assert from 'node:assert/strict'
import { splitLine } from '../src/split.js'

test('formats two-way crowd split with rounded percentages', () => {
  assert.equal(splitLine(['CLUTCH', 'CHOKE'], [62, 38]), 'CROWD SPLIT  CLUTCH 62%  CHOKE 38%')
})

test('formats multi-option crowd split', () => {
  assert.equal(splitLine(['0', '1', '2', '3+'], [10, 20, 30, 40]), 'CROWD SPLIT  0 10%  1 20%  2 30%  3+ 40%')
})

test('returns empty string when there are no presses', () => {
  assert.equal(splitLine(['CLUTCH', 'CHOKE'], [0, 0]), '')
  assert.equal(splitLine(['CLUTCH', 'CHOKE'], []), '')
  assert.equal(splitLine([], []), '')
  assert.equal(splitLine(null, null), '')
})

test('handles option objects with label property as well', () => {
  assert.equal(splitLine([{ label: 'CLUTCH' }, { label: 'CHOKE' }], [62, 38]), 'CROWD SPLIT  CLUTCH 62%  CHOKE 38%')
})

test('rounds percentages to the nearest integer', () => {
  assert.equal(splitLine(['YES', 'NO'], [1, 2]), 'CROWD SPLIT  YES 33%  NO 67%')
})
