// Distance + "how close is this crew to me" logic.

export function km(a, b) {
  if (a?.lat == null || b?.lat == null) return null
  const R = 6371, rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}

// 0 same city · 1 same country · 2 same region (short flight) · 3 far · 4 unknown
export function tierFor(me, other) {
  const d = km(me, other)
  if (d == null) return 4
  if (d <= 60) return 0
  if (me.countryCode && me.countryCode === other.countryCode) return 1
  if (d <= 1500) return 2
  return 3
}

// Who in this trip is closest to me (host wins ties), and how close.
export function closestInTrip(me, trip, users) {
  return trip.members
    .map((id) => users[id])
    .filter((u) => u && u.id !== me?.id)
    .map((u) => ({ user: u, tier: tierFor(me, u), km: km(me, u), isHost: u.id === trip.ownerId }))
    .sort((a, b) => a.tier - b.tier || (b.isHost - a.isHost) || ((a.km ?? 1e9) - (b.km ?? 1e9)))[0] || null
}

export const fmtKm = (d) => (d < 10 ? 'a few km' : `${d.toLocaleString()} km`)

// One short line for cards, e.g. "Host lives in Accra, 12 km from you".
export function nearLine(near) {
  if (!near || near.tier === 4) return null
  const who = near.isHost ? 'Host' : near.user.name
  const where = near.user.city
  if (near.tier === 0) return `${who} lives in ${where}, near you`
  if (near.tier === 1) return `${who} is in ${where}, same country as you`
  if (near.tier === 2) return `${who} is in ${where}, ${fmtKm(near.km)} away`
  return `${who} flies from ${where}`
}
