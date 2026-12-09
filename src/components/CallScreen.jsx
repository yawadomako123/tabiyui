// Group voice/video call screen. Your own camera and mic are live.
// Hearing and seeing the rest of the crew needs a peer-to-peer media connection (WebRTC),
// set up over Supabase Realtime. Until that is added, everyone else appears as an avatar tile.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Mic, MicOff, Video, VideoOff, PhoneOff, Users } from 'lucide-react'
import { Avatar, cn } from './ui.jsx'
import { useDb, myCall, leaveCall } from '../store.js'

export default function CallScreen() {
  const db = useDb()
  const trip = myCall(db)
  if (!trip) return null
  return createPortal(<Call key={trip.call.id} trip={trip} db={db} />, document.body)
}

function Call({ trip, db }) {
  const call = trip.call
  const video = call.kind === 'video'
  const [stream, setStream] = useState(null)
  const [mic, setMic] = useState(true)
  const [cam, setCam] = useState(video)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const [speaking, setSpeaking] = useState(null)
  const self = useRef(null)

  useEffect(() => {
    let s
    navigator.mediaDevices?.getUserMedia({ audio: true, video: video ? { facingMode: 'user' } : false })
      .then((st) => { s = st; setStream(st) })
      .catch(() => setError(video ? 'Camera or microphone is blocked. Allow access in your browser to be seen and heard.' : 'Microphone is blocked. Allow access in your browser to be heard.'))
    const tick = setInterval(() => setNow(Date.now()), 1000)
    return () => { clearInterval(tick); s?.getTracks().forEach((t) => t.stop()) }
  }, [])
  useEffect(() => { if (self.current && stream) self.current.srcObject = stream }, [stream, cam])
  useEffect(() => { stream?.getAudioTracks().forEach((t) => (t.enabled = mic)) }, [mic, stream])
  useEffect(() => { stream?.getVideoTracks().forEach((t) => (t.enabled = cam)) }, [cam, stream])
  // Demo: someone in the call "talks" now and then.
  useEffect(() => {
    const id = setInterval(() => {
      const others = call.joined.filter((x) => x !== db.meId)
      setSpeaking(others.length && Math.random() < 0.7 ? others[Math.floor(Math.random() * others.length)] : null)
    }, 1800)
    return () => clearInterval(id)
  }, [call.joined.length])

  const secs = Math.floor((now - call.startedAt) / 1000)
  const waiting = trip.members.filter((id) => !call.joined.includes(id))
  const tiles = call.joined
  const me = db.users[db.meId]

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
          const u = db.users[id]
          const isMe = id === db.meId
          return (
            <div key={id} className={cn('call-tile', speaking === id && 'speaking')}>
              {isMe && video && cam && stream
                ? <video ref={self} autoPlay playsInline muted className="self-video" />
                : <Avatar user={u} size={isMe ? 88 : 96} />}
              <span className="call-name">{isMe ? 'You' : u?.name}{isMe && !mic && <MicOff size={13} />}</span>
            </div>
          )
        })}
      </div>
      {waiting.length > 0 && <p className="call-waiting">Not in the call yet: {waiting.map((id) => db.users[id]?.name).join(', ')}</p>}
      {error && <p className="call-error">{error}</p>}
      <p className="call-note">Early version: you can see who is on the call. Live audio and video between phones is coming next.</p>
      <div className="call-controls">
        <button className={cn('call-btn', !mic && 'off')} onClick={() => setMic(!mic)} aria-label={mic ? 'Mute' : 'Unmute'} aria-pressed={!mic}>{mic ? <Mic size={22} /> : <MicOff size={22} />}</button>
        {video && <button className={cn('call-btn', !cam && 'off')} onClick={() => setCam(!cam)} aria-label={cam ? 'Turn camera off' : 'Turn camera on'} aria-pressed={!cam}>{cam ? <Video size={22} /> : <VideoOff size={22} />}</button>}
        <button className="call-btn end" onClick={() => leaveCall(trip.id)} aria-label="Leave call"><PhoneOff size={22} /></button>
      </div>
      <span className="sr-only">{me?.name}</span>
    </div>
  )
}
