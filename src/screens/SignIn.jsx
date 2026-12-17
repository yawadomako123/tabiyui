import { useState } from 'react'
import { ShieldCheck, Users, MessageCircle, Loader2, Info } from 'lucide-react'
import { APP_NAME, APP_MEANING } from '../config.js'
import { signInWithGoogle, devPreviewSignIn, authConfigured } from '../auth.js'
import { Button, GoogleIcon, Logo, Avatar, Flag } from '../components/ui.jsx'
import { useDb } from '../store.js'
import { fmtDates } from '../components/bits.jsx'

export default function SignIn({ invite }) {
  const db = useDb()
  const invTrip = invite?.trip && db.trips[invite.trip]
  const invUser = invite?.user && db.users[invite.user]
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function go() {
    setError('')
    if (!authConfigured) {
      setError("Google sign-in isn't connected yet. Add your Supabase keys to the .env file to turn it on.")
      return
    }
    setBusy(true)
    try { await signInWithGoogle() } catch { setError('Something went wrong signing in with Google. Please try again.'); setBusy(false) }
  }

  return (
    <div className="signin">
      <div className="signin-art" aria-hidden="true">
        <div className="signin-art-inner">
          <div className="float-card fc-1"><span className="dot" style={{ background: '#f97316' }} />Dubai · 3 spots left</div>
          <div className="float-card fc-2"><span className="dot" style={{ background: '#0ea5e9' }} />Zanzibar · 92% match</div>
          <div className="float-card fc-3"><span className="dot" style={{ background: '#8b5cf6' }} />Tokyo · crew chat open</div>
          <h2>Don't travel alone.<br />Travel together.</h2>
          <p>Post the trip you're dreaming of. Swipe on trips other people are planning. Meet your crew before you fly.</p>
        </div>
      </div>

      <div className="signin-panel">
        <div className="signin-box">
          <Logo size={44} />
          <h1>{APP_NAME}</h1>
          <p className="muted jp">{APP_MEANING}</p>
          <p className="signin-lede">Find people going where you're going.</p>
          {invTrip && (
            <div className="invite-card">
              <Avatar user={db.users[invTrip.ownerId]} size={36} />
              <span className="min0"><span className="strong">{db.users[invTrip.ownerId]?.name} invited you to {invTrip.destination}</span><span className="muted small">{fmtDates(invTrip.start, invTrip.end)}</span></span>
              <Flag code={invTrip.country} size={18} />
            </div>
          )}
          {!invTrip && invUser && (
            <div className="invite-card"><Avatar user={invUser} size={36} /><span className="strong">See {invUser.name}'s trips and follow them</span></div>
          )}
          {invite && !invTrip && !invUser && <p className="notice"><Info size={15} />Sign in to open the link you were sent.</p>}

          <Button variant="outline" size="lg" className="w-full google" onClick={go} disabled={busy}>
            {busy ? <Loader2 size={18} className="spin" /> : <GoogleIcon />}
            Continue with Google
          </Button>
          {error && <p className="notice"><Info size={15} />{error}</p>}

          {import.meta.env.DEV && (
            <button className="link-btn" onClick={devPreviewSignIn}>Preview without signing in (local only)</button>
          )}

          <ul className="signin-points">
            <li><Users size={16} />Swipe on trips and pick your crew</li>
            <li><MessageCircle size={16} />Group chat opens the moment someone joins</li>
            <li><ShieldCheck size={16} />Everyone is verified with Google, a live selfie and an ID</li>
          </ul>
          <p className="fine muted">By continuing you agree to our <a href="/terms" target="_blank" rel="noreferrer">Terms</a> and <a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a>, and to travel kindly and respect your crew.</p>
        </div>
      </div>
    </div>
  )
}
