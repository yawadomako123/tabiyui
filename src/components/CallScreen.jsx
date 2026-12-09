// Group voice/video call screen.
// Signed in: real calls between phones (see rtc.js). Local preview: demo travelers appear as tiles.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mic, MicOff, Video, VideoOff, PhoneOff, Users, Phone, X, Loader2 } from 'lucide-react'
import { Avatar, cn } from './ui.jsx'
import { useDb, myCall, leaveCall, joinCall, inCall, isRemote } from '../store.js'
import { useCallMesh } from '../rtc.js'
import { startRingtone, startRingback } from '../sounds.js'

export default function CallScreen() {
  const db = useDb()
  const trip = myCall(db)
  if (!trip) return <IncomingCall db={db} />
  return createPortal(<Call key={trip.call.id} trip={trip} db={db} />, document.body)
}

// A bar that pops up anywhere in the app when someone in your crew starts a call.
function IncomingCall({ db }) {
  const [dismissed, setDismissed] = useState(() => new Set())
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(id) }, [])
  const trip = Object.values(db.trips).find((t) => t.call && t.members.includes(db.meId) && t.call.startedBy !== db.meId
    && !inCall(t, db) && !dismissed.has(t.call.id) && Date.now() - t.call.startedAt < 120000)
  const ringingId = trip?.call.id
  useEffect(() => { if (ringingId) return startRingtone() }, [ringingId])
  if (!trip) return null
  const who = db.users[trip.call.startedBy]
  return createPortal(
    <div className="incoming-call" role="alert">
      <Avatar user={who} size={40} />
      <div className="grow min0">
        <div className="strong">{who?.name || 'Someone'} is calling</div>
        <div className="small muted">{trip.destination} crew · {trip.call.kind} call</div>
      </div>
      <button className="call-btn small off" aria-label="Dismiss" onClick={() => setDismissed(new Set([...dismissed, trip.call.id]))}><X size={18} /></button>
      <button className="call-btn small accept" aria-label="Join call" onClick={() => joinCall(trip.id)}>{trip.call.kind === 'video' ? <Video size={18} /> : <Phone size={18} />}</button>
    </div>,
    document.body
  )
}

function Call({ trip, db }) {
  const call = trip.call
  const video = call.kind === 'video'
  const remote = isRemote()
  const [stream, setStream] = useState(undefined) // undefined: asking, null: no access
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(video)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const [demoSpeaking, setDemoSpeaking] = useState(null)

  useEffect(() => {
    let s, alive = true
    if (!navigator.mediaDevices?.getUserMedia) { setStream(null); setError('This browser cannot use the microphone.') }
    else navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: video ? { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } : false,
    })
      .then((st) => { s = st; if (alive) setStream(st); else st.getTracks().forEach((t) => t.stop()) })
      .catch(() => {
        if (!alive) return
        setStream(null)
        setError(video ? 'Camera or microphone is blocked. Allow access in your browser to be seen and heard.' : 'Microphone is blocked. Allow access in your browser to be heard.')
      })
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => { alive = false; clearInterval(t); s?.getTracks().forEach((x) => x.stop()) }
  }, [])
  useEffect(() => { stream?.getAudioTracks().forEach((t) => (t.enabled = mic)) }, [mic, stream])
  useEffect(() => { stream?.getVideoTracks().forEach((t) => (t.enabled = cam)) }, [cam, stream])

  const { peers, present, speaking } = useCallMesh({
    enabled: remote, callId: call.id, meId: db.meId, members: trip.members, video, stream, mic, cam,
  })

  // Local preview: someone in the call "talks" now and then.
  useEffect(() => {
    if (remote) return
    const id = setInterval(() => {
      const others = call.joined.filter((x) => x !== db.meId)
      setDemoSpeaking(others.length && Math.random() < 0.7 ? others[Math.floor(Math.random() * others.length)] : null)
    }, 1800)
    return () => clearInterval(id)
  }, [remote, call.joined.length])

  const others = remote ? present : call.joined.filter((id) => id !== db.meId)
  const tiles = [db.meId, ...others]
  const talking = remote ? speaking : demoSpeaking
  const secs = Math.floor((now - call.startedAt) / 1000)
  const waiting = trip.members.filter((id) => id !== db.meId && !others.includes(id))
  const leave = () => leaveCall(trip.id, remote ? present : null)
  // You started the call and nobody has joined yet: play a soft ringback for up to a minute.
  const ringback = call.startedBy === db.meId && others.length === 0 && secs < 60
  useEffect(() => { if (ringback) return startRingback() }, [ringback])

  return (
    <div className="call" role="dialog" aria-label={`${trip.destination} crew call`}>
      <header className="call-head">
        <div>
          <div className="strong">{trip.destination} crew · {video ? 'Video' : 'Voice'} call</div>
          <div className="call-sub">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')} · <Users size={13} /> {tiles.length} in the call</div>
        </div>
      </header>
      <div className={cn('call-grid', `n${Math.min(tiles.length, 6)}`)}>
        {tiles.map((id) => {
          const isMe = id === db.meId
          const peer = peers[id] || {}
          return (
            <Tile key={id} user={db.users[id]} isMe={isMe} video={video} speaking={talking === id}
              stream={isMe ? stream : peer.stream}
              camOn={isMe ? cam : peer.cam !== false}
              micOn={isMe ? mic : peer.mic !== false}
              connecting={remote && !isMe && peer.state !== 'connected'}
              failed={remote && !isMe && peer.state === 'failed'} />
          )
        })}
      </div>
      {others.length === 0 && <p className="call-waiting">Waiting for the crew to join…</p>}
      {waiting.length > 0 && others.length > 0 && <p className="call-waiting">Not in the call yet: {waiting.map((id) => db.users[id]?.name).filter(Boolean).join(', ')}</p>}
      {error && <p className="call-error">{error}</p>}
      {!remote && <p className="call-note">Local preview: the demo travelers can't talk back. Sign in to call your real crew.</p>}
      <div className="call-controls">
        <button className={cn('call-btn', !mic && 'off')} onClick={() => setMic(!mic)} disabled={!stream} aria-label={mic ? 'Mute' : 'Unmute'} aria-pressed={!mic}>{mic ? <Mic size={22} /> : <MicOff size={22} />}</button>
        {video && <button className={cn('call-btn', !cam && 'off')} onClick={() => setCam(!cam)} disabled={!stream} aria-label={cam ? 'Turn camera off' : 'Turn camera on'} aria-pressed={!cam}>{cam ? <Video size={22} /> : <VideoOff size={22} />}</button>}
        <button className="call-btn end" onClick={leave} aria-label="Leave call"><PhoneOff size={22} /></button>
      </div>
    </div>
  )
}

function Tile({ user, isMe, video, stream, camOn, micOn, speaking, connecting, failed }) {
  const vid = useRef(null)
  const aud = useRef(null)
  const showVideo = video && camOn && !!stream?.getVideoTracks().length
  useEffect(() => { if (vid.current && vid.current.srcObject !== stream) vid.current.srcObject = stream || null }, [stream, showVideo])
  useEffect(() => {
    if (!aud.current || isMe) return
    if (aud.current.srcObject !== stream) aud.current.srcObject = stream || null
    aud.current.play?.().catch(() => {})
  }, [stream, isMe])
  return (
    <div className={cn('call-tile', speaking && 'speaking', showVideo && 'has-video')}>
      {showVideo
        ? <video ref={vid} autoPlay playsInline muted className={cn('tile-video', isMe && 'self-video')} />
        : <Avatar user={user} size={isMe ? 88 : 96} />}
      {/* Remote voices play through a separate element so the video can stay muted (autoplay rules). */}
      {!isMe && <audio ref={aud} autoPlay playsInline />}
      {connecting && <span className="call-status">{failed ? 'Connection lost' : <><Loader2 size={13} className="spin" />Connecting</>}</span>}
      <span className="call-name">{isMe ? 'You' : user?.name}{!micOn && <MicOff size={13} />}</span>
    </div>
  )
}
