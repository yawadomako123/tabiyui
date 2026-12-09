import { useState } from 'react'
import { CalendarDays, Plane, MessageCircle, Bookmark, Images, UserCheck, Trash2, ArrowLeft, Clock, Luggage, PartyPopper, LogOut, Hourglass } from 'lucide-react'
import SwipeDeck from '../components/SwipeDeck.jsx'
import { Members, PersonCard, Cover, fmtDates } from '../components/bits.jsx'
import { Avatar, Badge, Button, Empty, Flag, Progress, cn } from '../components/ui.jsx'
import { countryName } from '../config.js'
import { useDb, requestsFor, myRequest, isFull, canChat, spotsLeft, decideRequest, deleteTrip, leaveTrip, toast, isPast, savedTrips, toggleSave } from '../store.js'
import { useNav } from '../nav.js'
import { AddPhotosButton } from '../components/Album.jsx'

export default function MyTrips({ openChat, goDiscover, goPost, initialReview }) {
  const db = useDb()
  const nav = useNav()
  const [tab, setTab] = useState('hosting')
  const [reviewing, setReviewing] = useState(initialReview || null)
  const meId = db.meId
  const hosting = Object.values(db.trips).filter((t) => t.ownerId === meId && !isPast(t)).sort((a, b) => b.createdAt - a.createdAt)
  const joining = Object.values(db.trips).filter((t) => t.ownerId !== meId && !isPast(t) && (t.members.includes(meId) || myRequest(t.id, db)))
  const saved = savedTrips(db)
  const past = Object.values(db.trips).filter((t) => isPast(t) && t.members.includes(meId)).sort((a, b) => b.end.localeCompare(a.end))

  if (reviewing && db.trips[reviewing]) return <ReviewRequests db={db} trip={db.trips[reviewing]} back={() => setReviewing(null)} openChat={openChat} />

  return (
    <div className="page">
      <header className="page-head">
        <h1>My trips</h1>
        <p className="muted">Trips you're hosting and the ones you've asked to join.</p>
      </header>
      <div className="tabs-list" role="tablist">
        <button role="tab" aria-selected={tab === 'hosting'} className={cn(tab === 'hosting' && 'on')} onClick={() => setTab('hosting')}>Hosting <span className="count">{hosting.length}</span></button>
        <button role="tab" aria-selected={tab === 'joining'} className={cn(tab === 'joining' && 'on')} onClick={() => setTab('joining')}>Joining <span className="count">{joining.length}</span></button>
        <button role="tab" aria-selected={tab === 'saved'} className={cn(tab === 'saved' && 'on')} onClick={() => setTab('saved')}>Saved <span className="count">{saved.length}</span></button>
        <button role="tab" aria-selected={tab === 'past'} className={cn(tab === 'past' && 'on')} onClick={() => setTab('past')}>Past <span className="count">{past.length}</span></button>
      </div>

      {tab === 'saved' && (saved.length ? (
        <div className="trip-grid">
          {saved.map((t) => (
            <TripRow key={t.id} trip={t} db={db} status={isPast(t) ? <Badge>Ended</Badge> : isFull(t) ? <Badge>Full</Badge> : <Badge variant="success">{spotsLeft(t)} spots left</Badge>}>
              <div className="row-actions">
                <Button size="sm" onClick={() => nav.openTrip(t.id)}>View trip</Button>
                <Button size="sm" variant="ghost" className="ml-auto" onClick={() => toggleSave(t.id)}><Bookmark size={15} fill="currentColor" />Unsave</Button>
              </div>
            </TripRow>
          ))}
        </div>
      ) : (
        <Empty icon={Bookmark} title="No saved trips" text="Tap the bookmark on any trip to keep it here for later.">
          <Button onClick={goDiscover}>Discover trips</Button>
        </Empty>
      ))}

      {tab === 'past' && (past.length ? (
        <div className="trip-grid">
          {past.map((t) => (
            <TripRow key={t.id} trip={t} db={db} status={<Badge>{t.photos?.length || 0} photos</Badge>}>
              <div className="row-actions">
                <Button size="sm" onClick={() => nav.openAlbum(t.id)}><Images size={15} />Album</Button>
                <AddPhotosButton tripId={t.id} />
              </div>
            </TripRow>
          ))}
        </div>
      ) : (
        <Empty icon={Images} title="No past trips yet" text="After a trip, it moves here so the crew can share photos. Albums show on your profile." />
      ))}

      {tab === 'hosting' && (hosting.length ? (
        <div className="trip-grid">
          {hosting.map((t) => {
            const pending = requestsFor(t.id, db).filter((r) => r.status === 'pending')
            return (
              <TripRow key={t.id} trip={t} db={db}
                status={isFull(t) ? <Badge variant="success">Full</Badge> : pending.length ? <Badge variant="primary">{pending.length} new request{pending.length > 1 ? 's' : ''}</Badge> : <Badge>Open</Badge>}>
                <div className="row-actions">
                  {!isFull(t) && (
                    <Button size="sm" disabled={!pending.length} onClick={() => setReviewing(t.id)}>
                      <UserCheck size={15} />{pending.length ? `Review ${pending.length}` : 'No requests yet'}
                    </Button>
                  )}
                  <Button size="sm" variant={isFull(t) ? 'default' : 'outline'} disabled={!canChat(t)} onClick={() => openChat(t.id)}
                    title={canChat(t) ? '' : 'Opens when the first person joins'}>
                    <MessageCircle size={15} />Chat
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => openChat(t.id, 'travel')}><Plane size={15} />Getting there</Button>
                  <Button size="sm" variant="ghost" className="ml-auto danger" onClick={() => { if (confirm(`Delete your ${t.destination} trip? This can't be undone.`)) { deleteTrip(t.id); toast('Trip deleted', 'trash') } }} aria-label="Delete trip">
                    <Trash2 size={15} />
                  </Button>
                </div>
              </TripRow>
            )
          })}
        </div>
      ) : (
        <Empty icon={Luggage} title="You're not hosting any trips" text="Post a trip and let travelers swipe to join you.">
          <Button onClick={goPost}>Post a trip</Button>
        </Empty>
      ))}

      {tab === 'joining' && (joining.length ? (
        <div className="trip-grid">
          {joining.map((t) => {
            const req = myRequest(t.id, db)
            const inCrew = t.members.includes(meId)
            const status = inCrew ? 'in' : req?.status
            return (
              <TripRow key={t.id} trip={t} db={db} status={<Status s={status} />}>
                <div className="row-actions">
                  <span className="host-mini"><Avatar user={db.users[t.ownerId]} size={22} />Hosted by {db.users[t.ownerId]?.name}</span>
                  {inCrew && <Button size="sm" className="ml-auto" onClick={() => openChat(t.id)}><MessageCircle size={15} />Chat</Button>}
                  {inCrew && <Button size="sm" variant="outline" onClick={() => openChat(t.id, 'travel')}><Plane size={15} />Getting there</Button>}
                  {inCrew && <Button size="sm" variant="ghost" onClick={() => { if (confirm(`Leave the ${t.destination} trip?`)) leaveTrip(t.id) }} aria-label="Leave trip"><LogOut size={15} /></Button>}
                </div>
              </TripRow>
            )
          })}
        </div>
      ) : (
        <Empty icon={Clock} title="No requests yet" text="Swipe right on trips in Discover to ask to join.">
          <Button onClick={goDiscover}>Discover trips</Button>
        </Empty>
      ))}
    </div>
  )
}

function TripRow({ trip, db, status, children }) {
  return (
    <div className="card trip-row">
      <Cover trip={trip} className="row-cover">
        <Flag code={trip.country} size={18} />
      </Cover>
      <div className="row-body">
        <div className="row-top">
          <div>
            <div className="row-title">{trip.destination}</div>
            <div className="muted small">{countryName(trip.country)}</div>
          </div>
          {status}
        </div>
        <div className="muted small meta"><CalendarDays size={14} />{fmtDates(trip.start, trip.end)}</div>
        <div className="row-progress">
          <Members trip={trip} users={db.users} size={26} />
          <div className="grow">
            <Progress value={trip.members.length} max={trip.groupSize} />
            <div className="muted xsmall">{trip.members.length} of {trip.groupSize} travelers</div>
          </div>
        </div>
        {children}
      </div>
    </div>
  )
}

function Status({ s }) {
  const map = {
    pending: ['Pending', 'warning'], accepted: ['Accepted', 'success'], in: ['In the crew', 'success'],
    declined: ['Not this time', 'secondary'], full: ['Trip filled up', 'secondary'],
  }
  const [label, v] = map[s] || ['', 'secondary']
  return <Badge variant={v}>{label}</Badge>
}

function ReviewRequests({ db, trip, back, openChat }) {
  const pending = requestsFor(trip.id, db).filter((r) => r.status === 'pending')
  return (
    <div className="page page-deck">
      <header className="page-head">
        <Button variant="ghost" size="sm" onClick={back} className="back-btn"><ArrowLeft size={16} />My trips</Button>
        <h1>Requests for {trip.destination}</h1>
        <div className="review-progress">
          <Progress value={trip.members.length} max={trip.groupSize} />
          <span className="muted small">{trip.members.length} of {trip.groupSize} · {spotsLeft(trip)} spot{spotsLeft(trip) === 1 ? '' : 's'} left</span>
          {canChat(trip) && <Button size="sm" variant="outline" onClick={() => openChat(trip.id)}><MessageCircle size={15} />Chat</Button>}
        </div>
      </header>
      <SwipeDeck
        items={isFull(trip) ? [] : pending}
        rightLabel="Accept"
        leftLabel="Pass"
        onSwipe={(r, dir) => decideRequest(r.id, dir === 'right')}
        renderCard={(r) => <PersonCard user={db.users[r.userId]} trip={trip} db={db} />}
        empty={isFull(trip) ? (
          <Empty icon={PartyPopper} title="Your crew is complete" text="Everyone's in. Time to plan.">
            <Button onClick={() => openChat(trip.id)}><MessageCircle size={16} />Open crew chat</Button>
          </Empty>
        ) : (
          <Empty icon={Hourglass} title="You're all caught up" text={`${spotsLeft(trip)} spot${spotsLeft(trip) === 1 ? '' : 's'} left. We'll let you know when someone new asks to join.`}>
            {canChat(trip) && <Button onClick={() => openChat(trip.id)}><MessageCircle size={16} />Open crew chat</Button>}
          </Empty>
        )}
      />
      <p className="deck-hint muted small">Swipe right to accept, left to pass.</p>
    </div>
  )
}
