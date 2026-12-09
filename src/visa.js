// Visa rules: what a passport needs to enter each country.
// Source: the Passport Index dataset (github.com/ilyankou/passport-index-dataset), built from
// passportindex.org. The visa-sync Edge Function copies it into Supabase every Monday and logs
// changes; without Supabase the app reads the dataset straight from a CDN.
import { useEffect, useState } from 'react'
import { supabase } from './auth.js'
import NAMES from './countries.json'

export const PASSPORTS = Object.entries(NAMES).sort((a, b) => a[1].localeCompare(b[1]))
export const nameOf = (code) => NAMES[String(code || '').toUpperCase()] || ''
// Your passport: picked in your profile, otherwise the country you live in.
export const passportOf = (user) => String(user?.passport || user?.countryCode || '').toUpperCase() || null

const CSV = 'https://cdn.jsdelivr.net/gh/ilyankou/passport-index-dataset@master/passport-index-tidy-iso2.csv'
let csv = null
function fromCsv(passport) {
  csv ||= fetch(CSV).then((r) => { if (!r.ok) throw new Error('visa data ' + r.status); return r.text() }).then((text) => {
    const all = {}
    for (const line of text.split('\n').slice(1)) {
      const [p, d, req] = line.trim().split(',')
      if (req) (all[p] ||= {})[d] = req
    }
    return all
  }).catch((e) => { csv = null; throw e })
  return csv.then((all) => ({ rules: all[passport] || {}, changes: [], checkedAt: null, sourceDate: null }))
}

async function fromDb(passport) {
  const [rules, changes, meta] = await Promise.all([
    supabase.from('visa_rules').select('dest, req').eq('passport', passport),
    supabase.from('visa_changes').select('dest, old_req, new_req, changed_at').eq('passport', passport).order('changed_at', { ascending: false }).limit(30),
    supabase.from('visa_meta').select('key, value'),
  ])
  if (rules.error || !rules.data?.length) return fromCsv(passport)
  const m = Object.fromEntries((meta.data || []).map((r) => [r.key, r.value]))
  return {
    rules: Object.fromEntries(rules.data.map((r) => [r.dest, r.req])),
    changes: changes.data || [],
    checkedAt: m.last_sync ? new Date(m.last_sync) : null,
    sourceDate: m.source_updated ? new Date(m.source_updated) : null,
  }
}

// A copy is kept on the device, so visa info shows instantly next time; it refreshes in the background.
const STORE = 'tabiyui-visa-'
function saved(passport) {
  try {
    const d = JSON.parse(localStorage.getItem(STORE + passport))
    return d && { ...d, checkedAt: d.checkedAt && new Date(d.checkedAt), sourceDate: d.sourceDate && new Date(d.sourceDate) }
  } catch { return null }
}
const cache = new Map()
export function loadVisa(passport) {
  if (!cache.has(passport)) {
    const p = (supabase ? fromDb(passport).catch(() => fromCsv(passport)) : fromCsv(passport))
    p.then((d) => { try { localStorage.setItem(STORE + passport, JSON.stringify(d)) } catch {} }, () => cache.delete(passport))
    cache.set(passport, p)
  }
  return cache.get(passport)
}

// { loading } → { rules, changes, checkedAt, sourceDate } or { error }
export function useVisa(passport) {
  const initial = () => { const c = passport && saved(passport); return c ? { ...c, passport } : { loading: !!passport } }
  const [state, setState] = useState(initial)
  useEffect(() => {
    if (!passport) { setState({}); return }
    let alive = true
    setState((s) => (s.rules && s.passport === passport ? s : initial()))
    loadVisa(passport).then((d) => alive && setState({ ...d, passport })).catch(() => alive && setState((s) => (s.rules ? s : { error: true })))
    return () => { alive = false }
  }, [passport])
  return state
}

// What a requirement means, in plain words. `easy` = visa free or visa on arrival: nothing to apply for before you fly.
export const KINDS = {
  home: { label: 'Your country', short: 'Home', easy: true },
  free: { label: 'Visa free', short: 'Visa free', easy: true },
  arrival: { label: 'Visa on arrival', short: 'On arrival', easy: true },
  eta: { label: 'eTA (quick online approval)', short: 'eTA online', easy: false },
  evisa: { label: 'e-Visa (apply online)', short: 'e-Visa', easy: false },
  required: { label: 'Visa required', short: 'Visa needed', easy: false },
  banned: { label: 'No entry for visitors', short: 'No entry', easy: false },
}
export function visaOf(req) {
  if (req == null || req === '') return null
  if (req === '-1') return { kind: 'home', ...KINDS.home }
  if (/^\d+$/.test(req)) return { kind: 'free', ...KINDS.free, days: Number(req) }
  const kind = { 'visa free': 'free', 'visa on arrival': 'arrival', eta: 'eta', 'e-visa': 'evisa', 'no admission': 'banned' }[req] || 'required'
  return { kind, ...KINDS[kind] }
}
export const visaText = (v) => v ? v.label + (v.days ? ` · ${v.days} days` : '') : ''

export const HINTS = {
  free: 'Just bring your passport. Check it is valid for at least 6 months after you travel.',
  arrival: 'You get the visa at the airport. Bring cash for the fee, your return ticket and hotel booking.',
  eta: 'A short online form before you fly, usually approved within days.',
  evisa: 'Apply online before you go. Allow 1–2 weeks to be safe.',
  required: 'Apply at the embassy or visa centre well ahead of time, often 4–8 weeks.',
  banned: 'This country is not admitting visitors with this passport right now.',
  home: '',
}
