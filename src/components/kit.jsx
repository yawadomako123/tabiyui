// Shared pieces used across screens: dialogs, verified badge, follow button, report/block menu, photo viewer.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, BadgeCheck, MoreHorizontal, Flag as FlagIcon, Ban, UserPlus, UserCheck, ChevronLeft, ChevronRight, Share2, Play, Pause } from 'lucide-react'
import { Avatar, Button, Field, cn } from './ui.jsx'
import { REPORT_REASONS } from '../config.js'
import { useMedia } from '../media.js'
import { useNav, shareLink, inviteUrl } from '../nav.js'
import { useDb, isVerified, isFollowing, follow, unfollow, report, blockUser, toast } from '../store.js'

export function Modal({ open = true, onClose, title, children, footer, size = 'md', className }) {
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    const prev = document.activeElement
    ref.current?.focus()
    return () => { window.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [open])
  if (!open) return null
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={cn('modal', `modal-${size}`, className)} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1} ref={ref}>
        {title && (
          <header className="modal-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={18} /></button>
          </header>
        )}
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>,
    document.body
  )
}

export function Verified({ user, size = 15 }) {
  const db = useDb()
  if (!isVerified(user, db)) return null
  return <BadgeCheck size={size} className="verified" aria-label="Verified" />
}

// A person's name that opens their profile, with the verified tick.
export function UserLink({ user, className, children }) {
  const { openUser } = useNav()
  if (!user) return null
  return (
    <button type="button" className={cn('user-link', className)} onClick={(e) => { e.stopPropagation(); openUser(user.id) }}>
      {children || user.name}<Verified user={user} size={14} />
    </button>
  )
}

export function FollowButton({ userId, size = 'sm' }) {
  const db = useDb()
  if (!userId || userId === db.meId) return null
  const on = isFollowing(userId, db)
  return (
    <Button size={size} variant={on ? 'outline' : 'default'} onClick={(e) => { e.stopPropagation(); on ? unfollow(userId) : (follow(userId), toast(`Following ${db.users[userId]?.name}. You'll hear when they host a trip.`, 'bell')) }}>
      {on ? <><UserCheck size={14} />Following</> : <><UserPlus size={14} />Follow</>}
    </Button>
  )
}

// A photo or a video from an album. Videos loop silently unless controls are on.
export function MediaView({ item, className, controls = false, autoPlay = false, muted = true, videoRef }) {
  const url = useMedia(item.mediaId, item.src)
  const poster = useMedia(item.poster, item.posterSrc)
  if (item.type !== 'video') return <MediaImg src={item.src} mediaId={item.mediaId} alt={item.caption || ''} className={className} />
  if (!url) return <span className={cn('media-loading', className)} />
  return <video ref={videoRef} src={url} poster={poster || undefined} className={className} controls={controls} autoPlay={autoPlay} muted={muted} loop playsInline preload="metadata" />
}

export function MediaImg({ src, mediaId, alt = '', className, ...props }) {
  const url = useMedia(mediaId, src)
  if (!url) return <span className={cn('media-loading', className)} />
  return <img src={url} alt={alt} className={className} loading="lazy" {...props} />
}

// Full-screen photo viewer with arrows and keyboard navigation.
// autoplay: the "Play memories" slideshow, a slow zoom on each photo, looping.
export function Lightbox({ photos, index, onClose, users, autoplay = false, title }) {
  const [i, setI] = useState(index)
  const [playing, setPlaying] = useState(autoplay)
  const p = photos[i]
  useEffect(() => {
    if (!playing || photos.length < 2) return
    const t = setTimeout(() => setI((x) => (x + 1) % photos.length), 3800)
    return () => clearTimeout(t)
  }, [playing, i, photos.length])
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'ArrowRight') setI((x) => Math.min(photos.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [photos.length])
  if (!p) return null
  const u = users?.[p.userId]
  return createPortal(
    <div className={cn('lightbox', playing && 'lb-playing')} onClick={onClose}>
      <button className="lb-close icon-btn" onClick={onClose} aria-label="Close"><X size={20} /></button>
      {autoplay && <button className="lb-play icon-btn" onClick={(e) => { e.stopPropagation(); setPlaying((x) => !x) }} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>}
      {autoplay && title && <div className="lb-title">{title}</div>}
      {i > 0 && <button className="lb-nav lb-prev" onClick={(e) => { e.stopPropagation(); setI(i - 1) }} aria-label="Previous"><ChevronLeft size={26} /></button>}
      <figure onClick={(e) => e.stopPropagation()}>
        {p.type === 'video' ? <MediaView key={p.id} item={p} controls autoPlay muted={false} /> : <MediaImg key={playing ? p.id : undefined} src={p.src} mediaId={p.mediaId} alt={p.caption || ''} />}
        <figcaption>
          {u && <Avatar user={u} size={24} />}
          <span>{u && <strong>{u.name} </strong>}{p.caption}</span>
          <span className="lb-count">{i + 1} / {photos.length}</span>
        </figcaption>
      </figure>
      {i < photos.length - 1 && <button className="lb-nav lb-next" onClick={(e) => { e.stopPropagation(); setI(i + 1) }} aria-label="Next"><ChevronRight size={26} /></button>}
    </div>,
    document.body
  )
}

export function ReportDialog({ target, onClose }) {
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [alsoBlock, setAlsoBlock] = useState(target.type === 'user')
  function submit() {
    report({ targetType: target.type, targetId: target.id, reason, note: note.trim() })
    if (alsoBlock && target.userId) blockUser(target.userId)
    toast('Thanks. Our safety team will review this, and the person won\'t know it was you.', 'shield')
    onClose()
  }
  return (
    <Modal title={`Report ${target.label}`} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button disabled={!reason} onClick={submit}><FlagIcon size={15} />Send report</Button>
    </>}>
      <p className="muted small">Reports are confidential. If you're in danger right now, contact local emergency services first.</p>
      <div className="radio-list">
        {REPORT_REASONS.map((r) => (
          <label key={r} className={cn('radio-row', reason === r && 'on')}>
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} />{r}
          </label>
        ))}
      </div>
      <Field label="Anything else we should know?" hint="Optional">
        <textarea className="input" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" />
      </Field>
      {target.userId && (
        <label className="check-row"><input type="checkbox" checked={alsoBlock} onChange={(e) => setAlsoBlock(e.target.checked)} />Also block this person</label>
      )}
    </Modal>
  )
}

// "..." menu with share / report / block for a person or a trip.
export function MoreMenu({ items }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => !ref.current?.contains(e.target) && setOpen(false)
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  return (
    <div className="menu-wrap" ref={ref}>
      <button type="button" className="icon-btn" aria-label="More options" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}><MoreHorizontal size={18} /></button>
      {open && (
        <div className="menu" role="menu">
          {items.filter(Boolean).map((it) => (
            <button key={it.label} role="menuitem" className={cn('menu-item', it.danger && 'danger')} onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick() }}>
              <it.icon size={15} />{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function useSafetyMenu(user) {
  const [reporting, setReporting] = useState(null)
  const db = useDb()
  const items = !user || user.id === db.meId ? [] : [
    { label: 'Share profile', icon: Share2, onClick: async () => { const r = await shareLink({ title: user.name, text: `${user.name} on Tabiyui`, url: inviteUrl('u', user.id) }); if (r === 'copied') toast('Profile link copied', 'link') } },
    { label: `Report ${user.name}`, icon: FlagIcon, danger: true, onClick: () => setReporting({ type: 'user', id: user.id, userId: user.id, label: user.name }) },
    { label: `Block ${user.name}`, icon: Ban, danger: true, onClick: () => { if (confirm(`Block ${user.name}? You won't see each other's trips, profiles or messages.`)) { blockUser(user.id); toast(`${user.name} is blocked`, 'shield') } } },
  ]
  const dialog = reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />
  return { items, dialog, setReporting }
}

export async function shareTrip(trip, db) {
  const host = db.users[trip.ownerId]
  const r = await shareLink({ title: `${trip.destination} trip`, text: `Join ${host?.name}'s trip to ${trip.destination} on Tabiyui`, url: inviteUrl('trip', trip.id) })
  if (r === 'copied') toast('Invite link copied. Paste it anywhere.', 'link')
  if (r === 'failed') toast("Couldn't share that link", 'x')
}
