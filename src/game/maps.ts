export const MAP_NAMES = [
  'Harbor',
  'Foundry',
  'Canal',
  'Silo',
  'Terminal',
  'Refinery',
] as const

export type MapName = (typeof MAP_NAMES)[number]

export function isMapName(value: unknown): value is MapName {
  return typeof value === 'string' && (MAP_NAMES as readonly string[]).includes(value)
}
