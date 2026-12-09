// Discover filters: dates, budget, region, crew size, vibes, and trust/safety options.
import { Check, RotateCcw } from 'lucide-react'
import { Modal } from './kit.jsx'
import { Button, Field, cn } from './ui.jsx'
import { BUDGETS, REGIONS, VIBES } from '../config.js'
import { followingOf } from '../store.js'
import { visaOf } from '../visa.js'

export const EMPTY_FILTERS = { from: '', to: '', budgets: [], regions: [], size: '', vibes: [], womenOnly: false, following: false, easyVisa: false }
const SIZES = [{ id: 'small', label: '2–3 people', test: (n) => n <= 3 }, { id: 'medium', label: '4–5 people', test: (n) => n >= 4 && n <= 5 }, { id: 'large', label: '6 or more', test: (n) => n >= 6 }]

export function countFilters(f) {
  return [f.from || f.to, f.budgets.length, f.regions.length, f.size, f.vibes.length, f.womenOnly, f.following, f.easyVisa].filter(Boolean).length
}

// visaRules: what your passport needs per country (from useVisa), for the "no visa to arrange" filter.
export function applyFilters(trips, f, db, visaRules) {
  const follows = followingOf(db.meId, db)
  return trips.filter((t) => {
    if (f.from && t.end < f.from) return false
    if (f.to && t.start > f.to) return false
    if (f.budgets.length && !f.budgets.includes(t.budget)) return false
    if (f.regions.length && !REGIONS.some((r) => f.regions.includes(r.id) && r.codes.includes(t.country))) return false
    if (f.size && !SIZES.find((s) => s.id === f.size).test(t.groupSize)) return false
    if (f.vibes.length && !f.vibes.some((v) => t.vibes?.includes(v))) return false
    if (f.womenOnly && !t.womenOnly) return false
    if (f.following && !t.members.some((m) => follows.includes(m))) return false
    if (f.easyVisa && visaRules && !visaOf(visaRules[t.country?.toUpperCase()])?.easy) return false
    return true
  })
}

const toggle = (list, id) => list.includes(id) ? list.filter((x) => x !== id) : [...list, id]

export default function FilterDialog({ value, onChange, onClose, resultCount, isWoman }) {
  const f = value
  const set = (patch) => onChange({ ...f, ...patch })
  return (
    <Modal title="Filters" onClose={onClose} footer={<>
      <Button variant="ghost" onClick={() => onChange(EMPTY_FILTERS)}><RotateCcw size={15} />Clear all</Button>
      <Button onClick={onClose}>Show {resultCount} trip{resultCount === 1 ? '' : 's'}</Button>
    </>}>
      <div className="stack">
        <Field label="Travel dates" hint="Trips overlapping these dates">
          <div className="grid-2">
            <input className="input" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} aria-label="From" />
            <input className="input" type="date" value={f.to} min={f.from} onChange={(e) => set({ to: e.target.value })} aria-label="To" />
          </div>
        </Field>
        <Field label="Region">
          <div className="toggle-grid">{REGIONS.map((r) => <Chip key={r.id} on={f.regions.includes(r.id)} onClick={() => set({ regions: toggle(f.regions, r.id) })}>{r.label}</Chip>)}</div>
        </Field>
        <Field label="Budget">
          <div className="toggle-grid">{BUDGETS.map((b) => <Chip key={b.id} on={f.budgets.includes(b.id)} onClick={() => set({ budgets: toggle(f.budgets, b.id) })}>{b.label}</Chip>)}</div>
        </Field>
        <Field label="Crew size">
          <div className="toggle-grid">{SIZES.map((s) => <Chip key={s.id} on={f.size === s.id} onClick={() => set({ size: f.size === s.id ? '' : s.id })}>{s.label}</Chip>)}</div>
        </Field>
        <Field label="Vibes" hint="Any of these">
          <div className="toggle-grid">{VIBES.map((v) => <Chip key={v.id} on={f.vibes.includes(v.id)} onClick={() => set({ vibes: toggle(f.vibes, v.id) })}><v.icon size={14} />{v.label}</Chip>)}</div>
        </Field>
        <Field label="More">
          <div className="stack-sm">
            <label className="check-row"><input type="checkbox" checked={f.easyVisa} onChange={(e) => set({ easyVisa: e.target.checked })} />Visa free or visa on arrival for my passport</label>
            <label className="check-row"><input type="checkbox" checked={f.following} onChange={(e) => set({ following: e.target.checked })} />Trips with people I follow</label>
            {isWoman && <label className="check-row"><input type="checkbox" checked={f.womenOnly} onChange={(e) => set({ womenOnly: e.target.checked })} />Women-only trips</label>}
          </div>
        </Field>
      </div>
    </Modal>
  )
}

function Chip({ on, onClick, children }) {
  return <button type="button" className={cn('toggle', on && 'on')} aria-pressed={on} onClick={onClick}>{children}{on && <Check size={13} className="toggle-check" />}</button>
}
