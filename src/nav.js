// App-wide navigation (open a trip, a traveler's profile, a chat, an album) without prop drilling.
import { createContext, useContext } from 'react'

export const NavContext = createContext({
  go: () => {}, openChat: () => {}, openTrip: () => {}, openUser: () => {}, openAlbum: () => {}, openVisa: () => {}, postFromIdea: () => {}, postFromSample: () => {}, openIdeas: () => {}, openExplore: () => {}, openSwipe: () => {}, openUsage: () => {}, openComposer: () => {}, openPost: () => {},
})
export const useNav = () => useContext(NavContext)

export const inviteUrl = (kind, id) => `${location.origin}/?${kind}=${encodeURIComponent(id)}`

// Uses the phone's share sheet when there is one, otherwise copies the link.
export async function shareLink({ title, text, url }) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return 'shared' }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled' }
  try { await navigator.clipboard.writeText(url); return 'copied' } catch { return 'failed' }
}

// Invite links survive the Google sign-in redirect by waiting in sessionStorage.
const PENDING = 'tabiyui-pending-link'
// Also used for links from push notifications: ?chat=<tripId> and ?go=requests|alerts. Shared posts: ?post=<id>.
export function readLink(search) {
  const p = new URLSearchParams(search)
  const link = { trip: p.get('trip'), user: p.get('u'), post: p.get('post'), chat: p.get('chat'), go: p.get('go') }
  return Object.values(link).some(Boolean) ? link : null
}
export function captureInvite() {
  const link = readLink(location.search)
  if (link) {
    sessionStorage.setItem(PENDING, JSON.stringify(link))
    history.replaceState(null, '', location.pathname)
  }
}
export const peekInvite = () => { try { return JSON.parse(sessionStorage.getItem(PENDING)) } catch { return null } }
export const clearInvite = () => sessionStorage.removeItem(PENDING)
