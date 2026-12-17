// Stories: full-screen photos and videos from crews who went to a place, opened from a swipe card.
// Tap the right side for the next one, the left side to go back; photos move on after 5 seconds.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Heart, Volume2, VolumeX, MessageCircle, Send } from 'lucide-react'
import { ShareMoment } from './ShareMoment.jsx'
import { CommentsSheet } from './Comments.jsx'
import { MediaView } from './kit.jsx'
import { Avatar, Flag, cn } from './ui.jsx'
import { useNav } from '../nav.js'
import { isBlockedPair, isPast, commentsOf, likesOf, likedByMe, toggleLike } from '../store.js'

// Photos and videos from this destination first, then from the same country; newest first.
export function momentsFor(trip, db) {
  if (!trip?.country) return []
  const dest = (trip.destination || '').toLowerCase()
  const trips = Object.values(db.trips).filter((t) => t.photos?.length && isPast(t) && t.country === trip.country
    && !isBlockedPair(db.meId, t.ownerId, db))
  const rank = (t) => (t.destination.toLowerCase() === dest ? 0 : 1)
  return trips.sort((a, b) => rank(a) - rank(b) || b.start.localeCompare(a.start))
    .flatMap((t) => [...t.photos].sort((a, b) => (b.type === 'video') - (a.type === 'video') || a.createdAt - b.createdAt).map((p) => ({ p, trip: t })))
    .filter(({ p }) => !isBlockedPair(db.meId, p.userId, db))
    .slice(0, 40)
}

export function Stories({ items, db, title, onClose }) {
  const nav = useNav()
  const [i, setI] = useState(0)
  const [muted, setMuted] = useState(true)
  const [paused, setPaused] = useState(false)
  const [burst, setBurst] = useState(0)
  const [commenting, setCommenting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const sheet = commenting || sharing
  const vid = useRef(null)
  const cur = items[i]
  const next = () => (i < items.length - 1 ? setI(i + 1) : onClose())
  const prev = () => setI(Math.max(0, i - 1))

  useEffect(() => {
    if (!cur || cur.p.type === 'video' || paused || sheet) return
    const t = setTimeout(next, 5000)
    return () => clearTimeout(t)
  }, [i, paused, sheet])
  useEffect(() => {
    const onKey = (e) => {
      if (sheet) return // a sheet is open
      if (!['ArrowRight', 'ArrowLeft', 'Escape'].includes(e.key)) return
      e.stopImmediatePropagation()
      if (e.key === 'ArrowRight') next()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  useEffect(() => {
    const v = vid.current
    if (!v) return
    v.muted = muted
    v.onended = next
    if (sheet) v.pause?.(); else v.play?.().catch(() => {})
  }, [i, muted, sheet])

  if (!cur) return null
  const { p, trip } = cur
  const by = db.users[p.userId]
  const liked = likedByMe(trip.id, p.id, db)
  const likes = likesOf(trip.id, p.id, db).length
  const stop = (e) => e.stopPropagation()

  return createPortal(
    <div className="stories" onPointerDown={stop} onPointerMove={stop} onPointerUp={stop} onClick={stop} role="dialog" aria-label={title}>
      <div className="stories-frame">
        <div className="stories-bars">
          {items.map((it, k) => (
            <span key={it.p.id + k} className={cn(k < i && 'done')}>
              {k === i && <i className={cn((paused || sheet) && 'paused')} style={{ animationDuration: p.type === 'video' ? `${p.duration || 15}s` : '5s' }} key={i} />}
            </span>
          ))}
        </div>
        <div className="stories-head">
          <Avatar user={by} size={32} ring />
          <div className="grow min0">
            <span className="strong">{by?.name || 'Traveler'}</span>
            <span className="xsmall stories-sub"><Flag code={trip.country} size={12} />{trip.destination} · {new Date(trip.start + 'T00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
          </div>
          {p.type === 'video' && <button className="stories-icon" onClick={() => setMuted(!muted)} aria-label={muted ? 'Sound on' : 'Sound off'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>}
          <button className="stories-icon" onClick={onClose} aria-label="Close"><X size={22} /></button>
        </div>
        <div className="stories-media" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}
          onDoubleClick={() => { if (!liked) toggleLike(trip.id, p.id); setBurst((n) => n + 1) }}>
          <MediaView key={p.id} item={p} className="stories-img" videoRef={vid} muted={muted} autoPlay />
          <button className="stories-tap left" onClick={prev} aria-label="Previous" />
          <button className="stories-tap right" onClick={next} aria-label="Next" />
          {burst > 0 && <Heart key={burst} className="reel-burst" size={90} fill="currentColor" />}
        </div>
        <div className="stories-foot">
          {p.caption ? <p>{p.caption}</p> : <p className="muted-light">{trip.members.length} travelled together</p>}
          <button className={cn('rail-btn', liked && 'on')} onClick={() => toggleLike(trip.id, p.id)} aria-label={liked ? 'Unlike' : 'Like'}><Heart size={24} fill={liked ? 'currentColor' : 'none'} /><span>{likes || ''}</span></button>
          <button className="rail-btn" onClick={() => setCommenting(true)} aria-label="Comments"><MessageCircle size={24} /><span>{commentsOf(trip.id, db).length || ''}</span></button>
          <button className="rail-btn" onClick={() => setSharing(true)} aria-label="Share"><Send size={22} /></button>
          <button className="stories-album" onClick={() => { onClose(); nav.openAlbum(trip.id) }}>See album</button>
        </div>
      </div>
      {commenting && <CommentsSheet trip={trip} onClose={() => setCommenting(false)} />}
      {sharing && <ShareMoment trip={trip} photo={p} db={db} onClose={() => setSharing(false)} />}
    </div>,
    document.body
  )
}
