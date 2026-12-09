// A trip's full card in a dialog, with the right action for where you stand
// (ask to join, pending, in the crew, not eligible, full, or already happened).
import { Send, MessageCircle, Bookmark, Share2, Flag as FlagIcon, Images, Lock, Hourglass, Users } from 'lucide-react'
import { Modal, ReportDialog, MoreMenu, shareTrip } from './kit.jsx'
import { TripCard } from './bits.jsx'
import { Button } from './ui.jsx'
import { useState } from 'react'
import { useNav } from '../nav.js'
import { useDb, me, isFull, isPast, eligibility, myRequest, requestJoin, isSaved, toggleSave, toast } from '../store.js'

export default function TripSheet({ tripId, onClose }) {
  const db = useDb()
  const nav = useNav()
  const [reporting, setReporting] = useState(false)
  const trip = db.trips[tripId]
  if (!trip) return <Modal title="Trip not found" onClose={onClose}><p className="muted">This trip was removed or the link is wrong.</p></Modal>

  const user = me(db)
  const member = trip.members.includes(db.meId)
  const req = myRequest(trip.id, db)
  const reason = eligibility(user, trip)
  const saved = isSaved(trip.id, db)

  let action
  if (isPast(trip)) action = <Button onClick={() => { onClose(); nav.openAlbum(trip.id) }} disabled={!trip.photos?.length}><Images size={16} />{trip.photos?.length ? 'See the trip photos' : 'This trip has ended'}</Button>
  else if (member) action = <Button onClick={() => { onClose(); nav.openChat(trip.id) }}><MessageCircle size={16} />Open the crew chat</Button>
  else if (req?.status === 'pending') action = <Button disabled><Hourglass size={16} />Request sent</Button>
  else if (req?.status === 'declined') action = <Button disabled>Not this time</Button>
  else if (reason) action = <Button disabled><Lock size={16} />{reason}</Button>
  else if (isFull(trip)) action = <Button disabled><Users size={16} />This crew is full</Button>
  else action = <Button onClick={() => { requestJoin(trip.id); toast(`Request sent to join ${trip.destination}`, 'send') }}><Send size={16} />Ask to join</Button>

  return (
    <>
      <Modal onClose={onClose} size="sheet" className="trip-sheet" footer={<>
        <Button variant="outline" size="icon" aria-label={saved ? 'Remove from saved' : 'Save trip'} aria-pressed={saved}
          onClick={() => toast(toggleSave(trip.id) ? 'Saved. Find it in My trips.' : 'Removed from saved', 'check')}>
          <Bookmark size={17} fill={saved ? 'currentColor' : 'none'} />
        </Button>
        <Button variant="outline" size="icon" aria-label="Share invite link" onClick={() => shareTrip(trip, db)}><Share2 size={17} /></Button>
        {trip.ownerId !== db.meId && <MoreMenu items={[{ label: 'Report this trip', icon: FlagIcon, danger: true, onClick: () => setReporting(true) }]} />}
        <div className="grow" />
        {action}
      </>}>
        <button className="icon-btn sheet-close" onClick={onClose} aria-label="Close">×</button>
        <TripCard trip={trip} db={db} detailed />
      </Modal>
      {reporting && <ReportDialog target={{ type: 'trip', id: trip.id, userId: trip.ownerId, label: `this ${trip.destination} trip` }} onClose={() => setReporting(false)} />}
    </>
  )
}
