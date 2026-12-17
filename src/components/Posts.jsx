// Posts: travel videos and photos anyone can share (vlogs, food, stays, tips…). They show up in the
// Explore feed, on the person's profile, and open full screen. Every post is tagged with a place, so
// a video about Zanzibar leads straight to trips going there.
import { useEffect, useRef, useState } from 'react'
import {
  Heart, MessageCircle, Share2, Volume2, VolumeX, MapPin, Plane, Layers, Sparkles, X, Clapperboard, Images, ImagePlus,
  Video, Trash2, Flag as FlagIcon, Play, Copy, Loader2, ArrowLeft,
} from 'lucide-react'
import { CommentsSheet } from './Comments.jsx'
import { ShareMoment } from './ShareMoment.jsx'
import { MediaView, MediaImg, FollowButton, Verified, MoreMenu, Modal, ReportDialog } from './kit.jsx'
import CityPicker from './CityPicker.jsx'
import { Avatar, Button, Flag, Field, cn } from './ui.jsx'
import { useNav } from '../nav.js'
import { COVERS, countryName } from '../config.js'
import { readImage, readVideo, MAX_POST_VIDEO_SECONDS } from '../lib.js'
import { saveMedia } from '../media.js'
import {
  useDb, toast, isPast, isFull, isBlockedPair, postLikesOf, postLikedByMe, togglePostLike, postCommentsOf, deletePost, createPost,
  POST_TOPICS, POST_CAPTION_MAX, POST_PHOTOS_MAX,
} from '../store.js'

// ---------- shared by every reel ----------
// Plays a video only while it's on screen.
export function useInView(ref, threshold = 0.6) {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting && e.intersectionRatio >= threshold), { threshold: [0, threshold, 1] })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return inView
}

export function ReelVideo({ item, active, muted }) {
  const v = useRef(null)
  useEffect(() => {
    const el = v.current
    if (!el) return
    el.muted = muted
    if (active) el.play?.().catch(() => {}); else el.pause?.()
  }, [active, muted, v.current])
  return <MediaView item={item} className="reel-media" videoRef={v} muted={muted} />
}

export const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const topicLabel = (id) => POST_TOPICS.find((t) => t.id === id)?.label

function ago(t) {
  const s = Math.max(0, (Date.now() - t) / 1000)
  if (s < 3600) return `${Math.max(1, Math.floor(s / 60))}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}

// #hashtags stand out in captions.
function Caption({ text }) {
  const [open, setOpen] = useState(false)
  const parts = text.split(/(#[\p{L}\p{N}_]+)/u)
  return (
    <p className={cn('reel-caption', 'post-caption', open && 'open')} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}>
      {parts.map((p, k) => (p.startsWith('#') ? <b key={k} className="post-tag">{p}</b> : p))}
    </p>
  )
}

// ---------- one post, full screen ----------
export function PostReel({ postId, muted, setMuted }) {
  const db = useDb()
  const nav = useNav()
  const post = db.posts?.[postId]
  const ref = useRef(null)
  const track = useRef(null)
  const inView = useInView(ref)
  const [i, setI] = useState(0)
  const [burst, setBurst] = useState(0)
  const [commenting, setCommenting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const [reporting, setReporting] = useState(false)
  const lastTap = useRef(0)

  if (!post) return <div className="reel-inner reel-gone"><p>This post was removed.</p></div>
  const media = post.media
  const m = media[Math.min(i, media.length - 1)]
  const author = db.users[post.userId]
  const mine = post.userId === db.meId
  const likes = postLikesOf(post.id, db).length
  const liked = postLikedByMe(post.id, db)
  const comments = postCommentsOf(post.id, db)
  const place = post.place
  const openThere = place ? Object.values(db.trips).filter((t) => t.country === place.country && !isPast(t) && !isFull(t)
    && !t.members.includes(db.meId) && !isBlockedPair(db.meId, t.ownerId, db)).length : 0

  function like() { const on = togglePostLike(post.id); if (on) setBurst((n) => n + 1) }
  function onScroll() { const el = track.current; if (el) setI(Math.round(el.scrollLeft / el.clientWidth)) }
  function onTap(e) {
    if (e.target.closest('button, a, .menu-wrap, .post-caption')) return
    const t = Date.now()
    if (t - lastTap.current < 300) {
      if (!liked) togglePostLike(post.id)
      setBurst((n) => n + 1)
      lastTap.current = 0
    } else {
      lastTap.current = t
      if (m.type === 'video') setTimeout(() => { if (lastTap.current === t) setMuted(!muted) }, 310)
    }
  }
  function planTrip() {
    nav.postFromSample({ id: 'post_' + post.id, destination: place.destination, destLat: place.lat, destLon: place.lon, country: place.country, vibes: [], budget: '$$', groupSize: 4, description: '', cover: COVERS[0] })
  }
  const menu = mine || db.isAdmin
    ? [{ label: 'Delete post', icon: Trash2, danger: true, onClick: () => { if (confirm('Delete this post? It will be gone for everyone.')) { deletePost(post.id); toast('Post deleted', 'trash') } } }]
    : [{ label: 'Report post', icon: FlagIcon, danger: true, onClick: () => setReporting(true) }]

  return (
    <div className="reel-inner" ref={ref} onClick={onTap}>
      <div className="reel-track" ref={track} onScroll={onScroll}>
        {media.map((it, k) => (
          <div key={k} className="reel-slide">
            {it.type === 'video' ? <ReelVideo item={it} active={inView && k === i} muted={muted} /> : <MediaView item={it} className="reel-media" />}
          </div>
        ))}
      </div>
      <div className="reel-shade" />
      {burst > 0 && <Heart key={burst} className="reel-burst" size={96} fill="currentColor" />}
      {media.length > 1 && <div className="reel-dots">{media.map((_, k) => <span key={k} className={cn(k === i && 'on')} />)}</div>}
      <div className="reel-top">
        <span className="reel-tag">{m.type === 'video' ? <Clapperboard size={12} /> : <Images size={12} />}{topicLabel(post.topic) || (m.type === 'video' ? 'Video' : 'Photos')}</span>
        {m.type === 'video' && <button className="reel-mute" onClick={() => setMuted(!muted)} aria-label={muted ? 'Sound on' : 'Sound off'}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>}
      </div>

      <div className="reel-rail">
        <button className={cn('rail-btn', liked && 'on')} onClick={like} aria-label={liked ? 'Unlike' : 'Like'} aria-pressed={liked}>
          <Heart size={26} fill={liked ? 'currentColor' : 'none'} /><span>{likes || ''}</span>
        </button>
        <button className="rail-btn" onClick={() => setCommenting(true)} aria-label="Comments"><MessageCircle size={25} /><span>{comments.length || ''}</span></button>
        <button className="rail-btn" onClick={() => setSharing(true)} aria-label="Share"><Share2 size={24} /><span>Share</span></button>
        <div className="rail-more"><MoreMenu items={menu} /></div>
      </div>

      <div className="reel-info">
        <div className="reel-host">
          <button className="avatar-btn" onClick={() => nav.openUser(author?.id)} aria-label={`${author?.name}'s profile`}><Avatar user={author} size={36} ring /></button>
          <button className="reel-name" onClick={() => nav.openUser(author?.id)}>{author?.name}<Verified user={author} size={14} /></button>
          {!mine && author && <FollowButton userId={author.id} />}
          <span className="reel-when">{ago(post.createdAt)}</span>
        </div>
        {place && (
          <button className="reel-place" onClick={() => (openThere ? nav.openSwipe(countryName(place.country)) : planTrip())}>
            <MapPin size={13} /><Flag code={place.country} size={14} />{place.destination}, {countryName(place.country)}
          </button>
        )}
        {post.caption && <Caption text={post.caption} />}
        {comments.length > 0 && (
          <button className="reel-comment" onClick={() => setCommenting(true)}>
            <span><b>{db.users[comments[comments.length - 1].userId]?.name}</b> {comments[comments.length - 1].text}</span>
            {comments.length > 1 && <span className="reel-comment-all">View all {comments.length} comments</span>}
          </button>
        )}
        {place && (
          <div className="reel-cta">
            {openThere > 0
              ? <Button size="sm" onClick={() => nav.openSwipe(countryName(place.country))}><Layers size={15} />{openThere} trip{openThere > 1 ? 's' : ''} to {countryName(place.country)} open</Button>
              : <Button size="sm" onClick={planTrip}><Sparkles size={15} />Plan a trip to {place.destination}</Button>}
          </div>
        )}
      </div>
      {commenting && <CommentsSheet post={post} onClose={() => setCommenting(false)} />}
      {sharing && <ShareMoment post={post} photo={m} db={db} onClose={() => setSharing(false)} />}
      {reporting && <ReportDialog target={{ type: 'post', id: post.id, userId: post.userId, label: 'this post' }} onClose={() => setReporting(false)} />}
    </div>
  )
}

// ---------- full-screen viewer (from a profile grid, a shared link or a notification) ----------
export function PostViewer({ ids, index = 0, onClose }) {
  const db = useDb()
  const list = useRef(null)
  const [muted, setMuted] = useState(false)
  const left = ids.filter((id) => db.posts?.[id]).length
  useEffect(() => { if (!left) onClose() }, [left])
  useEffect(() => {
    const el = list.current
    if (el) el.scrollTop = index * el.clientHeight
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return (
    <div className="post-viewer" role="dialog" aria-modal="true" aria-label="Posts">
      <button className="post-viewer-close" onClick={onClose} aria-label="Close"><ArrowLeft size={20} /></button>
      <div className="reels" ref={list}>
        {ids.map((id) => <section key={id} className="reel"><PostReel postId={id} muted={muted} setMuted={setMuted} /></section>)}
      </div>
    </div>
  )
}

// ---------- a profile's grid of posts ----------
export function PostGrid({ posts, onOpen }) {
  const db = useDb()
  return (
    <div className="post-grid">
      {posts.map((p, k) => {
        const first = p.media[0]
        return (
          <button key={p.id} className="post-cell" onClick={() => onOpen(k)} aria-label={`${first.type === 'video' ? 'Video' : 'Photos'}${p.place ? ` from ${p.place.destination}` : ''}`}>
            {first.type === 'video' ? <MediaImg src={first.posterSrc} mediaId={first.poster} /> : <MediaImg src={first.src} mediaId={first.mediaId} />}
            <span className="post-cell-top">{first.type === 'video' ? <><Play size={12} fill="currentColor" />{first.duration ? fmtDur(first.duration) : ''}</> : p.media.length > 1 ? <Copy size={13} /> : null}</span>
            <span className="post-cell-foot"><Heart size={12} fill="currentColor" />{postLikesOf(p.id, db).length}{p.place && <span className="ellipsis">{p.place.destination}</span>}</span>
          </button>
        )
      })}
    </div>
  )
}

// ---------- the + button: what do you want to share? ----------
export function CreateSheet({ onClose, onPost, onTrip }) {
  return (
    <Modal title="Create" onClose={onClose} className="create-modal">
      <div className="create-opts">
        <button className="create-opt" onClick={onPost}>
          <span className="create-ic hot"><Clapperboard size={22} /></span>
          <span className="min0"><b>Post a video or photos</b><span className="muted small">Vlogs, food, stays, tips, hidden gems. Anything from your travels.</span></span>
        </button>
        <button className="create-opt" onClick={onTrip}>
          <span className="create-ic"><Plane size={22} /></span>
          <span className="min0"><b>Post a trip</b><span className="muted small">Going somewhere? Find people to go with.</span></span>
        </button>
      </div>
    </Modal>
  )
}

// ---------- making a post ----------
export function PostComposer({ onClose, onPosted }) {
  const [media, setMedia] = useState([]) // [{ type: 'video', blob, url, poster, duration } | { type: 'photo', url }]
  const [caption, setCaption] = useState('')
  const [place, setPlace] = useState(null)
  const [topic, setTopic] = useState(null)
  const [busy, setBusy] = useState(null)
  const [reading, setReading] = useState(false)
  const videoIn = useRef(null)
  const photoIn = useRef(null)
  const video = media[0]?.type === 'video' ? media[0] : null
  const photos = video ? [] : media
  const placed = place?.lat != null
  const ready = media.length > 0 && placed && !busy

  useEffect(() => () => media.forEach((m) => m.type === 'video' && URL.revokeObjectURL(m.url)), [media])

  async function pickVideo(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setReading(true)
    try {
      const v = await readVideo(f, MAX_POST_VIDEO_SECONDS)
      setMedia([{ type: 'video', blob: v.blob, url: URL.createObjectURL(v.blob), poster: v.poster, duration: v.duration }])
    } catch (err) { toast(err.message, 'x') }
    setReading(false)
  }
  async function pickPhotos(e) {
    const files = [...(e.target.files || [])].filter((f) => f.type.startsWith('image/')).slice(0, POST_PHOTOS_MAX - photos.length)
    e.target.value = ''
    if (!files.length) return
    setReading(true)
    try {
      const urls = await Promise.all(files.map((f) => readImage(f, 1440, 1440)))
      setMedia([...photos, ...urls.map((url) => ({ type: 'photo', url }))])
    } catch { toast("We couldn't read one of those photos.", 'x') }
    setReading(false)
  }

  async function submit() {
    if (!ready) return
    try {
      const out = []
      for (const [k, m] of media.entries()) {
        setBusy(m.type === 'video' ? 'Uploading your video…' : `Uploading photo ${k + 1} of ${media.length}…`)
        out.push(m.type === 'video'
          ? { type: 'video', mediaId: await saveMedia(m.blob), poster: await saveMedia(m.poster), duration: m.duration }
          : { type: 'photo', mediaId: await saveMedia(m.url) })
      }
      const post = createPost({ media: out, caption, topic, place: { destination: place.city, country: place.countryCode, lat: place.lat, lon: place.lon } })
      toast('Posted. It\'s live in Explore.', 'check')
      onPosted?.(post)
    } catch (err) {
      console.error(err)
      toast("That didn't upload. Check your connection and try again.", 'x')
      setBusy(null)
    }
  }

  return (
    <Modal title="New post" onClose={() => !busy && onClose()} className="compose-modal" footer={<>
      <Button variant="ghost" onClick={onClose} disabled={!!busy}>Cancel</Button>
      <Button onClick={submit} disabled={!ready}>{busy ? <><Loader2 size={15} className="spin" />{busy}</> : 'Post'}</Button>
    </>}>
      <input ref={videoIn} type="file" accept="video/*" hidden onChange={pickVideo} />
      <input ref={photoIn} type="file" accept="image/*" multiple hidden onChange={pickPhotos} />

      {!media.length ? (
        <div className="compose-pick">
          <button className="compose-pick-btn hot" onClick={() => videoIn.current.click()} disabled={reading}>
            <Video size={28} /><b>Video</b><span>Up to {MAX_POST_VIDEO_SECONDS / 60} minutes</span>
          </button>
          <button className="compose-pick-btn" onClick={() => photoIn.current.click()} disabled={reading}>
            <ImagePlus size={28} /><b>Photos</b><span>Up to {POST_PHOTOS_MAX}</span>
          </button>
          {reading && <p className="muted small compose-reading"><Loader2 size={14} className="spin" />Getting it ready…</p>}
        </div>
      ) : video ? (
        <div className="compose-video-wrap">
          <video src={video.url} poster={video.poster} className="compose-video" controls playsInline muted />
          <span className="compose-dur">{fmtDur(video.duration)}</span>
          {!busy && <button className="compose-x" onClick={() => setMedia([])} aria-label="Remove video"><X size={16} /></button>}
        </div>
      ) : (
        <div className="compose-strip">
          {photos.map((p, k) => (
            <div key={k} className="compose-thumb">
              <img src={p.url} alt="" />
              {!busy && <button className="compose-x" onClick={() => setMedia(photos.filter((_, j) => j !== k))} aria-label={`Remove photo ${k + 1}`}><X size={14} /></button>}
            </div>
          ))}
          {photos.length < POST_PHOTOS_MAX && !busy && <button className="compose-thumb compose-add" onClick={() => photoIn.current.click()} aria-label="Add photos"><ImagePlus size={22} /></button>}
        </div>
      )}

      <Field label="Where was this?" hint="So people can find trips there">
        <CityPicker value={place} onChange={setPlace} placeholder="Search a city or place" />
      </Field>
      <Field label="Caption" hint={`${caption.length}/${POST_CAPTION_MAX}`}>
        <textarea className="input" rows={3} value={caption} maxLength={POST_CAPTION_MAX} onChange={(e) => setCaption(e.target.value)}
          placeholder="What should people know? Costs, tips, where to stay… Add #hashtags" />
      </Field>
      <Field label="Topic" hint="Optional">
        <div className="chips">
          {POST_TOPICS.map((t) => (
            <button key={t.id} type="button" className={cn('chip', topic === t.id && 'on')} aria-pressed={topic === t.id} onClick={() => setTopic(topic === t.id ? null : t.id)}>{t.label}</button>
          ))}
        </div>
      </Field>
      {busy && video && <p className="muted xsmall">Keep the app open until it's done. Big videos can take a minute.</p>}
    </Modal>
  )
}

