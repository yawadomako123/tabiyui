// Tabiyui's own sounds, made in the browser (no audio files to download):
// - the alert chime for new messages and notifications while the app is open
// - the ringtone for incoming calls, and a soft ringback while you wait for others to join
// Phones only let a page play sound after the person has touched it once, so the first tap unlocks audio.
// (Alerts that arrive while the app is closed use the phone's own notification sound; websites can't change that.)

let ctx = null
let master = null

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
    master = ctx.createGain()
    master.gain.value = 0.32
    master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// Unlock on the first touch or key press (iPhone needs a sound started inside a tap).
if (typeof window !== 'undefined') {
  const unlock = () => {
    const c = audio()
    if (!c) return
    const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource()
    s.buffer = b; s.connect(master); s.start(0)
    if (c.state === 'running') ['pointerdown', 'keydown', 'touchend'].forEach((e) => window.removeEventListener(e, unlock, true))
  }
  ;['pointerdown', 'keydown', 'touchend'].forEach((e) => window.addEventListener(e, unlock, true))
}

// A soft bell: a sine with a quieter, brighter overtone, quick attack and a ringing fade.
function bell(c, freq, at, { length = 0.7, volume = 1, bright = 0.35, glide = 0 } = {}) {
  const out = c.createGain()
  out.gain.setValueAtTime(0.0001, at)
  out.gain.exponentialRampToValueAtTime(volume, at + 0.012)
  out.gain.exponentialRampToValueAtTime(0.0001, at + length)
  out.connect(master)
  for (const [mult, gain] of [[1, 1], [2.76, bright], [5.4, bright * 0.25]]) {
    const o = c.createOscillator(), g = c.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(freq * mult, at)
    if (glide) o.frequency.exponentialRampToValueAtTime(freq * mult * glide, at + 0.18)
    g.gain.value = gain
    o.connect(g); g.connect(out)
    o.start(at); o.stop(at + length + 0.05)
  }
}

const NOTE = { B4: 493.88, E5: 659.25, Gs5: 830.61, B5: 987.77, E6: 1318.51, Gs6: 1661.22, B6: 1975.53 }

let lastChime = 0
// "ta-bi-yui": three quick rising notes, the last one lifting and ringing out.
export function playChime() {
  const c = audio()
  if (!c || c.state !== 'running' || Date.now() - lastChime < 1500) return
  lastChime = Date.now()
  const t = c.currentTime + 0.02
  bell(c, NOTE.E6, t, { length: 0.35, volume: 0.55 })
  bell(c, NOTE.Gs6, t + 0.085, { length: 0.35, volume: 0.5 })
  bell(c, NOTE.B6, t + 0.17, { length: 0.9, volume: 0.7, glide: 1.06 })
  navigator.vibrate?.(60)
}

// Ringtone: a bright two-bar marimba-like phrase, repeated every 2.6 seconds until stopped.
function ringPhrase(c, t) {
  const seq = [[NOTE.E5, 0], [NOTE.Gs5, 0.13], [NOTE.B5, 0.26], [NOTE.E6, 0.39], [NOTE.B5, 0.6], [NOTE.E6, 0.73], [NOTE.Gs6, 0.86]]
  for (const [f, d] of seq) bell(c, f, t + d, { length: d > 0.8 ? 0.9 : 0.4, volume: 0.6, bright: 0.5 })
}
// Ringback (you're calling, nobody has joined yet): a calm low double tone.
function backPhrase(c, t) {
  bell(c, NOTE.B4, t, { length: 0.9, volume: 0.28, bright: 0.15 })
  bell(c, NOTE.E5, t + 0.45, { length: 1.1, volume: 0.28, bright: 0.15 })
}

function loop(phrase, every, vibrate) {
  let stopped = false, timer = null
  const play = () => {
    if (stopped) return
    const c = audio()
    if (c && c.state === 'running') phrase(c, c.currentTime + 0.03)
    if (vibrate) navigator.vibrate?.(vibrate)
    timer = setTimeout(play, every)
  }
  play()
  return () => { stopped = true; clearTimeout(timer); navigator.vibrate?.(0) }
}

export const startRingtone = () => loop(ringPhrase, 2600, [400, 200, 400])
export const startRingback = () => loop(backPhrase, 3200, null)
