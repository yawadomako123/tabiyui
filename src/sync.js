// Supabase sync for store.js.
// The screens keep reading one in-memory `db` object. When someone is signed in with Google:
//   loadAll()   fills it from the database (row level security decides what each person can see),
//   syncOut()   compares the db before and after each change and writes only what changed,
//   subscribe() streams other people's changes back in (Supabase Realtime).
// The table layout and security rules are in supabase/schema.sql.
import { supabase } from './auth.js'

// ---------- rows <-> app objects ----------
const strip = (prefix, s) => (s && s.startsWith(prefix) ? s.slice(prefix.length) : s)
export const toUser = (r) => ({ ...r.data, id: r.id, isBot: false })
export const toTrip = (r) => ({ ...r.data, id: r.id, ownerId: r.owner_id, members: r.members })
export const toRequest = (r) => ({ ...r.data, id: r.id, tripId: r.trip_id, userId: r.user_id, status: r.status })
export const toMessage = (r) => ({ ...r.data, id: r.id, tripId: r.trip_id, userId: r.user_id })
export const toReview = (r) => ({ ...r.data, id: r.id, tripId: r.trip_id, from: r.reviewer, to: r.reviewee })
export const toComment = (r) => ({ id: r.id, ...(r.post_id ? { postId: r.post_id } : { tripId: r.trip_id }), userId: r.user_id, text: r.text, replyTo: r.reply_to || null, createdAt: new Date(r.created_at).getTime() })
export const toPost = (r) => ({ ...r.data, id: r.id, userId: r.user_id, createdAt: new Date(r.created_at).getTime() })
export const toIdea = (r) => ({ ...r.data, id: r.id, userId: r.user_id, interested: [] })
export const toCheckin = (r) => ({ ...r.data, id: r.id, userId: r.user_id, dueAt: new Date(r.due_at).getTime(), status: r.status, alerted: r.alerted })
export const toNotification = (r) => ({ ...r.data, id: r.id, userId: r.user_id })
export const toVerification = (r) => ({
  status: r.status, idType: r.id_type, pose: r.pose, note: r.note || '',
  selfieId: r.selfie_path && 'sbv:' + r.selfie_path, idId: r.id_path && 'sbv:' + r.id_path,
  submittedAt: new Date(r.submitted_at).getTime(), reviewedAt: r.reviewed_at && new Date(r.reviewed_at).getTime(),
})
const profileData = (u) => { const { id, isBot, emergency, ...rest } = u; return rest }
const tripData = (t) => { const { id, ...rest } = t; return rest }

// ---------- load ----------
const rows = async (q) => { const { data, error } = await q; if (error) throw error; return data || [] }

function withInterest(ideas, interest) {
  const out = Object.fromEntries(ideas.map((r) => [r.id, toIdea(r)]))
  for (const i of interest) out[i.idea_id]?.interested.push(i.user_id)
  return out
}

export async function loadAll(meId) {
  const [profiles, vers, trips, reqs, msgs, notifs, follows, blocks, state, admin, reviews, ideas, interest, checkins, likes, comments, posts, postLikes, postComments] = await Promise.all([
    rows(supabase.from('profiles').select('*')),
    rows(supabase.from('verifications').select('*')),
    rows(supabase.from('trips').select('*')),
    rows(supabase.from('requests').select('*')),
    rows(supabase.from('messages').select('*').order('created_at').limit(10000)),
    rows(supabase.from('notifications').select('*').eq('user_id', meId).order('created_at', { ascending: false }).limit(200)),
    rows(supabase.from('follows').select('*')),
    rows(supabase.from('blocks').select('*')),
    rows(supabase.from('user_state').select('*').eq('user_id', meId)),
    rows(supabase.from('admins').select('user_id').eq('user_id', meId)),
    rows(supabase.from('reviews').select('*')).catch(() => []),
    rows(supabase.from('ideas').select('*').order('created_at', { ascending: false }).limit(500)).catch(() => []),
    rows(supabase.from('idea_interest').select('*')).catch(() => []),
    rows(supabase.from('checkins').select('*').eq('user_id', meId).eq('status', 'active')).catch(() => []),
    rows(supabase.from('likes').select('user_id,trip_id,photo_id')).catch(() => []),
    rows(supabase.from('comments').select('*').order('created_at', { ascending: false }).limit(3000)).catch(() => []),
    rows(supabase.from('posts').select('*').order('created_at', { ascending: false }).limit(1000)).catch(() => []),
    rows(supabase.from('post_likes').select('user_id,post_id')).catch(() => []),
    rows(supabase.from('post_comments').select('*').order('created_at', { ascending: false }).limit(5000)).catch(() => []),
  ])
  const isAdmin = admin.length > 0
  const reports = isAdmin ? await rows(supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(200)) : []
  const st = state[0]?.data || {}
  const users = Object.fromEntries(profiles.map((r) => [r.id, toUser(r)]))
  if (users[meId] && st.emergency) users[meId] = { ...users[meId], emergency: st.emergency }
  const follow = {}, block = {}
  for (const f of follows) (follow[f.follower] ||= []).push(f.followee)
  for (const b of blocks) (block[b.blocker] ||= []).push(b.blocked)
  const like = {}
  for (const l of likes) (like[l.trip_id + '|' + l.photo_id] ||= []).push(l.user_id)
  const postLike = {}
  for (const l of postLikes) (postLike[l.post_id] ||= []).push(l.user_id)
  return {
    users,
    verifications: Object.fromEntries(vers.map((r) => [r.user_id, toVerification(r)])),
    trips: Object.fromEntries(trips.map((r) => [r.id, toTrip(r)])),
    requests: Object.fromEntries(reqs.map((r) => [r.id, toRequest(r)])),
    messages: Object.fromEntries(msgs.map((r) => [r.id, toMessage(r)])),
    notifications: notifs.map(toNotification),
    follows: follow, blocks: block, likes: like,
    comments: Object.fromEntries([...comments, ...postComments].map((r) => [r.id, toComment(r)])),
    posts: Object.fromEntries(posts.map((r) => [r.id, toPost(r)])), postLikes: postLike,
    reviews: Object.fromEntries(reviews.map((r) => [r.id, toReview(r)])),
    ideas: withInterest(ideas, interest),
    checkins: Object.fromEntries(checkins.map((r) => [r.id, toCheckin(r)])),
    reports: reports.map((r) => ({ ...r.data, id: r.id, by: r.reporter, status: r.status })),
    saved: { [meId]: st.saved || {} }, swipes: { [meId]: st.swipes || {} },
    reads: Object.fromEntries(Object.entries(st.reads || {}).map(([k, v]) => [meId + ':' + k, v])),
    isAdmin,
  }
}

export async function loadTripMessages(tripId) {
  return (await rows(supabase.from('messages').select('*').eq('trip_id', tripId).order('created_at'))).map(toMessage)
}

// ---------- write ----------
// Writes run one after another, in the order the changes happened.
let queue = Promise.resolve()
let onError = () => {}
export function setErrorHandler(fn) { onError = fn }
function run(label, fn) {
  queue = queue.then(async () => {
    const res = await fn()
    if (res?.error) throw res.error
  }).catch((e) => { console.error('Sync failed:', label, e); onError(label, e) })
}

const changedKeys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k])
const pairs = (map) => new Set(Object.entries(map || {}).flatMap(([a, list]) => list.map((b) => a + '|' + b)))

let stateTimer = null
export function syncOut(prev, next, meId) {
  if (!meId || prev === next) return

  // trips that are new have to exist before their first messages
  const tripIns = [], tripPatch = [], tripDel = []
  if (prev.trips !== next.trips) {
    for (const [id, t] of Object.entries(next.trips)) {
      const old = prev.trips[id]
      if (!old) { if (t.ownerId === meId) tripIns.push(t) }
      else if (old !== t) {
        const patch = {}
        for (const k of changedKeys(old, t)) patch[k] = t[k] === undefined ? null : t[k]
        if (Object.keys(patch).length) tripPatch.push([id, patch])
      }
    }
    for (const id of Object.keys(prev.trips)) if (!next.trips[id]) tripDel.push(id)
  }
  for (const t of tripIns) run('create trip', () => supabase.from('trips').insert({ id: t.id, owner_id: t.ownerId, members: t.members, data: tripData(t) }))

  if (prev.messages !== next.messages) {
    const ins = [], upd = []
    for (const [id, m] of Object.entries(next.messages)) {
      const old = prev.messages[id]
      if (!old) { if (m.userId === meId || (m.system && !m.remote)) ins.push(m) }
      else if (old !== m) upd.push(m)
    }
    if (ins.length) run('send message', () => supabase.from('messages').insert(ins.map((m) => ({ id: m.id, trip_id: m.tripId, user_id: m.userId || null, data: m }))))
    for (const m of upd) run('update message', () => supabase.from('messages').update({ data: m }).eq('id', m.id))
  }

  for (const [id, patch] of tripPatch) run('update trip', () => supabase.rpc('patch_trip', { p_id: id, p_patch: patch }))
  for (const id of tripDel) run('delete trip', () => supabase.from('trips').delete().eq('id', id))

  if (prev.users !== next.users && prev.users[meId] !== next.users[meId] && next.users[meId]) {
    const u = next.users[meId]
    if (JSON.stringify(profileData(u)) !== JSON.stringify(profileData(prev.users[meId] || {})))
      run('save profile', () => supabase.from('profiles').upsert({ id: meId, data: profileData(u), updated_at: new Date().toISOString() }))
  }

  if (prev.verifications !== next.verifications) {
    const v = next.verifications[meId]
    if (v && v !== prev.verifications[meId] && v.status === 'pending')
      run('submit verification', () => supabase.from('verifications').upsert({
        user_id: meId, status: 'pending', selfie_path: strip('sbv:', v.selfieId), id_path: strip('sbv:', v.idId),
        id_type: v.idType, pose: v.pose, note: null, reviewed_at: null, submitted_at: new Date().toISOString(),
      }))
  }

  if (prev.requests !== next.requests) {
    for (const [id, r] of Object.entries(next.requests)) {
      const old = prev.requests[id]
      const trip = next.trips[r.tripId]
      if (!old) {
        if (r.userId === meId) run('ask to join', () => supabase.from('requests').insert({ id, trip_id: r.tripId, user_id: r.userId, host_id: trip.ownerId, status: r.status, data: r }))
      } else if (old !== r) run('answer request', () => supabase.from('requests').update({ status: r.status, data: r }).eq('id', id))
    }
    for (const id of Object.keys(prev.requests)) if (!next.requests[id]) run('cancel request', () => supabase.from('requests').delete().eq('id', id))
  }

  if (prev.notifications !== next.notifications) {
    const before = new Map(prev.notifications.map((n) => [n.id, n]))
    const ins = [], mine = []
    for (const n of next.notifications) {
      const old = before.get(n.id)
      if (!old) { if (!n.remote) ins.push(n) }
      else if (old !== n && n.userId === meId) mine.push(n)
    }
    const row = (n) => { const { remote, ...data } = n; return { id: n.id, user_id: n.userId, data } }
    if (ins.length) run('notify', () => supabase.from('notifications').insert(ins.map(row)))
    if (mine.length) run('update notifications', () => supabase.from('notifications').upsert(mine.map(row)))
  }

  if (prev.follows !== next.follows) {
    const a = pairs(prev.follows), b = pairs(next.follows)
    for (const p of b) if (!a.has(p)) { const [follower, followee] = p.split('|'); if (follower === meId) run('follow', () => supabase.from('follows').insert({ follower, followee })) }
    for (const p of a) if (!b.has(p)) { const [follower, followee] = p.split('|'); if (follower === meId || followee === meId) run('unfollow', () => supabase.from('follows').delete().match({ follower, followee })) }
  }

  if (prev.comments !== next.comments) {
    for (const [id, c] of Object.entries(next.comments || {})) {
      if (prev.comments?.[id] || c.userId !== meId) continue
      if (c.postId) run('comment', () => supabase.from('post_comments').insert({ id, post_id: c.postId, user_id: meId, text: c.text, reply_to: c.replyTo }))
      else run('comment', () => supabase.from('comments').insert({ id, trip_id: c.tripId, user_id: meId, text: c.text, reply_to: c.replyTo }))
    }
    for (const [id, c] of Object.entries(prev.comments || {})) {
      // A deleted post takes its comments with it in the database.
      if (next.comments?.[id] || (c.postId && !next.posts?.[c.postId])) continue
      run('delete comment', () => supabase.from(c.postId ? 'post_comments' : 'comments').delete().eq('id', id))
    }
  }

  if (prev.posts !== next.posts) {
    for (const [id, p] of Object.entries(next.posts || {})) {
      if (prev.posts?.[id] || p.userId !== meId) continue
      const { id: _, userId, createdAt, ...data } = p
      run('post', () => supabase.from('posts').insert({ id, user_id: meId, data }))
    }
    for (const [id, p] of Object.entries(prev.posts || {})) {
      if (next.posts?.[id]) continue
      run('delete post', () => supabase.from('posts').delete().eq('id', id))
      // Take the files down too (only your own; the safety team's deletes leave them).
      const paths = p.userId === meId ? p.media.flatMap((m) => [m.mediaId, m.poster]).filter((x) => x?.startsWith('sb:')).map((x) => x.slice(3)) : []
      if (paths.length) supabase.storage.from('media').remove(paths).catch(() => {})
    }
  }

  if (prev.postLikes !== next.postLikes) {
    const keys = (o) => new Set(Object.entries(o || {}).flatMap(([k, ids]) => ids.includes(meId) ? [k] : []))
    const a = keys(prev.postLikes), b = keys(next.postLikes)
    for (const k of b) if (!a.has(k)) run('like', () => supabase.from('post_likes').insert({ user_id: meId, post_id: k }))
    for (const k of a) if (!b.has(k) && next.posts?.[k]) run('unlike', () => supabase.from('post_likes').delete().match({ user_id: meId, post_id: k }))
  }

  if (prev.likes !== next.likes) {
    const keys = (o) => new Set(Object.entries(o || {}).flatMap(([k, ids]) => ids.includes(meId) ? [k] : []))
    const a = keys(prev.likes), b = keys(next.likes)
    for (const k of b) if (!a.has(k)) { const [trip_id, photo_id] = k.split('|'); run('like', () => supabase.from('likes').insert({ user_id: meId, trip_id, photo_id })) }
    for (const k of a) if (!b.has(k)) { const [trip_id, photo_id] = k.split('|'); run('unlike', () => supabase.from('likes').delete().match({ user_id: meId, trip_id, photo_id })) }
  }

  if (prev.blocks !== next.blocks) {
    const a = pairs(prev.blocks), b = pairs(next.blocks)
    for (const p of b) if (!a.has(p)) { const [blocker, blocked] = p.split('|'); if (blocker === meId) run('block', () => supabase.from('blocks').insert({ blocker, blocked })) }
    for (const p of a) if (!b.has(p)) { const [blocker, blocked] = p.split('|'); if (blocker === meId) run('unblock', () => supabase.from('blocks').delete().match({ blocker, blocked })) }
  }

  if (prev.reviews !== next.reviews) {
    for (const [id, r] of Object.entries(next.reviews || {})) {
      if (r.from !== meId || prev.reviews?.[id] === r) continue
      const { id: _, tripId, from, to, ...data } = r
      run('save review', () => supabase.from('reviews').upsert({ id, trip_id: tripId, reviewer: from, reviewee: to, data }))
    }
  }

  if (prev.ideas !== next.ideas) {
    const a = prev.ideas || {}, b = next.ideas || {}
    for (const [id, i] of Object.entries(b)) {
      const old = a[id]
      if (old === i) continue
      if (i.userId === meId) {
        const { id: _, userId, interested, ...data } = i
        if (!old || JSON.stringify({ ...old, interested: [] }) !== JSON.stringify({ ...i, interested: [] }))
          run(old ? 'update idea' : 'post idea', () => supabase.from('ideas').upsert({ id, user_id: meId, data }))
      }
      const was = old?.interested.includes(meId), now = i.interested.includes(meId)
      if (now && !was) run('save interest', () => supabase.from('idea_interest').insert({ idea_id: id, user_id: meId }))
      if (was && !now) run('save interest', () => supabase.from('idea_interest').delete().match({ idea_id: id, user_id: meId }))
    }
    for (const [id, i] of Object.entries(a)) if (!b[id] && i.userId === meId) run('delete idea', () => supabase.from('ideas').delete().eq('id', id))
  }

  if (prev.checkins !== next.checkins) {
    for (const [id, c] of Object.entries(next.checkins || {})) {
      if (c.userId !== meId || prev.checkins?.[id] === c) continue
      const { id: _, userId, dueAt, status, alerted, ...data } = c
      run('save check-in', () => supabase.from('checkins').upsert({ id, user_id: meId, due_at: new Date(dueAt).toISOString(), status, alerted, data }))
    }
  }

  if (prev.reports !== next.reports) {
    const seen = new Set(prev.reports.map((r) => r.id))
    for (const r of next.reports) if (!seen.has(r.id)) run('report', () => supabase.from('reports').insert({ id: r.id, reporter: meId, data: r }))
  }

  // Private state (saved trips, swipes, read markers, emergency contact) is written at most once a second.
  const pre = meId + ':'
  const stateOf = (d) => ({
    saved: d.saved[meId] || {}, swipes: d.swipes[meId] || {}, emergency: d.users[meId]?.emergency || null,
    reads: Object.fromEntries(Object.entries(d.reads).filter(([k]) => k.startsWith(pre)).map(([k, v]) => [k.slice(pre.length), v])),
  })
  if (prev.saved !== next.saved || prev.swipes !== next.swipes || prev.reads !== next.reads || prev.users[meId]?.emergency !== next.users[meId]?.emergency) {
    clearTimeout(stateTimer)
    stateTimer = setTimeout(() => run('save state', () => supabase.from('user_state').upsert({ user_id: meId, data: stateOf(next), updated_at: new Date().toISOString() })), 1000)
  }
}

export const reviewRemote = (userId, approve, note) => run('review', () => supabase.rpc('review_verification', { p_user: userId, p_approve: approve, p_note: note }))

// ---------- live updates ----------
const TABLES = ['profiles', 'verifications', 'trips', 'requests', 'messages', 'follows', 'blocks', 'reviews', 'ideas', 'idea_interest', 'likes', 'comments', 'posts', 'post_likes', 'post_comments']
export function subscribe(meId, onChange) {
  const ch = supabase.channel('tabiyui-' + meId)
  for (const table of TABLES) ch.on('postgres_changes', { event: '*', schema: 'public', table }, (p) => onChange(table, p))
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${meId}` }, (p) => onChange('notifications', p))
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'checkins', filter: `user_id=eq.${meId}` }, (p) => onChange('checkins', p))
  ch.subscribe()
  return () => supabase.removeChannel(ch)
}
