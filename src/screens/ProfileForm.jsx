import { useState } from 'react'
import { Camera, Check } from 'lucide-react'
import { VIBES, APP_NAME, GENDERS, COUNTRIES } from '../config.js'
import { PASSPORTS } from '../visa.js'
import { saveProfile } from '../store.js'
import { readImage } from '../lib.js'
import { toPhotoUrl } from '../media.js'
import CityPicker from '../components/CityPicker.jsx'
import { Avatar, Button, Field, Flag, cn } from '../components/ui.jsx'

export default function ProfileForm({ initial, onDone, onCancel, welcome }) {
  const [f, setF] = useState({ name: '', age: '', gender: '', city: '', bio: '', photo: null, vibes: [], passport: '', dreams: [], ...initial })
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }))
  const toggleDream = (c) => setF((p) => ({ ...p, dreams: p.dreams.includes(c) ? p.dreams.filter((x) => x !== c) : p.dreams.length >= 8 ? p.dreams : [...p.dreams, c] }))
  const toggleVibe = (id) => set('vibes', f.vibes.includes(id) ? f.vibes.filter((v) => v !== id) : [...f.vibes, id])
  const ageNum = Number(f.age)
  const ok = f.name.trim() && ageNum >= 18 && ageNum < 100 && f.city.trim() && f.lat != null && f.gender && f.vibes.length >= 3

  async function onPhoto(e) {
    const file = e.target.files?.[0]
    if (file) set('photo', await toPhotoUrl(await readImage(file, 320, 320)))
  }

  function submit(e) {
    e.preventDefault()
    if (!ok) return
    saveProfile({ name: f.name.trim(), age: ageNum, gender: f.gender, city: f.city.trim(), lat: f.lat, lon: f.lon, countryCode: f.countryCode, bio: f.bio.trim(), photo: f.photo, vibes: f.vibes, passport: f.passport || '', dreams: f.dreams })
    onDone?.()
  }

  return (
    <form className={cn('page page-narrow', welcome && 'page-welcome')} onSubmit={submit}>
      <header className="page-head">
        <h1>{welcome ? 'Set up your traveler profile' : 'Edit profile'}</h1>
        <p className="muted">{welcome ? `This is what other ${APP_NAME} travelers see when you ask to join their trip.` : 'Keep it fresh so hosts know who you are.'}</p>
      </header>

      <div className="card card-pad stack">
        <div className="photo-row">
          <Avatar user={{ ...f, name: f.name || '?' }} size={72} />
          <div className="stack-xs">
            <label className="btn btn-outline btn-sm">
              <Camera size={15} />Change photo
              <input type="file" accept="image/*" hidden onChange={onPhoto} />
            </label>
            <span className="muted small">A clear photo of your face builds trust.</span>
          </div>
        </div>

        <Field label="Name">
          <input className="input" value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="What should travelers call you?" maxLength={30} />
        </Field>
        <div className="grid-2">
          <Field label="Age">
            <input className="input" type="number" min="18" max="99" value={f.age} onChange={(e) => set('age', e.target.value)} placeholder="18+" />
          </Field>
          <Field label="Home city">
            <CityPicker value={f} onChange={(c) => setF((p) => ({ ...p, city: c.city, lat: c.lat, lon: c.lon, countryCode: c.countryCode }))} placeholder="e.g. Accra" />
          </Field>
        </div>
        <Field label="Gender" hint="Used for women-only trips">
          <div className="seg" role="radiogroup" aria-label="Gender">
            {GENDERS.map((g) => <button type="button" key={g.id} role="radio" aria-checked={f.gender === g.id} className={cn(f.gender === g.id && 'on')} onClick={() => set('gender', g.id)}>{g.label}</button>)}
          </div>
        </Field>
        <Field label="Passport" hint="So we can tell you where you need a visa">
          <select className="input" value={f.passport || (f.countryCode || '').toUpperCase()} onChange={(e) => set('passport', e.target.value)}>
            <option value="">Choose your passport</option>
            {PASSPORTS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select>
        </Field>
        {f.city.trim() && f.lat == null && <p className="hint">Pick your city from the list so we can show you trips with people near you.</p>}
        {ageNum > 0 && ageNum < 18 && <p className="error">You need to be 18 or older to use {APP_NAME}.</p>}
        <Field label="Bio" hint={`${f.bio.length}/200`}>
          <textarea className="input" value={f.bio} onChange={(e) => set('bio', e.target.value)} placeholder="What kind of travel buddy are you?" rows={3} maxLength={200} />
        </Field>
        <Field label="Your travel vibe" hint="Pick at least 3">
          <div className="toggle-grid">
            {VIBES.map((v) => {
              const on = f.vibes.includes(v.id)
              const Icon = v.icon
              return (
                <button type="button" key={v.id} className={cn('toggle', on && 'on')} onClick={() => toggleVibe(v.id)} aria-pressed={on}>
                  <Icon size={16} />{v.label}{on && <Check size={14} className="toggle-check" />}
                </button>
              )
            })}
          </div>
        </Field>
        <Field label="Dream places" hint={`We'll tell you when someone posts a trip there · ${f.dreams.length}/8`}>
          <div className="dream-grid">
            {COUNTRIES.map(([c, n]) => {
              const on = f.dreams.includes(c)
              return <button type="button" key={c} className={cn('dream-chip', on && 'on')} aria-pressed={on} onClick={() => toggleDream(c)}><Flag code={c} size={12} />{n}</button>
            })}
          </div>
        </Field>
      </div>

      <div className="form-actions">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>}
        <Button size="lg" disabled={!ok}>{welcome ? 'Start exploring' : 'Save changes'}</Button>
      </div>
    </form>
  )
}
