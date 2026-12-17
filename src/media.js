// Photos, voice notes and ID checks.
// Signed in with Google: uploaded to Supabase Storage. Trip media goes to the public 'media' bucket
// (id 'sb:<path>'); selfies and IDs go to the private 'verification' bucket (id 'sbv:<path>') that
// only the person and the safety team can open.
// Local preview: kept in IndexedDB (much roomier than localStorage).
import { useEffect, useState } from 'react'
import { supabase } from './auth.js'

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/webm': 'webm', 'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' }
async function signedInUserId() {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id || null
}
async function upload(value, priv) {
  const uid = await signedInUserId()
  if (!uid) return null
  const blob = typeof value === 'string' ? await (await fetch(value)).blob() : value
  const type = (blob.type || 'application/octet-stream').split(';')[0]
  const path = `${uid}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${EXT[type] || 'bin'}`
  const { error } = await supabase.storage.from(priv ? 'verification' : 'media').upload(path, blob, { contentType: type, cacheControl: '31536000' })
  if (error) throw error
  return (priv ? 'sbv:' : 'sb:') + path
}
const publicUrl = (path) => supabase.storage.from('media').getPublicUrl(path).data.publicUrl

// For a photo stored straight on a profile or trip: a public link when signed in, else the data URL itself.
export async function toPhotoUrl(dataUrl) {
  if (!dataUrl) return dataUrl
  const id = await upload(dataUrl, false)
  return id ? publicUrl(id.slice(3)) : dataUrl
}

const DB_NAME = 'tabiyui-media', STORE = 'media'
let dbPromise
function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => req.result.createObjectStore(STORE)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return dbPromise
}
const tx = async (mode, fn) => {
  const db = await open()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const r = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(r?.result)
    t.onerror = () => reject(t.error)
  })
}

// value: a Blob or a data: URL string. Returns the new id.
// { private: true } is for identity checks.
export async function saveMedia(value, { private: priv = false } = {}) {
  const remote = await upload(value, priv)
  if (remote) return remote
  const id = 'md_' + Math.random().toString(36).slice(2, 12)
  await tx('readwrite', (s) => s.put(value, id))
  return id
}
export const getMedia = (id) => tx('readonly', (s) => s.get(id))
export const deleteMedia = (id) => tx('readwrite', (s) => s.delete(id))

const cache = new Map()
// Resolves a media id (or a plain URL) to something an <img>/<audio> can use.
export function useMedia(id, src) {
  const [url, setUrl] = useState(() => src || cache.get(id) || null)
  useEffect(() => {
    if (src) return setUrl(src)
    if (!id) return
    if (cache.has(id)) return setUrl(cache.get(id))
    if (id.startsWith('sb:')) { const u = publicUrl(id.slice(3)); cache.set(id, u); return setUrl(u) }
    let alive = true
    if (id.startsWith('sbv:')) {
      supabase.storage.from('verification').createSignedUrl(id.slice(4), 3600).then(({ data }) => { if (alive && data) setUrl(data.signedUrl) })
      return () => { alive = false }
    }
    getMedia(id).then((v) => {
      if (!v) return
      const u = typeof v === 'string' ? v : URL.createObjectURL(v)
      cache.set(id, u)
      if (alive) setUrl(u)
    })
    return () => { alive = false }
  }, [id, src])
  return url
}

// Same as useMedia, outside React (for drawing share images).
export async function resolveMedia(id, src) {
  if (src) return src
  if (!id) return null
  if (cache.has(id)) return cache.get(id)
  if (id.startsWith('sb:')) { const u = publicUrl(id.slice(3)); cache.set(id, u); return u }
  const v = await getMedia(id)
  if (!v) return null
  const u = typeof v === 'string' ? v : URL.createObjectURL(v)
  cache.set(id, u)
  return u
}
