import { useEffect, useState } from 'react'
import { ShieldCheck, Send, Timer, CheckCircle2, Plus, MessageSquare, Share2, AlertTriangle, Phone } from 'lucide-react'
import { useDb, activeCheckin, startCheckin, extendCheckin, endCheckin, tripShareText, toast } from '../store.js'
import { useNav } from '../nav.js'
import { Button, cn } from './ui.jsx'

const fmtTime = (ms) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
const digits = (phone) => (phone || '').replace(/[^\d]/g, '')

// Re-render every 20 seconds so "due in" and "overdue" stay current.
function useTick() {
  const [, set] = useState(0)
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), 20000); return () => clearInterval(t) }, [])
}

// Send where you're going, when and who with to your emergency contact (WhatsApp, text or any app).
export function ShareTripWithContact({ trip }) {
  const db = useDb()
  const nav = useNav()
  const contact = db.users[db.meId]?.emergency
  if (!contact?.phone) {
    return (
      <div className="safety-row">
        <Send size={18} className="muted" />
        <span className="grow small"><span className="strong">Send your trip details home</span><span className="muted block">Add an emergency contact first, then send them this trip in one tap.</span></span>
        <Button size="sm" variant="outline" onClick={() => nav.go('profile')}>Add contact</Button>
      </div>
    )
  }
  const text = tripShareText(trip, db)
  const phone = digits(contact.phone)
  async function other() {
    try {
      if (navigator.share) return await navigator.share({ title: `My ${trip.destination} trip`, text })
    } catch (e) { if (e?.name === 'AbortError') return }
    try { await navigator.clipboard.writeText(text); toast('Trip details copied. Paste them in any app', 'check') } catch {}
  }
  return (
    <div className="stack-sm">
      <span className="strong small"><Send size={14} /> Send trip details to {contact.name}</span>
      <p className="muted small">Where you're going, your dates, your host, who's in the crew and your flight.</p>
      <div className="share-home">
        <a className="btn btn-outline btn-sm" href={`https://wa.me/${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageSquare size={15} />WhatsApp</a>
        <a className="btn btn-outline btn-sm" href={`sms:${contact.phone.replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(text)}`}><Send size={15} />Text</a>
        <Button size="sm" variant="ghost" onClick={other}><Share2 size={15} />Other</Button>
      </div>
    </div>
  )
}

const DURATIONS = [[30, '30 min'], [60, '1 hour'], [120, '2 hours'], [180, '3 hours']]

// Set a check-in timer before meeting people or heading out.
export function CheckinCard({ trip }) {
  const db = useDb()
  useTick()
  const c = activeCheckin(db)
  const [mins, setMins] = useState(60)
  const [note, setNote] = useState('')
  if (c) return <CheckinStatus c={c} />
  return (
    <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); startCheckin({ minutes: mins, note, tripId: trip?.id }); setNote(''); toast(`Check-in set for ${fmtTime(Date.now() + mins * 60000)}`, 'check') }}>
      <span className="strong small"><Timer size={14} /> Check-in timer</span>
      <p className="muted small">Meeting someone new or heading out? Set a time. If you haven't tapped "I'm safe" by then, we'll alert you, and again 20 minutes later, so you can reach your emergency contact.</p>
      <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={120} placeholder="Where to? e.g. Dinner with the crew" aria-label="Where are you going? Only you see this" />
      <div className="chips">
        {DURATIONS.map(([m, label]) => <button type="button" key={m} className={cn('chip', mins === m && 'on')} aria-pressed={mins === m} onClick={() => setMins(m)}>{label}</button>)}
      </div>
      <Button size="sm"><Timer size={15} />Start check-in</Button>
    </form>
  )
}

function CheckinStatus({ c, compact }) {
  const db = useDb()
  const contact = db.users[db.meId]?.emergency
  const late = Date.now() >= c.dueAt
  const left = Math.max(1, Math.round((c.dueAt - Date.now()) / 60000))
  return (
    <div className={cn('checkin', late && 'late', compact && 'compact')} role="status">
      {late ? <AlertTriangle size={18} /> : <Timer size={18} />}
      <span className="grow min0">
        <span className="strong">{late ? 'Time to check in' : `Check in by ${fmtTime(c.dueAt)}`}</span>
        <span className="small block ellipsis">{late ? 'Are you OK?' : left < 60 ? `${left} min left` : `${Math.floor(left / 60)} h ${left % 60} min left`}{c.note ? ` · ${c.note}` : ''}</span>
      </span>
      {late && contact?.phone && <a className="btn btn-outline btn-sm" href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}><Phone size={14} />Call {contact.name}</a>}
      <Button size="sm" variant="outline" onClick={() => extendCheckin(30)} aria-label="30 more minutes"><Plus size={14} />30 min</Button>
      <Button size="sm" onClick={() => { endCheckin(true); toast("Glad you're safe", 'check') }}><CheckCircle2 size={15} />I'm safe</Button>
    </div>
  )
}

// Shown at the top of every screen while a check-in is running.
export function CheckinBanner() {
  const db = useDb()
  useTick()
  const c = activeCheckin(db)
  if (!c) return null
  return <div className="checkin-banner"><CheckinStatus c={c} compact /></div>
}

// The "Stay safe" card in a trip's Travel tab.
export function TripSafety({ trip }) {
  return (
    <section className="tp-section stack">
      <div className="tp-head">
        <span className="tp-icon"><ShieldCheck size={16} /></span>
        <div><h3>Stay safe</h3><p className="muted small">Let someone at home know your plans.</p></div>
      </div>
      <ShareTripWithContact trip={trip} />
      <CheckinCard trip={trip} />
    </section>
  )
}
