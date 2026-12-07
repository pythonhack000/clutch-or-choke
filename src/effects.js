// Ability effects drawn from the real round: where a player threw smoke, flashed, scanned, burned an area.
// Only generic kinds are shown, never Riot ability names. Landing spots are not in the data, so area
// effects are placed a few metres in front of the caster, which is where they usually land.
import * as THREE from 'three'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'

const KIND = {
  smoke: { label: 'SMOKE', ahead: 7, life: 14 },
  wall: { label: 'WALL', ahead: 4, life: 10 },
  flash: { label: 'FLASH', ahead: 5, life: 0.6 },
  recon: { label: 'RECON', ahead: 0, life: 1.4 },
  fire: { label: 'MOLLY', ahead: 5, life: 6 },
  move: { label: 'DASH', ahead: 0, life: 0.8 },
  heal: { label: 'HEAL', ahead: 0, life: 1.5 },
}

export function makeEffects(scene) {
  let live = []
  function label(text, color, pos) {
    const el = document.createElement('div'); el.className = 'fxtag'; el.textContent = text; el.style.background = color
    const o = new CSS2DObject(el); o.position.copy(pos).add(new THREE.Vector3(0, 2.4, 0)); scene.add(o)
    return o
  }
  function spawn(kind, origin, facing, teamColor, now) {
    const k = KIND[kind] || KIND.recon
    const at = new THREE.Vector3(origin[0] + Math.sin(facing) * k.ahead, 0, origin[1] + Math.cos(facing) * k.ahead)
    const group = new THREE.Group(); group.position.copy(at)
    let update = () => {}
    if (kind === 'smoke') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(2.4, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe8eef3, roughness: 1, transparent: true, opacity: 0.92, flatShading: true }))
      group.add(m); update = (a, life) => { m.scale.setScalar(Math.min(1, a * 3)); m.material.opacity = 0.92 * Math.min(1, (life - a) / 1.5) }
    } else if (kind === 'wall') {
      const m = new THREE.Mesh(new THREE.BoxGeometry(7, 2.6, 0.35), new THREE.MeshStandardMaterial({ color: teamColor, transparent: true, opacity: 0.55, roughness: 0.6 }))
      m.position.y = 1.3; m.rotation.y = facing + Math.PI / 2; group.add(m)
      update = (a, life) => { m.scale.y = Math.min(1, a * 4); m.material.opacity = 0.55 * Math.min(1, (life - a) / 1.2) }
    } else if (kind === 'flash') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }))
      m.position.y = 1.6; group.add(m); update = (a, life) => { m.scale.setScalar(1 + a * 14); m.material.opacity = 1 - a / life }
    } else if (kind === 'recon') {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), new THREE.MeshBasicMaterial({ color: teamColor, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
      m.rotation.x = -Math.PI / 2; m.position.y = 0.08; group.add(m); update = (a, life) => { m.scale.setScalar(1 + a * 10); m.material.opacity = 1 - a / life }
    } else if (kind === 'fire') {
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.6, 18), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, side: THREE.DoubleSide, depthWrite: false }))
      m.rotation.x = -Math.PI / 2; m.position.y = 0.06; group.add(m)
      const glow = new THREE.PointLight(0xff7a1a, 8, 7); glow.position.y = 1; group.add(glow)
      update = (a, life) => { const f = 0.7 + 0.3 * Math.sin(a * 30); m.material.opacity = 0.75 * f * Math.min(1, (life - a) / 1); glow.intensity = 8 * f }
    } else if (kind === 'move') {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.75, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide }))
      m.rotation.x = -Math.PI / 2; m.position.y = 0.1; group.add(m); update = (a, life) => { m.scale.setScalar(1 + a * 4); m.material.opacity = 1 - a / life }
    } else {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.8, 32), new THREE.MeshBasicMaterial({ color: 0x3ddc84, transparent: true, side: THREE.DoubleSide }))
      m.rotation.x = -Math.PI / 2; group.add(m); update = (a, life) => { m.position.y = a * 1.5; m.material.opacity = 1 - a / life }
    }
    scene.add(group)
    const tag = label(k.label, '#' + new THREE.Color(teamColor).getHexString(), at)
    live.push({ group, tag, born: now, life: k.life, update })
  }
  // replay time drives the effects, so they freeze with the stop and rewind cleanly
  function tick(t) {
    live = live.filter((e) => {
      const age = t - e.born
      if (age < 0 || age > e.life) { scene.remove(e.group); e.tag.element.remove(); scene.remove(e.tag); return false }
      e.update(age, e.life); e.tag.visible = age < 1.6
      return true
    })
  }
  function clear() { for (const e of live) { scene.remove(e.group); e.tag.element.remove(); scene.remove(e.tag) } live = [] }
  return { spawn, tick, clear }
}
