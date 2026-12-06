import { describe, expect, it } from 'vitest'
import { isGameKey } from './keys'

const press = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
  key,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
})

describe('isGameKey', () => {
  it('ignores a modifier pressed on its own, so an operator shortcut never starts a match', () => {
    for (const key of ['Control', 'Shift', 'Meta', 'Alt', 'CapsLock']) {
      expect(isGameKey(press(key))).toBe(false)
    }
  })

  it('ignores any key held with Ctrl, Cmd or Alt', () => {
    expect(isGameKey(press('O', { ctrlKey: true }))).toBe(false)
    expect(isGameKey(press('a', { metaKey: true }))).toBe(false)
    expect(isGameKey(press('h', { altKey: true }))).toBe(false)
  })

  it('accepts plain vote keys and other plain keys', () => {
    for (const key of ['a', 's', 'd', 'f', 'h', 'j', 'k', 'l', ' ', 'Enter', 'v']) {
      expect(isGameKey(press(key))).toBe(true)
    }
  })
})
