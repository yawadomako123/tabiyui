// App-wide navigation (open a trip, a traveler's profile, a chat, an album) without prop drilling.
import { createContext, useContext } from 'react'

export const NavContext = createContext({
  go: () => {}, openChat: () => {}, openTrip: () => {}, openUser: () => {}, openAlbum: () => {},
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
export function captureInvite() {
  const p = new URLSearchParams(location.search)
  const trip = p.get('trip'), user = p.get('u')
  if (trip || user) {
    sessionStorage.setItem(PENDING, JSON.stringify({ trip, user }))
    history.replaceState(null, '', location.pathname)
  }
}
export const peekInvite = () => { try { return JSON.parse(sessionStorage.getItem(PENDING)) } catch { return null } }
export const clearInvite = () => sessionStorage.removeItem(PENDING)
