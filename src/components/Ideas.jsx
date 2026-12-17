import { useState } from 'react'
import { Lightbulb, Plus, Hand, Trash2, Rocket, CalendarDays } from 'lucide-react'
import { COUNTRIES, ALL_COUNTRIES, countryName } from '../config.js'
import { useDb, liveIdeas, postIdea, removeIdea, toggleInterest, fmtWhen, toast, today } from '../store.js'
import { useNav } from '../nav.js'
import CityPicker from './CityPicker.jsx'
import { sampleIdeas } from '../samples.js'
import { Avatar, Button, Field, Flag, Empty, cn } from './ui.jsx'
import { Modal, UserLink } from './kit.jsx'

// The next 12 months, for "when are you thinking?"
function nextMonths() {
  const out = [], d = new Date(today().slice(0, 7) + '-01T00:00')
  for (let i = 0; i < 12; i++) {
    out.push([`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })])
    d.setMonth(d.getMonth() + 1)
  }
  return out
}

// Discover's "Ideas" view: trips people are thinking about, before they have dates.
export function IdeasView({ q = '' }) {
  const db = useDb()
  const [posting, setPosting] = useState(false)
  const s = q.trim().toLowerCase()
  const match = (i) => !s || i.destination.toLowerCase().includes(s) || countryName(i.country).toLowerCase().includes(s)
  const real = liveIdeas(db)
  // While there are few real ideas, labelled sample ideas follow them.
  const list = [...real, ...(real.length < 10 ? sampleIdeas() : [])].filter(match)
  return (
    <div className="ideas">
      <button className="card idea-new" onClick={() => setPosting(true)}>
        <span className="tp-icon"><Lightbulb size={16} /></span>
        <span className="grow"><span className="strong">Have a place in mind?</span><span className="muted small block">Share it, even without dates. See who wants to come.</span></span>
        <Plus size={18} />
      </button>
      {list.length ? list.map((i) => i.sample ? <SampleIdeaCard key={i.id} idea={i} onUse={() => setPosting(i)} /> : <IdeaCard key={i.id} idea={i} db={db} />) : (
        <Empty icon={Lightbulb} title={s ? 'No ideas match' : 'No trip ideas yet'} text={s ? 'Try another place, or share it as an idea yourself.' : 'Be the first. Share a place you want to go and see who is in.'} />
      )}
      {posting && <IdeaForm initial={posting === true ? null : posting} onClose={() => setPosting(false)} />}
    </div>
  )
}

function SampleIdeaCard({ idea, onUse }) {
  return (
    <article className="card idea-card idea-sample">
      <div className="idea-top">
        <Flag code={idea.country} size={22} />
        <div className="min0 grow">
          <h3 className="ellipsis">{idea.destination}<span className="muted small"> · {countryName(idea.country)}</span></h3>
          <span className="muted small"><CalendarDays size={13} /> {fmtWhen(idea.when)}</span>
        </div>
        <span className="sample-tag"><Lightbulb size={12} />Sample</span>
      </div>
      <p className="idea-note">{idea.note}</p>
      <div className="idea-actions">
        <Button size="sm" variant="outline" onClick={onUse}><Lightbulb size={15} />Share this idea as mine</Button>
      </div>
    </article>
  )
}

function IdeaCard({ idea, db }) {
  const nav = useNav()
  const owner = db.users[idea.userId]
  const mine = idea.userId === db.meId
  const inIt = idea.interested.includes(db.meId)
  const people = idea.interested.map((id) => db.users[id]).filter(Boolean)
  return (
    <article className="card idea-card">
      <div className="idea-top">
        <Flag code={idea.country} size={22} />
        <div className="min0 grow">
          <h3 className="ellipsis">{idea.destination}{idea.country && <span className="muted small"> · {countryName(idea.country)}</span>}</h3>
          <span className="muted small"><CalendarDays size={13} /> {fmtWhen(idea.when)}</span>
        </div>
      </div>
      {idea.note && <p className="idea-note">{idea.note}</p>}
      <div className="idea-foot">
        <UserLink user={owner} className="idea-owner"><Avatar user={owner} size={22} /><span className="small">{mine ? 'You' : owner?.name}</span></UserLink>
        {people.length > 0 && (
          <span className="idea-people" title={people.map((u) => u.name).join(', ')}>
            <span className="members">{people.slice(0, 4).map((u) => <Avatar key={u.id} user={u} size={22} ring />)}</span>
            <span className="muted xsmall">{people.length} interested</span>
          </span>
        )}
      </div>
      <div className="idea-actions">
        {mine ? (
          <>
            <Button size="sm" onClick={() => nav.postFromIdea(idea.id)}><Rocket size={15} />Make it a trip</Button>
            <Button size="sm" variant="ghost" onClick={() => { if (confirm('Delete this idea?')) removeIdea(idea.id) }} aria-label="Delete idea"><Trash2 size={15} /></Button>
          </>
        ) : (
          <Button size="sm" variant={inIt ? 'outline' : 'default'} onClick={() => { toggleInterest(idea.id); if (!inIt) toast(`${owner?.name || 'They'} will see you're interested. You'll hear if it becomes a trip.`, 'check') }} aria-pressed={inIt}>
            <Hand size={15} />{inIt ? "You're interested" : "I'm in"}
          </Button>
        )}
      </div>
    </article>
  )
}

export function IdeaForm({ onClose, initial }) {
  const [f, setF] = useState(initial
    ? { destination: initial.destination, country: initial.country, lat: initial.lat, lon: initial.lon, when: initial.when, note: initial.note }
    : { destination: '', country: '', lat: null, lon: null, when: '', note: '' })
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const ok = f.destination.trim() && f.country
  function submit(e) {
    e.preventDefault()
    if (!ok) return
    postIdea(f)
    toast(`Shared. People who want to go to ${f.destination.trim()} can now say they're in`, 'rocket')
    onClose()
  }
  return (
    <Modal title="Share a trip idea" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <p className="muted small">No dates or plans needed. If enough people are in, turn it into a real trip.</p>
        <Field label="Where to?">
          <CityPicker value={{ city: f.destination, lat: f.lat }} placeholder="e.g. Zanzibar"
            onChange={(c) => setF((p) => ({ ...p, destination: c.city, lat: c.lat, lon: c.lon,
              country: c.countryCode && ALL_COUNTRIES.some(([code]) => code === c.countryCode) ? c.countryCode : p.country }))} />
        </Field>
        <Field label="Country">
          <select className="input" value={f.country} onChange={(e) => set('country', e.target.value)}>
            <option value="">Select a country</option>
            {ALL_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </Field>
        <Field label="When are you thinking?">
          <select className="input" value={f.when} onChange={(e) => set('when', e.target.value)}>
            <option value="">I'm flexible</option>
            {nextMonths().map(([v, label]) => <option key={v} value={v}>{label}</option>)}
          </select>
        </Field>
        <Field label="Anything else?" hint={`Optional · ${f.note.length}/200`}>
          <textarea className="input" rows={3} maxLength={200} value={f.note} onChange={(e) => set('note', e.target.value)} placeholder="e.g. Beach, spice tour and a lot of seafood. Around a week." />
        </Field>
        <Button disabled={!ok} className={cn(!ok && 'disabled')}><Lightbulb size={16} />Share idea</Button>
      </form>
    </Modal>
  )
}
