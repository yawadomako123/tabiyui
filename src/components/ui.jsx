// Small shadcn-style building blocks.
import { useState } from 'react'
import { vibe } from '../config.js'

export const cn = (...c) => c.filter(Boolean).join(' ')

export function Button({ variant = 'default', size = 'md', className, children, ...props }) {
  return <button className={cn('btn', `btn-${variant}`, `btn-${size}`, className)} {...props}>{children}</button>
}

export function Badge({ variant = 'secondary', className, children }) {
  return <span className={cn('badge', `badge-${variant}`, className)}>{children}</span>
}

export function Card({ className, children, ...props }) {
  return <div className={cn('card', className)} {...props}>{children}</div>
}

export function Avatar({ user, size = 36, ring = false }) {
  const [broken, setBroken] = useState(false)
  if (!user) return null
  const initials = (user.name || '?').split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  return (
    <span className={cn('avatar', ring && 'avatar-ring')} style={{ width: size, height: size, fontSize: size * 0.38 }} title={user.name}>
      {user.photo && !broken
        ? <img src={user.photo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
        : initials}
    </span>
  )
}

export function Flag({ code, size = 20 }) {
  if (!code) return null
  return <img className="flag" loading="lazy" decoding="async" src={`https://flagcdn.com/w80/${code}.png`} alt={code.toUpperCase()} style={{ height: size, width: size * 1.4 }} />
}

export function VibeChips({ ids = [], size = 'sm' }) {
  return (
    <div className="chips">
      {ids.map((id) => {
        const v = vibe(id)
        if (!v) return null
        const Icon = v.icon
        return <span key={id} className={cn('chip', `chip-${size}`)}><Icon size={13} strokeWidth={2} />{v.label}</span>
      })}
    </div>
  )
}

export function Progress({ value, max }) {
  return <div className="progress" role="progressbar" aria-valuenow={value} aria-valuemax={max}><div style={{ width: `${(value / max) * 100}%` }} /></div>
}

export function Empty({ icon: Icon, title, text, children }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon size={22} /></div>
      <h3>{title}</h3>
      {text && <p className="muted">{text}</p>}
      {children}
    </div>
  )
}

export function Field({ label, hint, children }) {
  return (
    <div className="field">
      <label className="label">{label}{hint && <span className="label-hint">{hint}</span>}</label>
      {children}
    </div>
  )
}

export function GoogleIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
    </svg>
  )
}

// The logo as a loader: the two rings spin, slide into each other and back, and trace a moving arc.
export function LogoLoader({ size = 56, label, inline = false }) {
  return (
    <div className={inline ? 'logo-loader logo-loader-inline' : 'logo-loader'} role="status" aria-live="polite">
      <span className="logo logo-anim" style={{ width: size, height: size, borderRadius: Math.round(size * 0.3) }}>
        <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <g className="ll-spin">
            <circle className="ll-ring ll-a" cx="10" cy="16" r="6" pathLength="100" />
            <circle className="ll-ring ll-b" cx="22" cy="16" r="6" pathLength="100" />
          </g>
        </svg>
      </span>
      {label ? <span className="logo-loader-label">{label}</span> : <span className="sr-only">Loading</span>}
    </div>
  )
}

export function Logo({ size = 32 }) {
  return (
    <span className="logo" style={{ width: size, height: size }}>
      <svg viewBox="0 0 32 32" width={size * 0.62} height={size * 0.62} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="10" cy="16" r="6" />
        <circle cx="22" cy="16" r="6" />
      </svg>
    </span>
  )
}
