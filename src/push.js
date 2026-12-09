// Push notifications: alerts on this phone even when Tabiyui is closed.
// The browser gives us a private address for this device (a "subscription"); we save it in Supabase,
// and the `push` Edge Function sends to it when a new notification or message arrives.
import { supabase } from './auth.js'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true

// 'ready' | 'needs-install' (iPhone: add to Home Screen first) | 'unsupported'
export function pushSupport() {
  if (!supabase || !VAPID || !('serviceWorker' in navigator)) return 'unsupported'
  if ('PushManager' in window && 'Notification' in window) return 'ready'
  return isIOS() && !isInstalled() ? 'needs-install' : 'unsupported'
}

let active = false // this device is subscribed; the server sends the alerts, so skip the in-app ones
export const pushActive = () => active

function keyBytes(base64) {
  const s = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
}

async function registration() {
  return (await navigator.serviceWorker.getRegistration()) || navigator.serviceWorker.register('/sw.js')
}

async function save(sub, userId) {
  const j = sub.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint: j.endpoint, user_id: userId, p256dh: j.keys.p256dh, auth: j.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
  })
  if (error) throw error
  active = true
}

// Asks for permission (must be called from a tap) and registers this device. Returns the permission.
export async function enablePush(userId) {
  if (pushSupport() !== 'ready') return 'unsupported'
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return perm
  const reg = await registration()
  await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) })
  await save(sub, userId)
  return 'granted'
}

// On sign-in: if alerts were already allowed, make sure this device is registered to whoever is signed in now.
export async function resumePush(userId) {
  try {
    if (pushSupport() !== 'ready' || Notification.permission !== 'granted') return
    const reg = await navigator.serviceWorker.getRegistration()
    if (!reg) return enablePush(userId)
    const sub = await reg.pushManager.getSubscription()
    if (sub) await save(sub, userId)
    else await enablePush(userId)
  } catch (e) { console.warn('push resume failed', e) }
}

// On sign-out: stop sending this account's alerts to this device.
export async function disablePush() {
  active = false
  try {
    const sub = await (await navigator.serviceWorker?.getRegistration())?.pushManager.getSubscription()
    if (!sub) return
    await supabase?.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe()
  } catch {}
}
