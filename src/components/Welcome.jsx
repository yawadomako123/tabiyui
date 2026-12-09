import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Layers, MessageCircle, ShieldCheck, ArrowRight, Lightbulb, Wallet, ListChecks, Timer, BadgeCheck, Heart, X as XIcon } from 'lucide-react'
import { APP_NAME } from '../config.js'
import { Button, Logo, cn } from './ui.jsx'

// A three-step intro, shown once per person the first time they reach the app.
const key = (userId) => `tabiyui-welcome-${userId}`
export const welcomeSeen = (userId) => { try { return !!localStorage.getItem(key(userId)) } catch { return true } }

const STEPS = [
  {
    title: 'Find your travel crew',
    text: 'Swipe through trips people are planning. Swipe right to ask to join, or post your own and let travelers come to you.',
    art: (
      <div className="wl-art wl-cards">
        <span className="wl-card wl-card-back" />
        <span className="wl-card wl-card-mid" />
        <span className="wl-card wl-card-front"><Layers size={26} /></span>
        <span className="wl-pill wl-no"><XIcon size={16} /></span>
        <span className="wl-pill wl-yes"><Heart size={16} /></span>
      </div>
    ),
    extra: [[Lightbulb, 'No dates yet? Share a trip idea and see who is in.']],
  },
  {
    title: 'Plan it together',
    text: "Once you're in, the crew gets its own chat. Call, plan each day, split costs and share photos, all in one place.",
    art: (
      <div className="wl-art wl-orbit">
        <span className="wl-center"><MessageCircle size={28} /></span>
        <span className="wl-dot wl-d1"><ListChecks size={16} /></span>
        <span className="wl-dot wl-d2"><Wallet size={16} /></span>
        <span className="wl-dot wl-d3"><Heart size={16} /></span>
      </div>
    ),
    extra: [[ListChecks, 'Shared checklist and itinerary'], [Wallet, 'Who paid what, and who owes whom']],
  },
  {
    title: 'Travel with people you can trust',
    text: 'Everyone verifies with a selfie and an ID. Send your trip details home in one tap, and set a check-in when you meet someone new.',
    art: (
      <div className="wl-art wl-shield">
        <span className="wl-ring" />
        <span className="wl-center"><ShieldCheck size={30} /></span>
        <span className="wl-dot wl-d1"><BadgeCheck size={16} /></span>
        <span className="wl-dot wl-d2"><Timer size={16} /></span>
      </div>
    ),
    extra: [[BadgeCheck, 'Every traveler is verified'], [Timer, 'Check-in timer for first meetups']],
  },
]

export default function Welcome({ userId, onDone }) {
  const [i, setI] = useState(0)
  const last = i === STEPS.length - 1
  const done = () => { try { localStorage.setItem(key(userId), '1') } catch {} onDone() }
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') done()
      if (e.key === 'ArrowRight') setI((n) => Math.min(STEPS.length - 1, n + 1))
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // Swipe left and right on phones.
  const [x0, setX0] = useState(null)
  const s = STEPS[i]
  return createPortal(
    <div className="welcome" role="dialog" aria-modal="true" aria-label={`Welcome to ${APP_NAME}`}
      onTouchStart={(e) => setX0(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (x0 == null) return
        const dx = e.changedTouches[0].clientX - x0
        if (dx < -50) setI((n) => Math.min(STEPS.length - 1, n + 1))
        if (dx > 50) setI((n) => Math.max(0, n - 1))
        setX0(null)
      }}>
      <div className="welcome-box">
        <header className="welcome-head">
          <span className="brand"><Logo size={26} /><span>{APP_NAME}</span></span>
          {!last && <button className="welcome-skip" onClick={done}>Skip</button>}
        </header>
        <div className="welcome-step" key={i}>
          {s.art}
          <h2>{s.title}</h2>
          <p className="muted">{s.text}</p>
          <ul className="welcome-extra">
            {s.extra.map(([Icon, t]) => <li key={t}><Icon size={15} />{t}</li>)}
          </ul>
        </div>
        <footer className="welcome-foot">
          <div className="welcome-dots" role="tablist" aria-label="Steps">
            {STEPS.map((_, n) => <button key={n} role="tab" aria-selected={n === i} aria-label={`Step ${n + 1}`} className={cn(n === i && 'on')} onClick={() => setI(n)} />)}
          </div>
          {last
            ? <Button onClick={done}>Let's go<ArrowRight size={16} /></Button>
            : <Button onClick={() => setI(i + 1)}>Next<ArrowRight size={16} /></Button>}
        </footer>
      </div>
    </div>,
    document.body
  )
}
