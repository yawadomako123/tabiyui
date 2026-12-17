import { useState } from 'react'
import { Plane, PlaneLanding, BedDouble, Ticket, ExternalLink, Share2, Users, CarTaxiFront, CheckCircle2, Clock3, Pencil, Home, RotateCcw } from 'lucide-react'
import { Avatar, Badge, Button, Field, cn } from './ui.jsx'
import { nearestAirport } from '../airports.js'
import { flightLinks, stayLinks, activityLinks, hasAffiliate } from '../links.js'
import { setTravel, shareToChat, canChat, fmtArrive, toast } from '../store.js'
import { fmtDates } from './bits.jsx'
import { CrewVisas } from './Visa.jsx'
import { TripSafety } from './Safety.jsx'

// Group the crew by the airport they'd fly out of (or their city if we don't know one).
function departureGroups(trip, users, meId) {
  const groups = new Map()
  for (const id of trip.members) {
    const u = users[id]
    if (!u) continue
    const ap = nearestAirport(u.lat, u.lon)
    const key = ap?.code || (u.city || 'Unknown').toLowerCase()
    if (!groups.has(key)) groups.set(key, { key, airport: ap, city: ap?.city || u.city || 'Somewhere', people: [] })
    groups.get(key).people.push(u)
  }
  return [...groups.values()].sort((a, b) =>
    (b.people.some((p) => p.id === meId) - a.people.some((p) => p.id === meId)) || b.people.length - a.people.length)
}

// People landing within 2 hours of each other can share a ride from the airport.
function rideShares(trip, users) {
  const landed = trip.members
    .map((id) => ({ u: users[id], t: trip.travel?.[id] }))
    .filter((x) => x.u && x.t?.booked && x.t.arrive)
    .sort((a, b) => new Date(a.t.arrive) - new Date(b.t.arrive))
  const out = []
  let cur = []
  for (const x of landed) {
    if (cur.length && new Date(x.t.arrive) - new Date(cur[0].t.arrive) > 2 * 3600e3) { if (cur.length > 1) out.push(cur); cur = [] }
    cur.push(x)
  }
  if (cur.length > 1) out.push(cur)
  return out
}

const names = (list) => list.length <= 2 ? list.join(' and ') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`

export default function TravelPanel({ trip, db }) {
  const meId = db.meId
  const dest = { city: trip.destination, airport: nearestAirport(trip.destLat, trip.destLon) }
  const groups = departureGroups(trip, db.users, meId)
  const rides = rideShares(trip, db.users)
  const chatOpen = canChat(trip)
  const isLocal = (u) => {
    const ap = nearestAirport(u?.lat, u?.lon)
    return dest.airport ? ap?.code === dest.airport.code : (u?.city || '').toLowerCase() === dest.city.toLowerCase()
  }

  function share(group) {
    const link = flightLinks({ fromCity: group.city, fromCode: group.airport?.code, toCity: dest.city, toCode: dest.airport?.code, start: trip.start, end: trip.end, adults: group.people.length })[0]
    const ok = shareToChat(trip.id, `Flights from ${group.city} to ${dest.city} for ${fmtDates(trip.start, trip.end).split(' · ')[0]}. Let's pick one together: ${link.url}`)
    toast(ok ? 'Shared in the crew chat' : 'The chat opens once someone joins', ok ? 'message' : 'info')
  }

  return (
    <div className="travel">
      <CrewVisas trip={trip} db={db} />
      <section className="tp-section">
        <div className="tp-head">
          <span className="tp-icon"><Plane size={16} /></span>
          <div>
            <h3>Flights</h3>
            <p className="muted small">Grouped by where everyone flies from{dest.airport ? `, all landing at ${dest.airport.code}` : ''}.</p>
          </div>
        </div>
        <div className="tp-groups">
          {groups.map((g) => {
            const mine = g.people.some((p) => p.id === meId)
            const others = g.people.filter((p) => p.id !== meId).map((p) => p.name)
            const local = (dest.airport && g.airport?.code === dest.airport.code) || (!dest.airport && g.city.toLowerCase() === dest.city.toLowerCase())
            if (local) {
              return (
                <div key={g.key} className={cn('tp-group', mine && 'mine')}>
                  <div className="tp-route">
                    <span className="code">{g.airport?.code || g.city}</span>
                    <Badge variant="success">Already there</Badge>
                    {mine && <Badge variant="primary" className="ml-auto">You</Badge>}
                  </div>
                  <div className="tp-people">
                    <div className="members">{g.people.map((p) => <Avatar key={p.id} user={p} size={26} ring />)}</div>
                    <span className="small">{names(g.people.map((p) => p.id === meId ? 'You' : p.name))} live{g.people.length === 1 && !mine ? 's' : ''} in {g.city}</span>
                  </div>
                  <p className="tp-tip"><Users size={14} />No flight needed. Locals can meet the crew at the airport and show them around.</p>
                </div>
              )
            }
            const links = flightLinks({ fromCity: g.city, fromCode: g.airport?.code, toCity: dest.city, toCode: dest.airport?.code, start: trip.start, end: trip.end, adults: g.people.length })
            return (
              <div key={g.key} className={cn('tp-group', mine && 'mine')}>
                <div className="tp-route">
                  <span className="code">{g.airport?.code || g.city.slice(0, 3).toUpperCase()}</span>
                  <span className="route-line"><Plane size={14} /></span>
                  <span className="code">{dest.airport?.code || dest.city.slice(0, 3).toUpperCase()}</span>
                  {mine && <Badge variant="primary" className="ml-auto">Your group</Badge>}
                </div>
                <div className="tp-people">
                  <div className="members">{g.people.map((p) => <Avatar key={p.id} user={p} size={26} ring />)}</div>
                  <span className="small">From {g.city} · {g.people.length} traveler{g.people.length > 1 ? 's' : ''}</span>
                </div>
                {mine && others.length > 0 && <p className="tp-tip"><Users size={14} />You and {names(others)} fly from the same place. Book the same flight and leave together.</p>}
                <div className="tp-links">
                  {links.map((l) => <a key={l.label} className="btn btn-outline btn-sm" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}<ExternalLink size={13} /></a>)}
                  {mine && chatOpen && <Button size="sm" variant="ghost" onClick={() => share(g)}><Share2 size={14} />Share in chat</Button>}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="tp-section">
        <div className="tp-head">
          <span className="tp-icon"><PlaneLanding size={16} /></span>
          <div>
            <h3>Arrivals</h3>
            <p className="muted small">Add your flight once it's booked so the crew can meet at the airport.</p>
          </div>
        </div>
        {rides.map((r, i) => (
          <p key={i} className="tp-tip ride"><CarTaxiFront size={15} />{names(r.map((x) => x.u.id === meId ? 'you' : x.u.name))} land within 2 hours of each other. Share a ride from the airport.</p>
        ))}
        <ul className="arrivals">
          {trip.members.map((id) => {
            const u = db.users[id]; const t = trip.travel?.[id]
            if (!u) return null
            return (
              <li key={id}>
                <Avatar user={u} size={30} />
                <div className="grow min0">
                  <span className="strong">{id === meId ? 'You' : u.name}<span className="muted small"> · from {u.city}</span></span>
                  <span className="muted small">{t?.booked ? `${t.flight || 'Flight booked'}${t.arrive ? ` · lands ${fmtArrive(t.arrive)}` : ''}` : 'Still looking for flights'}</span>
                </div>
                {t?.booked ? <CheckCircle2 size={18} className="ok" /> : <Clock3 size={18} className="muted" />}
              </li>
            )
          })}
        </ul>
        {!isLocal(db.users[meId]) && <MyFlight trip={trip} mine={trip.travel?.[meId]} />}
      </section>

      <TripSafety trip={trip} />

      <section className="tp-section">
        <div className="tp-head">
          <span className="tp-icon"><BedDouble size={16} /></span>
          <div>
            <h3>Stay together</h3>
            <p className="muted small">Searches for {trip.groupSize} people, {fmtDates(trip.start, trip.end)}.</p>
          </div>
        </div>
        <LinkGrid links={stayLinks({ place: trip.destination, start: trip.start, end: trip.end, adults: trip.groupSize })} />
      </section>

      <section className="tp-section">
        <div className="tp-head">
          <span className="tp-icon"><Ticket size={16} /></span>
          <div>
            <h3>Things to do</h3>
            <p className="muted small">Tours, tickets and experiences in {trip.destination}.</p>
          </div>
        </div>
        <LinkGrid links={activityLinks({ place: trip.destination, start: trip.start, end: trip.end })} />
      </section>

      <p className="muted xsmall tp-foot">
        Bookings happen on the partner's site; {`Tabiyui`} never takes payment.
        {hasAffiliate && ' Some links are partner links, and Tabiyui may earn a commission at no extra cost to you.'}
      </p>
    </div>
  )
}

function LinkGrid({ links }) {
  return (
    <div className="tp-grid">
      {links.map((l) => (
        <a key={l.label} className="tp-card" href={l.url} target="_blank" rel="noopener noreferrer">
          <span><span className="strong">{l.label}</span><span className="muted small">{l.hint}</span></span>
          <ExternalLink size={15} className="muted" />
        </a>
      ))}
    </div>
  )
}

function MyFlight({ trip, mine }) {
  const booked = !!mine?.booked
  const [editing, setEditing] = useState(!booked)
  const [confirmUndo, setConfirmUndo] = useState(false)
  const [flight, setFlight] = useState(mine?.flight || '')
  const [arrive, setArrive] = useState(mine?.arrive || `${trip.start}T12:00`)

  function unbook() {
    const before = mine
    setTravel(trip.id, null)
    setConfirmUndo(false); setEditing(true); setFlight(''); setArrive(`${trip.start}T12:00`)
    toast('Marked as not booked. The crew can see you still need a flight.', 'check', { label: 'Undo', run: () => { setTravel(trip.id, before); setEditing(false); setFlight(before.flight || ''); setArrive(before.arrive) } })
  }

  if (booked && !editing) {
    return (
      <div className="my-flight-card">
        <div className="mfc-head">
          <span className="mfc-icon"><Plane size={16} /></span>
          <div className="grow min0">
            <span className="strong">Your flight is booked</span>
            <span className="muted small">{[mine.flight, mine.arrive && `lands ${fmtArrive(mine.arrive)}`].filter(Boolean).join(' · ') || 'No details added'}</span>
          </div>
          <CheckCircle2 size={18} className="ok" />
        </div>
        {confirmUndo ? (
          <div className="mfc-confirm">
            <span className="small">Mark your flight as <b>not booked</b>? The crew will see you're still looking.</span>
            <div className="row-actions">
              <Button size="sm" variant="destructive" onClick={unbook}><RotateCcw size={14} />Yes, not booked</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmUndo(false)}>Keep it</Button>
            </div>
          </div>
        ) : (
          <div className="row-actions">
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}><Pencil size={14} />Edit details</Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmUndo(true)}><RotateCcw size={14} />I haven't booked yet</Button>
          </div>
        )}
      </div>
    )
  }
  return (
    <form className="my-flight" onSubmit={(e) => { e.preventDefault(); setTravel(trip.id, { booked: true, flight: flight.trim(), arrive }); setEditing(false); toast(booked ? 'Flight details updated' : 'Your arrival is saved', 'check') }}>
      <div className="grid-2">
        <Field label="Flight number" hint="Optional">
          <input className="input" value={flight} onChange={(e) => setFlight(e.target.value.toUpperCase())} placeholder="e.g. KQ 512" maxLength={10} />
        </Field>
        <Field label="Landing time">
          <input className="input" type="datetime-local" value={arrive} onChange={(e) => setArrive(e.target.value)} />
        </Field>
      </div>
      <div className="row-actions">
        <Button size="sm" disabled={!arrive}><CheckCircle2 size={15} />{booked ? 'Save changes' : "I've booked my flight"}</Button>
        {booked && <Button size="sm" variant="ghost" type="button" onClick={() => { setEditing(false); setFlight(mine.flight || ''); setArrive(mine.arrive) }}>Don't change</Button>}
      </div>
    </form>
  )
}
