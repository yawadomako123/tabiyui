// Everyone is verified before they can use the app.
// Free version: Google account + live selfie doing a random pose + photo of a government ID,
// checked by a person. Later this can be swapped for an automatic ID check (KYC) provider.
import { useEffect, useRef, useState } from 'react'
import { ShieldCheck, Camera, IdCard, Check, RefreshCw, Hourglass, LogOut, Lock, Upload, CircleAlert } from 'lucide-react'
import { POSES, ID_TYPES, APP_NAME } from '../config.js'
import { saveMedia } from '../media.js'
import { readImage } from '../lib.js'
import { signOut } from '../auth.js'
import { useDb, submitVerification, verificationOf, toast } from '../store.js'
import { Button, Field, GoogleIcon, cn } from '../components/ui.jsx'
import AlertsPrompt from '../components/AlertsPrompt.jsx'

export default function Verify() {
  const db = useDb()
  const v = verificationOf(db.meId, db)
  const [retry, setRetry] = useState(false)
  if (v.status === 'pending') return <Pending />
  if (v.status === 'rejected' && !retry) return <Rejected note={v.note} onRetry={() => setRetry(true)} />
  return <Steps />
}

function Shell({ children }) {
  return (
    <div className="page page-narrow page-welcome verify">
      {children}
      <Button variant="ghost" size="sm" className="verify-signout" onClick={signOut}><LogOut size={14} />Sign out</Button>
    </div>
  )
}

function Steps() {
  const [pose] = useState(() => POSES[Math.floor(Math.random() * POSES.length)])
  const [selfie, setSelfie] = useState(null)
  const [idType, setIdType] = useState('national')
  const [idPhoto, setIdPhoto] = useState(null)
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const ready = selfie && idPhoto && consent

  async function submit() {
    setBusy(true)
    try {
      const [selfieId, idId] = await Promise.all([saveMedia(selfie, { private: true }), saveMedia(idPhoto, { private: true })])
      submitVerification({ selfieId, idId, idType, pose })
    } catch (e) {
      console.error(e)
      toast("Couldn't upload your photos. Check your connection and try again.", 'x')
      setBusy(false)
    }
  }

  return (
    <Shell>
      <header className="page-head">
        <span className="verify-icon"><ShieldCheck size={22} /></span>
        <h1>Verify it's really you</h1>
        <p className="muted">Everyone on {APP_NAME} is checked by a person before they can join or host a trip. It takes about two minutes.</p>
      </header>

      <ol className="v-steps">
        <li className="v-step done">
          <span className="v-num"><Check size={15} /></span>
          <div className="grow"><h3>Google account</h3><p className="muted small">Your email is confirmed by Google.</p></div>
          <GoogleIcon size={18} />
        </li>

        <li className={cn('v-step', selfie && 'done')}>
          <span className="v-num">{selfie ? <Check size={15} /> : 2}</span>
          <div className="grow">
            <h3>Live selfie</h3>
            <p className="muted small">Take a selfie while you <strong>{pose.toLowerCase()}</strong>. The random pose proves it's a live photo, not one taken from somewhere else.</p>
            <SelfieCapture value={selfie} onChange={setSelfie} pose={pose} />
          </div>
        </li>

        <li className={cn('v-step', idPhoto && 'done')}>
          <span className="v-num">{idPhoto ? <Check size={15} /> : 3}</span>
          <div className="grow">
            <h3>Photo of your ID</h3>
            <p className="muted small">We check that the name, photo and date of birth match your profile and selfie.</p>
            <div className="seg" role="radiogroup" aria-label="ID type">
              {ID_TYPES.map((t) => <button key={t.id} type="button" role="radio" aria-checked={idType === t.id} className={cn(idType === t.id && 'on')} onClick={() => setIdType(t.id)}>{t.label}</button>)}
            </div>
            {idPhoto
              ? <div className="v-preview"><img src={idPhoto} alt="Your ID" /><Button size="sm" variant="outline" onClick={() => setIdPhoto(null)}><RefreshCw size={14} />Retake</Button></div>
              : <label className="btn btn-outline btn-md v-upload"><Upload size={16} />Upload or take a photo
                  <input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) setIdPhoto(await readImage(f, 1400, 1400)) }} /></label>}
          </div>
        </li>
      </ol>

      <div className="card card-pad stack-sm">
        <p className="small privacy"><Lock size={15} />Your selfie and ID are private. Only our safety team sees them, other travelers never do. Other people only see a verified tick on your profile.</p>
        <label className="check-row"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />I agree to {APP_NAME} checking these photos to confirm who I am.</label>
      </div>
      <Button size="lg" disabled={!ready || busy} onClick={submit}><ShieldCheck size={17} />{busy ? 'Sending…' : 'Submit for review'}</Button>
    </Shell>
  )
}

function SelfieCapture({ value, onChange, pose }) {
  const video = useRef(null)
  const [stream, setStream] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream])

  async function start() {
    setError('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 720, height: 720 }, audio: false })
      setStream(s)
      requestAnimationFrame(() => { if (video.current) video.current.srcObject = s })
    } catch {
      setError("We couldn't open your camera. Allow camera access, or take the selfie with your phone camera below.")
    }
  }
  function snap() {
    const el = video.current
    const c = document.createElement('canvas')
    const size = Math.min(el.videoWidth, el.videoHeight)
    c.width = c.height = Math.min(720, size)
    const ctx = c.getContext('2d')
    ctx.translate(c.width, 0); ctx.scale(-1, 1)
    ctx.drawImage(el, (el.videoWidth - size) / 2, (el.videoHeight - size) / 2, size, size, 0, 0, c.width, c.height)
    onChange(c.toDataURL('image/jpeg', 0.85))
    stream.getTracks().forEach((t) => t.stop()); setStream(null)
  }

  if (value) return <div className="v-preview"><img src={value} alt="Your selfie" className="round-img" /><Button size="sm" variant="outline" onClick={() => { onChange(null); start() }}><RefreshCw size={14} />Retake</Button></div>
  if (stream) return (
    <div className="v-camera">
      <video ref={video} autoPlay playsInline muted />
      <span className="v-pose">{pose}</span>
      <Button onClick={snap}><Camera size={16} />Take selfie</Button>
    </div>
  )
  return (
    <div className="stack-sm">
      <Button variant="outline" onClick={start}><Camera size={16} />Open camera</Button>
      {error && <p className="hint"><CircleAlert size={14} /> {error}</p>}
      {error && <label className="btn btn-ghost btn-sm"><Upload size={14} />Take with phone camera
        <input type="file" accept="image/*" capture="user" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange(await readImage(f, 720, 720)) }} /></label>}
    </div>
  )
}

function Pending() {
  return (
    <Shell>
      <div className="card card-pad verify-wait">
        <span className="verify-icon pulse"><Hourglass size={22} /></span>
        <h1>We're checking your photos</h1>
        <p className="muted">A member of our safety team compares your selfie with your ID. This usually takes less than a day, and we'll notify you as soon as you're in.</p>
        <ul className="muted small v-list">
          <li><Check size={14} />Google account confirmed</li>
          <li><Check size={14} />Selfie received</li>
          <li><Check size={14} />ID received</li>
        </ul>
        <AlertsPrompt showOn text="Turn on alerts so we can tell you the moment you're verified, even if Tabiyui is closed." />
      </div>
    </Shell>
  )
}

function Rejected({ note, onRetry }) {
  return (
    <Shell>
      <div className="card card-pad verify-wait">
        <span className="verify-icon warn"><IdCard size={22} /></span>
        <h1>Let's try that again</h1>
        <p className="muted">We couldn't confirm your identity from those photos{note ? `: ${note}` : '.'} Make sure your face and the whole ID are clear and well lit.</p>
        <Button onClick={onRetry}><RefreshCw size={16} />Try again</Button>
      </div>
    </Shell>
  )
}
