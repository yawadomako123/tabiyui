// App data store. Every read and write goes through this file.
// Signed in with Google: the data lives in Supabase (see sync.js and supabase/schema.sql) and
// other people's changes arrive live. Local preview (npm run dev without signing in): everything
// lives in localStorage with demo travelers that react to what you do.
import { useSyncExternalStore } from 'react'
import { resumePush, pushActive } from './push.js'
import { playChime } from './sounds.js'
import { seedDb, NEW_TRIP_IDEAS } from './seed.js'
import { loadAll, loadTripMessages, syncOut, subscribe, reviewRemote, setErrorHandler,
  toUser, toTrip, toRequest, toMessage, toNotification, toVerification, toReview, toIdea, toCheckin, toComment, toPost } from './sync.js'
import { closestInTrip } from './geo.js'
import { COVERS, APP_NAME, countryName } from './config.js'

const KEY = 'tabiyui-db-v3', OLD_KEY = 'tabiyui-db-v2'
const uid = () => (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, '').slice(0, 16)
const now = () => Date.now()
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5)

let db = load()
const listeners = new Set()

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...seedDb(), ...JSON.parse(raw) }
    // Coming from the previous version: keep real people's profiles, start the demo data fresh.
    const old = JSON.parse(localStorage.getItem(OLD_KEY) || 'null')
    if (old) {
      const fresh = seedDb()
      for (const u of Object.values(old.users || {})) if (!u.isBot) fresh.users[u.id] = u
      fresh.meId = old.meId
      return fresh
    }
  } catch {}
  return seedDb()
}

// Signed in with Google: remoteId is the user's id and shadow is the last state the database has.
let remoteId = null, shadow = null, unsubscribe = null
const emit = () => listeners.forEach((l) => l())

function commit() {
  if (remoteId) {
    const next = { ...db }
    syncOut(shadow, next, remoteId)
    shadow = next
    db = { ...next }
  } else {
    db = { ...db }
    try { localStorage.setItem(KEY, JSON.stringify(db)) } catch (e) { console.warn('Could not save', e) }
  }
  emit()
}

const emptyDb = () => ({
  version: 3, meId: null, users: {}, trips: {}, requests: {}, swipes: {}, messages: {}, reads: {}, events: [],
  notifications: [], follows: {}, saved: {}, blocks: {}, reports: [], verifications: {}, flags: {}, reviews: {}, ideas: {}, checkins: {}, likes: {}, comments: {}, posts: {}, postLikes: {},
})

let lastLimitToast = 0
setErrorHandler((label, e) => {
  if (String(e?.message || '').includes('rate_limit')) {
    if (Date.now() - lastLimitToast < 10000) return
    lastLimitToast = Date.now()
    return toast("You're going a bit fast. Take a short break and try again in a few minutes.", 'x')
  }
  toast(label === 'update trip' || label === 'send message'
    ? "That didn't save. Check your connection and try again." : `Couldn't ${label}. Please try again.`, 'x')
})

async function startRemote(authUser) {
  stopRemote()
  remoteId = authUser.id
  db = { ...emptyDb(), meId: authUser.id, ready: false }
  shadow = db
  emit()
  try {
    const data = await loadAll(authUser.id)
    if (remoteId !== authUser.id) return
    shadow = { ...emptyDb(), ...data, meId: authUser.id, ready: true }
    db = { ...shadow }
    unsubscribe = subscribe(authUser.id, applyRemote)
    resumePush(authUser.id)
  } catch (e) {
    console.error(e)
    db = { ...db, ready: true, loadError: true }
  }
  emit()
}
function stopRemote() {
  unsubscribe?.(); unsubscribe = null; activeCall = null
  remoteId = null; shadow = null
}
export function retrySession(authUser) { startRemote(authUser) }

// A change made by someone else (or the server) arrived. It goes into both db and shadow, so it
// isn't written back; follow-up effects (like a notification for you) are written normally.
function applyRemote(table, { eventType, new: row, old }) {
  if (!remoteId) return
  const put = (key, id, val) => { db[key] = { ...db[key], [id]: val }; shadow[key] = { ...shadow[key], [id]: val } }
  const del = (key, id) => { for (const d of [db, shadow]) { const c = { ...d[key] }; delete c[id]; d[key] = c } }
  const meId = remoteId
  const gone = eventType === 'DELETE'

  if (table === 'profiles') {
    if (gone) del('users', old.id)
    else put('users', row.id, row.id === meId ? { ...toUser(row), emergency: db.users[meId]?.emergency } : toUser(row))
  } else if (table === 'verifications') {
    if (gone) del('verifications', old.user_id)
    else put('verifications', row.user_id, toVerification(row))
  } else if (table === 'trips') {
    if (gone) {
      del('trips', old.id)
      for (const d of [db, shadow]) {
        d.messages = Object.fromEntries(Object.entries(d.messages).filter(([, m]) => m.tripId !== old.id))
        d.requests = Object.fromEntries(Object.entries(d.requests).filter(([, r]) => r.tripId !== old.id))
      }
    } else {
      const t = toTrip(row), before = db.trips[t.id]
      put('trips', t.id, t)
      if (t.call && t.call.id !== before?.call?.id && t.call.startedBy !== meId && t.members.includes(meId)) {
        notify(meId, { type: 'call', tripId: t.id, userId: t.call.startedBy, text: `${db.users[t.call.startedBy]?.name || 'Someone'} started a ${t.call.kind} call in ${t.destination}` })
      }
      if (activeCall?.tripId === t.id && t.call?.id !== activeCall.callId) activeCall = null
      // Just joined: fetch the chat history you couldn't see before.
      if (t.members.includes(meId) && !before?.members.includes(meId)) {
        loadTripMessages(t.id).then((list) => {
          if (!remoteId) return
          for (const m of list) put('messages', m.id, m)
          commit()
        }).catch(console.error)
      }
    }
  } else if (table === 'requests') {
    if (gone) del('requests', old.id)
    else put('requests', row.id, toRequest(row))
  } else if (table === 'messages') {
    if (gone) del('messages', old.id)
    else {
      const m = toMessage(row), isNew = !db.messages[m.id], trip = db.trips[m.tripId]
      put('messages', m.id, m)
      if (isNew && m.userId && m.userId !== meId && !m.system && trip?.members.includes(meId) && viewing !== m.tripId && !isBlockedPair(meId, m.userId)) {
        notify(meId, { type: 'message', tripId: m.tripId, userId: m.userId, text: `${db.users[m.userId]?.name || 'Someone'} in ${trip.destination}: ${msgPreview(m)}` })
      }
    }
  } else if (table === 'follows' || table === 'blocks') {
    const [a, b] = table === 'follows' ? ['follower', 'followee'] : ['blocker', 'blocked']
    const r = gone ? old : row
    for (const d of [db, shadow]) {
      const list = (d[table][r[a]] || []).filter((x) => x !== r[b])
      d[table] = { ...d[table], [r[a]]: gone ? list : [...list, r[b]] }
    }
  } else if (table === 'likes') {
    const r = gone ? old : row, k = r.trip_id + '|' + r.photo_id
    for (const d of [db, shadow]) {
      const list = ((d.likes || {})[k] || []).filter((x) => x !== r.user_id)
      d.likes = { ...d.likes, [k]: gone ? list : [...list, r.user_id] }
    }
  } else if (table === 'comments') {
    if (gone) del('comments', old.id)
    else {
      const c = toComment(row)
      put('comments', c.id, c)
    }
  } else if (table === 'posts') {
    if (gone) del('posts', old.id)
    else put('posts', row.id, toPost(row))
  } else if (table === 'post_likes') {
    const r = gone ? old : row
    for (const d of [db, shadow]) {
      const list = ((d.postLikes || {})[r.post_id] || []).filter((x) => x !== r.user_id)
      d.postLikes = { ...d.postLikes, [r.post_id]: gone ? list : [...list, r.user_id] }
    }
  } else if (table === 'post_comments') {
    if (gone) del('comments', old.id)
    else { const c = toComment(row); put('comments', c.id, c) }
  } else if (table === 'reviews') {
    if (gone) del('reviews', old.id)
    else put('reviews', row.id, toReview(row))
  } else if (table === 'ideas') {
    if (gone) del('ideas', old.id)
    else put('ideas', row.id, { ...toIdea(row), interested: db.ideas[row.id]?.interested || [] })
  } else if (table === 'idea_interest') {
    const r = gone ? old : row, idea = db.ideas[r.idea_id]
    if (idea) {
      const list = idea.interested.filter((x) => x !== r.user_id)
      put('ideas', idea.id, { ...idea, interested: gone ? list : [...list, r.user_id] })
    }
  } else if (table === 'checkins') {
    if (gone) del('checkins', old.id)
    else if (row.user_id === meId) put('checkins', row.id, toCheckin(row))
  } else if (table === 'notifications') {
    const known = db.notifications.some((n) => n.id === (gone ? old.id : row.id))
    for (const d of [db, shadow]) d.notifications = d.notifications.filter((n) => n.id !== (gone ? old.id : row.id))
    if (!gone) {
      const n = toNotification(row)
      db.notifications = [n, ...db.notifications].sort((x, y) => y.createdAt - x.createdAt)
      shadow.notifications = [n, ...shadow.notifications].sort((x, y) => y.createdAt - x.createdAt)
      if (!known) { toast(n.text, 'bell'); systemAlert(n.text); if (!document.hidden) playChime() }
    }
  }
  commit()
}

// Is the signed-in person's data ready to show?
export function sessionReady(authUser, d = db) {
  if (authUser.remote) return d.meId === authUser.id && d.ready
  return d.meId === authUser.id || !!d.users[d.meId]?.isBot
}
export const isRemote = () => !!remoteId

// Returns the whole db snapshot; derive what you need from it in render.
export function useDb() {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb) },
    () => db
  )
}
const setTrip = (id, patch) => { db.trips = { ...db.trips, [id]: { ...db.trips[id], ...patch } } }

// ---------- toasts ----------
let toasts = []
const toastListeners = new Set()
// icon: 'send' | 'check' | 'users' | 'message' | 'x' | 'rocket' | 'trash' | 'info' | 'shield' | 'link' | 'bell'
export function toast(text, icon = 'info', action) {
  const t = { id: uid(), text, icon, action }
  toasts = [...toasts, t]
  toastListeners.forEach((l) => l())
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); toastListeners.forEach((l) => l()) }, action ? 6000 : 3500)
}
export function dismissToast(id) { toasts = toasts.filter((x) => x.id !== id); toastListeners.forEach((l) => l()) }
export function useToasts() {
  return useSyncExternalStore((cb) => { toastListeners.add(cb); return () => toastListeners.delete(cb) }, () => toasts)
}

// ---------- dates ----------
export const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10) }
export const isPast = (trip) => trip.end < today()
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00') - new Date(a + 'T00:00')) / 86400000)
// "In 12 days", "Tomorrow", "Day 3 of 7", or null once the trip is over.
export function countdown(trip) {
  const t = today()
  if (!trip?.start || trip.end < t) return null
  if (trip.start <= t) return `Day ${dayDiff(trip.start, t) + 1} of ${dayDiff(trip.start, trip.end) + 1}`
  const n = dayDiff(t, trip.start)
  return n === 1 ? 'Tomorrow' : `In ${n} days`
}

// ---------- selectors ----------
export const me = (d = db) => d.users[d.meId]
export const isFull = (trip) => trip.members.length >= trip.groupSize
// The crew chat opens as soon as one other traveler has joined the host.
export const canChat = (trip) => trip.members.length >= 2
export const spotsLeft = (trip) => Math.max(0, trip.groupSize - trip.members.length)

export const verificationOf = (userId, d = db) => d.verifications[userId] || { status: 'none' }
export const isVerified = (user, d = db) => !!user && (user.isBot || verificationOf(user.id, d).status === 'approved')

export const blockedBy = (userId, d = db) => d.blocks[userId] || []
export const isBlockedPair = (a, b, d = db) => blockedBy(a, d).includes(b) || blockedBy(b, d).includes(a)

export const followingOf = (userId, d = db) => d.follows[userId] || []
export const followersOf = (userId, d = db) => Object.entries(d.follows).filter(([, list]) => list.includes(userId)).map(([id]) => id)
export const isFollowing = (userId, d = db) => followingOf(d.meId, d).includes(userId)

export const isSaved = (tripId, d = db) => !!d.saved[d.meId]?.[tripId]
export const savedTrips = (d = db) => Object.entries(d.saved[d.meId] || {})
  .sort((a, b) => b[1] - a[1]).map(([id]) => d.trips[id]).filter(Boolean)

// Why someone can't join a trip (women-only, age range), or null if they can.
export function eligibility(user, trip) {
  if (!user) return 'Sign in first'
  if (trip.womenOnly && user.gender !== 'woman') return 'This trip is for women only'
  if (trip.ageMin && user.age < trip.ageMin) return `This trip is for ages ${trip.ageMin}–${trip.ageMax || '99'}`
  if (trip.ageMax && user.age > trip.ageMax) return `This trip is for ages ${trip.ageMin || 18}–${trip.ageMax}`
  return null
}

export function vibeMatch(user, trip, d = db) {
  if (!user) return 0
  const owner = d.users[trip.ownerId]
  const theirs = new Set([...(trip.vibes || []), ...(owner?.vibes || [])])
  const mine = user.vibes || []
  if (!mine.length || !theirs.size) return 60
  const overlap = mine.filter((v) => theirs.has(v)).length
  return Math.min(99, Math.round(55 + (overlap / Math.min(mine.length, theirs.size)) * 44))
}

// Upcoming trips this person is allowed to see (hides blocked people and past trips).
export function visibleTrips(d = db) {
  const user = me(d)
  return Object.values(d.trips).filter((t) => !isPast(t) && !isBlockedPair(user?.id, t.ownerId, d))
}

// mode 'nearby': trips whose host or crew live close to you come first
// (same city, then same country, then a short flight away), then best vibe match.
// Faraway trips are still in the deck, just further down.
// mode 'match': best vibe match first, wherever people are.
export function discoverDeck(d = db, mode = 'nearby') {
  const user = me(d)
  if (!user) return []
  const swiped = d.swipes[user.id] || {}
  return visibleTrips(d)
    .filter((t) => t.ownerId !== user.id && !t.members.includes(user.id) && !swiped[t.id] && !isFull(t) && !eligibility(user, t))
    .map((t) => ({ t, near: closestInTrip(user, t, d.users), match: vibeMatch(user, t, d) }))
    .sort((a, b) => mode === 'nearby'
      ? (a.near?.tier ?? 4) - (b.near?.tier ?? 4) || b.match - a.match
      : b.match - a.match)
    .map((x) => x.t)
}

export const requestsFor = (tripId, d = db) => Object.values(d.requests).filter((r) => r.tripId === tripId)
export const myRequest = (tripId, d = db) => Object.values(d.requests).find((r) => r.tripId === tripId && r.userId === d.meId)
export const messagesFor = (tripId, d = db) =>
  Object.values(d.messages).filter((m) => m.tripId === tripId && !m.hidden).sort((a, b) => a.createdAt - b.createdAt)
export const unreadCount = (tripId, d = db) => {
  const since = d.reads[d.meId + ':' + tripId] || 0
  return messagesFor(tripId, d).filter((m) => m.createdAt > since && m.userId !== d.meId && !m.system && !isBlockedPair(d.meId, m.userId, d)).length
}
export const pendingCount = (d = db) => Object.values(d.trips)
  .filter((t) => t.ownerId === d.meId && !isFull(t))
  .reduce((n, t) => n + requestsFor(t.id, d).filter((r) => r.status === 'pending').length, 0)
export const unreadTotal = (d = db) => Object.values(d.trips)
  .filter((t) => t.members.includes(d.meId) && canChat(t))
  .reduce((n, t) => n + unreadCount(t.id, d), 0)

const shortLinks = (text) => text.replace(/https?:\/\/[^\s]+/g, (u) => { try { return new URL(u).hostname.replace('www.', '') } catch { return u } })
export function msgPreview(m) {
  if (m.unsent) return 'Message removed'
  if (m.kind === 'photo') return 'Sent a photo'
  if (m.kind === 'video') return 'Sent a video'
  if (m.kind === 'voice') return 'Voice note'
  if (m.kind === 'poll') return `Poll: ${m.poll.question}`
  if (m.kind === 'call') return `Started a ${m.callKind} call`
  return shortLinks(m.text || '')
}

// Past trips with photos, newest album first (the Travelers feed and profile galleries).
export const albums = (d = db) => Object.values(d.trips)
  .filter((t) => isPast(t) && t.photos?.length && !isBlockedPair(d.meId, t.ownerId, d))
  .sort((a, b) => Math.max(...b.photos.map((p) => p.createdAt)) - Math.max(...a.photos.map((p) => p.createdAt)))

// Signed in, the call you're on is tracked on this device (who else is on it comes from live presence,
// see rtc.js), so two people joining at the same moment can't overwrite each other.
let activeCall = null // { tripId, callId }
export const inCall = (trip, d = db) => !!trip?.call && (remoteId ? activeCall?.callId === trip.call.id : trip.call.joined.includes(d.meId))
export const myCall = (d = db) => Object.values(d.trips).find((t) => inCall(t, d))

// ---------- notifications ----------
let viewing = null
// The open chat, so we don't notify about messages you're already reading.
export function setViewing(tripId) { viewing = tripId }

export const myNotifications = (d = db) => d.notifications.filter((n) => n.userId === d.meId)
export const unreadNotifs = (d = db) => myNotifications(d).filter((n) => !n.read).length

function notify(userId, n) {
  const u = db.users[userId]
  if (!u || u.isBot) return
  if (userId === db.meId && n.type !== 'call' && !document.hidden) playChime() // calls ring instead
  if (n.type === 'message') {
    const ex = db.notifications.find((x) => x.userId === userId && x.type === 'message' && x.tripId === n.tripId && !x.read)
    if (ex) {
      const count = (ex.count || 1) + 1
      db.notifications = db.notifications.map((x) => x === ex
        ? { ...x, count, text: `${count} new messages in ${db.trips[n.tripId].destination}`, createdAt: now() } : x)
      return
    }
  }
  // n.userId is the person who caused it (shown as the avatar); stored as fromId so it never replaces the recipient.
  db.notifications = [{ id: 'n_' + uid(), read: false, createdAt: now(), ...n, fromId: n.userId, userId }, ...db.notifications].slice(0, 200)
  if (userId === db.meId) systemAlert(n.text)
}

// Shows a phone/desktop notification when the app is in the background and alerts are on.
// When this device has push turned on, the server sends those alerts instead (also when the app is closed).
function systemAlert(body) {
  try {
    if (pushActive() || typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return
    if (navigator.serviceWorker?.controller) navigator.serviceWorker.ready.then((r) => r.showNotification(APP_NAME, { body, icon: '/icon-192.png' }))
    else new Notification(APP_NAME, { body, icon: '/icon-192.png' })
  } catch {}
}

export function markNotifRead(id) {
  db.notifications = db.notifications.map((n) => n.id === id ? { ...n, read: true } : n)
  commit()
}
export function markAllNotifsRead() {
  db.notifications = db.notifications.map((n) => n.userId === db.meId ? { ...n, read: true } : n)
  commit()
}

// ---------- session & profile ----------
// Called whenever Google sign-in gives us a user. Returns true if they still need a profile.
export function attachSession(authUser) {
  if (authUser.remote) { if (remoteId !== authUser.id) startRemote(authUser); return }
  if (remoteId) { stopRemote(); db = load() }
  if (db.meId !== authUser.id) { db.meId = authUser.id; commit() }
  const u = db.users[authUser.id]
  return !(u && u.age && u.vibes?.length)
}
export function detachSession() {
  if (remoteId) { stopRemote(); db = load() }
  db.meId = null; commit()
}

export function saveProfile(profile) {
  const id = db.meId
  db.users = { ...db.users, [id]: { ...(db.users[id] || {}), ...profile, id, isBot: false } }
  commit()
}

// Dev preview only: look at the app as one of the demo travelers.
export function switchUser(id) { db.meId = id; commit() }

// ---------- verification ----------
// Free, manual check for now: Google account + a live selfie doing a random pose + a photo of an ID.
// A reviewer compares the selfie with the ID and the profile. Swap in an ID-check provider later.
export function submitVerification({ selfieId, idId, idType, pose }) {
  db.verifications = { ...db.verifications, [db.meId]: { status: 'pending', selfieId, idId, idType, pose, submittedAt: now() } }
  // Local preview: a pretend reviewer approves it after a few seconds. Signed in, an admin reviews it.
  if (!remoteId) schedule(now() + 9000, 'reviewVerification', { userId: db.meId })
  commit()
}
export function reviewVerification(userId, approve, note = '') {
  const v = db.verifications[userId]
  if (!v) return
  if (remoteId) {
    // The server function records it and notifies the person.
    reviewRemote(userId, approve, note)
    db.verifications = { ...db.verifications, [userId]: { ...v, status: approve ? 'approved' : 'rejected', note } }
    return commit()
  }
  db.verifications = { ...db.verifications, [userId]: { ...v, status: approve ? 'approved' : 'rejected', note, reviewedAt: now() } }
  notify(userId, approve
    ? { type: 'verified', text: "You're verified. Welcome to the community." }
    : { type: 'verified', text: `Your verification needs another try${note ? `: ${note}` : ''}` })
  commit()
}

// ---------- safety ----------
export function blockUser(userId) {
  db.blocks = { ...db.blocks, [db.meId]: [...new Set([...blockedBy(db.meId), userId])] }
  db.follows = { ...db.follows, [db.meId]: followingOf(db.meId).filter((x) => x !== userId), [userId]: followingOf(userId).filter((x) => x !== db.meId) }
  commit()
}
export function unblockUser(userId) {
  db.blocks = { ...db.blocks, [db.meId]: blockedBy(db.meId).filter((x) => x !== userId) }
  commit()
}
// targetType: 'user' | 'trip' | 'message'
export function report({ targetType, targetId, reason, note }) {
  db.reports = [...db.reports, { id: 'rp_' + uid(), by: db.meId, targetType, targetId, reason, note, status: 'open', createdAt: now() }]
  commit()
}
export function setEmergencyContact(contact) { saveProfile({ emergency: contact }) }

// ---------- moments: likes on trip photos and videos ----------
export const likesOf = (tripId, photoId, d = db) => d.likes?.[tripId + '|' + photoId] || []
export const likedByMe = (tripId, photoId, d = db) => likesOf(tripId, photoId, d).includes(d.meId)
export function toggleLike(tripId, photoId) {
  const trip = db.trips[tripId], photo = trip?.photos?.find((p) => p.id === photoId)
  if (!photo) return false
  const k = tripId + '|' + photoId, list = likesOf(tripId, photoId)
  const on = !list.includes(db.meId)
  db.likes = { ...db.likes, [k]: on ? [...list, db.meId] : list.filter((x) => x !== db.meId) }
  if (on && photo.userId && photo.userId !== db.meId && !isBlockedPair(db.meId, photo.userId)) {
    notify(photo.userId, { type: 'like', fromId: db.meId, tripId, text: `${me().name} liked your ${photo.type === 'video' ? 'video' : 'photo'} from ${trip.destination}` })
  }
  commit()
  return on
}

// ---------- moments: comments on a finished trip's album ----------
export const COMMENT_MAX = 500
export const commentsOf = (tripId, d = db) => Object.values(d.comments || {})
  .filter((c) => c.tripId === tripId && !c.postId && !isBlockedPair(d.meId, c.userId, d)).sort((a, b) => a.createdAt - b.createdAt)
export const postCommentsOf = (postId, d = db) => Object.values(d.comments || {})
  .filter((c) => c.postId === postId && !isBlockedPair(d.meId, c.userId, d)).sort((a, b) => a.createdAt - b.createdAt)
export const canDeleteComment = (c, d = db) => c.userId === d.meId || !!d.isAdmin
  || (c.postId ? d.posts?.[c.postId]?.userId === d.meId : d.trips[c.tripId]?.ownerId === d.meId)
export function addComment(tripId, text, replyTo) {
  if (tripId?.postId) return addPostComment(tripId.postId, text, replyTo)
  const trip = db.trips[tripId]
  const body = (text || '').trim().slice(0, COMMENT_MAX)
  if (!trip || !body) return null
  const c = { id: 'cm_' + uid(), tripId, userId: db.meId, text: body, replyTo: replyTo || null, createdAt: now() }
  db.comments = { ...db.comments, [c.id]: c }
  // Tell the crew whose moment it is, and the person being replied to.
  const parent = replyTo && db.comments[replyTo]
  const to = new Set([...trip.members, parent?.userId].filter((id) => id && id !== db.meId && !isBlockedPair(db.meId, id)))
  for (const id of to) {
    const what = parent?.userId === id ? 'replied to your comment' : `commented on your ${trip.destination} moment`
    notify(id, { type: 'comment', fromId: db.meId, tripId, text: `${me().name} ${what}: ${body.slice(0, 80)}` })
  }
  // Demo: someone from the crew answers now and then.
  if (!remoteId) {
    const bots = trip.members.filter((id) => id !== db.meId && db.users[id]?.isBot)
    if (bots.length && Math.random() < 0.7) schedule(now() + rand(3000, 8000), 'botComment', { tripId, userId: pick(bots), replyTo: c.id })
  }
  commit()
  return c
}
export function deleteComment(id) {
  const c = db.comments?.[id]
  if (!c || !canDeleteComment(c)) return
  const next = { ...db.comments }
  delete next[id]
  db.comments = next
  commit()
}

// ---------- posts: travel videos and photos anyone can share ----------
// post = { id, userId, media: [{ type: 'video'|'photo', mediaId | src, poster | posterSrc, duration }],
//          caption, topic, place: { destination, country, lat, lon } | null, createdAt }
export const POST_TOPICS = [
  { id: 'vlog', label: 'Vlog' }, { id: 'food', label: 'Food' }, { id: 'stays', label: 'Stays' }, { id: 'tips', label: 'Tips' },
  { id: 'gems', label: 'Hidden gems' }, { id: 'budget', label: 'Budget' }, { id: 'nightlife', label: 'Nightlife' }, { id: 'nature', label: 'Nature' },
]
export const POST_CAPTION_MAX = 500
export const POST_PHOTOS_MAX = 10
export const postsOf = (userId, d = db) => Object.values(d.posts || {}).filter((p) => p.userId === userId).sort((a, b) => b.createdAt - a.createdAt)
export const visiblePosts = (d = db) => Object.values(d.posts || {}).filter((p) => d.users[p.userId] && !isBlockedPair(d.meId, p.userId, d))
export const postLikesOf = (postId, d = db) => d.postLikes?.[postId] || []
export const postLikedByMe = (postId, d = db) => postLikesOf(postId, d).includes(d.meId)
export function togglePostLike(postId) {
  const post = db.posts?.[postId]
  if (!post) return false
  const list = postLikesOf(postId), on = !list.includes(db.meId)
  db.postLikes = { ...db.postLikes, [postId]: on ? [...list, db.meId] : list.filter((x) => x !== db.meId) }
  if (on && post.userId !== db.meId && !isBlockedPair(db.meId, post.userId)) {
    notify(post.userId, { type: 'like', fromId: db.meId, postId, text: `${me().name} liked your ${post.media[0]?.type === 'video' ? 'video' : 'post'}${post.place ? ` from ${post.place.destination}` : ''}` })
  }
  commit()
  return on
}
export function createPost({ media, caption, topic, place }) {
  if (!media?.length) return null
  const post = { id: 'po_' + uid(), userId: db.meId, media: media.slice(0, POST_PHOTOS_MAX), caption: (caption || '').trim().slice(0, POST_CAPTION_MAX), topic: topic || null, place: place || null, createdAt: now() }
  db.posts = { ...db.posts, [post.id]: post }
  // Demo: people react to a new post after a little while.
  if (!remoteId) {
    const bots = shuffle(Object.values(db.users).filter((u) => u.isBot)).slice(0, 3)
    bots.forEach((b, k) => schedule(now() + rand(4000, 9000) + k * 2500, 'botPostLike', { postId: post.id, userId: b.id }))
  }
  commit()
  return post
}
export function deletePost(postId) {
  const post = db.posts?.[postId]
  if (!post || (post.userId !== db.meId && !db.isAdmin)) return
  const next = { ...db.posts }
  delete next[postId]
  db.posts = next
  db.comments = Object.fromEntries(Object.entries(db.comments || {}).filter(([, c]) => c.postId !== postId))
  commit()
}
function addPostComment(postId, text, replyTo) {
  const post = db.posts?.[postId]
  const body = (text || '').trim().slice(0, COMMENT_MAX)
  if (!post || !body) return null
  const c = { id: 'cm_' + uid(), postId, userId: db.meId, text: body, replyTo: replyTo || null, createdAt: now() }
  db.comments = { ...db.comments, [c.id]: c }
  const parent = replyTo && db.comments[replyTo]
  const to = new Set([post.userId, parent?.userId].filter((id) => id && id !== db.meId && !isBlockedPair(db.meId, id)))
  for (const id of to) {
    const what = parent?.userId === id ? 'replied to your comment' : 'commented on your post'
    notify(id, { type: 'comment', fromId: db.meId, postId, text: `${me().name} ${what}: ${body.slice(0, 80)}` })
  }
  commit()
  return c
}

// ---------- follows & saves ----------
export function follow(userId) {
  if (userId === db.meId || isFollowing(userId)) return
  db.follows = { ...db.follows, [db.meId]: [...followingOf(db.meId), userId] }
  const u = db.users[userId]
  if (u?.isBot) {
    if (Math.random() < 0.6) schedule(now() + rand(2500, 5000), 'botFollowBack', { userId })
    if (!db.flags[`newtrip_${userId}`]) { db.flags = { ...db.flags, [`newtrip_${userId}`]: true }; schedule(now() + rand(9000, 15000), 'botNewTrip', { userId }) }
  } else if (u) notify(userId, { type: 'follow', userId: db.meId, text: `${me().name} started following you` })
  commit()
}
export function unfollow(userId) {
  db.follows = { ...db.follows, [db.meId]: followingOf(db.meId).filter((x) => x !== userId) }
  commit()
}
export function toggleSave(tripId) {
  const mine = { ...(db.saved[db.meId] || {}) }
  if (mine[tripId]) delete mine[tripId]; else mine[tripId] = now()
  db.saved = { ...db.saved, [db.meId]: mine }
  commit()
  return !!mine[tripId]
}

// ---------- trips ----------
export function createTrip(data) {
  const id = 't_' + uid()
  const trip = { travel: {}, photos: [], plan: [], ...data, id, ownerId: db.meId, members: [db.meId], createdAt: now() }
  db.trips = { ...db.trips, [id]: trip }
  addSystemMessage(id, `${me().name} created this trip`)
  // Demo: a few travelers discover the trip and ask to join.
  const bots = Object.values(db.users).filter((u) => u.isBot && !eligibility(u, trip) && !isBlockedPair(db.meId, u.id))
  shuffle(bots).slice(0, Math.min(bots.length, trip.groupSize + 1)).forEach((b, i) =>
    schedule(now() + 3000 + i * rand(2500, 5000), 'botRequest', { tripId: id, userId: b.id }))
  commit()
  return id
}

export function deleteTrip(tripId) {
  const trips = { ...db.trips }; delete trips[tripId]
  db.trips = trips
  db.requests = Object.fromEntries(Object.entries(db.requests).filter(([, r]) => r.tripId !== tripId))
  db.messages = Object.fromEntries(Object.entries(db.messages).filter(([, m]) => m.tripId !== tripId))
  db.events = db.events.filter((e) => e.payload.tripId !== tripId)
  commit()
}

export function leaveTrip(tripId) {
  const trip = db.trips[tripId]
  if (!trip || trip.ownerId === db.meId) return
  setTrip(tripId, { members: trip.members.filter((m) => m !== db.meId) })
  addSystemMessage(tripId, `${me().name} left the trip`)
  commit()
}

export function swipe(tripId, dir) {
  const trip = db.trips[tripId]
  if (dir === 'right' && (eligibility(me(), trip) || myRequest(tripId))) return
  db.swipes = { ...db.swipes, [db.meId]: { ...(db.swipes[db.meId] || {}), [tripId]: dir } }
  if (dir === 'right') {
    const req = { id: 'r_' + uid(), tripId, userId: db.meId, status: 'pending', createdAt: now() }
    db.requests = { ...db.requests, [req.id]: req }
    const host = db.users[trip.ownerId]
    // Demo: bot hosts answer your request after a moment.
    if (host?.isBot) schedule(now() + rand(2000, 4000), 'botDecide', { requestId: req.id })
    else notify(trip.ownerId, { type: 'request', tripId, userId: db.meId, text: `${me().name} wants to join your ${trip.destination} trip` })
  }
  commit()
}
export const requestJoin = (tripId) => swipe(tripId, 'right')

export function undoSwipe(tripId) {
  const s = { ...(db.swipes[db.meId] || {}) }; delete s[tripId]
  db.swipes = { ...db.swipes, [db.meId]: s }
  db.requests = Object.fromEntries(Object.entries(db.requests)
    .filter(([, r]) => !(r.tripId === tripId && r.userId === db.meId && r.status === 'pending')))
  commit()
}

export function decideRequest(requestId, accept) {
  const req = db.requests[requestId]
  if (!req || req.status !== 'pending') return
  const trip = db.trips[req.tripId]
  if (accept && isFull(trip)) return toast('This crew is already full', 'x')
  db.requests = { ...db.requests, [requestId]: { ...req, status: accept ? 'accepted' : 'declined' } }
  if (accept) addMember(trip.id, req.userId)
  else notify(req.userId, { type: 'declined', tripId: trip.id, text: `${trip.destination} wasn't a match this time` })
  commit()
}

// ---------- getting there ----------
// trip.travel[userId] = { booked: bool, flight: 'KQ 512', arrive: '2027-03-05T14:20' }
export function setTravel(tripId, info) {
  const trip = db.trips[tripId]
  if (!trip || !trip.members.includes(db.meId)) return
  const prev = trip.travel?.[db.meId]
  const travel = { ...(trip.travel || {}) }
  if (info) travel[db.meId] = info; else delete travel[db.meId]
  setTrip(tripId, { travel })
  if (canChat(trip)) {
    // A note from a change made in the last 2 minutes is replaced rather than stacked, and if this
    // change puts things back how they were before it, no new note is needed at all.
    const recent = Object.values(db.messages).find((m) => m.tripId === tripId && m.flightOf === db.meId && !m.hidden && now() - m.createdAt < 120e3)
    let base = prev
    if (recent) { db.messages = { ...db.messages, [recent.id]: { ...recent, hidden: true } }; base = recent.flightPrev || null }
    const same = !!info?.booked === !!base?.booked && (!info?.booked || info.arrive === base?.arrive)
    const text = same ? null
      : info?.booked && !base?.booked ? `${me().name} booked a flight${info.arrive ? `, landing ${fmtArrive(info.arrive)}` : ''}`
      : info?.booked ? `${me().name} changed their flight, now landing ${fmtArrive(info.arrive)}`
      : `${me().name} hasn't booked a flight yet`
    if (text) pushMessage(tripId, null, text, true, { flightOf: db.meId, flightPrev: base || null })
  }
  commit()
}

// Post a message with a link into the crew chat (e.g. a flight search to agree on).
export function shareToChat(tripId, text) {
  const trip = db.trips[tripId]
  if (!trip || !canChat(trip)) return false
  pushMessage(tripId, db.meId, text)
  commit()
  return true
}

export const fmtArrive = (iso) => new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

// ---------- shared itinerary ----------
// trip.plan = [{ id, day: 'YYYY-MM-DD', time: 'HH:MM', title, place, note, by, createdAt }]
export function addPlanItem(tripId, item) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId) || !item.title.trim()) return
  const it = { id: 'pl_' + uid(), ...item, title: item.title.trim(), by: db.meId, createdAt: now() }
  setTrip(tripId, { plan: [...(trip.plan || []), it] })
  if (canChat(trip)) addSystemMessage(tripId, `${me().name} added "${it.title}" to the plan for ${dayLabel(trip, it.day)}`)
  commit()
}
export function updatePlanItem(tripId, id, patch) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId)) return
  setTrip(tripId, { plan: trip.plan.map((p) => p.id === id ? { ...p, ...patch, editedBy: db.meId } : p) })
  commit()
}
export function removePlanItem(tripId, id) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId)) return
  setTrip(tripId, { plan: trip.plan.filter((p) => p.id !== id) })
  commit()
}
// ---------- trip ideas ----------
// A light post with no dates yet: "Zanzibar in March, anyone?" People tap "I'm in".
// when is 'YYYY-MM' or '' for flexible. Ideas for a month that has passed are hidden.
const thisMonth = () => today().slice(0, 7)
export const ideaIsLive = (i) => !i.tripId && (!i.when || i.when >= thisMonth())
export function liveIdeas(d = db) {
  return Object.values(d.ideas || {})
    .filter((i) => ideaIsLive(i) && d.users[i.userId] && !isBlockedPair(d.meId, i.userId, d))
    .sort((a, b) => (b.interested.length - a.interested.length) || (b.createdAt - a.createdAt))
}
export const fmtWhen = (when) => when ? new Date(when + '-01T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'Dates flexible'
export function postIdea({ destination, country, lat, lon, when, note }) {
  const id = 'i_' + uid()
  db.ideas = { ...db.ideas, [id]: { id, userId: db.meId, destination: destination.trim(), country, lat, lon, when: when || '', note: (note || '').trim().slice(0, 200), interested: [], createdAt: now() } }
  // Demo: a few travelers like the idea.
  if (!remoteId) shuffle(Object.values(db.users).filter((u) => u.isBot)).slice(0, 3).forEach((b, i) => schedule(now() + 4000 + i * rand(3000, 6000), 'botIdea', { ideaId: id, userId: b.id }))
  commit()
  return id
}
export function removeIdea(id) {
  if (db.ideas[id]?.userId !== db.meId) return
  const c = { ...db.ideas }; delete c[id]; db.ideas = c
  commit()
}
export function toggleInterest(id) {
  const idea = db.ideas[id]
  if (!idea || idea.userId === db.meId) return
  const on = idea.interested.includes(db.meId)
  db.ideas = { ...db.ideas, [id]: { ...idea, interested: on ? idea.interested.filter((x) => x !== db.meId) : [...idea.interested, db.meId] } }
  if (!on) notify(idea.userId, { type: 'ideaInterest', userId: db.meId, ideaId: id, text: `${me().name} is interested in your ${idea.destination} idea` })
  commit()
}
// The idea's owner posted the real trip: everyone interested hears about it.
export function ideaBecameTrip(ideaId, tripId) {
  const idea = db.ideas[ideaId]
  if (!idea || idea.userId !== db.meId) return
  db.ideas = { ...db.ideas, [ideaId]: { ...idea, tripId } }
  for (const u of idea.interested) notify(u, { type: 'ideaTrip', tripId, userId: db.meId, text: `${me().name} turned the ${idea.destination} idea into a trip. Ask to join before it fills up` })
  commit()
}

// ---------- safety check-ins ----------
// "Check in by 8 pm." If you don't tap "I'm safe" in time, you get an alert (the server sends it
// when signed in, so it arrives even with the app closed), then a second one 20 minutes later.
export const activeCheckin = (d = db) => Object.values(d.checkins || {}).find((c) => c.userId === d.meId && c.status === 'active')
export function startCheckin({ minutes, note, tripId }) {
  for (const c of Object.values(db.checkins)) if (c.status === 'active') db.checkins = { ...db.checkins, [c.id]: { ...c, status: 'cancelled' } }
  const id = 'c_' + uid(), dueAt = now() + minutes * 60000
  db.checkins = { ...db.checkins, [id]: { id, userId: db.meId, dueAt, status: 'active', alerted: 0, note: (note || '').trim().slice(0, 120), tripId: tripId || null, createdAt: now() } }
  if (!remoteId) { schedule(dueAt, 'checkinDue', { checkinId: id, n: 1 }); schedule(dueAt + 20 * 60000, 'checkinDue', { checkinId: id, n: 2 }) }
  commit()
}
export function extendCheckin(minutes) {
  const c = activeCheckin(); if (!c) return
  const dueAt = Math.max(c.dueAt, now()) + minutes * 60000
  db.checkins = { ...db.checkins, [c.id]: { ...c, dueAt, alerted: 0 } }
  if (!remoteId) { db.events = db.events.filter((e) => e.payload.checkinId !== c.id); schedule(dueAt, 'checkinDue', { checkinId: c.id, n: 1 }); schedule(dueAt + 20 * 60000, 'checkinDue', { checkinId: c.id, n: 2 }) }
  commit()
}
export function endCheckin(safe = true) {
  const c = activeCheckin(); if (!c) return
  db.checkins = { ...db.checkins, [c.id]: { ...c, status: safe ? 'safe' : 'cancelled' } }
  if (!remoteId) db.events = db.events.filter((e) => e.payload.checkinId !== c.id)
  commit()
}

const fmtDay = (iso) => new Date(iso + 'T00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
// The text sent to your emergency contact: where you're going, when, and who with.
export function tripShareText(trip, d = db) {
  const u = d.users[d.meId], host = d.users[trip.ownerId], t = trip.travel?.[d.meId] || {}
  const lines = [
    `Hi ${u?.emergency?.name || ''}, here are my travel details from ${APP_NAME}.`.replace('Hi ,', 'Hi,'),
    `Trip: ${trip.destination}${trip.country ? ', ' + countryName(trip.country) : ''}`,
    `Dates: ${fmtDay(trip.start)} to ${fmtDay(trip.end)}`,
    `Host: ${host?.name || 'Unknown'}`,
    `Travelling with: ${trip.members.filter((m) => m !== d.meId).map((m) => d.users[m]?.name).filter(Boolean).join(', ') || 'Nobody else yet'}`,
  ]
  if (t.booked) lines.push(`Flight: ${[t.flight, t.arrive && 'landing ' + fmtArrive(t.arrive)].filter(Boolean).join(', ') || 'booked'}`)
  return lines.join('\n')
}

// ---------- travel buddy reviews ----------
// Once a trip is over (or on its last day), people in the crew can rate each other.
export const canRate = (trip, d = db) => !!trip && trip.end <= today() && trip.members.includes(d.meId) && trip.members.length > 1
export const reviewsOf = (userId, d = db) => Object.values(d.reviews || {}).filter((r) => r.to === userId)
export const myReview = (tripId, to, d = db) => d.reviews?.[`${tripId}:${d.meId}:${to}`]
export const unratedCount = (trip, d = db) => canRate(trip, d) ? trip.members.filter((m) => m !== d.meId && !myReview(trip.id, m, d)).length : 0
export function rateBuddy(tripId, to, up, note = '') {
  const trip = db.trips[tripId]
  if (!canRate(trip) || to === db.meId || !trip.members.includes(to)) return
  const id = `${tripId}:${db.meId}:${to}`
  const before = db.reviews?.[id]
  db.reviews = { ...db.reviews, [id]: { id, tripId, from: db.meId, to, up: !!up, note: up ? note.trim().slice(0, 200) : '', createdAt: before?.createdAt || now(), updatedAt: now() } }
  if (up && !before?.up) notify(to, { type: 'review', tripId, userId: db.meId, text: `${me().name} gave you a thumbs up as a travel buddy for ${trip.destination}` })
  commit()
}

// ---------- crew checklist ----------
export function addCheckItem(tripId, text) {
  const trip = db.trips[tripId]
  const t = text.trim().slice(0, 80)
  if (!trip?.members.includes(db.meId) || !t) return
  if ((trip.checklist || []).some((c) => c.text.toLowerCase() === t.toLowerCase())) return
  setTrip(tripId, { checklist: [...(trip.checklist || []), { id: 'ck_' + uid(), text: t, by: db.meId, done: false, createdAt: now() }] })
  commit()
}
export function toggleCheckItem(tripId, id) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId)) return
  setTrip(tripId, { checklist: trip.checklist.map((c) => c.id === id ? { ...c, done: !c.done, doneBy: c.done ? null : db.meId } : c) })
  commit()
}
export function removeCheckItem(tripId, id) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId)) return
  setTrip(tripId, { checklist: trip.checklist.filter((c) => c.id !== id) })
  commit()
}

// ---------- shared expenses ----------
// An expense: someone paid `amount` for the people in `split` (shared equally).
// A payment back is stored the same way: the payer "paid" for the person they paid.
const cents = (n) => Math.round(n * 100) / 100
export function addExpense(tripId, { title, amount, paidBy, split }) {
  const trip = db.trips[tripId]
  const amt = cents(Number(amount))
  if (!trip?.members.includes(db.meId) || !(amt > 0) || !split?.length || !title.trim()) return
  const e = { id: 'ex_' + uid(), title: title.trim().slice(0, 60), amount: amt, paidBy, split, by: db.meId, createdAt: now() }
  setTrip(tripId, { expenses: [...(trip.expenses || []), e] })
  if (canChat(trip)) addSystemMessage(tripId, `${me().name} added "${e.title}" · ${fmtMoney(amt, trip.currency)}`)
  commit()
}
export function removeExpense(tripId, id) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId)) return
  setTrip(tripId, { expenses: (trip.expenses || []).filter((e) => e.id !== id) })
  commit()
}
export function recordPayment(tripId, from, to, amount) {
  const trip = db.trips[tripId]
  const amt = cents(amount)
  if (!trip?.members.includes(db.meId) || !(amt > 0)) return
  setTrip(tripId, { expenses: [...(trip.expenses || []), { id: 'ex_' + uid(), kind: 'payment', title: 'Paid back', amount: amt, paidBy: from, split: [to], by: db.meId, createdAt: now() }] })
  if (canChat(trip)) addSystemMessage(tripId, `${db.users[from]?.name} paid ${db.users[to]?.name} ${fmtMoney(amt, trip.currency)}`)
  commit()
}
export function setTripCurrency(tripId, currency) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId)) return
  setTrip(tripId, { currency })
  commit()
}
export const fmtMoney = (n, currency = 'USD') => {
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n) } catch { return `${currency} ${n.toFixed(2)}` }
}
// Each person's balance: positive = the crew owes them, negative = they owe.
export function balances(trip) {
  const b = {}
  for (const e of trip.expenses || []) {
    const share = e.amount / e.split.length
    b[e.paidBy] = (b[e.paidBy] || 0) + e.amount
    for (const u of e.split) b[u] = (b[u] || 0) - share
  }
  for (const k of Object.keys(b)) b[k] = cents(b[k])
  return b
}
// The fewest payments that settle everyone up.
export function settlements(trip) {
  const b = balances(trip)
  const owe = Object.entries(b).filter(([, v]) => v < -0.009).map(([id, v]) => [id, -v]).sort((x, y) => y[1] - x[1])
  const get = Object.entries(b).filter(([, v]) => v > 0.009).sort((x, y) => y[1] - x[1])
  const out = []
  let i = 0, j = 0
  while (i < owe.length && j < get.length) {
    const amt = cents(Math.min(owe[i][1], get[j][1]))
    if (amt > 0) out.push({ from: owe[i][0], to: get[j][0], amount: amt })
    owe[i][1] = cents(owe[i][1] - amt); get[j][1] = cents(get[j][1] - amt)
    if (owe[i][1] <= 0.009) i++
    if (get[j][1] <= 0.009) j++
  }
  return out
}

export function dayLabel(trip, day) {
  const n = Math.round((new Date(day + 'T00:00') - new Date(trip.start + 'T00:00')) / 864e5) + 1
  return `Day ${n}`
}

// ---------- trip photos ----------
// trip.photos = [{ id, userId, mediaId | src, caption, createdAt }]
export function addTripPhotos(tripId, items) {
  const trip = db.trips[tripId]
  if (!trip?.members.includes(db.meId) || !items.length) return
  const photos = items.map((p) => ({ id: 'ph_' + uid(), userId: db.meId, caption: '', createdAt: now(), ...p }))
  setTrip(tripId, { photos: [...(trip.photos || []), ...photos] })
  if (canChat(trip) && !isPast(trip)) addSystemMessage(tripId, `${me().name} added ${photos.length} ${photos.every((p) => p.type === 'video') ? 'video' : 'photo'}${photos.length > 1 ? 's' : ''} to the trip album`)
  commit()
}
export function removeTripPhoto(tripId, photoId) {
  const trip = db.trips[tripId]
  setTrip(tripId, { photos: trip.photos.filter((p) => !(p.id === photoId && p.userId === db.meId)) })
  commit()
}

// ---------- chat ----------
function canPost(trip) { return trip && canChat(trip) && trip.members.includes(db.meId) }

export function sendMessage(tripId, text, replyTo) {
  const trip = db.trips[tripId]
  if (!canPost(trip) || !text.trim()) return
  pushMessage(tripId, db.meId, text.trim(), false, replyTo ? { replyTo } : {})
  botsRespond(trip, text)
  commit()
}

// kind: 'photo' ({ mediaId, text }) | 'voice' ({ mediaId, duration })
export function sendMedia(tripId, kind, payload) {
  const trip = db.trips[tripId]
  if (!canPost(trip)) return
  pushMessage(tripId, db.meId, payload.text || '', false, { kind, ...payload })
  // Photos sent in the chat also go into the trip album.
  if (kind === 'photo' || kind === 'video') setTrip(tripId, { photos: [...(trip.photos || []), { id: 'ph_' + uid(), userId: db.meId, mediaId: payload.mediaId, caption: payload.text || '', createdAt: now(), ...(kind === 'video' && { type: 'video', poster: payload.poster, duration: payload.duration }) }] })
  botsRespond(trip, kind === 'voice' ? '__voice' : '__photo')
  commit()
}

// poll = { question, options: ['A', 'B'], multi: bool }
export function createPoll(tripId, { question, options, multi }) {
  const trip = db.trips[tripId]
  if (!canPost(trip)) return
  const poll = { question: question.trim(), multi: !!multi, options: options.map((t) => ({ id: uid(), text: t.trim(), votes: [] })) }
  const m = pushMessage(tripId, db.meId, '', false, { kind: 'poll', poll })
  trip.members.filter((id) => db.users[id]?.isBot).forEach((b) => {
    if (Math.random() < 0.85) schedule(now() + rand(2500, 9000), 'botVote', { tripId, userId: b, msgId: m.id })
  })
  commit()
}
export function vote(msgId, optionId) {
  const m = db.messages[msgId]
  if (!m?.poll) return
  castVote(m, db.meId, optionId)
  commit()
}
function castVote(m, userId, optionId) {
  const options = m.poll.options.map((o) => {
    const has = o.votes.includes(userId)
    if (o.id === optionId) return { ...o, votes: has ? o.votes.filter((v) => v !== userId) : [...o.votes, userId] }
    return m.poll.multi ? o : { ...o, votes: o.votes.filter((v) => v !== userId) }
  })
  db.messages = { ...db.messages, [m.id]: { ...m, poll: { ...m.poll, options } } }
}

// Reactions: m.reactions = { '❤️': [userId, ...] }. One reaction per person; the same emoji again removes it.
export const REACTIONS = ['❤️', '😂', '👍', '🔥', '😮', '✈️']
export function reactTo(msgId, emoji) {
  const m = db.messages[msgId]
  if (!m || m.system || m.unsent || !canPost(db.trips[m.tripId])) return
  const had = m.reactions?.[emoji]?.includes(db.meId)
  const reactions = {}
  for (const [e, ids] of Object.entries(m.reactions || {})) { const rest = ids.filter((id) => id !== db.meId); if (rest.length) reactions[e] = rest }
  if (!had) reactions[emoji] = [...(reactions[emoji] || []), db.meId]
  db.messages = { ...db.messages, [msgId]: { ...m, reactions } }
  commit()
}
// Unsend your own message: it stays in place as "message removed" so replies still make sense.
export function unsendMessage(msgId) {
  const m = db.messages[msgId]
  if (!m || m.userId !== db.meId || m.unsent) return
  const trip = db.trips[m.tripId]
  if (m.kind === 'photo' && trip?.photos?.some((p) => p.mediaId === m.mediaId)) setTrip(trip.id, { photos: trip.photos.filter((p) => p.mediaId !== m.mediaId) })
  db.messages = { ...db.messages, [msgId]: { id: m.id, tripId: m.tripId, userId: m.userId, createdAt: m.createdAt, system: false, kind: 'text', text: '', unsent: true } }
  commit()
}

export function markRead(tripId) {
  db.reads = { ...db.reads, [db.meId + ':' + tripId]: now() }
  db.notifications = db.notifications.map((n) => n.userId === db.meId && n.type === 'message' && n.tripId === tripId ? { ...n, read: true } : n)
  commit()
}

// ---------- calls ----------
// trip.call = { id, kind: 'voice' | 'video', startedBy, startedAt, joined: [userIds] }
// The call screen is real (your own camera and mic). Connecting to other people's devices
// needs a signalling server, which comes with the move to Supabase.
export function startCall(tripId, kind) {
  const trip = db.trips[tripId]
  if (!canPost(trip)) return
  if (trip.call) return joinCall(tripId)
  beginCall(trip, db.meId, kind)
  if (remoteId) activeCall = { tripId, callId: db.trips[tripId].call.id }
  commit()
}
function beginCall(trip, userId, kind) {
  const call = { id: 'c_' + uid(), kind, startedBy: userId, startedAt: now(), joined: [userId] }
  setTrip(trip.id, { call })
  pushMessage(trip.id, userId, '', false, { kind: 'call', callId: call.id, callKind: kind })
  trip.members.filter((id) => id !== userId && db.users[id]?.isBot).forEach((b) => {
    if (Math.random() < 0.75) schedule(now() + rand(1500, 6000), 'botJoinCall', { tripId: trip.id, userId: b, callId: call.id })
  })
  if (userId !== db.meId && trip.members.includes(db.meId)) {
    notify(db.meId, { type: 'call', tripId: trip.id, userId, text: `${db.users[userId].name} started a ${kind} call in ${trip.destination}` })
    schedule(now() + 90000, 'botEndCall', { tripId: trip.id, callId: call.id })
  }
}
export function joinCall(tripId) {
  const trip = db.trips[tripId]
  if (!trip?.call || inCall(trip)) return
  if (remoteId) activeCall = { tripId, callId: trip.call.id }
  if (!trip.call.joined.includes(db.meId)) setTrip(tripId, { call: { ...trip.call, joined: [...trip.call.joined, db.meId] } })
  commit()
}
// othersOnCall: people still connected (from live presence); the last one out ends the call.
export function leaveCall(tripId, othersOnCall = null) {
  const trip = db.trips[tripId]
  activeCall = null
  if (!trip?.call) return commit()
  const joined = trip.call.joined.filter((id) => id !== db.meId)
  const anyoneLeft = othersOnCall ? othersOnCall.length > 0 : joined.some((id) => !db.users[id]?.isBot)
  if (!anyoneLeft) endCall(trip)
  else setTrip(tripId, { call: { ...trip.call, joined } })
  commit()
}
function endCall(trip) {
  const secs = Math.round((now() - trip.call.startedAt) / 1000)
  setTrip(trip.id, { call: null })
  addSystemMessage(trip.id, `${trip.call.kind === 'video' ? 'Video' : 'Voice'} call ended · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`)
}

export function resetDemo() {
  const mine = db.users[db.meId], v = db.verifications[db.meId]
  db = seedDb()
  if (mine) { db.users[mine.id] = mine; db.meId = mine.id }
  if (v) db.verifications[mine.id] = v
  commit()
}

// ---------- internals ----------
function addMember(tripId, userId) {
  const trip = db.trips[tripId]
  if (trip.members.includes(userId) || isFull(trip)) return
  const updated = { ...trip, members: [...trip.members, userId] }
  db.trips = { ...db.trips, [tripId]: updated }
  const name = db.users[userId].name
  addSystemMessage(tripId, `${name} joined the trip`)
  if (updated.members.length === 2) addSystemMessage(tripId, 'The crew chat is open. Say hello and start planning.')

  if (userId === db.meId) {
    toast(`You're in! The ${trip.destination} chat is open`, 'check')
    notify(db.meId, { type: 'accepted', tripId, userId: trip.ownerId, text: `${db.users[trip.ownerId].name} accepted you to ${trip.destination}. The crew chat is open.` })
  } else if (!db.users[userId]?.isBot) {
    notify(userId, { type: 'accepted', tripId, userId: trip.ownerId, text: `You're in! ${me().name} accepted you to ${trip.destination}.` })
  }
  if (userId !== db.meId && updated.members.includes(db.meId)) {
    toast(`${name} joined ${trip.destination}`, 'users')
    notify(db.meId, { type: 'joined', tripId, userId, text: `${name} joined your ${trip.destination} crew` })
  }

  // Demo: some bots have already booked flights.
  if (db.users[userId]?.isBot && Math.random() < 0.6) {
    const t = db.trips[tripId]
    const hour = 8 + Math.floor(Math.random() * 12), min = pick(['05', '20', '35', '50'])
    const flight = pick(['KQ', 'ET', 'EK', 'QR', 'TK', 'BA', 'KL', 'AF']) + ' ' + (100 + Math.floor(Math.random() * 800))
    setTrip(tripId, { travel: { ...(t.travel || {}), [userId]: { booked: true, flight, arrive: `${t.start}T${String(hour).padStart(2, '0')}:${min}` } } })
  }
  // New bot members say hi.
  if (db.users[userId]?.isBot) schedule(now() + rand(1500, 3000), 'botGreet', { tripId, userId, n: updated.members.length })
  // A bot host welcomes you.
  if (userId === db.meId && db.users[trip.ownerId]?.isBot) schedule(now() + rand(1200, 2200), 'botWelcome', { tripId, userId: trip.ownerId })

  if (isFull(updated)) {
    db.requests = Object.fromEntries(Object.entries(db.requests).map(([k, r]) =>
      [k, r.tripId === tripId && r.status === 'pending' ? { ...r, status: 'full' } : r]))
    addSystemMessage(tripId, `Crew complete: ${updated.groupSize} of ${updated.groupSize} travelers`)
  } else if (db.users[trip.ownerId]?.isBot && updated.members.includes(db.meId)) {
    // Demo: more travelers keep joining bot-hosted trips you're in.
    const candidates = Object.values(db.users).filter((u) => u.isBot && !updated.members.includes(u.id) && !eligibility(u, updated))
    if (candidates.length) schedule(now() + rand(6000, 12000), 'botJoin', { tripId, userId: pick(candidates).id })
  }
}

function addSystemMessage(tripId, text) { pushMessage(tripId, null, text, true) }
function pushMessage(tripId, userId, text, system = false, extra = {}) {
  const m = { id: 'm_' + uid(), tripId, userId, text, system, kind: 'text', createdAt: now() + Math.random(), ...extra }
  db.messages = { ...db.messages, [m.id]: m }
  const trip = db.trips[tripId]
  if (!system && userId && userId !== db.meId && trip?.members.includes(db.meId) && viewing !== tripId && !isBlockedPair(db.meId, userId)) {
    notify(db.meId, { type: 'message', tripId, userId, text: `${db.users[userId].name} in ${trip.destination}: ${msgPreview(m)}` })
  }
  return m
}
function schedule(dueAt, type, payload) { db.events = [...db.events, { id: uid(), dueAt, type, payload }] }

function botsRespond(trip, text) {
  const bots = trip.members.filter((id) => id !== db.meId && db.users[id]?.isBot)
  if (!bots.length) return
  const who = pick(bots)
  if (/\b(call|facetime|video)\b/i.test(text) && !trip.call) schedule(now() + rand(2000, 3500), 'botStartCall', { tripId: trip.id, userId: who, kind: /video|facetime/i.test(text) ? 'video' : 'voice' })
  else schedule(now() + rand(1500, 3500), 'botReply', { tripId: trip.id, userId: who, to: text })
}

const GREETS = [
  "Hey everyone! Can't wait for this trip",
  "Hiii, I've been wanting to do this trip forever",
  "So hyped. What's everyone's budget looking like?",
  'Hello hello! Should we hop on a call this week to plan?',
  "Hey! I'm flexible on everything, just happy to be here",
  "Let's gooo. I already have a list of places to eat",
]
const WELCOMES = ['Welcome to the crew! Happy to have you', 'Yay, welcome! Tell us a bit about yourself', "Welcome! We're going to have the best time"]
const PLAN_IDEAS = [
  { title: 'Welcome dinner', time: '19:30', place: '' }, { title: 'Sunset drinks', time: '18:00', place: '' },
  { title: 'Local market', time: '10:00', place: '' }, { title: 'Beach day', time: '11:00', place: '' },
  { title: 'Walking tour of the old town', time: '09:30', place: '' }, { title: 'Cooking class', time: '16:00', place: '' },
]

function botReplyTo(text) {
  if (text === '__photo') return pick(['Omg this is beautiful', 'Saving this', 'Wow, need to go here', 'Okay this is the vibe'])
  if (text === '__voice') return pick(['Haha yes, agreed', 'Just listened, love that', "Facts, I'm in"])
  const t = text.toLowerCase()
  if (/budget|money|\$|cost|price|spend/.test(t)) return pick(["I'm thinking around $1,200 all in, flexible though", 'Mid-range for me, maybe $150 a day?', 'Budget-friendly please. Hostels or an Airbnb are fine'])
  if (/hotel|airbnb|stay|accommodation|villa/.test(t)) return pick(['A group Airbnb would be cheaper', 'I found a villa with a pool, will share the link', 'Somewhere central so we can walk everywhere'])
  if (/flight|fly|ticket|airport/.test(t)) return pick(["I'm flying from Accra, will check prices tonight", "Let's try to land around the same time", 'Flights are usually cheaper midweek'])
  if (/plan|itinerary|schedule/.test(t)) return pick(['I added a few things to the plan tab', "Let's each add one thing we really want to do", 'Check the plan, I put a dinner on day one'])
  if (/\b(hi|hey|hello|yo)\b/.test(t)) return pick(['Heyyy', 'Hello hello!', "Hey! What's up"])
  if (/\?/.test(t)) return pick(["Good question. I'm open to anything", "Let's do a poll", "I'm down either way"])
  return pick(['Haha facts', 'Love that idea', "100% I'm in", 'Ooh yes', 'Adding that to the list', 'This trip is going to be legendary'])
}

function processEvents() {
  if (remoteId) return
  const t = now()
  const due = db.events.filter((e) => e.dueAt <= t)
  if (!due.length) return
  db.events = db.events.filter((e) => e.dueAt > t)
  for (const e of due) {
    const { tripId, userId, requestId } = e.payload
    if (e.type === 'reviewVerification') { if (db.verifications[userId]?.status === 'pending') reviewVerification(userId, true); continue }
    if (e.type === 'botFollowBack') {
      db.follows = { ...db.follows, [userId]: [...new Set([...followingOf(userId), db.meId])] }
      notify(db.meId, { type: 'follow', userId, text: `${db.users[userId].name} followed you back` })
      continue
    }
    if (e.type === 'botNewTrip') { botHostsNewTrip(userId); continue }
    if (e.type === 'botComment') {
      const trip = db.trips[tripId]
      if (trip) {
        const c = { id: 'cm_' + uid(), tripId, userId, text: pick(['Best trip ever, honestly', 'Take me back 😭', 'You have to go, trust me', 'That sunset was unreal', 'Already planning the next one. Want in?', 'Haha this crew was the best']), replyTo: e.payload.replyTo, createdAt: now() }
        db.comments = { ...db.comments, [c.id]: c }
        notify(db.meId, { type: 'comment', fromId: userId, tripId, text: `${db.users[userId].name} replied to your comment: ${c.text}` })
      }
      continue
    }
    if (e.type === 'botPostLike') {
      const post = db.posts?.[e.payload.postId], list = postLikesOf(e.payload.postId)
      if (post && !list.includes(userId)) {
        db.postLikes = { ...db.postLikes, [post.id]: [...list, userId] }
        notify(db.meId, { type: 'like', fromId: userId, postId: post.id, text: `${db.users[userId].name} liked your ${post.media[0]?.type === 'video' ? 'video' : 'post'}${post.place ? ` from ${post.place.destination}` : ''}` })
      }
      continue
    }
    if (e.type === 'botIdea') {
      const idea = db.ideas[e.payload.ideaId]
      if (idea && !idea.interested.includes(userId)) {
        db.ideas = { ...db.ideas, [idea.id]: { ...idea, interested: [...idea.interested, userId] } }
        notify(db.meId, { type: 'ideaInterest', userId, ideaId: idea.id, text: `${db.users[userId].name} is interested in your ${idea.destination} idea` })
      }
      continue
    }
    if (e.type === 'checkinDue') {
      const c = db.checkins[e.payload.checkinId]
      if (c?.status === 'active') {
        db.checkins = { ...db.checkins, [c.id]: { ...c, alerted: e.payload.n } }
        notify(db.meId, { type: 'checkin', text: e.payload.n === 1
          ? 'Time to check in. Are you OK? Tap "I\'m safe", or give yourself more time.'
          : 'You still haven\'t checked in. If you\'re OK, tap "I\'m safe". If you need help, call your emergency contact or local emergency services.' })
      }
      continue
    }
    const trip = db.trips[tripId] || db.trips[db.requests[requestId]?.tripId]
    if (!trip) continue
    if (e.type === 'botRequest' && !isFull(trip) && !trip.members.includes(userId)) {
      const req = { id: 'r_' + uid(), tripId, userId, status: 'pending', createdAt: t }
      db.requests = { ...db.requests, [req.id]: req }
      if (trip.ownerId === db.meId) {
        toast(`${db.users[userId].name} wants to join ${trip.destination}`, 'users')
        notify(db.meId, { type: 'request', tripId, userId, text: `${db.users[userId].name} wants to join your ${trip.destination} trip` })
      }
    } else if (e.type === 'botDecide') {
      const req = db.requests[requestId]
      if (req?.status !== 'pending') continue
      const accept = Math.random() < 0.85 && !isFull(trip)
      db.requests = { ...db.requests, [requestId]: { ...req, status: accept ? 'accepted' : 'declined' } }
      if (accept) addMember(trip.id, req.userId)
      else if (req.userId === db.meId) {
        toast(`${trip.destination} wasn't a match this time`, 'x')
        notify(db.meId, { type: 'declined', tripId: trip.id, text: `${trip.destination} wasn't a match this time. Keep swiping.` })
      }
    } else if (e.type === 'botJoin') {
      addMember(tripId, userId)
    } else if (e.type === 'botGreet' && trip.members.includes(userId)) {
      pushMessage(tripId, userId, GREETS[(e.payload.n ?? 0) % GREETS.length])
      // Some new members add an idea to the shared plan.
      if (Math.random() < 0.45) {
        const idea = pick(PLAN_IDEAS), days = Math.max(1, Math.round((new Date(trip.end) - new Date(trip.start)) / 864e5))
        const d = new Date(trip.start + 'T00:00'); d.setDate(d.getDate() + Math.floor(Math.random() * days))
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        setTrip(tripId, { plan: [...(db.trips[tripId].plan || []), { id: 'pl_' + uid(), ...idea, note: '', day, by: userId, createdAt: t }] })
        addSystemMessage(tripId, `${db.users[userId].name} added "${idea.title}" to the plan for ${dayLabel(trip, day)}`)
      }
    } else if (e.type === 'botWelcome') {
      pushMessage(tripId, userId, pick(WELCOMES))
    } else if (e.type === 'botReply' && trip.members.includes(userId)) {
      pushMessage(tripId, userId, botReplyTo(e.payload.to))
    } else if (e.type === 'botVote') {
      const m = db.messages[e.payload.msgId]
      if (m?.poll) castVote(m, userId, pick(m.poll.options).id)
    } else if (e.type === 'botJoinCall') {
      if (trip.call?.id === e.payload.callId && !trip.call.joined.includes(userId)) setTrip(tripId, { call: { ...trip.call, joined: [...trip.call.joined, userId] } })
    } else if (e.type === 'botStartCall' && !trip.call) {
      beginCall(trip, userId, e.payload.kind)
    } else if (e.type === 'botEndCall') {
      if (trip.call?.id === e.payload.callId && !trip.call.joined.some((id) => !db.users[id]?.isBot)) endCall(trip)
    }
  }
  commit()
}

function botHostsNewTrip(userId) {
  const used = new Set(Object.values(db.trips).map((t) => t.destination))
  const idea = NEW_TRIP_IDEAS.find((i) => !used.has(i.destination))
  if (!idea) return
  const start = new Date(); start.setDate(start.getDate() + 60 + Math.floor(Math.random() * 90))
  const end = new Date(start); end.setDate(end.getDate() + 5 + Math.floor(Math.random() * 4))
  const id = 't_' + uid()
  db.trips = { ...db.trips, [id]: {
    ...idea, id, ownerId: userId, start: start.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10),
    cover: pick(COVERS), photo: null, travel: {}, photos: [], plan: [], womenOnly: false, ageMin: null, ageMax: null,
    members: [userId], createdAt: now(),
  } }
  addSystemMessage(id, `${db.users[userId].name} created this trip`)
  for (const fid of followersOf(userId)) notify(fid, { type: 'newTrip', tripId: id, userId, text: `${db.users[userId].name}, who you follow, is hosting a new trip to ${idea.destination}` })
  if (followersOf(userId).includes(db.meId)) toast(`${db.users[userId].name} just posted a trip to ${idea.destination}`, 'bell')
  else if (me()?.dreams?.includes(idea.country)) notify(db.meId, { type: 'dreamTrip', tripId: id, userId, text: `New trip to ${idea.destination}, one of your dream places. ${db.users[userId].name} is hosting.` })
}
setInterval(processEvents, 800)
