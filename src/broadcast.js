// Broadcast layer for the clutch replay: weapon icons, the player card, and caster lines.
// All art here is original pixel art drawn in code; no game assets, no player photos.
import gsap from 'gsap'

// ---------- weapons ----------
// Riot weapon ids from the feed map to generic names (never shown as-is), a sprite and a price.
const GUNS = {
  vandal: ['HEAVY RIFLE', 'RIFLE', 2900], phantom: ['RIFLE', 'RIFLE', 2900], bulldog: ['BURST RIFLE', 'RIFLE', 2050], guardian: ['DMR', 'RIFLE', 2250],
  operator: ['SNIPER', 'SNIPER', 4700], outlaw: ['DOUBLE SNIPER', 'SNIPER', 2400], marshal: ['SCOUT', 'SNIPER', 950],
  spectre: ['SMG', 'SMG', 1600], stinger: ['MINI SMG', 'SMG', 1100], judge: ['AUTO SHOTGUN', 'SHOTGUN', 1850], bucky: ['SHOTGUN', 'SHOTGUN', 850],
  odin: ['LMG', 'LMG', 3200], ares: ['LIGHT MG', 'LMG', 1600], sheriff: ['REVOLVER', 'PISTOL', 800], ghost: ['SILENCED PISTOL', 'PISTOL', 500],
  frenzy: ['MACHINE PISTOL', 'PISTOL', 450], shorty: ['SAWED-OFF', 'SHOTGUN', 300], classic: ['PISTOL', 'PISTOL', 0], melee: ['KNIFE', 'KNIFE', 0],
}
export const weaponName = (w) => GUNS[w]?.[0] || 'ABILITY'
export const weaponSprite = (w) => GUNS[w]?.[1] || 'ABILITY'

// What a player most likely holds at time t: the gun they last killed with this round; otherwise their
// most-used gun on this map that their spend this round could buy (spend includes armour and abilities).
export function weaponOf(moment, id, t) {
  let w = null
  for (const e of moment.m.events) { if (e.t > t) break; if (e.k === 'kill' && e.by === id && GUNS[e.w]) w = e.w }
  if (w) return w
  const gear = moment.m.gear?.[id] || {}, load = gear.load ?? 0
  const budget = load >= 3900 ? load - 1000 : load - 400
  const fav = Object.entries(gear.wk || {}).filter(([g]) => GUNS[g] && GUNS[g][1] !== 'PISTOL' && GUNS[g][1] !== 'KNIFE').sort((x, y) => y[1] - x[1]).map(([g]) => g)
  const affordable = fav.find((g) => GUNS[g][2] <= budget + 150)
  if (affordable) return affordable
  return budget >= 2900 ? 'vandal' : budget >= 2000 ? 'bulldog' : budget >= 1500 ? 'spectre' : budget >= 1000 ? 'stinger' : budget >= 750 ? 'sheriff' : 'classic'
}

// 16x6 pixel silhouettes, one per gun, one string per row, drawn as SVG rectangles. Original art.
const SPRITES = {
  vandal: ['...###..........', '################', '#.###########...', '.##.###.##......', '.#..##..........', '................'],
  phantom: ['....###.........', '################', '.#############..', '.##..###........', '.#...##.........', '................'],
  bulldog: ['....##..........', '##############..', '.###########....', '.##..##.##......', '.#...##.........', '................'],
  guardian: ['...#####........', '################', '..##########....', '..##..##........', '..#.............', '................'],
  operator: ['....######......', '....######......', '################', '..##########....', '..##..##........', '..#.............'],
  outlaw: ['.....####.......', '################', '################', '..####..##......', '..##............', '................'],
  marshal: ['.....####.......', '################', '...########.....', '...##..#........', '...#............', '................'],
  spectre: ['................', '...###..........', '##############..', '..########......', '..##..##........', '......#.........'],
  stinger: ['................', '................', '...##########...', '...########.....', '...##.##........', '......#.........'],
  judge: ['................', '################', '################', '.########.......', '.##..##.........', '................'],
  bucky: ['................', '................', '###############.', '.#########......', '.##..##.........', '.#..............'],
  odin: ['..#####.........', '################', '###########.....', '.###..##.##.....', '.##......#......', '................'],
  ares: ['...####.........', '##############..', '##########......', '.##..##.#.......', '.#.......#......', '................'],
  sheriff: ['................', '.....##.........', '.....##########.', '.....######.....', '.....##.........', '.....#..........'],
  ghost: ['................', '................', '.....##########.', '.....######.....', '.....##.........', '.....#..........'],
  frenzy: ['................', '................', '......######....', '......#####.....', '......##........', '......##........'],
  shorty: ['................', '................', '.....#########..', '.....######.....', '.....##.........', '................'],
  classic: ['................', '................', '......#######...', '......######....', '......##........', '......#.........'],
  melee: ['................', '................', '...##########...', '..###...........', '..##............', '................'],
  ABILITY: ['......##........', '.....####.......', '....######......', '.....####.......', '......##........', '................'],
}
export function weaponIcon(id, color = '#ffffff', px = 3) {
  const rows = SPRITES[id] || SPRITES.ABILITY
  let rects = ''
  rows.forEach((r, y) => [...r].forEach((c, x) => { if (c === '#') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>` }))
  return `<svg class="wpn" viewBox="0 0 16 6" width="${16 * px}" height="${6 * px}" fill="${color}" shape-rendering="crispEdges">${rects}</svg>`
}

// ---------- player portrait ----------
// A pixel helmet in team colours; the visor and stripe vary with the name so every player looks distinct.
export function portrait(name, teamColor, size = 220) {
  const c = document.createElement('canvas'); c.width = c.height = 22; const g = c.getContext('2d')
  let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const visor = ['#ffd23f', '#ffffff', '#7cf3ff', '#ff9bd2'][h % 4], stripe = (h >> 3) % 3
  g.fillStyle = '#00aeef'; g.fillRect(0, 0, 22, 22)
  g.fillStyle = '#5fd0ff'; for (let y = 0; y < 22; y += 2) for (let x = (y / 2) % 2; x < 22; x += 4) g.fillRect(x, y, 1, 1)
  g.fillStyle = '#2a2a2a'; g.fillRect(4, 15, 14, 7); g.fillRect(6, 13, 10, 3)
  g.fillStyle = teamColor; g.fillRect(5, 16, 12, 6)
  g.fillStyle = '#2a2a2a'; g.fillRect(5, 3, 12, 12); g.fillRect(4, 5, 14, 8)
  g.fillStyle = teamColor; g.fillRect(6, 4, 10, 10); g.fillRect(5, 6, 12, 6)
  g.fillStyle = '#2a2a2a'; g.fillRect(6, 8, 10, 3)
  g.fillStyle = visor; g.fillRect(7, 9, 8, 1)
  g.fillStyle = 'rgba(255,255,255,.55)'; if (stripe === 0) g.fillRect(10, 4, 2, 4); else if (stripe === 1) g.fillRect(7, 5, 8, 1); else { g.fillRect(7, 5, 2, 2); g.fillRect(13, 5, 2, 2) }
  c.style.width = c.style.height = size + 'px'; c.style.imageRendering = 'pixelated'
  return c
}

// ---------- the player card before a moment ----------
export function showCard(el, { name, team, event, kills, weapon, color }) {
  el.innerHTML = ''
  const pic = portrait(name, color, 230); pic.className = 'pic'
  const body = document.createElement('div'); body.className = 'body'
  body.innerHTML = `<div class="watch">WATCH</div><div class="nm">${[...name].map((c) => `<span>${c === ' ' ? '&nbsp;' : c}</span>`).join('')}</div>
    <div class="tm">${team}</div><div class="st"><span><b>${kills}</b> KILLS THIS MAP</span><span>${weaponIcon(weapon, '#ffd23f', 4)} ${weaponName(weapon)}</span></div><div class="ev">${event}</div>`
  el.append(pic, body)
  gsap.timeline()
    .fromTo(el, { xPercent: -120, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.45, ease: 'back.out(1.4)' })
    .from(pic, { scale: 0.4, rotate: -12, duration: 0.4, ease: 'back.out(2)' }, '<0.1')
    .from(body.querySelectorAll('.nm span'), { y: -60, opacity: 0, stagger: 0.04, duration: 0.3, ease: 'back.out(2)' }, '<0.05')
    .from(body.querySelectorAll('.tm, .st, .ev'), { x: -30, opacity: 0, stagger: 0.08, duration: 0.25 }, '<0.15')
}
export function hideCard(el) { gsap.to(el, { xPercent: 120, opacity: 0, duration: 0.35, ease: 'power2.in' }) }

// ---------- caster lines ----------
const pick = (xs) => xs[Math.floor(Math.random() * xs.length)]
export function makeCaster(el) {
  let lastAt = -1e9, queue = null
  function say(text, important = false) {
    const now = performance.now()
    if (!important && now - lastAt < 2600) { queue = text; return }
    lastAt = now; queue = null
    el.innerHTML = `<b>CASTER</b><span>${text}</span>`
    const span = el.querySelector('span')
    gsap.killTweensOf([el, span])
    gsap.fromTo(el, { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.25, ease: 'power2.out' })
    gsap.fromTo(span, { clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)', duration: Math.min(1.2, text.length * 0.025), ease: 'none' })
  }
  function flush() { if (queue && performance.now() - lastAt > 2600) say(queue) }
  const lines = {
    start: (team, side, a, b) => pick([`${team} on ${side}. ${a} v ${b}, let's see how this one plays out.`, `Here we go. ${team} on the ${side} side.`]),
    firstBlood: (by, w) => pick([`${by} opens it up with the ${w.toLowerCase()}!`, `First blood to ${by}.`]),
    kill: (by, on) => pick([`${by} takes down ${on}.`, `${on} is gone, ${by} with the pick.`]),
    ability: (by, kind) => ({ smoke: `${by} puts a smoke down.`, flash: `${by} flashes it out!`, recon: `${by} is gathering info.`, fire: `${by} burns the corner.`, wall: `${by} cuts off the angle.`, move: `${by} dashes in!`, heal: `${by} patches up.` })[kind] || `${by} uses utility.`,
    plant: () => pick(['Spike is down. Forty-five seconds.', 'The spike goes in!']),
    defuse: () => 'Defused! That is the round.',
    alone: (pro, n) => pick([`It's all on ${pro} now. 1 v ${n}!`, `${pro} is the last one standing. 1 v ${n}. Can it be done?`]),
    proKill: (pro, left) => left === 0 ? `${pro} DOES IT! What a clutch!` : pick([`${pro} takes one! ${left} left!`, `${pro} finds the kill. ${left} to go!`]),
    proDown: (pro) => pick([`${pro} goes down. That's the round.`, `And ${pro} is caught. Not this time.`]),
  }
  return { say, flush, lines }
}
