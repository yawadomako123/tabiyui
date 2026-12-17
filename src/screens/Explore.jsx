// Explore: the social side of Tabiyui. Moments is a full-screen feed: travel videos and photos people
// post (vlogs, food, stays, tips), albums from real crews (see who went together, then find a trip
// there), trips still looking for people, and labelled destination spotlights. "For you" mixes it all;
// "Following" is just the people you follow. Map, Ideas and People live here too.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Heart, Share2, Users, Volume2, VolumeX, MapPin, Map as MapIcon, Lightbulb, Clapperboard, Sparkles, Plane, CalendarDays, Images, Layers, MessageCircle, Plus, UserPlus } from 'lucide-react'
import { CommentsSheet } from '../components/Comments.jsx'
import { ShareMoment } from '../components/ShareMoment.jsx'
import Discover from './Discover.jsx'
import Travelers from './Travelers.jsx'
import { MediaView, FollowButton, Verified } from '../components/kit.jsx'
import { PostReel, ReelVideo, useInView } from '../components/Posts.jsx'
import { Avatar, Button, Flag, cn } from '../components/ui.jsx'
import { Cover, fmtDates } from '../components/bits.jsx'
import { useNav } from '../nav.js'
import { countryName } from '../config.js'
import { sampleTrips } from '../samples.js'
import { useDb, isBlockedPair, isPast, isFull, spotsLeft, vibeMatch, likesOf, likedByMe, toggleLike, commentsOf, visiblePosts, postLikesOf, postCommentsOf, followingOf } from '../store.js'

const VIEWS = [
  { id: 'moments', label: 'Moments', icon: Clapperboard },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'ideas', label: 'Ideas', icon: Lightbulb },
  { id: 'people', label: 'People', icon: Users },
]

export default function Explore() {
  const [view, setViewState] = useState(() => sessionStorage.getItem('tabiyui-explore-view') || 'moments')
  const setView = (v) => { setViewState(v); sessionStorage.setItem('tabiyui-explore-view', v) }
  return (
    <div className={cn('explore', 'explore-' + view)}>
      <div className="explore-tabs" role="tablist" aria-label="Explore">
        {VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} className={cn(view === v.id && 'on')} onClick={() => setView(v.id)}>
            <v.icon size={15} />{v.label}
          </button>
        ))}
      </div>
      {view === 'moments' && <Moments />}
      {view === 'map' && <Discover only="map" />}
      {view === 'ideas' && <Discover only="ideas" />}
      {view === 'people' && <Travelers embedded />}
    </div>
  )
}

// ---------- the feed ----------
// For you: posts ranked by how much people engage and how fresh they are (a nudge for places on your
// dream list and people you follow), with crew albums, open trips and spotlights mixed in.
function rankPosts(db, posts) {
  const me = db.users[db.meId]
  const follows = new Set(followingOf(db.meId, db))
  const dreams = new Set(me?.dreams || [])
  const score = (p) => {
    const hours = (Date.now() - p.createdAt) / 36e5
    let s = (1 + postLikesOf(p.id, db).length * 2 + postCommentsOf(p.id, db).length * 3) / Math.pow(hours + 2, 1.3)
    if (follows.has(p.userId)) s *= 1.6
    if (p.place && dreams.has(p.place.country)) s *= 1.5
    if (p.userId === db.meId && hours < 0.5) s *= 1000 // what you just posted comes first
    return s
  }
  return posts.map((p) => [p, score(p)]).sort((a, b) => b[1] - a[1]).map(([p]) => p)
}

function buildFeed(db, mode) {
  const me = db.users[db.meId]
  const ok = (t) => !isBlockedPair(db.meId, t.ownerId, db) && t.members.every((m) => !isBlockedPair(db.meId, m, db))
  const trips = Object.values(db.trips).filter(ok)
  const latest = (t) => Math.max(...t.photos.map((p) => p.createdAt || 0))
  const posts = visiblePosts(db)

  if (mode === 'following') {
    const follows = new Set([...followingOf(db.meId, db), db.meId])
    const items = [
      ...posts.filter((p) => follows.has(p.userId)).map((p) => ({ kind: 'post', id: 'p_' + p.id, postId: p.id, at: p.createdAt })),
      ...trips.filter((t) => t.photos?.length && isPast(t) && t.members.some((m) => m !== db.meId && follows.has(m)))
        .map((t) => ({ kind: 'album', id: 'a_' + t.id, trip: t, at: latest(t) })),
    ]
    return items.sort((a, b) => b.at - a.at)
  }

  const ranked = rankPosts(db, posts).map((p) => ({ kind: 'post', id: 'p_' + p.id, postId: p.id }))
  // Albums go public once the trip is over (the crew's chat photos land in the album too).
  const albums = trips.filter((t) => t.photos?.length && isPast(t)).sort((a, b) => latest(b) - latest(a))
    .map((t) => ({ kind: 'album', id: 'a_' + t.id, trip: t }))
  const open = trips.filter((t) => !isPast(t) && !isFull(t) && !t.members.includes(db.meId) && (!t.womenOnly || me?.gender === 'woman'))
    .sort((a, b) => vibeMatch(me, b, db) - vibeMatch(me, a, db)).slice(0, 12)
    .map((t) => ({ kind: 'open', id: 'o_' + t.id, trip: t }))
  const seen = new Set(Object.values(db.trips).map((t) => t.destination.toLowerCase()))
  const spots = [...new Map(sampleTrips().map((t) => [t.destination, t])).values()]
    .filter((t) => !seen.has(t.destination.toLowerCase()))
    .sort((a, b) => vibeMatch(me, b, db) - vibeMatch(me, a, db)).slice(0, 14)
    .map((t) => ({ kind: 'spot', id: 's_' + t.id, trip: t }))
  // Mostly people's posts and crew moments, then a trip looking for people, then a spotlight.
  // Spotlights thin out as more real posts come in.
  const out = []
  let p = 0, a = 0, o = 0, s = 0
  const spotEvery = ranked.length > 30 ? 3 : 1
  for (let round = 0; p < ranked.length || a < albums.length || o < open.length || s < spots.length; round++) {
    for (let k = 0; k < 3 && p < ranked.length; k++) out.push(ranked[p++])
    if (a < albums.length) out.push(albums[a++])
    if (o < open.length) out.push(open[o++])
    if (s < spots.length && round % spotEvery === 0) out.push(spots[s++])
    else if (p >= ranked.length && a >= albums.length && o >= open.length) s = spots.length
  }
  return out
}

function Moments() {
  const db = useDb()
  const nav = useNav()
  const [mode, setModeState] = useState(() => sessionStorage.getItem('tabiyui-feed') || 'foryou')
  const setMode = (m) => { setModeState(m); sessionStorage.setItem('tabiyui-feed', m) }
  const list = useRef(null)
  // The order is worked out when the feed opens or something new is posted, not on every like,
  // so the feed doesn't jump around under your thumb.
  const nPosts = Object.keys(db.posts || {}).length
  const feed = useMemo(() => buildFeed(db, mode), [mode, db.meId, nPosts, db.trips, db.blocks, mode === 'following' && db.follows])
  const [muted, setMuted] = useState(true)
  return (
    <>
      <div className="feed-switch">
        <div className="feed-modes" role="tablist" aria-label="Feed">
          <button role="tab" aria-selected={mode === 'foryou'} className={cn(mode === 'foryou' && 'on')} onClick={() => setMode('foryou')}>For you</button>
          <button role="tab" aria-selected={mode === 'following'} className={cn(mode === 'following' && 'on')} onClick={() => setMode('following')}>Following</button>
        </div>
        <Button size="sm" className="feed-post" onClick={nav.openComposer}><Plus size={15} />Post</Button>
      </div>
      <div className="reels" role="feed" aria-label="Travel moments" ref={list} key={mode}>
        {feed.map((item) => (
          <section key={item.id} className="reel">
            {item.kind === 'post' && <PostReel postId={item.postId} muted={muted} setMuted={setMuted} />}
            {item.kind === 'album' && <AlbumReel trip={item.trip} db={db} muted={muted} setMuted={setMuted} />}
            {item.kind === 'open' && <OpenTripReel trip={item.trip} db={db} />}
            {item.kind === 'spot' && <SpotReel trip={item.trip} db={db} />}
          </section>
        ))}
        {mode === 'following' && !feed.length ? (
          <section className="reel reel-end">
            <div className="reel-end-inner">
              <UserPlus size={26} />
              <h2>Nothing here yet</h2>
              <p>Follow travelers to see their videos and trip moments here.</p>
              <Button onClick={() => nav.openExplore('people')}>Find people to follow</Button>
            </div>
          </section>
        ) : (
          <section className="reel reel-end">
            <div className="reel-end-inner">
              <Sparkles size={26} />
              <h2>You're all caught up</h2>
              <p>Been somewhere good? Share a video or photos and help people pick their next trip.</p>
              <Button onClick={nav.openComposer}><Plus size={16} />Post a video</Button>
            </div>
          </section>
        )}
      </div>
    </>
  )
}

function AlbumReel({ trip, db, muted, setMuted }) {
  const nav = useNav()
  const ref = useRef(null)
  const track = useRef(null)
  const inView = useInView(ref)
  const photos = useMemo(() => [...trip.photos].sort((a, b) => (b.type === 'video') - (a.type === 'video') || a.createdAt - b.createdAt), [trip.photos])
  const [i, setI] = useState(0)
  const [burst, setBurst] = useState(0)
  const [commenting, setCommenting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const lastTap = useRef(0)
  const p = photos[Math.min(i, photos.length - 1)]
  const host = db.users[trip.ownerId]
  const crew = trip.members.map((id) => db.users[id]).filter(Boolean)
  const likes = likesOf(trip.id, p.id, db).length
  const comments = commentsOf(trip.id, db)
  const liked = likedByMe(trip.id, p.id, db)
  const by = db.users[p.userId]
  const past = isPast(trip)
  const joinable = !past && !isFull(trip) && !trip.members.includes(db.meId)
  const sameCountry = Object.values(db.trips).filter((t) => t.id !== trip.id && t.country === trip.country && !isPast(t) && !isFull(t) && !t.members.includes(db.meId)).length

  function onScroll() {
    const el = track.current
    if (el) setI(Math.round(el.scrollLeft / el.clientWidth))
  }
  function onTap(e) {
    if (e.target.closest('button, a')) return
    const t = Date.now()
    if (t - lastTap.current < 300) {
      if (!liked) toggleLike(trip.id, p.id)
      setBurst((n) => n + 1)
      lastTap.current = 0
    } else {
      lastTap.current = t
      if (p.type === 'video') setTimeout(() => { if (lastTap.current === t) setMuted(!muted) }, 310)
    }
  }
  const share = () => setSharing(true)

  return (
    <div className="reel-inner" ref={ref} onClick={onTap}>
      <div className="reel-track" ref={track} onScroll={onScroll}>
        {photos.map((ph, k) => (
          <div key={ph.id} className="reel-slide">
            {ph.type === 'video' ? <ReelVideo item={ph} active={inView && k === i} muted={muted} /> : <MediaView item={ph} className="reel-media" />}
          </div>
        ))}
      </div>
      <div className="reel-shade" />
      {burst > 0 && <Heart key={burst} className="reel-burst" size={96} fill="currentColor" />}
      {photos.length > 1 && <div className="reel-dots">{photos.slice(0, 12).map((ph, k) => <span key={ph.id} className={cn(k === i && 'on')} />)}</div>}
      <div className="reel-top">
        <span className="reel-tag">{past ? <><Images size={12} />Trip memories</> : <><Plane size={12} />Crew getting ready</>}</span>
        {p.type === 'video' && <button className="reel-mute" onClick={() => setMuted(!muted)} aria-label={muted ? 'Sound on' : 'Sound off'}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>}
      </div>

      <div className="reel-rail">
        <button className={cn('rail-btn', liked && 'on')} onClick={() => { const on = toggleLike(trip.id, p.id); if (on) setBurst((n) => n + 1) }} aria-label={liked ? 'Unlike' : 'Like'} aria-pressed={liked}>
          <Heart size={26} fill={liked ? 'currentColor' : 'none'} /><span>{likes || ''}</span>
        </button>
        <button className="rail-btn" onClick={() => setCommenting(true)} aria-label="Comments"><MessageCircle size={25} /><span>{comments.length || ''}</span></button>
        <button className="rail-btn" onClick={() => nav.openAlbum(trip.id)} aria-label="Open the album"><Images size={24} /><span>{photos.length}</span></button>
        <button className="rail-btn" onClick={share} aria-label="Share"><Share2 size={24} /><span>Share</span></button>
      </div>

      <div className="reel-info">
        <div className="reel-host">
          <button className="avatar-btn" onClick={() => nav.openUser(host.id)} aria-label={`${host?.name}'s profile`}><Avatar user={host} size={36} ring /></button>
          <button className="reel-name" onClick={() => nav.openUser(host.id)}>{host?.name}<Verified user={host} size={14} /></button>
          {host?.id !== db.meId && <FollowButton userId={host.id} />}
        </div>
        <h2 className="reel-title"><Flag code={trip.country} size={20} />{trip.destination}</h2>
        <p className="reel-meta"><CalendarDays size={13} />{new Date(trip.start + 'T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} · <Users size={13} />{crew.length} travelled together</p>
        {(p.caption || trip.description) && <p className="reel-caption">{p.caption ? <><b>{by?.name || 'Crew'}</b> {p.caption}</> : trip.description}</p>}
        <div className="reel-crew">
          <div className="members">{crew.slice(0, 6).map((u) => <Avatar key={u.id} user={u} size={24} ring />)}</div>
          <span>with {crew.filter((u) => u.id !== host?.id).slice(0, 2).map((u) => u.name).join(', ')}{crew.length > 3 ? ` +${crew.length - 3}` : ''}</span>
        </div>
        {comments.length > 0 && (
          <button className="reel-comment" onClick={() => setCommenting(true)}>
            <span><b>{db.users[comments[comments.length - 1].userId]?.name}</b> {comments[comments.length - 1].text}</span>
            {comments.length > 1 && <span className="reel-comment-all">View all {comments.length} comments</span>}
          </button>
        )}
        <div className="reel-cta">
          {joinable ? <Button size="sm" onClick={() => nav.openTrip(trip.id)}><Plane size={15} />Ask to join this crew</Button>
            : sameCountry > 0 ? <Button size="sm" onClick={() => nav.openSwipe(countryName(trip.country))}><Layers size={15} />{sameCountry} trip{sameCountry > 1 ? 's' : ''} to {countryName(trip.country)} open</Button>
            : <Button size="sm" onClick={() => nav.postFromSample(presetFrom(trip))}><Sparkles size={15} />Plan a trip like this</Button>}
        </div>
      </div>
      {commenting && <CommentsSheet trip={trip} onClose={() => setCommenting(false)} />}
      {sharing && <ShareMoment trip={trip} photo={p} db={db} onClose={() => setSharing(false)} />}
    </div>
  )
}

const presetFrom = (t) => ({ id: 'like_' + t.id, destination: t.destination, destLat: t.destLat, destLon: t.destLon, country: t.country, vibes: t.vibes, budget: t.budget, groupSize: Math.max(3, t.groupSize || 4), description: '', cover: t.cover })

function OpenTripReel({ trip, db }) {
  const nav = useNav()
  const me = db.users[db.meId]
  const host = db.users[trip.ownerId]
  const crew = trip.members.map((id) => db.users[id]).filter(Boolean)
  const left = spotsLeft(trip)
  // No photo of their own: show the place, from Wikipedia, like the spotlights.
  const ref = useRef(null)
  const near = useInView(ref, 0.01)
  const img = useWikiImage(!trip.photo && (near || wikiCache.has(trip.destination)) ? trip.destination : '')
  return (
    <div className="reel-inner reel-open" ref={ref} onClick={(e) => { if (!e.target.closest('button')) nav.openTrip(trip.id) }}>
      <Cover trip={trip} className="reel-cover" />
      {img && <img className="reel-media reel-photo" src={img} alt={trip.destination} loading="lazy" onLoad={(e) => e.currentTarget.classList.add('in')} onError={(e) => { e.currentTarget.style.display = 'none' }} />}
      <div className="reel-shade" />
      <div className="reel-top"><span className="reel-tag reel-tag-hot"><Sparkles size={12} />Looking for {left} more</span></div>
      <div className="reel-info">
        <p className="reel-kicker">{vibeMatch(me, trip, db)}% vibe match · {fmtDates(trip.start, trip.end)}</p>
        <h2 className="reel-title big"><Flag code={trip.country} size={24} />{trip.destination}</h2>
        {trip.description && <p className="reel-caption">{trip.description}</p>}
        <div className="reel-crew">
          <div className="members">{crew.map((u) => <Avatar key={u.id} user={u} size={28} ring />)}{Array.from({ length: Math.min(left, 4) }).map((_, k) => <span key={k} className="avatar avatar-empty" style={{ width: 28, height: 28 }} />)}</div>
          <span>Hosted by {host?.name}</span>
        </div>
        <div className="reel-cta">
          <Button size="sm" onClick={() => nav.openTrip(trip.id)}><Plane size={15} />See the trip</Button>
          <Button size="sm" variant="outline" className="btn-glass" onClick={() => nav.openSwipe('')}><Layers size={15} />Swipe more trips</Button>
        </div>
        {img && <p className="reel-credit">Photo of {trip.destination}: Wikipedia</p>}
      </div>
    </div>
  )
}

// Destination spotlight: a labelled photo from Wikipedia while there are few crew moments.
const wikiCache = new Map()
// The original photo can be 4 MB or more. Wikimedia serves resized copies at set widths; 1280px
// (about 300 KB) is sharp on a phone. Smaller originals are used as they are.
// A page's main picture is sometimes a map, flag or seal; only real photos (JPEGs) are used.
const NOT_A_PHOTO = /map|locator|location|flag|seal|coat_of_arms|emblem|logo|landsat|satellite|osm|marker|diagram|ISS\d|from_space/i
const isPhoto = (url = '') => /\.jpe?g(\/|\?|$)/i.test(url) && !NOT_A_PHOTO.test(decodeURIComponent(url.split('/').pop() || ''))
const sized = (url) => url.replace(/\/\d+px-/, '/1280px-')
function wikiPhoto(j) {
  const orig = j?.originalimage, thumb = j?.thumbnail?.source
  if (!isPhoto(orig?.source || thumb)) return null
  if (thumb && orig?.width > 1280 && /\/\d+px-/.test(thumb)) return sized(thumb)
  return orig?.source || thumb || null
}
// Otherwise the first photo further down the article.
const firstPhoto = (j) => {
  const src = (j?.items || []).filter((i) => i.type === 'image' && i.srcset?.[0]?.src).map((i) => 'https:' + i.srcset[0].src).find((u) => isPhoto(u) && /\/\d+px-/.test(u))
  return src ? sized(src) : null
}
function useWikiImage(title) {
  const [img, setImg] = useState(() => wikiCache.get(title))
  useEffect(() => {
    if (!title) return
    if (wikiCache.has(title)) return setImg(wikiCache.get(title))
    let alive = true
    fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`)
      .then((r) => r.ok ? r.json() : null)
      .then((j) => wikiPhoto(j) || fetch(`https://en.wikipedia.org/api/rest_v1/page/media-list/${encodeURIComponent(title)}`).then((r) => r.ok ? r.json() : null).then(firstPhoto))
      .then((u) => { wikiCache.set(title, u || null); if (alive) setImg(u || null) })
      .catch(() => { wikiCache.set(title, null); if (alive) setImg(null) })
    return () => { alive = false }
  }, [title])
  return img
}

function SpotReel({ trip, db }) {
  const nav = useNav()
  const ref = useRef(null)
  const near = useInView(ref, 0.01)
  const img = useWikiImage(near || wikiCache.has(trip.destination) ? trip.destination : '')
  const open = Object.values(db.trips).filter((t) => t.country === trip.country && !isPast(t) && !isFull(t) && !t.members.includes(db.meId)).length
  return (
    <div className="reel-inner reel-spot" ref={ref}>
      <Cover trip={trip} className="reel-cover" />
      {img && <img className="reel-media reel-photo" src={img} alt={trip.destination} loading="lazy" onLoad={(e) => e.currentTarget.classList.add('in')} onError={(e) => { e.currentTarget.style.display = 'none' }} />}
      <div className="reel-shade" />
      <div className="reel-top"><span className="reel-tag"><MapPin size={12} />Destination spotlight</span></div>
      <div className="reel-info">
        <p className="reel-kicker">{vibeMatch(db.users[db.meId], trip, db)}% match with your vibes</p>
        <h2 className="reel-title big"><Flag code={trip.country} size={24} />{trip.destination}</h2>
        <p className="reel-caption">{trip.description}</p>
        <div className="reel-cta">
          <Button size="sm" onClick={() => nav.postFromSample(trip)}><Sparkles size={15} />Start a trip here</Button>
          {open > 0 && <Button size="sm" variant="outline" className="btn-glass" onClick={() => nav.openSwipe(countryName(trip.country))}><Layers size={15} />{open} trip{open > 1 ? 's' : ''} to {countryName(trip.country)}</Button>}
        </div>
        {img && <p className="reel-credit">Photo: Wikipedia</p>}
      </div>
    </div>
  )
}
