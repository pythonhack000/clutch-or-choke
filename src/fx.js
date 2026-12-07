// Screen effects in the Cloud9 x JetBrains pixel style: a cloud wipe, a shake, pixel confetti, a counting number.

const CLOUD_ROW = (() => {
  const W = 480, H = 270, c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')
  const blob = (x, y, s) => {
    for (const [dx, dy, w, h] of [[0, 8, 52, 12], [8, 2, 20, 8], [24, 0, 18, 10], [6, 18, 44, 4]]) {
      g.fillStyle = '#ffffff'; g.fillRect(Math.round(x + dx * s), Math.round(y + dy * s), Math.round(w * s), Math.round(h * s))
    }
    g.fillStyle = '#cfeefc'; g.fillRect(Math.round(x + 4 * s), Math.round(y + 20 * s), Math.round(44 * s), Math.round(2 * s))
  }
  g.fillStyle = '#ffffff'; g.fillRect(120, 0, 240, H)
  for (let i = 0; i < 14; i++) blob(70 + ((i * 53) % 300), -20 + i * 21, 1.3 + ((i * 7) % 4) * 0.35)
  return c.toDataURL()
})()

// A bank of pixel clouds sweeps across the screen; fn runs while the screen is covered.
export function cloudWipe(fn) {
  const el = document.createElement('div')
  el.className = 'wipe'; el.style.backgroundImage = `url(${CLOUD_ROW})`
  document.body.appendChild(el)
  setTimeout(() => fn?.(), 420)
  setTimeout(() => el.remove(), 1000)
}

export function shake(strength = 1) {
  const c = document.querySelector('body > canvas:not(#sky)'); if (!c) return
  c.style.setProperty('--s', strength)
  c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake')
}

export function confetti(count = 90) {
  const colors = ['#ffd23f', '#00aeef', '#ffffff', '#2a2a2a']
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i'); p.className = 'px'
    const size = 8 + ((Math.random() * 3) | 0) * 6
    p.style.cssText = `left:${Math.random() * 100}vw;width:${size}px;height:${size}px;background:${colors[i % colors.length]};animation-duration:${1.4 + Math.random()}s;animation-delay:${Math.random() * 0.3}s;--dx:${(Math.random() - 0.5) * 240}px`
    document.body.appendChild(p); setTimeout(() => p.remove(), 2800)
  }
}

export function countUp(el, to, ms = 900, format = (n) => n.toLocaleString('en-US')) {
  const from = Number(el.dataset.v || 0), start = performance.now()
  el.dataset.v = to
  const step = (now) => {
    const k = Math.min(1, (now - start) / ms), e = 1 - Math.pow(1 - k, 3)
    el.textContent = format(Math.round(from + (to - from) * e))
    if (k < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
