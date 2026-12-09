// Chat extras: voice notes (record + play), polls (create + vote), photo bubbles.
import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Trash2, Play, Pause, SendHorizontal, Plus, X, BarChart3, Check } from 'lucide-react'
import { Modal, MediaImg } from './kit.jsx'
import { Avatar, Button, Field, cn } from './ui.jsx'
import { saveMedia, useMedia } from '../media.js'
import { sendMedia, createPoll, vote, toast } from '../store.js'

const MAX_SECONDS = 60
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

// Tap the mic to record, tap again to send. Bin icon to throw it away.
export function VoiceRecorder({ tripId, onState }) {
  const [rec, setRec] = useState(null) // { recorder, stream, startedAt }
  const [secs, setSecs] = useState(0)
  const chunks = useRef([])
  const discard = useRef(false)

  useEffect(() => { onState?.(!!rec) }, [rec])
  useEffect(() => {
    if (!rec) return
    const id = setInterval(() => {
      const s = (Date.now() - rec.startedAt) / 1000
      setSecs(s)
      if (s >= MAX_SECONDS) stop(false)
    }, 200)
    return () => clearInterval(id)
  }, [rec])
  useEffect(() => () => rec?.stream.getTracks().forEach((t) => t.stop()), [rec])

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t))
      const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32000 })
      chunks.current = []; discard.current = false
      recorder.ondataavailable = (e) => e.data.size && chunks.current.push(e.data)
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop())
        const duration = Math.round((Date.now() - startedAt) / 1000)
        if (discard.current || duration < 1) return
        const blob = new Blob(chunks.current, { type: recorder.mimeType })
        sendMedia(tripId, 'voice', { mediaId: await saveMedia(blob), duration })
      }
      const startedAt = Date.now()
      recorder.start()
      setSecs(0)
      setRec({ recorder, stream, startedAt })
    } catch {
      toast('Allow microphone access to send voice notes', 'x')
    }
  }
  function stop(cancel) {
    if (!rec) return
    discard.current = cancel
    rec.recorder.stop()
    setRec(null)
  }

  if (!rec) return <Button type="button" size="icon" variant="ghost" onClick={start} aria-label="Record a voice note"><Mic size={19} /></Button>
  return (
    <div className="recording" role="status">
      <Button type="button" size="icon" variant="ghost" onClick={() => stop(true)} aria-label="Delete recording"><Trash2 size={18} /></Button>
      <span className="rec-dot" />
      <span className="rec-time">{fmt(secs)}</span>
      <span className="muted small grow">Recording… max {MAX_SECONDS}s</span>
      <Button type="button" size="icon" onClick={() => stop(false)} aria-label="Send voice note"><SendHorizontal size={18} /></Button>
    </div>
  )
}

export function VoicePlayer({ mediaId, duration }) {
  const url = useMedia(mediaId)
  const audio = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const total = duration || 1
  return (
    <div className="voice">
      <button type="button" className="voice-btn" disabled={!url} onClick={() => playing ? audio.current.pause() : audio.current.play()} aria-label={playing ? 'Pause' : 'Play voice note'}>
        {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
      </button>
      <div className="voice-track" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); audio.current.currentTime = ((e.clientX - r.left) / r.width) * total }}>
        <div className="voice-bars">{Array.from({ length: 28 }, (_, i) => <span key={i} style={{ height: `${30 + ((i * 37) % 70)}%`, opacity: (i / 28) <= t / total ? 1 : 0.35 }} />)}</div>
      </div>
      <span className="voice-time">{fmt(playing || t ? t : total)}</span>
      {url && <audio ref={audio} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setT(0) }} onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} />}
    </div>
  )
}

export function PhotoBubble({ m, onOpen }) {
  return (
    <button type="button" className="photo-bubble" onClick={onOpen} aria-label="Open photo">
      <MediaImg mediaId={m.mediaId} src={m.src} alt={m.text || 'Photo'} />
    </button>
  )
}

export function PollCard({ m, db }) {
  const { poll } = m
  const voters = new Set(poll.options.flatMap((o) => o.votes))
  const total = poll.options.reduce((n, o) => n + o.votes.length, 0)
  const top = Math.max(...poll.options.map((o) => o.votes.length))
  return (
    <div className="poll">
      <div className="poll-q"><BarChart3 size={15} />{poll.question}</div>
      <span className="poll-hint">{poll.multi ? 'Pick as many as you like' : 'Pick one'}</span>
      {poll.options.map((o) => {
        const mine = o.votes.includes(db.meId)
        const pct = total ? Math.round((o.votes.length / total) * 100) : 0
        return (
          <button key={o.id} type="button" className={cn('poll-opt', mine && 'mine', o.votes.length === top && top > 0 && 'lead')} onClick={() => vote(m.id, o.id)} aria-pressed={mine}>
            <span className="poll-fill" style={{ width: `${pct}%` }} />
            <span className="poll-check">{mine && <Check size={12} />}</span>
            <span className="poll-text">{o.text}</span>
            <span className="poll-voters">{o.votes.slice(0, 3).map((id) => <Avatar key={id} user={db.users[id]} size={18} />)}</span>
            <span className="poll-pct">{pct}%</span>
          </button>
        )
      })}
      <span className="poll-hint">{voters.size} of the crew voted</span>
    </div>
  )
}

export function PollDialog({ tripId, onClose }) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [multi, setMulti] = useState(false)
  const filled = options.map((o) => o.trim()).filter(Boolean)
  const ok = question.trim() && filled.length >= 2 && new Set(filled).size === filled.length
  return (
    <Modal title="Create a poll" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button disabled={!ok} onClick={() => { createPoll(tripId, { question, options: filled, multi }); onClose() }}><BarChart3 size={15} />Send poll</Button>
    </>}>
      <Field label="Question">
        <input className="input" autoFocus value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="e.g. Which villa should we book?" maxLength={120} />
      </Field>
      <Field label="Options" hint={`${options.length}/6`}>
        <div className="stack-sm">
          {options.map((o, i) => (
            <div key={i} className="row-gap">
              <input className="input" value={o} onChange={(e) => setOptions(options.map((x, j) => j === i ? e.target.value : x))} placeholder={`Option ${i + 1}`} maxLength={60} />
              {options.length > 2 && <Button size="icon" variant="ghost" onClick={() => setOptions(options.filter((_, j) => j !== i))} aria-label="Remove option"><X size={16} /></Button>}
            </div>
          ))}
          {options.length < 6 && <Button size="sm" variant="outline" onClick={() => setOptions([...options, ''])}><Plus size={14} />Add option</Button>}
        </div>
      </Field>
      <label className="check-row"><input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />Let people pick more than one</label>
    </Modal>
  )
}
