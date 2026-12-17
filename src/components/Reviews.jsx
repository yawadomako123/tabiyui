// Travel buddy reviews (thumbs up/down after a trip) and profile badges.
import { useState } from 'react'
import {
  ThumbsUp, ThumbsDown, Star, BadgeCheck, Plane, Globe2, Compass, Crown, Heart, Camera, Users, Lock,
} from 'lucide-react'
import { Modal } from './kit.jsx'
import { Avatar, Button, cn } from './ui.jsx'
import { useDb, rateBuddy, myReview, reviewsOf, isPast, isVerified, followersOf } from '../store.js'

export function RateCrewDialog({ trip, onClose }) {
  const db = useDb()
  const others = trip.members.filter((m) => m !== db.meId)
  return (
    <Modal title={`How was ${trip.destination}?`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="stack-sm">
        <p className="muted small">Would you travel with them again? A thumbs up, with an optional note, shows on their profile. A thumbs down isn't shown, it only lowers their score.</p>
        <ul className="rate-list">
          {others.map((id) => <RateRow key={id} trip={trip} user={db.users[id]} review={myReview(trip.id, id, db)} />)}
        </ul>
      </div>
    </Modal>
  )
}

function RateRow({ trip, user, review }) {
  const [note, setNote] = useState(review?.note || '')
  if (!user) return null
  const set = (up) => rateBuddy(trip.id, user.id, up, note)
  return (
    <li>
      <div className="rate-head">
        <Avatar user={user} size={34} />
        <span className="grow min0 strong ellipsis">{user.name}</span>
        <button className={cn('thumb', review?.up === true && 'on up')} aria-pressed={review?.up === true} aria-label={`Thumbs up for ${user.name}`} onClick={() => set(true)}><ThumbsUp size={17} /></button>
        <button className={cn('thumb', review?.up === false && 'on down')} aria-pressed={review?.up === false} aria-label={`Thumbs down for ${user.name}`} onClick={() => set(false)}><ThumbsDown size={17} /></button>
      </div>
      {review?.up && (
        <input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} onBlur={() => note !== (review.note || '') && rateBuddy(trip.id, user.id, true, note)}
          placeholder={`What made ${user.name} great? (optional)`} />
      )}
      {review?.up === false && <p className="muted xsmall">Not shown on their profile. If something serious happened, report them from their profile.</p>}
    </li>
  )
}

export function ReviewSummary({ userId }) {
  const db = useDb()
  const list = reviewsOf(userId, db)
  if (!list.length) return null
  const ups = list.filter((r) => r.up)
  const pct = Math.round((ups.length / list.length) * 100)
  const notes = ups.filter((r) => r.note).sort((a, b) => b.createdAt - a.createdAt).slice(0, 5)
  return (
    <div className="card card-pad review-summary">
      <div className="review-score">
        <Star size={18} />
        <b>{pct}%</b>
        <span className="muted small">would travel together again · {list.length} review{list.length === 1 ? '' : 's'} from travel buddies</span>
      </div>
      {notes.length > 0 && (
        <ul className="review-notes">
          {notes.map((r) => (
            <li key={r.id}>
              <Avatar user={db.users[r.from]} size={26} />
              <div className="min0">
                <span className="small">"{r.note}"</span>
                <span className="muted xsmall block">{db.users[r.from]?.name || 'A travel buddy'}{db.trips[r.tripId] ? ` · ${db.trips[r.tripId].destination}` : ''}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// Badges are worked out from what someone has done on Tabiyui, nothing to claim.
const BADGES = [
  { id: 'verified', icon: BadgeCheck, label: 'Verified', how: 'Verify your identity', test: (s) => s.verified },
  { id: 'first', icon: Plane, label: 'First trip', how: 'Finish your first trip', test: (s) => s.pastTrips >= 1 },
  { id: 'explorer', icon: Compass, label: 'Explorer', how: 'Travel to 3 countries', test: (s) => s.countries >= 3 },
  { id: 'globe', icon: Globe2, label: 'Globetrotter', how: 'Travel to 5 countries', test: (s) => s.countries >= 5 },
  { id: 'host', icon: Users, label: 'Host', how: 'Host a trip with a crew', test: (s) => s.hosted >= 1 },
  { id: 'superhost', icon: Crown, label: 'Super host', how: 'Host 3 trips with a crew', test: (s) => s.hosted >= 3 },
  { id: 'favorite', icon: Heart, label: 'Crew favorite', how: 'Get 5 thumbs up', test: (s) => s.thumbs >= 5 },
  { id: 'memories', icon: Camera, label: 'Memory keeper', how: 'Share 10 trip photos', test: (s) => s.photos >= 10 },
]
export function badgeStats(userId, db) {
  const trips = Object.values(db.trips).filter((t) => t.members.includes(userId))
  const past = trips.filter((t) => isPast(t))
  return {
    verified: isVerified(db.users[userId], db),
    pastTrips: past.length,
    countries: new Set(past.map((t) => t.country)).size,
    hosted: trips.filter((t) => t.ownerId === userId && t.members.length > 1).length,
    thumbs: reviewsOf(userId, db).filter((r) => r.up).length,
    photos: trips.reduce((n, t) => n + (t.photos || []).filter((p) => p.userId === userId).length, 0),
    followers: followersOf(userId, db).length,
  }
}
export function Badges({ userId, self }) {
  const db = useDb()
  const s = badgeStats(userId, db)
  const earned = BADGES.filter((b) => b.test(s))
  const locked = self ? BADGES.filter((b) => !b.test(s)) : []
  if (!earned.length && !locked.length) return null
  return (
    <div className="card card-pad badges">
      <span className="label">Badges {self && <span className="muted xsmall">{earned.length} of {BADGES.length} earned</span>}</span>
      <ul className="badge-list">
        {earned.map((b) => <li key={b.id} className="badge-item earned" title={b.how}><span className="badge-ico"><b.icon size={18} /></span>{b.label}</li>)}
        {locked.map((b) => <li key={b.id} className="badge-item locked" title={b.how}><span className="badge-ico"><Lock size={14} /></span><span>{b.label}<span className="muted xsmall block">{b.how}</span></span></li>)}
      </ul>
    </div>
  )
}
