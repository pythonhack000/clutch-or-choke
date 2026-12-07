import { test } from 'node:test'
import assert from 'node:assert/strict'
import { arcadeHome } from '../src/arcade.js'

const withSearch = (search, fn) => { globalThis.location = { search }; try { return fn() } finally { delete globalThis.location } }

test('a game opened from the launcher knows its way back', () => {
  assert.equal(withSearch('?arcade=hub.html', arcadeHome), 'hub.html')
  assert.equal(withSearch('?arcade=..%2Fclutch-or-choke%2Fhub.html', arcadeHome), '../clutch-or-choke/hub.html')
})

test('the way back never leaves for another site', () => {
  for (const bad of ['https://evil.example/hub.html', '//evil.example/hub.html', 'javascript:alert(1)', '../../etc/hub.html', 'hub.html?x=1'])
    assert.equal(withSearch(`?arcade=${encodeURIComponent(bad)}`, arcadeHome), null, bad)
})

test('without the parameter there is no way back', () => {
  assert.equal(withSearch('', arcadeHome), null)
})
