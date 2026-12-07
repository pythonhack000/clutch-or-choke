// Back to the booth launcher: active only when the game was opened from it (?arcade=hub.html).
// Only a local page ("hub.html" or "../folder/hub.html") is accepted, so the parameter cannot send players to another site.
export function arcadeHome() {
  const target = new URLSearchParams(location.search).get('arcade')
  return target && /^(\.\.\/[\w-]+\/)?[\w-]+\.html$/.test(target) ? target : null
}
export function goArcade() { const t = arcadeHome(); if (t) location.href = t; return Boolean(t) }
