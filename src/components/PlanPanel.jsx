// Shared itinerary: one plan per trip, day by day. Anyone in the crew can add, edit or remove items.
import { useState } from 'react'
import { Plus, Clock, MapPin, Pencil, Trash2, Check, X, CalendarDays, StickyNote } from 'lucide-react'
import { Avatar, Button, Field } from './ui.jsx'
import { useDb, addPlanItem, updatePlanItem, removePlanItem, dayLabel } from '../store.js'

function tripDays(trip) {
  const out = []
  const d = new Date(trip.start + 'T00:00'), end = new Date(trip.end + 'T00:00')
  while (d <= end && out.length < 31) {
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
    d.setDate(d.getDate() + 1)
  }
  return out
}
const fmtTime = (t) => t ? new Date(`2000-01-01T${t}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : 'Any time'

export default function PlanPanel({ trip }) {
  const db = useDb()
  const [adding, setAdding] = useState(null) // day
  const [editing, setEditing] = useState(null) // item id
  const member = trip.members.includes(db.meId)
  const plan = trip.plan || []
  const days = tripDays(trip)

  return (
    <div className="travel plan">
      <div className="plan-intro">
        <CalendarDays size={16} />
        <span className="small">The crew's shared plan. Everyone can add and edit, and changes show up for the whole crew.</span>
        <span className="muted small ml-auto">{plan.length} item{plan.length === 1 ? '' : 's'}</span>
      </div>
      {days.map((day) => {
        const items = plan.filter((p) => p.day === day).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
        return (
          <section key={day} className="tp-section plan-day">
            <header className="plan-day-head">
              <span className="plan-day-num">{dayLabel(trip, day)}</span>
              <span className="muted small">{new Date(day + 'T00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</span>
              {member && adding !== day && <Button size="sm" variant="ghost" className="ml-auto" onClick={() => { setAdding(day); setEditing(null) }}><Plus size={14} />Add</Button>}
            </header>
            {items.length === 0 && adding !== day && <p className="muted small plan-empty">Nothing planned yet.</p>}
            <ul className="plan-items">
              {items.map((it) => editing === it.id
                ? <li key={it.id}><ItemForm initial={it} onCancel={() => setEditing(null)} onSave={(v) => { updatePlanItem(trip.id, it.id, v); setEditing(null) }} /></li>
                : (
                  <li key={it.id} className="plan-item">
                    <span className="plan-time"><Clock size={13} />{fmtTime(it.time)}</span>
                    <div className="grow min0">
                      <span className="strong">{it.title}</span>
                      {it.place && <span className="muted small"><MapPin size={12} /> {it.place}</span>}
                      {it.note && <span className="muted small"><StickyNote size={12} /> {it.note}</span>}
                      <span className="plan-by"><Avatar user={db.users[it.by]} size={16} /><span className="muted xsmall">Added by {it.by === db.meId ? 'you' : db.users[it.by]?.name}</span></span>
                    </div>
                    {member && <div className="plan-actions">
                      <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => { setEditing(it.id); setAdding(null) }}><Pencil size={14} /></Button>
                      <Button size="icon" variant="ghost" className="danger" aria-label="Remove" onClick={() => confirm(`Remove "${it.title}" from the plan?`) && removePlanItem(trip.id, it.id)}><Trash2 size={14} /></Button>
                    </div>}
                  </li>
                ))}
            </ul>
            {adding === day && <ItemForm initial={{ day }} onCancel={() => setAdding(null)} onSave={(v) => { addPlanItem(trip.id, { ...v, day }); setAdding(null) }} />}
          </section>
        )
      })}
    </div>
  )
}

function ItemForm({ initial, onSave, onCancel }) {
  const [v, setV] = useState({ time: '', title: '', place: '', note: '', ...initial })
  const set = (k) => (e) => setV({ ...v, [k]: e.target.value })
  return (
    <form className="plan-form" onSubmit={(e) => { e.preventDefault(); if (v.title.trim()) onSave({ time: v.time, title: v.title.trim(), place: v.place.trim(), note: v.note.trim() }) }}>
      <div className="plan-form-row">
        <Field label="Time" hint="Optional"><input className="input" type="time" value={v.time} onChange={set('time')} /></Field>
        <Field label="What"><input className="input" autoFocus value={v.title} onChange={set('title')} placeholder="e.g. Sunset dhow cruise" maxLength={80} /></Field>
      </div>
      <Field label="Where" hint="Optional"><input className="input" value={v.place} onChange={set('place')} placeholder="Place or address" maxLength={80} /></Field>
      <Field label="Note" hint="Optional"><input className="input" value={v.note} onChange={set('note')} placeholder="Costs, bookings, what to bring" maxLength={160} /></Field>
      <div className="row-actions">
        <Button size="sm" disabled={!v.title.trim()}><Check size={14} />{initial.id ? 'Save' : 'Add to plan'}</Button>
        <Button size="sm" variant="ghost" type="button" onClick={onCancel}><X size={14} />Cancel</Button>
      </div>
    </form>
  )
}
