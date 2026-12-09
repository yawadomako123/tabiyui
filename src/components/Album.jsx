// Trip photo albums: a grid of everyone's photos, a viewer, and an "Add photos" button for crew members.
import { useState } from 'react'
import { ImagePlus, Images, CalendarDays, Play } from 'lucide-react'
import { Modal, MediaImg, Lightbox, UserLink } from './kit.jsx'
import { Avatar, Button, Empty, Flag } from './ui.jsx'
import { Members, fmtDates } from './bits.jsx'
import { saveMedia } from '../media.js'
import { readImage } from '../lib.js'
import { useDb, addTripPhotos, toast } from '../store.js'

export function PhotoGrid({ trip, db, limit, onOpen }) {
  const photos = [...(trip.photos || [])].sort((a, b) => a.createdAt - b.createdAt)
  const shown = limit ? photos.slice(0, limit) : photos
  const more = photos.length - shown.length
  return (
    <div className={'photo-grid' + (limit ? ' photo-grid-' + Math.min(limit, shown.length) : '')}>
      {shown.map((p, i) => (
        <button key={p.id} className="photo-cell" onClick={(e) => { e.stopPropagation(); onOpen(i) }} aria-label={p.caption || 'Open photo'}>
          <MediaImg src={p.src} mediaId={p.mediaId} alt={p.caption || ''} />
          {more > 0 && i === shown.length - 1 && <span className="photo-more">+{more}</span>}
        </button>
      ))}
    </div>
  )
}

export function AddPhotosButton({ tripId, size = 'sm', variant = 'outline' }) {
  const [busy, setBusy] = useState(false)
  async function onFiles(e) {
    const files = [...(e.target.files || [])].slice(0, 12)
    if (!files.length) return
    setBusy(true)
    const items = []
    for (const f of files) items.push({ mediaId: await saveMedia(await readImage(f, 1400, 1400)) })
    addTripPhotos(tripId, items)
    setBusy(false)
    toast(`Added ${items.length} photo${items.length > 1 ? 's' : ''} to the album`, 'check')
    e.target.value = ''
  }
  return (
    <label className={`btn btn-${variant} btn-${size}`} aria-disabled={busy}>
      <ImagePlus size={15} />{busy ? 'Adding…' : 'Add photos'}
      <input type="file" accept="image/*" multiple hidden onChange={onFiles} disabled={busy} />
    </label>
  )
}

// The full album for a trip, in a dialog.
export default function AlbumModal({ tripId, onClose }) {
  const db = useDb()
  const trip = db.trips[tripId]
  const [open, setOpen] = useState(null)
  const [play, setPlay] = useState(false)
  if (!trip) return null
  const photos = [...(trip.photos || [])].sort((a, b) => a.createdAt - b.createdAt)
  const member = trip.members.includes(db.meId)
  const host = db.users[trip.ownerId]
  return (
    <>
      <Modal onClose={onClose} size="lg" title={<span className="album-title"><Flag code={trip.country} size={18} />{trip.destination}</span>}>
        <div className="album-head">
          <div className="muted small"><CalendarDays size={14} />{fmtDates(trip.start, trip.end)}</div>
          <div className="album-crew">
            <Avatar user={host} size={26} />
            <span className="small">Hosted by <UserLink user={host} /></span>
            <Members trip={{ ...trip, groupSize: trip.members.length }} users={db.users} size={24} />
          </div>
          {photos.length > 1 && <Button size="sm" onClick={() => setPlay(true)}><Play size={14} />Play memories</Button>}
          {member && <AddPhotosButton tripId={trip.id} />}
        </div>
        {photos.length
          ? <PhotoGrid trip={trip} db={db} onOpen={setOpen} />
          : <Empty icon={Images} title="No photos yet" text={member ? 'Add the first photos from this trip.' : 'The crew hasn\'t shared photos yet.'} />}
      </Modal>
      {open != null && <Lightbox photos={photos} index={open} users={db.users} onClose={() => setOpen(null)} />}
      {play && <Lightbox photos={photos} index={0} users={db.users} autoplay title={`${trip.destination} · ${new Date(trip.start + 'T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`} onClose={() => setPlay(false)} />}
    </>
  )
}
