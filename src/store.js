// Booth memory on this PC: the pro's run, today's matches for the board, and live sync between the two windows.

const PRO_KEY = 'coc.pro'
const dayKey = (at = Date.now()) => { const d = new Date(at); return `coc.day.${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
const channel = typeof window !== 'undefined' && 'BroadcastChannel' in window ? new BroadcastChannel('clutch-or-choke') : null

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback } catch { return fallback }
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch (err) { console.error('Could not save', key, err) }
}

export const loadPro = () => read(PRO_KEY, null)
export function savePro(run) { write(PRO_KEY, run); channel?.postMessage({ type: 'pro' }) }
export function clearPro() { try { localStorage.removeItem(PRO_KEY) } catch {} channel?.postMessage({ type: 'pro' }) }

export const loadDay = () => read(dayKey(), [])
export function saveMatch(match) {
  const day = loadDay(); day.push(match); write(dayKey(), day)
  channel?.postMessage({ type: 'match', match })
}
export function onChange(fn) { channel?.addEventListener('message', (e) => fn(e.data)) }

// The share card travels inside the QR as a compact URL parameter.
export function encodeCard(card) {
  const bytes = new TextEncoder().encode(JSON.stringify(card))
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join('')
  return btoa(bin).replace(/=+$/, '')
}
export function decodeCard(s) {
  try {
    const bin = atob(s)
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}
