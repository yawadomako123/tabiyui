// Travelers: albums from trips people have been on, so you can find hosts you'd travel with and follow them.
import { useState } from 'react'
import { Users, CalendarDays, Images, Sparkles, UserCheck } from 'lucide-react'
import { Avatar, Empty, Flag, cn } from '../components/ui.jsx'
import { Verified, FollowButton, UserLink } from '../components/kit.jsx'
import { PhotoGrid } from '../components/Album.jsx'
import { Members } from '../components/bits.jsx'
import { useNav } from '../nav.js'
import { tierFor } from '../geo.js'
import { useDb, albums, followingOf, isBlockedPair, vibeMatch } from '../store.js'

export default function Travelers({ embedded }) {
  const db = useDb()
  const nav = useNav()
  const [tab, setTab] = useState('everyone')
  const following = followingOf(db.meId, db).filter((id) => db.users[id]) // only people whose profile still exists
  const meUser = db.users[db.meId]
  const all = albums(db)
  const feed = tab === 'following' ? all.filter((t) => t.members.some((m) => following.includes(m))) : all

  // People you might like to travel with: not followed yet, closest first, then most in common.
  const suggested = Object.values(db.users)
    .filter((u) => u.id !== db.meId && !following.includes(u.id) && !isBlockedPair(db.meId, u.id, db))
    .map((u) => ({ u, tier: tierFor(meUser, u), match: vibeMatch(meUser, { vibes: u.vibes, ownerId: u.id }, db) }))
    .sort((a, b) => a.tier - b.tier || b.match - a.match)
    .slice(0, 8)

  return (
    <div className="page">
      {!embedded && <header className="page-head">
        <h1>Travelers</h1>
        <p className="muted">See where people have been and follow the ones you'd love to travel with. You'll hear when they host a trip.</p>
      </header>}

      {suggested.length > 0 && (
        <section className="stack-sm">
          <h3 className="section-title"><Sparkles size={16} />People you might travel with</h3>
          <div className="people-row">
            {suggested.map(({ u, match }) => (
              <div key={u.id} className="card person-chip" role="button" tabIndex={0} onClick={() => nav.openUser(u.id)} onKeyDown={(e) => e.key === 'Enter' && nav.openUser(u.id)}>
                <Avatar user={u} size={56} ring />
                <span className="strong person-name">{u.name}<Verified user={u} size={14} /></span>
                <span className="muted xsmall">{u.city} · {match}% match</span>
                <FollowButton userId={u.id} />
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="tabs-list" role="tablist">
        <button role="tab" aria-selected={tab === 'everyone'} className={cn(tab === 'everyone' && 'on')} onClick={() => setTab('everyone')}>Everyone</button>
        <button role="tab" aria-selected={tab === 'following'} className={cn(tab === 'following' && 'on')} onClick={() => setTab('following')}>Following <span className="count">{following.length}</span></button>
      </div>

      {tab === 'following' && (following.length ? (
        <section className="stack-sm">
          <h3 className="section-title"><UserCheck size={16} />You follow {following.length} {following.length === 1 ? 'person' : 'people'}</h3>
          <div className="people-row">
            {following.map((id) => db.users[id]).filter(Boolean).map((u) => (
              <div key={u.id} className="card person-chip" role="button" tabIndex={0} onClick={() => nav.openUser(u.id)} onKeyDown={(e) => e.key === 'Enter' && nav.openUser(u.id)}>
                <Avatar user={u} size={56} ring />
                <span className="strong person-name">{u.name}<Verified user={u} size={14} /></span>
                <span className="muted xsmall">{u.city || 'Traveler'}</span>
                <FollowButton userId={u.id} />
              </div>
            ))}
          </div>
        </section>
      ) : <Empty icon={UserCheck} title="You're not following anyone yet" text="Tap Follow on someone above or on their profile. You'll hear when they host a trip." />)}

      {tab === 'following' && !following.length ? null : feed.length ? (
        <div className="feed">
          {feed.map((t) => {
            const host = db.users[t.ownerId]
            return (
              <article key={t.id} className="card feed-card">
                <header className="feed-head">
                  <button className="avatar-btn" onClick={() => nav.openUser(host.id)} aria-label={`${host.name}'s profile`}><Avatar user={host} size={40} /></button>
                  <div className="grow min0">
                    <span className="strong"><UserLink user={host} /></span>
                    <span className="muted small feed-where"><Flag code={t.country} size={13} />{t.destination} · <CalendarDays size={13} />{new Date(t.start + 'T00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}</span>
                  </div>
                  <FollowButton userId={host.id} />
                </header>
                <PhotoGrid trip={t} db={db} limit={5} onOpen={() => nav.openAlbum(t.id)} />
                {t.description && <p className="desc">{t.description}</p>}
                <footer className="feed-foot">
                  <Members trip={{ ...t, groupSize: t.members.length }} users={db.users} size={26} />
                  <span className="muted small">{t.members.length} travelers</span>
                  <button className="btn btn-ghost btn-sm ml-auto" onClick={() => nav.openAlbum(t.id)}><Images size={15} />View album · {t.photos.length}</button>
                </footer>
              </article>
            )
          })}
        </div>
      ) : (
        <Empty icon={Users} title={tab === 'following' ? 'No trip albums from them yet' : 'No trip albums yet'} text={tab === 'following' ? 'When people you follow finish a trip and share photos, they show up here.' : 'Follow travelers above, and their trip photos will show up here.'} />
      )}
    </div>
  )
}
