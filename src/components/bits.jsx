import { CalendarDays, Wallet, Users, MapPin, Sparkles, Navigation, Plane, Bookmark, ShieldCheck, Venus, Lightbulb } from 'lucide-react'
import { Verified, UserLink } from './kit.jsx'
import { useNav } from '../nav.js'
import { countryName, BUDGETS } from '../config.js'
import { spotsLeft, vibeMatch, isSaved, toggleSave, toast, isPast, countdown } from '../store.js'
import { TripVisa } from './Visa.jsx'
import { Avatar, Flag, VibeChips, Badge } from './ui.jsx'
import { closestInTrip, nearLine, km, tierFor, fmtKm } from '../geo.js'

export function fmtDates(start, end) {
  const s = new Date(start + 'T00:00'), e = new Date(end + 'T00:00')
  const o = { month: 'short', day: 'numeric' }
  const nights = Math.max(1, Math.round((e - s) / 864e5))
  return `${s.toLocaleDateString(undefined, o)} – ${e.toLocaleDateString(undefined, o)} · ${nights} night${nights > 1 ? 's' : ''}`
}
export const budgetLabel = (id) => BUDGETS.find((b) => b.id === id)?.label ?? id

export function Members({ trip, users, size = 28 }) {
  return (
    <div className="members">
      {trip.members.map((id) => <Avatar key={id} user={users[id]} size={size} ring />)}
      {Array.from({ length: spotsLeft(trip) }).map((_, i) => <span key={i} className="avatar avatar-empty" style={{ width: size, height: size }} />)}
    </div>
  )
}

export function Cover({ trip, children, className = '' }) {
  const style = trip.photo
    ? { backgroundImage: `linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.55)),url(${trip.photo})` }
    : { background: trip.cover }
  return <div className={'cover ' + className} style={style}>{children}</div>
}

export function TripCard({ trip, db, detailed }) {
  const { openUser } = useNav()
  const owner = db.users[trip.ownerId]
  const saved = isSaved(trip.id, db)
  const meUser = db.users[db.meId]
  const match = vibeMatch(meUser, trip, db)
  const near = closestInTrip(meUser, trip, db.users)
  const line = nearLine(near)
  const close = near && near.tier <= 2
  return (
    <div className="trip-card">
      <Cover trip={trip} className="trip-cover">
        <div className="cover-badges">
          <Badge variant="glass"><Sparkles size={12} /> {match}% vibe match</Badge>
          {close && <Badge variant="glass"><Navigation size={12} /> Near you</Badge>}
          {trip.womenOnly && <Badge variant="glass"><Venus size={12} /> Women only</Badge>}
          {!isPast(trip) && trip.ownerId !== db.meId && (
            <button className="save-btn" aria-label={saved ? 'Remove from saved' : 'Save trip'} aria-pressed={saved}
              onClick={(e) => { e.stopPropagation(); toast(toggleSave(trip.id) ? 'Saved. Find it in My trips.' : 'Removed from saved', 'check') }}>
              <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
        <div className="cover-title">
          <Flag code={trip.country} size={22} />
          <h2>{trip.destination}</h2>
          <p>{countryName(trip.country)}</p>
        </div>
      </Cover>
      <div className="trip-body">
        <div className="meta-row">
          <span><CalendarDays size={15} />{fmtDates(trip.start, trip.end)}{countdown(trip) && <b className="countdown">{countdown(trip)}</b>}</span>
          <span><Wallet size={15} />{budgetLabel(trip.budget)}</span>
          {(trip.ageMin || trip.ageMax) && <span><ShieldCheck size={15} />Ages {trip.ageMin || 18}–{trip.ageMax || '99'}</span>}
        </div>
        <div className="meta-row">
          <Members trip={trip} users={db.users} />
          <span className="spots"><Users size={15} />{spotsLeft(trip)} of {trip.groupSize} spots left</span>
        </div>
        <TripVisa trip={trip} user={meUser} detailed={detailed} />
        {line && (
          <div className={'near ' + (close ? 'near-close' : '')}>
            {close ? <Navigation size={15} /> : <Plane size={15} />}
            <span>{line}{close ? '. You could meet up before and fly out together.' : '. Meet the crew at the destination.'}</span>
          </div>
        )}
        <VibeChips ids={trip.vibes} />
        {trip.description && <p className="desc">{trip.description}</p>}
        <button type="button" className="host" onClick={(e) => { e.stopPropagation(); openUser(owner.id) }}>
          <Avatar user={owner} size={36} />
          <div>
            <div className="strong host-name">{owner?.name}, {owner?.age}<Verified user={owner} /></div>
            <div className="muted small">Host · {owner?.city} · See profile</div>
          </div>
        </button>
      </div>
    </div>
  )
}

// A sample trip: no host, can't be joined. Swiping right starts your own trip with these details.
export function SampleCard({ trip, db }) {
  const meUser = db.users[db.meId]
  const match = vibeMatch(meUser, trip, db)
  return (
    <div className="trip-card sample-card">
      <Cover trip={trip} className="trip-cover">
        <div className="cover-badges">
          <Badge variant="glass"><Lightbulb size={12} /> Sample trip</Badge>
          <Badge variant="glass"><Sparkles size={12} /> {match}% vibe match</Badge>
        </div>
        <div className="cover-title">
          <Flag code={trip.country} size={22} />
          <h2>{trip.destination}</h2>
          <p>{countryName(trip.country)}</p>
        </div>
      </Cover>
      <div className="trip-body">
        <div className="meta-row">
          <span><CalendarDays size={15} />{fmtDates(trip.start, trip.end)}</span>
          <span><Wallet size={15} />{budgetLabel(trip.budget)}</span>
          <span><Users size={15} />Crew of {trip.groupSize}</span>
        </div>
        <TripVisa trip={trip} user={meUser} />
        <VibeChips ids={trip.vibes} />
        {trip.description && <p className="desc">{trip.description}</p>}
        <div className="sample-note">
          <Lightbulb size={16} />
          <span><b>Nobody is hosting this yet.</b> It's an example to inspire you. Swipe right to post it as your own trip and find a crew.</span>
        </div>
      </div>
    </div>
  )
}

export function PersonCard({ user, trip, db }) {
  const match = vibeMatch(user, { vibes: trip.vibes, ownerId: trip.ownerId }, db)
  const meUser = db.users[db.meId]
  const d = km(meUser, user), tier = tierFor(meUser, user)
  const where = tier === 0 ? 'Lives near you' : tier === 1 ? `Same country as you, ${fmtKm(d)} away` : d != null ? `${fmtKm(d)} from you` : null
  return (
    <div className="trip-card">
      <Cover trip={trip} className="person-cover">
        <Badge variant="glass"><Sparkles size={12} /> {match}% vibe match</Badge>
        <Avatar user={user} size={104} ring />
        <h2>{user.name}, {user.age}<Verified user={user} size={18} /></h2>
        <p><MapPin size={14} /> {user.city}</p>
      </Cover>
      <div className="trip-body">
        {where && <div className={'near ' + (tier <= 2 ? 'near-close' : '')}>{tier <= 2 ? <Navigation size={15} /> : <Plane size={15} />}<span>{where}</span></div>}
        {user.bio && <p className="desc">{user.bio}</p>}
        <VibeChips ids={user.vibes || []} />
        <p className="muted small">Wants to join your {trip.destination} trip · <UserLink user={user}>See full profile</UserLink></p>
      </div>
    </div>
  )
}
