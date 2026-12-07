// Music: "Energetic Electro Tune" by TinyWorlds (CC0, OpenGameArt), filtered by mood. Effects are synthesised.

let ac = null, master = null, musicBus = null, sfxBus = null
const BPM = 108
const STEP = 60 / BPM / 4                     // one sixteenth note
const PROGRESSION = [57, 53, 48, 55]          // A, F, C, G (MIDI roots)
const MINOR = [0, 3, 7, 12], MAJOR = [0, 4, 7, 12]
let mood = 'calm', step = 0, nextAt = 0, timer = null

const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12)

const tracks = {}            // mood -> { gain, filter }
let musicData = null
export function setMusic(data) { musicData = data }
async function startTracks() {
  if (!musicData) return
  for (const [mood, b64] of Object.entries(musicData)) {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const buf = await ac.decodeAudioData(bytes.buffer)
    const src = ac.createBufferSource(), gain = ac.createGain(), filter = ac.createBiquadFilter()
    src.buffer = buf; src.loop = true; gain.gain.value = 0; filter.type = 'lowpass'; filter.frequency.value = 20000
    src.connect(filter).connect(gain).connect(musicBus); src.start(ac.currentTime + 0.05)
    tracks[mood] = { gain, filter }
  }
  applyMood()
}
function applyMood() {
  if (!ac) return
  const at = ac.currentTime, want = { calm: { drive: 0.45 }, drive: { drive: 1 }, tense: { drive: 0.55 } }[mood] || {}
  for (const [name, tr] of Object.entries(tracks)) {
    tr.gain.gain.cancelScheduledValues(at); tr.gain.gain.setTargetAtTime(want[name] ?? 0, at, 0.35)
    tr.filter.frequency.setTargetAtTime(mood === 'tense' ? 380 : mood === 'calm' ? 1500 : 20000, at, 0.25)
  }
}

export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return }
  ac = new AudioContext()
  master = ac.createDynamicsCompressor(); master.connect(ac.destination)
  musicBus = ac.createGain(); musicBus.gain.value = 0.5; musicBus.connect(master)
  sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master)
  const verb = ac.createConvolver(), len = ac.sampleRate * 2, ir = ac.createBuffer(2, len, ac.sampleRate)
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3) }
  verb.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.25; musicBus.connect(verb).connect(wet).connect(master)
  nextAt = ac.currentTime + 0.1
  timer = setInterval(schedule, 25)
  startTracks().catch((err) => console.error('Music could not start', err))
}

function voice(type, freq, at, dur, gain, bus, { cutoff = 0, slide = 0, attack = 0.005 } = {}) {
  const o = ac.createOscillator(), g = ac.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, at); if (slide) o.frequency.exponentialRampToValueAtTime(slide, at + dur)
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + attack); g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
  let out = g
  if (cutoff) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cutoff; f.Q.value = 6; g.connect(f); out = f }
  o.connect(g); out.connect(bus); o.start(at); o.stop(at + dur + 0.05)
}
function hit(at, dur, freq, gain, bus, q = 1, type = 'bandpass') {
  const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2)
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
  s.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain
  s.connect(f).connect(g).connect(bus); s.start(at)
}

// The track: a minor arpeggio over A F C G, a pulsing bass, kick and hats. "tense" thins it to a heartbeat.
function schedule() {
  while (nextAt < ac.currentTime + 0.12) {
    const bar = Math.floor(step / 16) % PROGRESSION.length, s = step % 16, root = PROGRESSION[bar]
    const chord = bar === 0 ? MINOR : MAJOR
    if (mood === 'tense' && (s === 0 || s === 3)) voice('sine', 52, nextAt, 0.25, s === 0 ? 0.9 : 0.5, musicBus, { slide: 38 })
    nextAt += STEP; step++
  }
}
export function setMood(m) { mood = m; applyMood() }

export const sfx = {
  shot: () => ac && hit(ac.currentTime, 0.09, 2300, 0.55, sfxBus, 0.7),
  kill: () => { if (!ac) return; hit(ac.currentTime, 0.35, 260, 1.2, sfxBus, 0.5); voice('sine', 120, ac.currentTime, 0.4, 0.7, sfxBus, { slide: 40 }) },
  stop: () => { if (!ac) return; const t = ac.currentTime; voice('sawtooth', 70, t, 1.6, 0.6, sfxBus, { slide: 30, cutoff: 400 }); hit(t, 1.2, 120, 1.6, sfxBus, 0.4, 'lowpass'); voice('square', 1760, t, 0.08, 0.1, sfxBus) },
  whoosh: () => ac && hit(ac.currentTime, 0.6, 700, 0.5, sfxBus, 0.3),
  vote: (left) => ac && voice('square', left ? 880 : 587, ac.currentTime, 0.05, 0.08, sfxBus),
  tick: () => ac && voice('square', 1320, ac.currentTime, 0.06, 0.18, sfxBus),
  lock: () => ac && [660, 990].forEach((f, i) => voice('square', f, ac.currentTime + i * 0.07, 0.12, 0.14, sfxBus)),
  win: () => { if (!ac) return; [57, 64, 69, 76, 81].forEach((n, i) => voice('sawtooth', hz(n), ac.currentTime + i * 0.07, 1.2, 0.12, sfxBus, { cutoff: 3200 })) },
  lose: () => { if (!ac) return; [64, 60, 57, 52].forEach((n, i) => voice('sawtooth', hz(n), ac.currentTime + i * 0.12, 0.9, 0.14, sfxBus, { cutoff: 1500 })) },
  coins: () => { if (!ac) return; for (let i = 0; i < 6; i++) voice('square', 1200 + i * 180, ac.currentTime + i * 0.05, 0.08, 0.08, sfxBus) },
}
