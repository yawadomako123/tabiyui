// Visa badges and the "Where can I go?" explorer.
import { useMemo, useState } from 'react'
import { CheckCircle2, PlaneLanding, Smartphone, Laptop, FileWarning, Ban, Home, Search, ExternalLink, Stamp, History, Loader2 } from 'lucide-react'
import { Modal } from './kit.jsx'
import { Avatar, Flag, cn } from './ui.jsx'
import { useNav } from '../nav.js'
import { PASSPORTS, nameOf, passportOf, useVisa, visaOf, visaText, KINDS, HINTS } from '../visa.js'

const ICONS = { home: Home, free: CheckCircle2, arrival: PlaneLanding, eta: Smartphone, evisa: Laptop, required: FileWarning, banned: Ban }

export function VisaPill({ v, short }) {
  if (!v) return null
  const Icon = ICONS[v.kind]
  return <span className={cn('visa-pill', 'visa-' + v.kind)}><Icon size={13} />{short ? v.short : v.label}{v.days ? ` · ${v.days}d` : ''}</span>
}

// One line on a trip: what *your* passport needs for this trip's country.
export function TripVisa({ trip, user, detailed }) {
  const nav = useNav()
  const passport = passportOf(user)
  const visa = useVisa(passport)
  if (!passport || !trip?.country) return null
  const v = visaOf(visa.rules?.[trip.country.toUpperCase()])
  if (!v || v.kind === 'home') return null
  return (
    <div className={cn('trip-visa', 'visa-line-' + v.kind)}>
      <Stamp size={15} />
      <span className="grow min0">
        <span>With your {nameOf(passport)} passport: </span><VisaPill v={v} />
        {detailed && HINTS[v.kind] && <span className="muted xsmall block">{HINTS[v.kind]}</span>}
      </span>
      {detailed && <button className="link-btn" onClick={(e) => { e.stopPropagation(); nav.openVisa?.() }}>Where else?</button>}
    </div>
  )
}

// Everyone in the crew, with what their passport needs for this trip.
export function CrewVisas({ trip, db }) {
  const nav = useNav()
  return (
    <section className="tp-section">
      <header className="plan-day-head"><Stamp size={16} /><span className="strong">Visas for this crew</span>
        <button className="link-btn ml-auto" onClick={() => nav.openVisa?.()}>Visa explorer</button></header>
      <ul className="crew-visas">
        {trip.members.map((id) => <CrewVisaRow key={id} user={db.users[id]} trip={trip} me={id === db.meId} />)}
      </ul>
      <p className="muted xsmall">From the Passport Index. Rules change, so confirm with the embassy before you book.</p>
    </section>
  )
}
function CrewVisaRow({ user, trip, me }) {
  const passport = passportOf(user)
  const visa = useVisa(passport)
  const v = visaOf(visa.rules?.[trip.country?.toUpperCase()])
  return (
    <li>
      <Avatar user={user} size={28} />
      <span className="grow min0 ellipsis">{me ? 'You' : user?.name}{passport && <span className="muted xsmall"> · {nameOf(passport)} passport</span>}</span>
      {passport ? (visa.loading ? <Loader2 size={14} className="spin muted" /> : <VisaPill v={v} short />) : <span className="muted xsmall">No passport set</span>}
    </li>
  )
}

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'easy', label: 'No visa needed', test: (v) => ['free', 'arrival'].includes(v.kind) },
  { id: 'online', label: 'Apply online', test: (v) => ['eta', 'evisa'].includes(v.kind) },
  { id: 'required', label: 'Visa needed', test: (v) => ['required', 'banned'].includes(v.kind) },
]
const ORDER = ['free', 'arrival', 'eta', 'evisa', 'required', 'banned']
const fmt = (d) => d?.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function VisaExplorer({ user, onClose }) {
  const [passport, setPassport] = useState(passportOf(user) || 'GH')
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('all')
  const visa = useVisa(passport)
  const all = useMemo(() => Object.entries(visa.rules || {})
    .map(([code, req]) => ({ code, name: nameOf(code) || code, v: visaOf(req) }))
    .filter((x) => x.v && x.v.kind !== 'home')
    .sort((a, b) => ORDER.indexOf(a.v.kind) - ORDER.indexOf(b.v.kind) || a.name.localeCompare(b.name)), [visa.rules])
  const counts = Object.fromEntries(FILTERS.map((f) => [f.id, f.test ? all.filter((x) => f.test(x.v)).length : all.length]))
  const f = FILTERS.find((x) => x.id === filter)
  const query = q.trim().toLowerCase()
  const list = all.filter((x) => (!f.test || f.test(x.v)) && (!query || x.name.toLowerCase().includes(query)))
  const changes = visa.changes || []

  return (
    <Modal title="Where can I go?" onClose={onClose} size="sheet" className="visa-explorer">
      <div className="stack-sm">
        <label className="visa-passport">
          <Flag code={passport.toLowerCase()} size={18} />
          <select className="input" value={passport} onChange={(e) => setPassport(e.target.value)} aria-label="Passport">
            {PASSPORTS.map(([c, n]) => <option key={c} value={c}>{n} passport</option>)}
          </select>
        </label>
        {visa.loading && <p className="muted small"><Loader2 size={14} className="spin" /> Loading visa rules…</p>}
        {visa.error && <p className="muted small">Couldn't load visa rules. Check your connection and try again.</p>}
        {visa.rules && <>
          <div className="visa-summary">
            <div><b>{counts.easy}</b><span>visa free or visa on arrival</span></div>
            <div><b>{counts.online}</b><span>with a quick online form</span></div>
            <div><b>{counts.required}</b><span>need a visa ahead</span></div>
          </div>
          {changes.length > 0 && (
            <details className="visa-changes">
              <summary><History size={14} /> Recent changes for this passport ({changes.length})</summary>
              <ul>{changes.map((c, i) => (
                <li key={i}><Flag code={c.dest.toLowerCase()} size={12} /> <b>{nameOf(c.dest)}</b>: {visaText(visaOf(c.old_req)) || 'new'} → {visaText(visaOf(c.new_req))}
                  <span className="muted xsmall"> · {fmt(new Date(c.changed_at))}</span></li>
              ))}</ul>
            </details>
          )}
          <div className="search-box"><Search size={15} /><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a country" /></div>
          <div className="seg" role="tablist" aria-label="Filter">
            {FILTERS.map((x) => <button key={x.id} role="tab" aria-selected={filter === x.id} className={filter === x.id ? 'on' : ''} onClick={() => setFilter(x.id)}>{x.label} <span className="muted">{counts[x.id]}</span></button>)}
          </div>
          <ul className="visa-list">
            {list.map((x) => (
              <li key={x.code}>
                <Flag code={x.code.toLowerCase()} size={16} />
                <span className="grow min0 ellipsis">{x.name}</span>
                <VisaPill v={x.v} short />
              </li>
            ))}
            {!list.length && <li className="muted small">No countries match.</li>}
          </ul>
          <p className="muted xsmall visa-source">
            Data from the <a href="https://www.passportindex.org/" target="_blank" rel="noreferrer">Passport Index <ExternalLink size={11} /></a>
            {visa.sourceDate && <> (updated {fmt(visa.sourceDate)})</>}{visa.checkedAt && <>, checked for changes every week (last {fmt(visa.checkedAt)})</>}.
            Rules can change at short notice, so always confirm with the embassy or official government site before you book.
          </p>
        </>}
      </div>
    </Modal>
  )
}

// Profile card: how far your passport gets you, and a way into the explorer.
export function VisaCard({ user }) {
  const nav = useNav()
  const passport = passportOf(user)
  const visa = useVisa(passport)
  const vs = Object.values(visa.rules || {}).map(visaOf).filter((v) => v && v.kind !== 'home')
  const easy = vs.filter((v) => v.easy).length
  const changes = (visa.changes || []).filter((c) => Date.now() - new Date(c.changed_at) < 30 * 864e5).length
  return (
    <button className="card card-pad visa-card" onClick={() => nav.openVisa()}>
      <span className="tp-icon"><Stamp size={18} /></span>
      <span className="grow min0">
        <span className="strong block">Where can I go?</span>
        <span className="muted small">{!passport ? 'Add your passport in Edit profile to see where you need a visa.'
          : visa.rules ? `With your ${nameOf(passport)} passport you can visit ${easy} countries visa free or with a visa on arrival.` : 'Visa rules for every country'}</span>
        {changes > 0 && <span className="visa-new">{changes} visa rule change{changes > 1 ? 's' : ''} this month</span>}
      </span>
      <ExternalLink size={16} className="muted" />
    </button>
  )
}

export { KINDS }
