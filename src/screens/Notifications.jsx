import { useState } from 'react'
import { Bell, BellRing, CheckCheck, UserPlus, MessageCircle, Check, X, Users, Plane, Phone, ShieldCheck, Send, Share, Stamp, CalendarClock, ThumbsUp, Heart, Lightbulb, Rocket, Timer } from 'lucide-react'
import { Avatar, Button, Empty, cn } from '../components/ui.jsx'
import { useNav } from '../nav.js'
import { useDb, myNotifications, markAllNotifsRead, markNotifRead, isRemote, toast } from '../store.js'
import { pushSupport, pushActive, enablePush } from '../push.js'

const ICONS = { request: Send, accepted: Check, declined: X, joined: Users, message: MessageCircle, follow: UserPlus, newTrip: Plane, call: Phone, verified: ShieldCheck, visa: Stamp, tripSoon: CalendarClock, rateCrew: ThumbsUp, review: ThumbsUp, dreamTrip: Heart, ideaInterest: Lightbulb, ideaTrip: Rocket, checkin: Timer }

function ago(t) {
  const s = Math.round((Date.now() - t) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function Notifications({ goRequests }) {
  const db = useDb()
  const nav = useNav()
  const list = myNotifications(db)
  const unread = list.filter((n) => !n.read).length
  const [perm, setPerm] = useState(() => typeof Notification === 'undefined' ? 'unsupported' : Notification.permission)
  const [busy, setBusy] = useState(false)
  const [, rerender] = useState(0)
  const support = pushSupport()
  const remote = isRemote()

  async function turnOn() {
    setBusy(true)
    try {
      setPerm(remote ? await enablePush(db.meId) : await Notification.requestPermission())
      if (remote && Notification.permission === 'granted') toast('Alerts are on for this phone', 'check')
    } catch (e) {
      console.error(e)
      toast("Couldn't turn on alerts. Please try again.", 'x')
    }
    setBusy(false); rerender((x) => x + 1)
  }

  function open(n) {
    markNotifRead(n.id)
    if (n.type === 'request') return goRequests()
    if (n.type === 'visa') return nav.openVisa()
    if (n.type === 'ideaInterest') return nav.openIdeas()
    if (n.type === 'checkin') return
    if (['message', 'joined', 'accepted', 'call', 'tripSoon', 'rateCrew'].includes(n.type) && db.trips[n.tripId]?.members.includes(db.meId)) return nav.openChat(n.tripId)
    if (n.tripId && db.trips[n.tripId]) return nav.openTrip(n.tripId)
    if (['follow', 'review'].includes(n.type) && n.fromId) return nav.openUser(n.type === 'review' ? db.meId : n.fromId)
  }

  return (
    <div className="page page-narrow">
      <header className="page-head row-head">
        <div>
          <h1>Notifications</h1>
          <p className="muted">{unread ? `${unread} new` : "You're all caught up"}</p>
        </div>
        {unread > 0 && <Button variant="outline" size="sm" onClick={markAllNotifsRead}><CheckCheck size={15} />Mark all read</Button>}
      </header>

      {support === 'needs-install' && (
        <div className="callout">
          <Share size={16} />
          <span>To get alerts on iPhone, tap <b>Share</b> then <b>Add to Home Screen</b>, and open Tabiyui from there.</span>
        </div>
      )}
      {support === 'ready' && perm !== 'denied' && !(perm === 'granted' && (pushActive() || remote === false)) && (
        <div className="callout">
          <BellRing size={16} />
          <span>Get an alert on this phone, even when Tabiyui is closed, when someone messages your crew, calls, or wants to join your trip.</span>
          <Button size="sm" disabled={busy} onClick={turnOn}>{busy ? 'Turning on…' : 'Turn on'}</Button>
        </div>
      )}
      {perm === 'denied' && <p className="muted small">Alerts are blocked for Tabiyui. You can allow them in your browser's or phone's settings for this site.</p>}

      {list.length ? (
        <div className="card notif-list">
          {list.map((n) => {
            const Icon = ICONS[n.type] || Bell
            const who = db.users[n.fromId]
            return (
              <button key={n.id} className={cn('notif', !n.read && 'unread')} onClick={() => open(n)}>
                <span className="notif-avatar">
                  {who ? <Avatar user={who} size={40} /> : <span className="tp-icon"><Icon size={18} /></span>}
                  {who && <span className="notif-badge"><Icon size={11} /></span>}
                </span>
                <span className="grow min0">
                  <span className="notif-text">{n.text}</span>
                  <span className="muted xsmall">{ago(n.createdAt)}</span>
                </span>
                {!n.read && <span className="notif-dot" aria-label="Unread" />}
              </button>
            )
          })}
        </div>
      ) : <Empty icon={Bell} title="No notifications yet" text="Join requests, crew updates, messages and new trips from people you follow show up here." />}
    </div>
  )
}
