// Trip photo albums: a grid of everyone's photos, a viewer, and an "Add photos" button for crew members.
import { useState } from 'react'
import { ImagePlus, Images, CalendarDays, Play } from 'lucide-react'
import { Modal, MediaImg, Lightbox, UserLink } from './kit.jsx'
import { Avatar, Button, Empty, Flag } from './ui.jsx'
import { Members, fmtDates } from './bits.jsx'
import { saveMedia } from '../media.js'
import { readImage, readVideo } from '../lib.js'
import { useDb, addTripPhotos, toast } from '../store.js'

export const fmtDur = (d) => `${Math.floor(d / 60)}:${String(d % 60).padStart(2, '0')}`

export function PhotoGrid({ trip, db, limit, onOpen }) {
  const photos = [...(trip.photos || [])].sort((a, b) => a.createdAt - b.createdAt)
  const shown = limit ? photos.slice(0, limit) : photos
  const more = photos.length - shown.length
  return (
    <div className={'photo-grid' + (limit ? ' photo-grid-' + Math.min(limit, shown.length) : '')}>
      {shown.map((p, i) => (
        <button key={p.id} className="photo-cell" onClick={(e) => { e.stopPropagation(); onOpen(i) }} aria-label={p.caption || 'Open photo'}>
          {p.type === 'video' ? <MediaImg src={p.posterSrc} mediaId={p.poster} alt={p.caption || 'Video'} /> : <MediaImg src={p.src} mediaId={p.mediaId} alt={p.caption || ''} />}
          {p.type === 'video' && <span className="photo-video"><Play size={14} fill="currentColor" />{p.duration ? fmtDur(p.duration) : ''}</span>}
          {more > 0 && i === shown.length - 1 && <span className="photo-more">+{more}</span>}
        </button>
      ))}
    </div>
  )
}

export function AddPhotosButton({ tripId, size = 'sm', variant = 'outline', label = 'Add photos & videos' }) {
  const [busy, setBusy] = useState(false)
  async function onFiles(e) {
    const files = [...(e.target.files || [])].slice(0, 12)
    e.target.value = ''
    if (!files.length) return
    setBusy(true)
    const items = []
    for (const f of files) {
      try {
        if (f.type.startsWith('video/')) {
          const v = await readVideo(f)
          items.push({ type: 'video', mediaId: await saveMedia(v.blob), poster: await saveMedia(v.poster), duration: v.duration })
        } else items.push({ mediaId: await saveMedia(await readImage(f, 1400, 1400)) })
      } catch (err) {
        console.error(err)
        toast(err.message || `Couldn't add ${f.name}`, 'x')
      }
    }
    if (items.length) {
      addTripPhotos(tripId, items)
      const vids = items.filter((i) => i.type === 'video').length, pics = items.length - vids
      toast(`Added ${[pics && `${pics} photo${pics > 1 ? 's' : ''}`, vids && `${vids} video${vids > 1 ? 's' : ''}`].filter(Boolean).join(' and ')} to the album`, 'check')
    }
    setBusy(false)
  }
  return (
    <label className={`btn btn-${variant} btn-${size}`} aria-disabled={busy}>
      <ImagePlus size={15} />{busy ? 'Uploading…' : label}
      <input type="file" accept="image/*,video/*" multiple hidden onChange={onFiles} disabled={busy} />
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
