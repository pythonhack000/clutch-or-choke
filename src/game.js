// Clutch or Choke: five real Cloud9 clutches from VCT; at every stop the crowd answers a different bet.
import * as THREE from 'three'
import qrcode from 'qrcode-generator'
import { makeGrid, makeMoment } from './replay.js'
import { makeStage, buildArena, loadRobot, makeAgent, animate, disposeAgent, COL } from './stage.js'
import { unlock, setMood, sfx } from './audio.js'
import { loadPro, savePro, clearPro, saveMatch, loadDay, encodeCard } from './store.js'
import { dayScore } from './score.js'
import { arcadeHome, goArcade } from './arcade.js'
import { makeBet, payOf, answerForKey, keysFor } from './bets.js'
import { splitLine } from './split.js'
import { cloudWipe, shake, countUp } from './fx.js'
import { makeEffects } from './effects.js'
import { weaponOf, weaponIcon, weaponName, showCard, hideCard, makeCaster } from './broadcast.js'
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js'

const MOMENTS = 5
const INTRO_MS = 4200
const VOTE_MS = 10000
const PRO_LOCK_HOLD_MS = 1200
const RESULT_MS = 5600
const FINAL_MS = 30000
const FREEZE_AFTER_S = 0.3
const BET_STAKE = 100
const AIM_HOLD_S = 0.7
const SPIKE_S = 45
const VIEW_MIN = 22          // the camera always shows at least this many metres around the fight
const CARD_URL = 'https://pythonhack000.github.io/clutch-or-choke/'
const WEAPONS = { vandal: 'RIFLE', phantom: 'RIFLE', bulldog: 'RIFLE', guardian: 'RIFLE', operator: 'SNIPER', marshal: 'SNIPER', outlaw: 'SNIPER',
  classic: 'PISTOL', ghost: 'PISTOL', sheriff: 'PISTOL', frenzy: 'PISTOL', shorty: 'PISTOL', spectre: 'SMG', stinger: 'SMG',
  judge: 'SHOTGUN', bucky: 'SHOTGUN', odin: 'LMG', ares: 'LMG', melee: 'KNIFE' }

const $ = (id) => document.getElementById(id)
const show = (id, on) => $(id).classList.toggle('hidden', !on)
const pts = (n) => n.toLocaleString('en-US')
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const shortTeam = (s) => String(s || '').replace(/\s*\(\d+\)$/, '').toUpperCase()

export async function startGame(pack, modelBase64) {
  const stage = makeStage(document.body)
  await loadRobot(modelBase64)
  const grids = Object.fromEntries(Object.entries(pack.maps).map(([k, cells]) => [k, makeGrid(cells)]))
  const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(30, 30, 30)
  const mini = $('mini').getContext('2d'), miniCache = {}
  const fx = makeEffects(stage.scene)
  const caster = makeCaster($('caster'))
  let firstBloodSaid = false, weaponShown = {}
  let floaters = [], lastHp = {}

  let phase = 'attract', phaseAt = performance.now(), last = 0, t = 0
  let M = null, agents = {}, spike = null, tracers = [], stopped = false, lastSec = 0, lastShot = {}
  let bet = null, votes = [], proPick = null
  let match = null
  let pro = loadPro()

  // ---------- moments ----------
  const isC9 = (m) => /cloud9/i.test(m.teamName)
  function pickOrder() {
    const shuffle = (a) => a.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map((x) => x[1])
    const all = pack.moments.map((m, i) => [m, i]), c9 = all.filter(([m]) => isC9(m))
    const pool = c9.length >= MOMENTS ? c9 : all
    const won = shuffle(pool.filter(([m]) => m.clutch.won)), lost = shuffle(pool.filter(([m]) => !m.clutch.won))
    const used = new Set(), pick = []
    for (const [m, i] of [...won.slice(0, 2), ...lost]) {
      if (pick.length >= MOMENTS) break
      const who = m.names[m.clutch.clutcher]; if (used.has(who) && pick.length < 4) continue
      used.add(who); pick.push(i)
    }
    return shuffle(pick)
  }
  function load(index) {
    for (const a of Object.values(agents)) disposeAgent(stage, a)
    if (spike) stage.scene.remove(spike)
    for (const tr of tracers) stage.scene.remove(tr.line)
    stage.scene.children.filter((o) => o.userData.bounds).forEach((o) => stage.scene.remove(o))
    tracers = []; agents = {}; spike = null; stopped = false; lastShot = {}; lastHp = {}; firstBloodSaid = false; weaponShown = {}
    $('caster').innerHTML = ''
    fx.clear(); for (const f of floaters) { f.o.element.remove(); stage.scene.remove(f.o) } floaters = []
    const m = pack.moments[index]
    M = makeMoment(m, grids[m.map], pack.cell, pack.odds)
    buildArena(stage, grids[m.map])
    M.name = (id) => String(m.names[id] || '?').toUpperCase()
    for (const id of M.ids) {
      const isPro = id === M.pro, enemy = M.enemies.includes(id)
      agents[id] = makeAgent(isPro ? COL.pro : enemy ? COL.enemy : COL.mate, isPro, { text: M.name(id), cls: isPro ? 'pro' : enemy ? 'enemy' : 'mate' })
      agents[id].traverse((o) => { if (o.isCSS2DObject) { o.element.insertAdjacentHTML('afterbegin', '<span class="tw"></span>'); o.element.insertAdjacentHTML('beforeend', '<span class="hh"><i></i></span>'); agents[id].userData.hh = o.element.querySelector('.hh i'); agents[id].userData.tagWpn = o.element.querySelector('.tw') } })
      stage.scene.add(agents[id])
    }
    if (m.events.some((e) => e.k === 'plant')) {
      spike = new THREE.Group()
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshStandardMaterial({ color: COL.spike, emissive: COL.spike, emissiveIntensity: 0.6 }))
      core.position.y = 0.5; spike.add(core); const l = new THREE.PointLight(COL.spike, 6, 7); l.position.y = 1.2; spike.add(l)
      spike.visible = false; stage.scene.add(spike)
    }
    t = m.from; proPick = null; votes = []
    $('feed').innerHTML = ''
    $('teams').innerHTML = `<b class="pro">${esc(shortTeam(m.teamName))}</b><span>VS</span><b class="enemy">${esc(shortTeam(m.enemyName))}</b>`
    $('bugL').textContent = shortTeam(m.teamName); $('bugR').textContent = shortTeam(m.enemyName)
    const row = (id) => `<div class="pr" id="pr${id}"><span class="nm">${esc(M.name(id))}</span><span class="wp" id="wp${id}"></span><span class="hb"><i id="hb${id}"></i></span></div>`
    $('rowsL').innerHTML = [M.pro, ...M.mates].map(row).join(''); $('rowsR').innerHTML = M.enemies.map(row).join('')
    $('event').textContent = String(m.event || '').toUpperCase()
    $('hpName').textContent = M.name(M.pro)
    const p = M.posAt(M.pro, t); camTarget.set(p[0], 0, p[1])
  }

  // ---------- flow ----------
  function attract() {
    phase = 'attract'; phaseAt = performance.now(); match = null
    load(Math.floor(Math.random() * pack.moments.length))
    show('attract', true)
    for (const id of ['hud', 'final', 'result', 'stop', 'locked', 'initials', 'intro', 'hint']) show(id, false)
    $('arcadeHint').classList.toggle('hidden', !arcadeHome())
    if (pack.demo) {
      $('attractSub').textContent = 'DEMO ROUNDS, MADE UP FOR THIS PAGE. AT THE BOOTH: REAL CLOUD9 ROUNDS FROM VCT.'
      $('step1h').textContent = 'WATCH THE ROUND'
      $('step1d').textContent = 'Every move, shot and kill plays out on the map. Follow the player in Cloud9 blue.'
    }
    const sc = dayScore(loadDay())
    $('proLine').innerHTML = pro ? `PLAY THE PRO: <b>${esc(pro.name)}</b> SCORED <b>${pts(pro.points)}</b>${sc.pro + sc.crowds ? `  ·  TODAY PRO <b>${sc.pro}</b> : <b>${sc.crowds}</b> CROWDS` : ''}` : 'NO PRO RUN YET. OPERATOR: CTRL+SHIFT+O'
    setMood('calm')
  }
  function begin(mode) {
    const order = mode === 'crowd' && pro ? pro.order : pickOrder()
    match = { mode, order, no: 0, points: 0, correct: 0, picks: [], bestPay: 0, results: [], kinds: [] }
    $('modeTag').textContent = mode === 'pro' ? 'PRO RUN' : pro ? `VS ${pro.name}` : 'CROWD'
    phase = 'wiping'; cloudWipe(() => { show('attract', false); show('final', false); next() })
  }
  function next() {
    if (match.no >= MOMENTS) return finish()
    load(match.order[match.no]); match.no++
    phase = 'intro'; phaseAt = performance.now()
    const m = M.m
    $('introNo').textContent = `MOMENT ${match.no} / ${MOMENTS}`
    $('introMatch').innerHTML = `<b class="pro">${esc(shortTeam(m.teamName))}</b> VS <b class="enemy">${esc(shortTeam(m.enemyName))}</b>`
    show('intro', true); show('hud', true); show('hint', false); show('locked', false); show('result', false)
    show('pcard', true)
    showCard($('pcard'), { name: M.name(M.pro), team: shortTeam(m.teamName), event: String(m.event || '').toUpperCase(), kills: m.gear?.[M.pro]?.k ?? 0, weapon: weaponOf(M, M.pro, m.clutch.start), color: '#00aeef' })
    $('hintName').textContent = M.name(M.pro)
    hud(); sfx.whoosh(); setMood('drive')
  }
  function startVote(now) {
    stopped = true; phase = 'vote'; phaseAt = now; lastSec = 11
    const planted = M.m.events.some((e) => e.k === 'plant' && e.t <= t)
    bet = makeBet(M, pack.stats, match.kinds, M.name(M.pro), planted)
    votes = bet.options.map(() => 0)
    $('stopVs').textContent = `${M.name(M.pro)} IS ALONE. 1 v ${M.aliveCount(M.enemies, t)}`
    $('stopAsk').textContent = bet.ask
    $('stopHow').textContent = match.mode === 'pro' ? 'PRO: YOUR FIRST PRESS IS YOUR CALL' : 'EVERY PRESS IS ONE VOTE. THE MOST VOTED ANSWER IS THE CROWD\'S CALL'
    $('chance').textContent = `WIN RATES FROM ${pack.stats.survive[1]} REAL PRO CLUTCHES`
    $('bets').className = 'bets n' + bet.options.length
    $('bets').innerHTML = bet.options.map((o, i) => `
      <div class="bet cut ${bet.options.length === 2 ? (i === 0 ? 'c' : 'k') : 'm'}" id="bet${i}">
        <div class="big">${esc(o.label)}</div><div class="what">${esc(o.sub)}</div><div class="pay">POINTS x${payOf(o)}</div>
        <div class="keys">${keysFor(i, bet.options.length).map((k) => `<span class="keycap">${k}</span>`).join('')}</div>
        <div class="pct" id="pct${i}"></div></div>`).join('')
    show('hint', false); show('stop', true); sfx.stop(); setMood('tense')
    caster.say(caster.lines.alone(M.name(M.pro), M.aliveCount(M.enemies, t)), true)
  }
  function endVote() {
    show('stop', false)
    let pick = null
    if (match.mode === 'pro') pick = proPick
    else { const best = Math.max(...votes); if (best > 0 && votes.filter((v) => v === best).length === 1) pick = votes.indexOf(best) }
    match.picks.push(pick)
    $('lockText').innerHTML = pick !== null ? `${match.mode === 'pro' ? 'PRO' : 'CROWD'} CALLS <b>${esc(bet.options[pick].label)}</b>   ·   POINTS x${payOf(bet.options[pick])}` : 'NO CLEAR CALL. JUST WATCH'
    show('locked', true); sfx.lock(); setMood('drive')
    phase = 'play'
  }
  function result(now) {
    phase = 'result'; phaseAt = now; show('locked', false)
    const pick = match.picks[match.picks.length - 1], right = pick !== null && pick === bet.answer
    const gain = right ? Math.round(BET_STAKE * payOf(bet.options[pick])) : 0
    match.points += gain; if (right) { match.correct++; match.bestPay = Math.max(match.bestPay, payOf(bet.options[pick])) }
    match.results.push({ won: M.m.clutch.won, right, gain })
    const won = M.m.clutch.won
    $('resWord').textContent = won ? 'CLUTCHED' : 'CHOKED'
    $('resWho').textContent = `${bet.ask.replace('?', '')}   →   ${bet.options[bet.answer].label}`
    $('result').className = 'result ' + (won ? 'won' : 'lost')
    $('resCall').textContent = pick === null ? 'NO CALL' : right ? `CALLED IT   +${pts(gain)}` : 'WRONG CALL   +0'
    $('resCall').className = 'call cut ' + (right ? 'good' : 'bad')
    let proText = ''
    if (match.mode === 'crowd' && pro) { const pb = pro.picks[match.no - 1]; proText = `${esc(pro.name)} CALLED ${pb !== null && pb !== undefined ? esc(bet.options[pb]?.label ?? '-') : 'NOTHING'}   ·   ${pb === bet.answer ? 'THE PRO WAS RIGHT' : 'THE PRO WAS WRONG'}` }
    $('resPro').innerHTML = proText
    $('resSplit').textContent = match.mode === 'crowd' ? splitLine(bet.options.map((o) => o.label), votes) : ''
    show('result', true); hud()
    won ? sfx.win() : sfx.lose(); if (right) setTimeout(sfx.coins, 500)
    countUp($('pts'), match.points)
    setMood('calm')
  }
  function finish() {
    phase = 'final'; phaseAt = performance.now()
    show('result', false); show('hud', false); show('hint', false)
    if (match.mode === 'pro') { show('initials', true); $('iniSlots').textContent = '_ _ _'; match.initials = ''; return }
    const beatPro = pro ? match.points > pro.points : null
    saveMatch({ at: Date.now(), points: match.points, correct: match.correct, bestPay: match.bestPay, beatPro, vs: pro?.name ?? null })
    $('finPts').dataset.v = 0; countUp($('finPts'), match.points, 1600)
    $('finSub').textContent = `${match.correct} OF ${MOMENTS} CALLS RIGHT${match.bestPay ? `   ·   BEST HIT x${match.bestPay}` : ''}`
    $('finPro').innerHTML = pro ? (beatPro ? `THE CROWD BEAT <b>${esc(pro.name)}</b>  ${pts(match.points)} TO ${pts(pro.points)}` : `<b>${esc(pro.name)}</b> WINS  ${pts(pro.points)} TO ${pts(match.points)}`) : ''
    const card = { p: match.points, c: match.correct, n: MOMENTS, b: match.bestPay, r: match.results.map((r) => (r.won ? 'W' : 'L') + (r.right ? 'l' : 'h')).join(''), v: pro ? [pro.name, pro.points] : null, d: new Date().toISOString().slice(0, 10) }
    const qr = qrcode(0, 'M'); qr.addData(`${CARD_URL}?card=${encodeCard(card)}`); qr.make()
    $('qr').innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true })
    show('final', true); setMood('calm'); sfx.win()
  }
  function saveProRun() {
    pro = { name: match.initials, order: match.order, picks: match.picks, points: match.points, correct: match.correct, at: Date.now() }
    savePro(pro); show('initials', false); attract()
  }

  // ---------- input ----------
  function press(i) {
    unlock()
    if (phase === 'attract') return begin('crowd')
    if (phase === 'final' && match?.mode !== 'pro' && performance.now() - phaseAt > 1500) return attract()
    if (phase !== 'vote' || i === null || i === undefined || i >= bet.options.length) return
    const el = $('bet' + i)
    if (match.mode === 'pro') {
      if (proPick !== null) return
      proPick = i; sfx.lock(); el.classList.add('picked')
      phaseAt = Math.min(phaseAt, performance.now() - VOTE_MS + PRO_LOCK_HOLD_MS); return
    }
    votes[i]++; sfx.vote(i === 0)
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit')
  }
  addEventListener('keydown', (e) => {
    unlock()
    const k = e.key.toLowerCase()
    if (e.ctrlKey && e.shiftKey && k === 'o') { e.preventDefault(); if (phase === 'attract') begin('pro'); return }
    if (e.ctrlKey && e.shiftKey && k === 'x') { e.preventDefault(); if (phase === 'attract') { clearPro(); pro = null; attract() } return }
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (k === 'tab' && phase === 'attract') { e.preventDefault(); goArcade(); return }
    if (phase === 'final' && match?.mode === 'pro') {
      if (/^[a-z]$/.test(k) && match.initials.length < 3) match.initials += k.toUpperCase()
      if (k === 'backspace') match.initials = match.initials.slice(0, -1)
      $('iniSlots').textContent = (match.initials + '___').slice(0, 3).split('').join(' ')
      if (k === 'enter' && match.initials) saveProRun()
      return
    }
    if (phase === 'vote') return press(answerForKey(k, bet.options.length))
    if (phase === 'attract' || phase === 'final') press(null)
  })
  addEventListener('pointerdown', (e) => press(phase === 'vote' ? Math.min(bet.options.length - 1, Math.floor((e.clientX / innerWidth) * bet.options.length)) : null))

  // ---------- events during playback ----------
  function onEvent(e, loud) {
    const a = M.posAt(e.by, e.t), b = M.posAt(e.on, e.t)
    if (e.k === 'ab' && a) {
      const ag = agents[e.by], color = e.by === M.pro ? COL.pro : M.enemies.includes(e.by) ? COL.enemy : COL.mate
      fx.spawn(e.a, a, ag ? ag.rotation.y : 0, color, e.t)
      if (loud && (e.a === 'flash' || e.a === 'fire')) sfx.whoosh()
    }
    if (e.k === 'dmg' && b && e.hp != null) {
      const was = lastHp[e.on] ?? 100, dealt = Math.max(1, Math.round(was - e.hp)); lastHp[e.on] = e.hp
      const el = document.createElement('div'); el.className = 'dmg' + (e.on === M.pro ? ' bad' : ''); el.textContent = `-${dealt}`
      const o = new CSS2DObject(el); o.position.set(b[0], 2.3, b[1]); stage.scene.add(o); floaters.push({ o, born: e.t })
    }
    if ((e.k === 'dmg' || e.k === 'kill') && a && b && e.by !== e.on) {
      const mine = e.by === M.pro
      // a shot with no clear line on the map went through a wall: draw it dashed and call it out
      const grid = grids[M.m.map], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)); let blocked = 0
      for (let i = 0; i <= n; i++) { const k = i / n; if (!grid.has(Math.round(a[0] + (b[0] - a[0]) * k), Math.round(-(a[1] + (b[1] - a[1]) * k)))) blocked++ }
      const wallbang = blocked > 2
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a[0], 1.15, a[1]), new THREE.Vector3(b[0], 1.05, b[1])])
      const material = wallbang ? new THREE.LineDashedMaterial({ color: mine ? 0x00aeef : 0xff4655, dashSize: 0.5, gapSize: 0.4, transparent: true }) : new THREE.LineBasicMaterial({ color: mine ? 0x00aeef : 0xff4655, transparent: true })
      const line = new THREE.Line(geo, material); if (wallbang) line.computeLineDistances()
      if (wallbang && e.k === 'kill') {
        const el = document.createElement('div'); el.className = 'dmg wb'; el.textContent = 'WALLBANG'
        const o = new CSS2DObject(el); o.position.set((a[0] + b[0]) / 2, 2.6, (a[1] + b[1]) / 2); stage.scene.add(o); floaters.push({ o, born: e.t })
        if (loud) caster.say(`Through the wall! ${M.name(e.by)} wallbangs ${M.name(e.on)}!`, true)
      }
      stage.scene.add(line); tracers.push({ line, at: performance.now(), life: e.k === 'kill' ? 450 : 150 })
      const s = agents[e.by]; if (s) { s.userData.flash.intensity = 30; s.userData.face = Math.atan2(b[0] - a[0], b[1] - a[1]) }
      lastShot[e.by] = e.t
      const target = agents[e.on]; if (target && e.k === 'dmg') animate(target, 'Hit')
      if (loud) sfx.shot()
    }
    if (e.k === 'kill' && loud) {
      if (e.on === M.pro) caster.say(caster.lines.proDown(M.name(M.pro)), true)
      else if (e.by === M.pro && stopped) caster.say(caster.lines.proKill(M.name(M.pro), M.aliveCount(M.enemies, e.t)), true)
      else if (!firstBloodSaid) caster.say(caster.lines.firstBlood(M.name(e.by), weaponName(e.w)))
      else caster.say(caster.lines.kill(M.name(e.by), M.name(e.on)))
      firstBloodSaid = true
    }
    if (e.k === 'ab' && loud && (e.by === M.pro || Math.random() < 0.35)) caster.say(caster.lines.ability(M.name(e.by), e.a))
    if (e.k === 'plant' && loud) caster.say(caster.lines.plant(), true)
    if (e.k === 'defuse' && loud) caster.say(caster.lines.defuse(), true)
    if (e.k === 'kill') {
      if (loud) { sfx.kill(); shake(e.by === M.pro || e.on === M.pro ? 1.6 : 0.8) }
      const ours = (id) => id === M.pro || M.mates.includes(id)
      feed(`<b class="${ours(e.by) ? 'pro' : 'enemy'}">${esc(M.name(e.by))}</b><i>${WEAPONS[e.w] || 'ABILITY'}</i><b class="${ours(e.on) ? 'pro' : 'enemy'}">${esc(M.name(e.on))}</b>`)
      if (e.by === M.pro && stopped) banner(`${M.name(M.pro)} · ${M.aliveCount(M.enemies, e.t)} LEFT`)
      if (e.on === M.pro) banner(`${M.name(M.pro)} IS DOWN`, true)
    }
    if (e.k === 'plant') { feed('<b class="spike">SPIKE PLANTED</b>'); if (spike) { const p = M.posAt(e.by, e.t); spike.position.set(p[0], 0, p[1]); spike.visible = true } }
    if (e.k === 'defuse') { feed('<b class="spike">SPIKE DEFUSED</b>'); if (spike) spike.visible = false }
  }
  function feed(html) { const el = document.createElement('div'); el.className = 'kill'; el.innerHTML = html; $('feed').prepend(el); while ($('feed').children.length > 5) $('feed').lastChild.remove() }
  function banner(text, bad) { const b = $('banner'); b.textContent = text; b.className = 'banner' + (bad ? ' bad' : ''); void b.offsetWidth; b.className = 'banner show' + (bad ? ' bad' : '') }
  function hud() { if (!match || !match.points) { $('pts').textContent = '0'; $('pts').dataset.v = 0 } $('mom').textContent = match ? `${match.no} / ${MOMENTS}` : '' }

  // ---------- minimap ----------
  function drawMini() {
    const grid = grids[M.m.map]
    const b = (miniCache[M.m.map] ??= (() => {
      const xs = grid.cells.map((c) => c[0]), ys = grid.cells.map((c) => c[1])
      const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
      const span = Math.max(box.x1 - box.x0, box.y1 - box.y0) + 2, img = document.createElement('canvas'); img.width = img.height = 280
      const g = img.getContext('2d'); g.fillStyle = '#c9d2db'; const k = 280 / span
      for (const [x, y] of grid.cells) g.fillRect((x - box.x0 + 1) * k, (box.y1 - y + 1) * k, k + 0.5, k + 0.5)
      return { box, k, img }
    })())
    mini.clearRect(0, 0, 280, 280); mini.drawImage(b.img, 0, 0)
    const at = (p) => [(p[0] - b.box.x0 + 1) * b.k, (b.box.y1 + p[1] + 1) * b.k]
    for (const id of M.ids) {
      if (!M.isAlive(id, t)) continue
      const p = M.posAt(id, t); if (!p) continue
      const [x, y] = at(p); mini.fillStyle = id === M.pro ? '#00aeef' : M.enemies.includes(id) ? '#e63946' : '#1d3557'
      mini.beginPath(); mini.arc(x, y, id === M.pro ? 7 : 5, 0, 7); mini.fill()
    }
    if (spike?.visible) { const [x, y] = at([spike.position.x, spike.position.z]); mini.fillStyle = '#f4a300'; mini.fillRect(x - 5, y - 5, 10, 10) }
  }

  // ---------- frame ----------
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now
    const m = M.m
    if (phase === 'attract' || phase === 'play') {
      let speed = 1
      if (stopped) for (const e of m.events) if (e.k === 'kill' && Math.abs(e.t - t) < 0.45) speed = 0.3
      const prev = t; t += dt * speed
      for (const e of m.events) if (e.t > prev && e.t <= t) onEvent(e, phase === 'play')
      for (const tp of M.teleports) if (tp.t > prev && tp.t <= t && M.isAlive(tp.id, tp.t)) { const c = tp.id === M.pro ? COL.pro : M.enemies.includes(tp.id) ? COL.enemy : COL.mate; fx.spawn('move', tp.from, 0, c, tp.t); fx.spawn('move', tp.to, 0, c, tp.t) }
      if (phase === 'attract' && t > m.end + 1.5) load(Math.floor(Math.random() * pack.moments.length))
      if (phase === 'play' && !stopped && t >= m.clutch.start + FREEZE_AFTER_S) startVote(now)
      if (phase === 'play' && t >= m.end + 0.6) result(now)
    } else if (phase === 'intro' && now - phaseAt > INTRO_MS) {
      phase = 'play'; show('intro', false); hideCard($('pcard'))
      caster.say(caster.lines.start(shortTeam(M.m.teamName), M.m.clutch.side === 'atk' ? 'attack' : 'defence', 1 + M.aliveCount(M.mates, t), M.aliveCount(M.enemies, t)), true)
    }
    else if (phase === 'vote') {
      const left = Math.max(0, VOTE_MS - (now - phaseAt)), sec = Math.ceil(left / 1000)
      if (sec !== lastSec) { lastSec = sec; if (sec <= 3 && sec > 0) sfx.tick() }
      $('timer').textContent = sec; $('timer').style.setProperty('--p', left / VOTE_MS)
      const total = votes.reduce((a, b) => a + b, 0)
      votes.forEach((v, i) => { $('pct' + i).textContent = match.mode === 'pro' || !total ? '' : `${Math.round((100 * v) / total)}%` })
      if (left <= 0) endVote()
    } else if (phase === 'result' && now - phaseAt > RESULT_MS) { phase = 'wiping'; cloudWipe(next) }
    else if (phase === 'final' && match?.mode !== 'pro' && now - phaseAt > FINAL_MS) attract()

    const frozen = phase === 'vote' || phase === 'intro'
    for (const [id, a] of Object.entries(agents)) {
      const u = a.userData; u.mixer.update(frozen ? 0 : dt); u.flash.intensity *= 0.8
      const died = M.deaths[id]
      if (died !== undefined && died < m.from) { a.visible = false; continue }
      const dead = died !== undefined && died <= t, at = dead ? died : t
      const p = M.posAt(id, at); if (!p) { a.visible = false; continue }
      a.visible = true; a.position.set(p[0], 0, p[1])
      const ahead = M.posAt(id, at + 0.25), sp = ahead ? Math.hypot(ahead[0] - p[0], ahead[1] - p[1]) / 0.25 : 0
      const aiming = lastShot[id] !== undefined && t - lastShot[id] < AIM_HOLD_S
      if (u.cone) u.cone.visible = aiming && !dead
      let want = null
      if (aiming && u.face !== undefined) want = u.face
      else if (ahead && sp > 0.25) want = Math.atan2(ahead[0] - p[0], ahead[1] - p[1])
      if (want !== null) a.rotation.y += (((want - a.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * Math.min(1, dt * 12)
      if (dead) { animate(a, 'Death'); u.ring.visible = false; a.children.forEach((c) => c.isCSS2DObject && (c.visible = false)) }
      else if (u.current === 'Hit' && u.actions.Hit.isRunning()) { /* let the flinch finish */ }
      else if (sp > 0.35) animate(a, 'Run', Math.min(1.4, Math.max(0.55, sp / 4.5)))
      else animate(a, aiming ? 'Aim' : 'Idle')
      if (id === M.pro && !dead) u.ring.scale.setScalar(1 + 0.12 * Math.sin(now / 150))
    }
    fx.tick(t); caster.flush()
    floaters = floaters.filter((f) => { const age = t - f.born; if (age < 0 || age > 0.9) { f.o.element.remove(); stage.scene.remove(f.o); return false } f.o.position.y = 2.3 + age * 1.6; f.o.element.style.opacity = String(1 - age / 0.9); return true })
    for (const id of M.ids) {
      const hp = M.hpAt(id, t), dead = !M.isAlive(id, t), w = `${Math.max(0, hp)}%`
      const bar = $('hb' + id); if (bar) { bar.style.width = w; $('pr' + id).classList.toggle('dead', dead) }
      const hh = agents[id]?.userData.hh; if (hh) hh.style.width = w
      const wpn = weaponOf(M, id, t)
      if (weaponShown[id] !== wpn) {
        weaponShown[id] = wpn
        const cell = $('wp' + id); if (cell) cell.innerHTML = weaponIcon(wpn, '#ffffff', 2)
        const tagWpn = agents[id]?.userData.tagWpn; if (tagWpn) tagWpn.innerHTML = weaponIcon(wpn, '#ffffff', 2)
      }
    }
    const plant = m.events.find((e) => e.k === 'plant' && e.t <= t), defused = m.events.some((e) => e.k === 'defuse' && e.t <= t)
    $('spk').textContent = plant && !defused ? `SPIKE ${Math.max(0, SPIKE_S - (t - plant.t)).toFixed(1)}` : defused ? 'DEFUSED' : ''
    if (spike?.visible) { spike.children[0].rotation.y += dt * 2; spike.children[1].intensity = 3 + 5 * (Math.sin(now / 110) > 0) }
    tracers = tracers.filter((tr) => { const k = 1 - (now - tr.at) / tr.life; if (k <= 0) { stage.scene.remove(tr.line); return false } tr.line.material.opacity = k; return true })

    // steady overview: every live player in frame, one fixed angle, slow smooth zoom
    const pp = M.posAt(M.pro, Math.min(t, M.deaths[M.pro] ?? t)) || [camTarget.x, camTarget.z]
    let x0 = pp[0], x1 = pp[0], z0 = pp[1], z1 = pp[1]
    for (const id of M.ids) {
      if (!M.isAlive(id, t)) continue
      const e = M.posAt(id, t); if (!e) continue
      x0 = Math.min(x0, e[0]); x1 = Math.max(x1, e[0]); z0 = Math.min(z0, e[1]); z1 = Math.max(z1, e[1])
    }
    // the scorebug covers the top fifth and the hints the bottom tenth, so the players are framed in the middle band
    const span = Math.max(VIEW_MIN, (x1 - x0 + 14) * 0.95, (z1 - z0 + 14) * 1.9)
    const focus = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2 - span * 0.06)
    camTarget.lerp(focus, 1 - Math.pow(0.15, dt))
    const h = phase === 'vote' ? span * 0.62 : span * 0.74
    const want = new THREE.Vector3(camTarget.x, h, camTarget.z + h * 0.62)
    camPos.lerp(want, 1 - Math.pow(0.2, dt))
    stage.camera.position.copy(camPos); stage.camera.lookAt(camTarget)
    stage.key.position.set(camTarget.x - 12, 32, camTarget.z + 8); stage.key.target.position.copy(camTarget)

    const mates = M.aliveCount(M.mates, t), foes = M.aliveCount(M.enemies, t), proUp = M.isAlive(M.pro, t) ? 1 : 0
    $('score').innerHTML = `<b class="pro">${proUp + mates}</b><span>v</span><b class="enemy">${foes}</b>`
    $('hp').style.width = `${M.hpAt(M.pro, t)}%`
    $('clock').textContent = `${Math.max(0, m.end - t).toFixed(1)}s`
    if (phase !== 'attract') drawMini()
    stage.render()
    requestAnimationFrame(frame)
  }

  attract()
  requestAnimationFrame(frame)
}
