// Share a moment: WhatsApp gets a message with the link; Instagram gets a ready-made story image
// (the photo, the place and the Tabiyui name) plus the link copied for a link sticker.
import { useEffect, useState } from 'react'
import { Link2, Share2, Download } from 'lucide-react'
import { Modal } from './kit.jsx'
import { LogoLoader } from './ui.jsx'
import { resolveMedia } from '../media.js'
import { APP_NAME, countryName } from '../config.js'
import { toast } from '../store.js'

const W = 1080, H = 1920

export const momentUrl = (trip) => `${location.origin}/?trip=${encodeURIComponent(trip.id)}`
const momentText = (trip) => `${trip.members.length} travellers met on ${APP_NAME} and went to ${trip.destination} together. Find your own travel crew:`

// What the story image and message say, for a trip album or a post.
function subjectOf(trip, post, db) {
  if (post) {
    const by = db.users[post.userId]?.name || 'A traveler'
    const where = post.place?.destination
    return {
      url: `${location.origin}/?post=${encodeURIComponent(post.id)}`,
      text: `${by} shared ${where ? `a moment from ${where}` : 'a travel moment'} on ${APP_NAME}. Find your own travel crew:`,
      title: where || 'Travel moment', country: post.place ? countryName(post.place.country) : '',
      line: `Posted by ${by}`, caption: post.caption, file: where || 'moment',
      note: `The link opens this post on ${APP_NAME}. People need to sign in to watch it.`,
    }
  }
  return {
    url: momentUrl(trip), text: momentText(trip), title: trip.destination, country: countryName(trip.country) || '',
    line: `${new Date(trip.start + 'T00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })} · ${trip.members.length} travelled together`,
    caption: trip.description, file: trip.destination,
    note: `The link opens this trip on ${APP_NAME}. People need to sign in to see the album.`,
  }
}

async function loadBitmap(url) {
  if (!url) return null
  try {
    const res = await fetch(url, { mode: 'cors' })
    if (!res.ok) return null
    return await createImageBitmap(await res.blob())
  } catch { return null }
}

function wrap(ctx, text, maxWidth, maxLines) {
  const words = text.split(/\s+/), lines = []
  let line = ''
  for (const w of words) {
    const t = line ? line + ' ' + w : w
    if (ctx.measureText(t).width > maxWidth && line) { lines.push(line); line = w } else line = t
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) lines.push(line)
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…')
  return lines
}

// Draws a 9:16 story image for Instagram (and anywhere that takes a picture).
export async function momentImage(trip, photo, db, post) {
  const sub = subjectOf(trip, post, db)
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d')
  const font = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif'

  const url = photo ? await resolveMedia(photo.type === 'video' ? photo.poster : photo.mediaId, photo.type === 'video' ? photo.posterSrc : photo.src) : null
  const img = await loadBitmap(url)
  if (img) {
    const s = Math.max(W / img.width, H / img.height)
    ctx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s)
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, '#f97316'); g.addColorStop(1, '#7c3aed')
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  const top = ctx.createLinearGradient(0, 0, 0, 360)
  top.addColorStop(0, 'rgba(0,0,0,.55)'); top.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = top; ctx.fillRect(0, 0, W, 360)
  const bottom = ctx.createLinearGradient(0, H - 900, 0, H)
  bottom.addColorStop(0, 'rgba(0,0,0,0)'); bottom.addColorStop(1, 'rgba(0,0,0,.85)')
  ctx.fillStyle = bottom; ctx.fillRect(0, H - 900, W, 900)

  // Brand, top left: the infinity mark in a rounded square, then the name.
  ctx.fillStyle = '#fff'
  ctx.beginPath(); ctx.roundRect(72, 110, 96, 96, 26); ctx.fill()
  ctx.strokeStyle = '#111'; ctx.lineWidth = 9
  ctx.beginPath(); ctx.ellipse(104, 158, 18, 15, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.beginPath(); ctx.ellipse(136, 158, 18, 15, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.font = `700 54px ${font}`; ctx.textBaseline = 'middle'
  ctx.fillText(APP_NAME, 192, 160)

  // Place, dates, crew, caption.
  ctx.textBaseline = 'alphabetic'
  let y = H - 470
  ctx.font = `600 40px ${font}`; ctx.fillStyle = 'rgba(255,255,255,.85)'
  ctx.fillText(sub.country, 80, y - 110)
  ctx.font = `800 120px ${font}`; ctx.fillStyle = '#fff'
  const title = wrap(ctx, sub.title, W - 160, 2)
  y -= (title.length - 1) * 120
  title.forEach((l, k) => ctx.fillText(l, 80, y + k * 120))
  y += (title.length - 1) * 120 + 74
  ctx.font = `500 42px ${font}`; ctx.fillStyle = 'rgba(255,255,255,.9)'
  ctx.fillText(sub.line, 80, y)
  const caption = photo?.caption || sub.caption
  if (caption) {
    ctx.font = `400 40px ${font}`; ctx.fillStyle = 'rgba(255,255,255,.8)'
    wrap(ctx, caption, W - 160, 2).forEach((l, k) => ctx.fillText(l, 80, y + 70 + k * 52))
  }

  // Call to action pill.
  ctx.font = `700 40px ${font}`
  const cta = 'Find your travel crew on ' + APP_NAME
  const cw = ctx.measureText(cta).width + 96
  ctx.fillStyle = '#fff'
  ctx.beginPath(); ctx.roundRect(80, H - 200, cw, 96, 48); ctx.fill()
  ctx.fillStyle = '#111'
  ctx.fillText(cta, 128, H - 138)
  ctx.font = `500 34px ${font}`; ctx.fillStyle = 'rgba(255,255,255,.75)'
  ctx.fillText(location.host, 80, H - 50)

  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9))
  return new File([blob], `${APP_NAME}-${sub.file.replace(/\W+/g, '-')}.jpg`, { type: 'image/jpeg' })
}

const WhatsAppIcon = () => (
  <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path fill="currentColor" d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3Zm0 23.7c-2 0-4-.5-5.7-1.6l-.4-.2-3.9 1 1-3.8-.3-.4A10.7 10.7 0 1 1 16 26.7Zm5.9-8c-.3-.2-1.9-1-2.2-1-.3-.1-.5-.2-.7.1l-1 1.3c-.2.2-.4.2-.7.1a8.8 8.8 0 0 1-4.4-3.8c-.3-.6.3-.5 1-1.7.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.3 1.4 3.5c.2.2 2.4 3.6 5.8 5 2.1.9 3 1 4 .8.7-.1 1.9-.8 2.2-1.5.3-.8.3-1.4.2-1.5l-.6-.3Z" /></svg>
)
const InstagramIcon = () => (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" /></svg>
)

export function ShareMoment({ trip, post, photo, db, onClose }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const sub = subjectOf(trip, post, db)
  const { url, text } = sub

  useEffect(() => {
    let alive = true, obj
    momentImage(trip, photo, db, post).then((f) => { if (!alive) return; setFile(f); obj = URL.createObjectURL(f); setPreview(obj) }).catch(() => {})
    return () => { alive = false; if (obj) URL.revokeObjectURL(obj) }
  }, [trip?.id, post?.id, photo?.id])

  async function copyLink(quiet) {
    try { await navigator.clipboard.writeText(url); if (!quiet) toast('Link copied', 'check'); return true } catch { return false }
  }
  function whatsapp() {
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener')
    onClose()
  }
  // Start the copy and the share in the same tap: Safari refuses a share that comes after a wait.
  function instagram() {
    if (!file) return
    const copied = navigator.clipboard?.writeText(url).then(() => true, () => false) || Promise.resolve(false)
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] })
        .then(async () => { if (await copied) toast('Link copied. In Instagram, add it with the Link sticker.', 'check'); onClose() })
        .catch((e) => { if (e?.name !== 'AbortError') save() })
      return
    }
    copied.then(save)
  }
  function save() {
    const a = document.createElement('a')
    a.href = preview; a.download = file.name; a.click()
    toast('Image saved and link copied. Post the image to your Instagram story and add the link with the Link sticker.', 'check')
  }
  function more() {
    const withFile = file && navigator.canShare?.({ files: [file] })
    navigator.share(withFile ? { files: [file], text: `${text} ${url}` } : { title: `${sub.title} on ${APP_NAME}`, text, url })
      .then(onClose)
      .catch((e) => { if (e?.name !== 'AbortError') copyLink() })
  }

  return (
    <Modal title="Share this moment" onClose={onClose} className="share-modal">
      <div className="share-preview">
        {preview ? <img src={preview} alt={`Story image of ${sub.title}`} /> : <LogoLoader size={36} inline />}
      </div>
      <div className="share-grid">
        <button className="share-opt wa" onClick={whatsapp}><span><WhatsAppIcon /></span>WhatsApp</button>
        <button className="share-opt ig" onClick={instagram} disabled={!file}><span><InstagramIcon /></span>Instagram</button>
        {navigator.share
          ? <button className="share-opt" onClick={more}><span><Share2 size={22} /></span>More apps</button>
          : <button className="share-opt" onClick={() => file && save()} disabled={!file}><span><Download size={22} /></span>Save image</button>}
        <button className="share-opt" onClick={() => copyLink().then((ok) => ok && onClose())}><span><Link2 size={22} /></span>Copy link</button>
      </div>
      <p className="muted xsmall share-note">{sub.note}</p>
    </Modal>
  )
}
