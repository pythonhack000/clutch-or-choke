/** Keys that only modify other keys; on their own they are never a game input. */
const MODIFIER_KEYS: ReadonlySet<string> = new Set(['Control', 'Shift', 'Meta', 'Alt', 'AltGraph', 'CapsLock', 'Fn'])

export interface KeyLike {
  readonly key: string
  readonly ctrlKey: boolean
  readonly metaKey: boolean
  readonly altKey: boolean
}

/**
 * True when a key press is a game input (start a match, vote, type a name).
 * Operator shortcuts use Ctrl or Cmd, so a modifier on its own or any key held with one is ignored.
 */
export function isGameKey(press: KeyLike): boolean {
  if (MODIFIER_KEYS.has(press.key)) return false
  return !(press.ctrlKey || press.metaKey || press.altKey)
}
