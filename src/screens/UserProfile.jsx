// A traveler's public profile: who they are, their posts, albums from past trips, and trips they're hosting.
import { useState } from 'react'
import { MapPin, ArrowLeft, CalendarDays, Images, Plane, Ban, Clapperboard, Plus } from 'lucide-react'
import { Avatar, Button, Empty, Flag, VibeChips } from '../components/ui.jsx'
import { Verified, FollowButton, MoreMenu, useSafetyMenu } from '../components/kit.jsx'
import { PhotoGrid } from '../components/Album.jsx'
import { PostGrid } from '../components/Posts.jsx'
import { Badges, ReviewSummary } from '../components/Reviews.jsx'
import { Cover, fmtDates } from '../components/bits.jsx'
import { useNav } from '../nav.js'
import { useDb, followersOf, followingOf, isPast, isBlockedPair, unblockUser, blockedBy, postsOf } from '../store.js'

export function ProfileView({ userId, actions, back }) {
  const db = useDb()
  const nav = useNav()
  const user = db.users[userId]
  const self = userId === db.meId
  const safety = useSafetyMenu(user)
  const [tab, setTab] = useState('posts')

  if (!user) return <div className="page page-narrow"><Empty icon={MapPin} title="Traveler not found" /></div>
  if (!self && isBlockedPair(db.meId, userId, db)) {
    const iBlocked = blockedBy(db.meId, db).includes(userId)
    return (
      <div className="page page-narrow">
        {back && <Button variant="ghost" size="sm" className="back-btn" onClick={back}><ArrowLeft size={16} />Back</Button>}
        <Empty icon={Ban} title="This profile isn't available" text={iBlocked ? `You blocked ${user.name}.` : undefined}>
          {iBlocked && <Button variant="outline" onClick={() => unblockUser(userId)}>Unblock</Button>}
        </Empty>
      </div>
    )
  }

  const trips = Object.values(db.trips).filter((t) => t.members.includes(userId))
  const upcoming = trips.filter((t) => !isPast(t) && t.ownerId === userId).sort((a, b) => a.start.localeCompare(b.start))
  const past = trips.filter((t) => isPast(t)).sort((a, b) => b.end.localeCompare(a.end))
  const withPhotos = past.filter((t) => t.photos?.length)
  const countries = new Set(trips.map((t) => t.country)).size
  const followers = followersOf(userId, db).length, following = followingOf(userId, db).length
  const posts = postsOf(userId, db)

  return (
    <div className="page page-narrow">
      {back && <Button variant="ghost" size="sm" className="back-btn" onClick={back}><ArrowLeft size={16} />Back</Button>}
      <div className="card profile">
        <div className="profile-banner" />
        <div className="profile-body">
          <Avatar user={user} size={88} ring />
          <div className="profile-id">
            <h1>{user.name}, {user.age}<Verified user={user} size={20} /></h1>
            <p className="muted"><MapPin size={14} />{user.city}</p>
          </div>
          <div className="profile-edit">
            {actions}
            {!self && <FollowButton userId={userId} />}
            {!self && <MoreMenu items={safety.items} />}
          </div>
        </div>
        {user.bio && <p className="profile-bio">{user.bio}</p>}
        <div className="profile-vibes"><VibeChips ids={user.vibes || []} /></div>
        <div className="stats stats-4">
          <div><strong>{past.length + upcoming.length}</strong><span>Trips</span></div>
          <div><strong>{countries}</strong><span>Countries</span></div>
          <div><strong>{followers}</strong><span>Followers</span></div>
          <div><strong>{following}</strong><span>Following</span></div>
        </div>
      </div>
      <Badges userId={userId} self={self} />
      <ReviewSummary userId={userId} />

      <div className="tabs-list" role="tablist">
        <button role="tab" aria-selected={tab === 'posts'} className={tab === 'posts' ? 'on' : ''} onClick={() => setTab('posts')}><Clapperboard size={14} />Posts <span className="count">{posts.length}</span></button>
        <button role="tab" aria-selected={tab === 'albums'} className={tab === 'albums' ? 'on' : ''} onClick={() => setTab('albums')}><Images size={14} />Albums <span className="count">{withPhotos.length}</span></button>
        <button role="tab" aria-selected={tab === 'hosting'} className={tab === 'hosting' ? 'on' : ''} onClick={() => setTab('hosting')}><Plane size={14} />Hosting <span className="count">{upcoming.length}</span></button>
      </div>

      {tab === 'posts' && (posts.length
        ? <PostGrid posts={posts} onOpen={(k) => nav.openPost(posts[k].id, posts.map((p) => p.id))} />
        : <Empty icon={Clapperboard} title="No posts yet" text={self ? 'Share a travel video or photos: a vlog, a great meal, a place to stay, a tip.' : `${user.name} hasn't posted anything yet.`}>
            {self && <Button onClick={nav.openComposer}><Plus size={16} />Post a video</Button>}
          </Empty>)}

      {tab === 'albums' && (withPhotos.length ? (
        <div className="album-list">
          {withPhotos.map((t) => (
            <div key={t.id} className="card album-card" role="button" tabIndex={0} onClick={() => nav.openAlbum(t.id)} onKeyDown={(e) => e.key === 'Enter' && nav.openAlbum(t.id)}>
              <div className="album-card-head">
                <Flag code={t.country} size={16} />
                <span className="strong">{t.destination}</span>
                <span className="muted small"><CalendarDays size={13} />{new Date(t.start + 'T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>
                <span className="muted small ml-auto">{t.photos.length} photos</span>
              </div>
              <PhotoGrid trip={t} db={db} limit={4} onOpen={() => nav.openAlbum(t.id)} />
            </div>
          ))}
        </div>
      ) : <Empty icon={Images} title="No trip albums yet" text={self ? 'After a trip, add your photos so people can see what traveling with you is like.' : `${user.name} hasn't shared trip photos yet.`} />)}

      {tab === 'hosting' && (upcoming.length ? (
        <div className="trip-grid">
          {upcoming.map((t) => (
            <button key={t.id} className="card mini-trip" onClick={() => nav.openTrip(t.id)}>
              <Cover trip={t} className="mini-cover"><Flag code={t.country} size={16} /></Cover>
              <span className="min0">
                <span className="strong">{t.destination}</span>
                <span className="muted small">{fmtDates(t.start, t.end)}</span>
                <span className="muted xsmall">{t.members.length} of {t.groupSize} travelers</span>
              </span>
            </button>
          ))}
        </div>
      ) : <Empty icon={Plane} title="Not hosting right now" text={self ? 'Post a trip and your followers will hear about it.' : `Follow ${user.name} and we'll tell you when they post a trip.`}>
          {!self && <FollowButton userId={userId} size="md" />}
        </Empty>)}
      {safety.dialog}
    </div>
  )
}

export default function UserProfile({ userId, back }) {
  return <ProfileView userId={userId} back={back} />
}
