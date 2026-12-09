// Google-only sign-in through Supabase Auth (free tier).
// Add your keys to a .env file (see .env.example) and turn on the Google
// provider in the Supabase dashboard. No email/password sign-up exists.
import { useEffect, useState } from 'react'
import { createClient } from '@supabase/supabase-js'
import { disablePush } from './push.js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = url && key ? createClient(url, key) : null
export const authConfigured = !!supabase

const DEV_KEY = 'tabiyui-dev-session'

export async function signInWithGoogle() {
  if (!supabase) throw new Error('not-configured')
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin },
  })
  if (error) throw error
}

// Local preview only (npm run dev): lets you try the app before the Google keys exist.
// It is compiled out of production builds.
export function devPreviewSignIn() {
  if (!import.meta.env.DEV) return
  localStorage.setItem(DEV_KEY, JSON.stringify({ id: 'dev_user', name: '', email: 'preview@localhost', photo: null }))
  window.dispatchEvent(new Event('tabiyui-auth'))
}

// Permanently deletes the signed-in account: photos, selfie and ID, profile, messages, everything.
// Trips you host with other people in the crew pass to the next person who joined.
export async function deleteAccount() {
  if (!supabase || localStorage.getItem(DEV_KEY)) { // local preview: just wipe this device's demo data
    localStorage.removeItem('tabiyui-db-v3')
    return signOut()
  }
  await disablePush()
  const { data, error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'DELETE' } })
  if (error || !data?.deleted) throw error || new Error(data?.error || 'Delete failed')
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {})
  window.dispatchEvent(new Event('tabiyui-auth'))
}

export async function signOut() {
  localStorage.removeItem(DEV_KEY)
  if (supabase) { await disablePush(); await supabase.auth.signOut() }
  window.dispatchEvent(new Event('tabiyui-auth'))
}

const fromSupabase = (u) => u && ({
  id: u.id,
  remote: true,
  name: u.user_metadata?.full_name || u.user_metadata?.name || '',
  email: u.email,
  photo: u.user_metadata?.avatar_url || u.user_metadata?.picture || null,
})

// Returns { loading, user } where user is { id, name, email, photo } or null.
export function useAuth() {
  const [state, setState] = useState({ loading: true, user: null })
  useEffect(() => {
    let cancelled = false
    const readDev = () => {
      if (!import.meta.env.DEV) return null
      try { return JSON.parse(localStorage.getItem(DEV_KEY)) } catch { return null }
    }
    async function refresh() {
      let user = null
      if (supabase) {
        const { data } = await supabase.auth.getSession()
        user = fromSupabase(data.session?.user)
      }
      if (!user) user = readDev()
      if (!cancelled) setState({ loading: false, user })
    }
    refresh()
    const sub = supabase?.auth.onAuthStateChange(() => refresh())
    window.addEventListener('tabiyui-auth', refresh)
    return () => {
      cancelled = true
      sub?.data.subscription.unsubscribe()
      window.removeEventListener('tabiyui-auth', refresh)
    }
  }, [])
  return state
}
