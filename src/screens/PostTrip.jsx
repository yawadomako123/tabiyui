import { useState } from 'react'
import { Minus, Plus, ImagePlus, Check, Trash2, MessageCircle, Venus, ShieldCheck, Lightbulb } from 'lucide-react'
import { VIBES, BUDGETS, COVERS, COUNTRIES, ALL_COUNTRIES, countryName } from '../config.js'
import { createTrip, toast, useDb, ideaBecameTrip, fmtWhen } from '../store.js'
import { IdeaForm } from '../components/Ideas.jsx'
import { readImage } from '../lib.js'
import { toPhotoUrl } from '../media.js'
import CityPicker from '../components/CityPicker.jsx'
import { Button, Field, Flag, cn } from '../components/ui.jsx'
import { Cover } from '../components/bits.jsx'

export default function PostTrip({ onPosted, ideaId, preset }) {
  const db = useDb()
  const idea = ideaId && db.ideas[ideaId]
  const [ideaForm, setIdeaForm] = useState(false)
  const isWoman = db.users[db.meId]?.gender === 'woman'
  const [f, setF] = useState({ womenOnly: false, ageMin: '', ageMax: '',
    destination: idea?.destination || '', destLat: idea?.lat ?? null, destLon: idea?.lon ?? null, country: idea?.country || '',
    start: idea?.when && idea.when > new Date().toISOString().slice(0, 7) ? idea.when + '-01' : '', end: '',
    groupSize: idea ? Math.min(10, Math.max(4, idea.interested.length + 1)) : 4,
    budget: '$$', vibes: [], description: '', cover: COVERS[0], photo: null,
    ...(preset ? { destination: preset.destination, destLat: preset.destLat, destLon: preset.destLon, country: preset.country, start: preset.start, end: preset.end, groupSize: preset.groupSize, budget: preset.budget, vibes: preset.vibes, description: preset.description, cover: preset.cover } : {}),
  })
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const toggleVibe = (id) => set('vibes', f.vibes.includes(id) ? f.vibes.filter((v) => v !== id) : [...f.vibes, id])
  const today = new Date().toISOString().slice(0, 10)
  const datesOk = f.start && f.end && f.end > f.start && f.start >= today
  const agesOk = (!f.ageMin || Number(f.ageMin) >= 18) && (!f.ageMax || Number(f.ageMax) >= (Number(f.ageMin) || 18))
  const ok = f.destination.trim() && f.country && datesOk && agesOk && f.vibes.length >= 1

  async function onPhoto(e) {
    const file = e.target.files?.[0]
    if (file) set('photo', await toPhotoUrl(await readImage(file, 1000, 700)))
  }

  function submit(e) {
    e.preventDefault()
    if (!ok) return
    const id = createTrip({ ...f, destination: f.destination.trim(), description: f.description.trim(), womenOnly: isWoman && f.womenOnly, ageMin: Number(f.ageMin) || null, ageMax: Number(f.ageMax) || null })
    if (idea) ideaBecameTrip(idea.id, id)
    toast(idea?.interested.length ? `${f.destination} is live. We told the ${idea.interested.length} interested ${idea.interested.length === 1 ? 'person' : 'people'}` : `${f.destination} is live. Travelers can now swipe on it`, 'rocket')
    onPosted(id)
  }

  return (
    <form className="page page-narrow" onSubmit={submit}>
      <header className="page-head">
        <h1>Post a trip</h1>
        <p className="muted">Tell people where you're going and find your crew.</p>
      </header>
      {preset ? (
        <div className="callout"><Lightbulb size={16} /><span>Filled in from a sample trip. Change anything you like, then post it to find your crew.</span></div>
      ) : idea ? (
        <div className="callout"><Lightbulb size={16} /><span>From your idea{idea.when ? ` for ${fmtWhen(idea.when)}` : ''}. {idea.interested.length ? `${idea.interested.length} interested ${idea.interested.length === 1 ? 'person' : 'people'} will hear about it.` : ''} Pick the dates and post.</span></div>
      ) : (
        <button type="button" className="callout callout-btn" onClick={() => setIdeaForm(true)}>
          <Lightbulb size={16} /><span><span className="strong">No dates yet?</span> Share it as a trip idea and see who wants to come.</span>
        </button>
      )}
      {ideaForm && <IdeaForm onClose={() => setIdeaForm(false)} />}

      <div className="card overflow">
        <Cover trip={f} className="post-cover">
          <div className="cover-title">
            {f.country && <Flag code={f.country} size={22} />}
            <h2>{f.destination || 'Where to?'}</h2>
            <p>{countryName(f.country) || 'Pick a country'}</p>
          </div>
        </Cover>
        <div className="cover-tools">
          <div className="swatches">
            {COVERS.map((c) => (
              <button type="button" key={c} className={cn('swatch', !f.photo && f.cover === c && 'on')} style={{ background: c }}
                onClick={() => setF((p) => ({ ...p, cover: c, photo: null }))} aria-label="Cover color" />
            ))}
          </div>
          {f.photo
            ? <Button type="button" variant="ghost" size="sm" onClick={() => set('photo', null)}><Trash2 size={15} />Remove photo</Button>
            : <label className="btn btn-outline btn-sm"><ImagePlus size={15} />Add photo<input type="file" accept="image/*" hidden onChange={onPhoto} /></label>}
        </div>
      </div>

      <div className="card card-pad stack">
        <div className="grid-2">
          <Field label="Destination">
            <CityPicker
              value={{ city: f.destination, lat: f.destLat }}
              placeholder="e.g. Dubai"
              onChange={(c) => setF((p) => ({
                ...p, destination: c.city, destLat: c.lat, destLon: c.lon,
                country: c.countryCode && ALL_COUNTRIES.some(([code]) => code === c.countryCode) ? c.countryCode : p.country,
              }))}
            />
          </Field>
          <Field label="Country">
            <select className="input" value={f.country} onChange={(e) => set('country', e.target.value)}>
              <option value="">Select a country</option>
              {ALL_COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid-2">
          <Field label="From"><input className="input" type="date" min={today} value={f.start} onChange={(e) => set('start', e.target.value)} /></Field>
          <Field label="To"><input className="input" type="date" min={f.start || today} value={f.end} onChange={(e) => set('end', e.target.value)} /></Field>
        </div>
        {f.start && f.end && !datesOk && <p className="error">The end date needs to come after the start date.</p>}

        <Field label="Crew size" hint="Including you">
          <div className="stepper">
            <button type="button" className="btn btn-outline btn-icon" onClick={() => set('groupSize', Math.max(2, f.groupSize - 1))} aria-label="Fewer people"><Minus size={16} /></button>
            <div className="stepper-value"><strong>{f.groupSize}</strong> people</div>
            <button type="button" className="btn btn-outline btn-icon" onClick={() => set('groupSize', Math.min(10, f.groupSize + 1))} aria-label="More people"><Plus size={16} /></button>
          </div>
          <p className="hint"><MessageCircle size={14} />The crew chat opens as soon as the first person joins you.</p>
        </Field>

        <Field label="Who can join" hint="Optional">
          <div className="stack-sm">
            {isWoman && (
              <label className={cn('switch-row', f.womenOnly && 'on')}>
                <span className="tp-icon"><Venus size={16} /></span>
                <span className="grow"><span className="strong">Women only</span><span className="muted small block">Only verified women can see and join this trip.</span></span>
                <input type="checkbox" role="switch" checked={f.womenOnly} onChange={(e) => set('womenOnly', e.target.checked)} />
              </label>
            )}
            <div className="age-row">
              <ShieldCheck size={16} className="muted" />
              <span className="small">Ages</span>
              <input className="input" type="number" min="18" max="99" placeholder="18" value={f.ageMin} onChange={(e) => set('ageMin', e.target.value)} aria-label="Minimum age" />
              <span className="muted">to</span>
              <input className="input" type="number" min="18" max="99" placeholder="Any" value={f.ageMax} onChange={(e) => set('ageMax', e.target.value)} aria-label="Maximum age" />
            </div>
            {!agesOk && <p className="error">Ages start at 18, and the maximum can't be lower than the minimum.</p>}
          </div>
        </Field>

        <Field label="Budget">
          <div className="radio-cards">
            {BUDGETS.map((b) => (
              <button type="button" key={b.id} className={cn('radio-card', f.budget === b.id && 'on')} onClick={() => set('budget', b.id)} aria-pressed={f.budget === b.id}>
                <span className="strong">{b.label}</span>
                <span className="muted small">{b.hint}</span>
              </button>
            ))}
          </div>
        </Field>

        <Field label="Trip vibe" hint="Pick a few">
          <div className="toggle-grid">
            {VIBES.map((v) => {
              const on = f.vibes.includes(v.id); const Icon = v.icon
              return <button type="button" key={v.id} className={cn('toggle', on && 'on')} onClick={() => toggleVibe(v.id)} aria-pressed={on}><Icon size={16} />{v.label}{on && <Check size={14} className="toggle-check" />}</button>
            })}
          </div>
        </Field>

        <Field label="What's the plan?" hint={`${f.description.length}/400`}>
          <textarea className="input" rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} placeholder="Activities you're thinking about, who you're looking for…" maxLength={400} />
        </Field>
      </div>

      <div className="form-actions">
        <Button size="lg" disabled={!ok}>Post trip</Button>
      </div>
    </form>
  )
}
