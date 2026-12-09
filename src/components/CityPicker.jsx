import { useEffect, useRef, useState } from 'react'
import { MapPin, Loader2, Check } from 'lucide-react'
import { Flag } from './ui.jsx'

// City search with real coordinates, using Open-Meteo's free geocoding API (no key).
// value: { city, lat, lon, countryCode, countryName }
export default function CityPicker({ value, onChange, placeholder = 'Search your city' }) {
  const [q, setQ] = useState(value?.city || '')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [active, setActive] = useState(0)
  const box = useRef(null)
  const picked = value?.lat != null && value.city === q

  useEffect(() => {
    if (picked || q.trim().length < 2) { setResults([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setBusy(true)
      try {
        const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=6&language=en&format=json`, { signal: ctrl.signal })
        const j = await r.json()
        setResults(j.results || []); setActive(0); setOpen(true)
      } catch {}
      setBusy(false)
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [q])

  useEffect(() => {
    const close = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [])

  function choose(r) {
    onChange({ city: r.name, lat: r.latitude, lon: r.longitude, countryCode: r.country_code?.toLowerCase(), countryName: r.country })
    setQ(r.name); setOpen(false); setResults([])
  }

  function onKey(e) {
    if (!open || !results.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    if (e.key === 'Enter') { e.preventDefault(); choose(results[active]) }
    if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="combo" ref={box}>
      <div className="combo-input">
        <MapPin size={16} className="muted" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); onChange({ city: e.target.value }) }}
          onFocus={() => results.length && setOpen(true)}
          onKeyDown={onKey}
          placeholder={placeholder}
          maxLength={60}
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
        />
        {busy ? <Loader2 size={16} className="spin muted" /> : picked ? <Check size={16} className="ok" /> : null}
      </div>
      {open && results.length > 0 && (
        <ul className="combo-list" role="listbox">
          {results.map((r, i) => (
            <li key={r.id} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
              onPointerDown={(e) => { e.preventDefault(); choose(r) }} onPointerEnter={() => setActive(i)}>
              {r.country_code && <Flag code={r.country_code.toLowerCase()} size={14} />}
              <span className="strong">{r.name}</span>
              <span className="muted small ellipsis">{[r.admin1, r.country].filter(Boolean).join(', ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
