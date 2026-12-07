// The second-screen board and the phone card the QR opens.
import { loadDay, loadPro, onChange, decodeCard } from './store.js'
import { dayScore, crowdStreaks } from './score.js'

const pts = (n) => Number(n || 0).toLocaleString('en-US')
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

function scoreline(vsPro) {
  const { pro, crowds } = dayScore(vsPro), total = pro + crowds
  const { current, best } = crowdStreaks(vsPro)
  const call = !total ? 'NO CROWD HAS TRIED YET' : crowds > pro ? 'THE CROWDS ARE AHEAD' : crowds === pro ? 'ALL SQUARE. NEXT CROWD DECIDES IT' : 'THE PRO IS AHEAD. BEAT THE PRO'
  return `<div class="dayscore"><span class="pv">${pro}</span><span class="dash">:</span><span class="cv">${crowds}</span></div>
    <div class="scorek"><span>PRO</span><span>CROWDS</span></div>
    <div class="split"><i style="flex:${pro || (total ? 0 : 1)}"></i><b style="flex:${crowds || (total ? 0 : 1)}"></b></div>
    <div class="s">${call}</div>
    <div class="s">CROWD STREAK ${current} · BEST TODAY ${best}</div>`
}

export function startBoard() {
  document.body.className = 'board-mode'
  const draw = () => {
    const day = loadDay(), pro = loadPro()
    const top = [...day].sort((a, b) => b.points - a.points).slice(0, 6)
    const best = day.reduce((m, x) => Math.max(m, x.bestPay || 0), 0)
    const vsPro = day.filter((x) => x.beatPro !== null)
    const right = day.reduce((s, x) => s + x.correct, 0)
    document.getElementById('board').innerHTML = `
      <header><div class="brand">CLOUD9<em>×</em>JETBRAINS</div><div class="title">CLUTCH <span>OR</span> CHOKE</div><div class="date">${new Date().toDateString().toUpperCase()}</div></header>
      <section class="pro-panel">${pro
        ? `<div class="k">THE PRO TO BEAT</div><div class="name">${esc(pro.name)}</div><div class="v">${pts(pro.points)} <small>PTS</small></div>${scoreline(vsPro)}`
        : '<div class="k">NO PRO RUN YET</div><div class="s">A PRO CALLS FIRST, THEN EVERY CROWD PLAYS AGAINST THOSE CALLS</div>'}</section>
      <section class="top"><div class="k">TODAY'S BEST CROWDS</div>${top.length ? top.map((x, i) => `
        <div class="row ${i === 0 ? 'lead' : ''}"><span class="r">${i + 1}</span><span class="p">${pts(x.points)}</span><span class="c">${x.correct}/5 CALLED</span><span class="b">${x.bestPay ? `BEST x${x.bestPay}` : ''}</span>${x.beatPro ? '<span class="w">BEAT THE PRO</span>' : ''}</div>`).join('') : '<div class="empty">BE THE FIRST CROWD TODAY</div>'}</section>
      <section class="stats">
        <div><div class="v">${day.length}</div><div class="k">MATCHES TODAY</div></div>
        <div><div class="v">${day.length ? Math.round((100 * right) / (day.length * 5)) : 0}%</div><div class="k">CLUTCHES CALLED RIGHT</div></div>
        <div><div class="v gold">${best ? 'x' + best : '-'}</div><div class="k">BIGGEST HIT TODAY</div></div>
      </section>`
  }
  draw(); onChange(draw); setInterval(draw, 30000)
}

export function startCard(code) {
  document.body.className = 'card-mode'
  const c = decodeCard(code), el = document.getElementById('card')
  if (!c) { el.innerHTML = '<div class="k">THIS CARD LINK IS BROKEN</div>'; return }
  const res = String(c.r || '').match(/../g) || []
  el.innerHTML = `
    <div class="brand">CLOUD9<em>×</em>JETBRAINS</div>
    <div class="title">CLUTCH <span>OR</span> CHOKE</div>
    <div class="k">OUR CROWD SCORED</div><div class="v">${pts(c.p)}</div>
    <div class="s">${c.c} OF ${c.n} PRO CLUTCHES CALLED RIGHT${c.b ? `   ·   BEST HIT x${c.b}` : ''}</div>
    <div class="dots">${res.map((r) => `<span class="${r[0] === 'W' ? 'w' : 'l'} ${r[1] === '-' ? 'none' : (r[1] === 'l') === (r[0] === 'W') ? 'hit' : 'miss'}">${r[0] === 'W' ? 'CLUTCHED' : 'CHOKED'}</span>`).join('')}</div>
    ${c.v ? `<div class="s">${c.p > c.v[1] ? 'WE BEAT' : 'WE LOST TO'} THE PRO ${esc(c.v[0])}  ·  ${pts(c.v[1])}</div>` : ''}
    <div class="foot">REAL PRO ROUNDS FROM THE CLOUD9 × JETBRAINS BOOTH  ·  ${esc(c.d || '')}</div>`
}
