import { useState } from 'react'
import { CalendarDays, Wallet, Users, MapPin, Sparkles, Navigation, Plane, Bookmark, ShieldCheck, Venus, Lightbulb, Play } from 'lucide-react'
import { Stories, momentsFor } from './Stories.jsx'
import { Verified, UserLink, MediaImg } from './kit.jsx'
import { useNav } from '../nav.js'
import { countryName, BUDGETS, vibe } from '../config.js'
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

// Three-letter code for the ticket, e.g. "Accra" -> "ACC", "New York" -> "NYO".
const code3 = (name = '') => {
  const w = name.normalize('NFD').replace(/[^A-Za-z ]/g, '').trim().split(/\s+/).filter(Boolean)
  const c = w.length > 1 ? w[0][0] + w[1].slice(0, 2) : (w[0] || '???').slice(0, 3)
  return c.toUpperCase().padEnd(3, '·')
}
const shortDate = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
const nightsOf = (t) => Math.max(1, Math.round((new Date(t.end + 'T00:00') - new Date(t.start + 'T00:00')) / 864e5))

// Every vibe, wrapped onto as many lines as needed (a sideways-scrolling row would fight the swipe).
// On short cards only the first three show, with a "+N" for the rest.
function PassVibes({ ids = [] }) {
  const list = ids.map(vibe).filter(Boolean)
  if (!list.length) return null
  return (
    <div className="pass-vibes">
      {list.map((v, i) => { const Icon = v.icon; return <span key={v.id} className={'chip chip-sm' + (i >= 3 ? ' pass-vibe-extra' : '')}><Icon size={12} strokeWidth={2} />{v.label}</span> })}
      {list.length > 3 && <span className="chip chip-sm pass-vibe-more">+{list.length - 3}</span>}
    </div>
  )
}

// The Discover card: a boarding pass. Photo on the ticket, a torn perforation, then the stub with
// every detail in its own labelled box. It always fits the card: nothing scrolls or hides underneath.
export function PassCard({ trip, db, mode }) {
  const { openUser } = useNav()
  const [stories, setStories] = useState(false)
  const moments = momentsFor(trip, db)
  const meUser = db.users[db.meId]
  const owner = trip.sample ? null : db.users[trip.ownerId]
  const match = vibeMatch(meUser, trip, db)
  const near = trip.sample ? null : closestInTrip(meUser, trip, db.users)
  const dist = km(meUser, { lat: trip.destLat, lon: trip.destLon })
  const saved = !trip.sample && isSaved(trip.id, db)
  const soon = countdown(trip)
  const from = meUser?.city ? code3(meUser.city) : 'YOU'
  const where = near && near.tier <= 2 ? (near.tier === 0 ? 'lives near you' : near.tier === 1 ? 'in your country' : `${fmtKm(near.km)} from you`) : null
  const nearText = where && (near.isHost ? `Host · ${where}` : `${near.user.name} (crew) ${where}`)
  return (
    <article className={'pass' + (trip.sample ? ' pass-sample' : '')}>
      <Cover trip={trip} className="pass-cover">
        <div className="pass-top">
          <span className={'pass-pill' + (mode === 'match' ? ' on' : '')}><Sparkles size={12} />{match}% match</span>
          {dist != null && <span className={'pass-pill' + (mode === 'nearby' ? ' on' : '')}><Navigation size={12} />{dist < 60 ? 'Near you' : fmtKm(dist)}</span>}
          {trip.womenOnly && <span className="pass-pill"><Venus size={12} />Women only</span>}
          {trip.sample && <span className="pass-pill pass-pill-sample"><Lightbulb size={12} />Sample</span>}
          {!trip.sample && !isPast(trip) && trip.ownerId !== db.meId && (
            <button className="save-btn" aria-label={saved ? 'Remove from saved' : 'Save trip'} aria-pressed={saved}
              onClick={(e) => { e.stopPropagation(); toast(toggleSave(trip.id) ? 'Saved. Find it in My trips.' : 'Removed from saved', 'check') }}>
              <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>
        {moments.length > 0 && (
          <button className="pass-moments" onClick={(e) => { e.stopPropagation(); setStories(true) }} aria-label={`See ${moments.length} moments from travelers`}>
            <span className="pass-moments-ring"><MediaImg src={moments[0].p.type === 'video' ? moments[0].p.posterSrc : moments[0].p.src} mediaId={moments[0].p.type === 'video' ? moments[0].p.poster : moments[0].p.mediaId} alt="" /></span>
            <span><Play size={11} fill="currentColor" />{moments.length} moment{moments.length > 1 ? 's' : ''}</span>
          </button>
        )}
        <div className="pass-title">
          <div className="pass-route" aria-hidden="true"><span>{from}</span><i /><Plane size={14} /><i /><span>{code3(trip.destination)}</span></div>
          <h2>{trip.destination}</h2>
          <p><Flag code={trip.country} size={16} />{countryName(trip.country)}</p>
        </div>
      </Cover>
      <div className="pass-tear" aria-hidden="true" />
      <div className="pass-stub">
        <dl className="pass-grid">
          <div><dt>Depart</dt><dd>{shortDate(trip.start)}</dd></div>
          <div><dt>Nights</dt><dd>{nightsOf(trip)}</dd></div>
          <div><dt>{soon?.startsWith('In ') ? 'Leaves in' : 'Leaves'}</dt><dd className="pass-accent">{soon ? soon.replace('In ', '') : shortDate(trip.start)}</dd></div>
          <div><dt>Budget</dt><dd>{budgetLabel(trip.budget)}</dd></div>
          <div><dt>Crew</dt><dd>{trip.sample ? trip.groupSize : `${trip.members.length}/${trip.groupSize}`}</dd></div>
          <div><dt>{trip.sample ? 'Host' : 'Spots'}</dt><dd>{trip.sample ? 'You?' : spotsLeft(trip)}</dd></div>
        </dl>
        <TripVisa trip={trip} user={meUser} />
        <PassVibes ids={trip.vibes} />
        {trip.description && <p className="pass-desc">{trip.description}</p>}
        <div className="pass-foot">
          {trip.sample ? (
            <span className="pass-sample-note"><Lightbulb size={15} /><span><b>Nobody's hosting this yet.</b> Swipe right to make it your trip.</span></span>
          ) : (
            <>
              <button type="button" className="pass-host" onClick={(e) => { e.stopPropagation(); openUser(owner.id) }}>
                <Avatar user={owner} size={34} />
                <span className="min0">
                  <span className="strong host-name">{owner?.name}{owner?.age ? `, ${owner.age}` : ''}<Verified user={owner} /></span>
                  <span className="muted xsmall pass-host-sub">{nearText || `Host · ${owner?.city || 'Traveler'}`}</span>
                </span>
              </button>
              <Members trip={trip} users={db.users} size={24} />
            </>
          )}
        </div>
      </div>
      {stories && <Stories items={moments} db={db} title={`Moments from ${trip.destination}`} onClose={() => setStories(false)} />}
    </article>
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
