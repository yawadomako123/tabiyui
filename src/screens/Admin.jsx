import { useEffect, useState } from 'react'
import { ArrowLeft, RefreshCw, TrendingUp, TrendingDown, Minus, ShieldCheck, Flag as FlagIcon, CheckCircle2 } from 'lucide-react'
import { Button, LogoLoader, cn } from '../components/ui.jsx'
import { supabase } from '../auth.js'
import { isRemote } from '../store.js'

// Admin-only usage numbers from the admin_usage() database function (supabase/admin-usage.sql).
// Counts only: no names, emails or messages ever reach this screen.

const RANGES = [7, 30, 90]
const KPIS = [
  { key: 'active', label: 'Active people', sub: 'did anything in the app' },
  { key: 'signups', label: 'Sign-ups' },
  { key: 'trips', label: 'Trips posted' },
  { key: 'requests', label: 'Join requests', sub: (d) => `${pct(d.now.accepted, d.now.requests)} accepted` },
  { key: 'messages', label: 'Messages' },
  { key: 'likes', label: 'Likes' },
  { key: 'comments', label: 'Comments' },
]
const SERIES = [
  { key: 'active', label: 'Active', noun: 'active people' },
  { key: 'signups', label: 'Sign-ups', noun: 'sign-ups' },
  { key: 'trips', label: 'Trips', noun: 'trips posted' },
  { key: 'requests', label: 'Requests', noun: 'join requests' },
  { key: 'messages', label: 'Messages', noun: 'messages' },
  { key: 'likes', label: 'Likes', noun: 'likes' },
  { key: 'comments', label: 'Comments', noun: 'comments' },
]
const FUNNEL = [
  { key: 'signedUp', label: 'Signed up' },
  { key: 'profile', label: 'Made a profile' },
  { key: 'verified', label: 'Verified' },
  { key: 'inTrip', label: 'In a trip' },
  { key: 'alerts', label: 'Alerts on' },
]

const pct = (a = 0, b = 0) => (b ? Math.round((a / b) * 100) + '%' : '—')
const num = (x = 0) => Number(x).toLocaleString()
const fmtDay = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// 90 days of bars is too thin on a phone, so long ranges are shown per week.
// Active people can't be added up across days (the same person counts once a day), so a week shows its busiest day.
function buckets(daily, key, days) {
  if (days <= 30) return daily.map((d) => ({ label: fmtDay(d.day), value: d[key] || 0 }))
  const out = []
  // Weeks end today; any short week goes at the start, so the latest bar is never a half week that looks like a drop.
  const first = daily.length % 7 || 7
  for (let i = 0; i < daily.length; i = i ? i + 7 : first) {
    const wk = daily.slice(i, i ? i + 7 : first)
    const vals = wk.map((d) => d[key] || 0)
    out.push({
      label: `${fmtDay(wk[0].day)} – ${fmtDay(wk[wk.length - 1].day)}`,
      value: key === 'active' ? Math.max(...vals) : vals.reduce((a, b) => a + b, 0),
    })
  }
  return out
}

function Delta({ now = 0, prev = 0, days }) {
  const tip = `vs the ${days} days before`
  if (!prev && !now) return <span className="kpi-delta flat"><Minus size={12} />no change</span>
  if (!prev) return <span className="kpi-delta up" title={tip}><TrendingUp size={12} />new</span>
  const p = Math.round(((now - prev) / prev) * 100)
  if (p === 0) return <span className="kpi-delta flat" title={tip}><Minus size={12} />same</span>
  const Icon = p > 0 ? TrendingUp : TrendingDown
  return <span className={cn('kpi-delta', p > 0 ? 'up' : 'down')} title={tip}><Icon size={12} />{p > 0 ? '+' : ''}{p}%</span>
}

export default function Admin({ back, goSafety }) {
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [err, setErr] = useState(false)
  const [series, setSeries] = useState('active')
  const [pick, setPick] = useState(null)
  const demo = !isRemote()

  const load = () => {
    setErr(false); setData(null); setPick(null)
    if (demo) { setTimeout(() => setData(sampleUsage(days)), 250); return }
    supabase.rpc('admin_usage', { p_days: days }).then(({ data, error }) => {
      if (error) { console.error(error); setErr(true) } else setData(data)
    })
  }
  useEffect(load, [days])

  const bars = data ? buckets(data.daily || [], series, data.days) : []
  const max = Math.max(1, ...bars.map((b) => b.value))
  const cur = SERIES.find((s) => s.key === series)
  const total = series === 'active' ? data?.now.active : bars.reduce((a, b) => a + b.value, 0)
  const shown = pick != null && bars[pick]
  const t = data?.totals || {}

  return (
    <div className="page page-narrow usage">
      {back && <Button variant="ghost" size="sm" className="back-btn" onClick={back}><ArrowLeft size={16} />Back</Button>}
      <header className="page-head row-head">
        <div>
          <h1>Usage</h1>
          <p className="muted">Admins only · counts, no personal details{demo ? ' · sample numbers' : ''}</p>
        </div>
        <button className="icon-btn" aria-label="Refresh" onClick={load}><RefreshCw size={16} /></button>
      </header>

      <div className="seg usage-range" role="tablist" aria-label="Time range">
        {RANGES.map((r) => <button key={r} role="tab" aria-selected={days === r} className={days === r ? 'on' : ''} onClick={() => setDays(r)}>Last {r} days</button>)}
      </div>

      {err ? (
        <div className="card card-pad stack-center"><p className="muted">Couldn't load the numbers.</p><Button variant="outline" size="sm" onClick={load}><RefreshCw size={14} />Try again</Button></div>
      ) : !data ? <LogoLoader size={40} label="Counting…" /> : (
        <>
          {(t.pending > 0 || t.openReports > 0) ? (
            <button className="card usage-alert" onClick={goSafety}>
              {t.pending > 0 && <span><ShieldCheck size={16} />{t.pending} identity {t.pending === 1 ? 'check' : 'checks'} waiting</span>}
              {t.openReports > 0 && <span><FlagIcon size={16} />{t.openReports} open {t.openReports === 1 ? 'report' : 'reports'}</span>}
              <span className="usage-alert-go">Review</span>
            </button>
          ) : (
            <div className="usage-ok"><CheckCircle2 size={16} />No identity checks waiting and no open reports</div>
          )}

          <div className="usage-totals">
            <div><b>{num(t.people)}</b><span>people</span></div>
            <div><b>{num(t.activeToday)}</b><span>active today</span></div>
            <div><b>{num(t.upcoming)}</b><span>upcoming trips</span></div>
          </div>

          <section className="usage-section">
            <h2 className="usage-h">Last {data.days} days <span className="muted">vs the {data.days} before</span></h2>
            <div className="kpi-grid">
              {KPIS.map((k) => (
                <button key={k.key} className={cn('kpi', series === k.key && 'on')} onClick={() => { setSeries(k.key); setPick(null) }} aria-pressed={series === k.key}>
                  <span className="kpi-label">{k.label}</span>
                  <span className="kpi-value">{num(data.now[k.key])}</span>
                  <span className="kpi-foot">
                    <Delta now={data.now[k.key]} prev={data.prev[k.key]} days={data.days} />
                    {typeof k.sub === 'function' ? <span className="kpi-sub">{k.sub(data)}</span> : null}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="card card-pad usage-chart">
            <div className="seg usage-series" role="tablist" aria-label="Chart">
              {SERIES.map((s) => <button key={s.key} role="tab" aria-selected={series === s.key} className={series === s.key ? 'on' : ''} onClick={() => { setSeries(s.key); setPick(null) }}>{s.label}</button>)}
            </div>
            <div className="usage-readout" aria-live="polite">
              {shown ? <><b>{num(shown.value)}</b> {cur.noun}{series === 'active' && data.days > 30 ? ' on the busiest day' : ''}<span>{shown.label}</span></>
                : <><b>{num(total)}</b> {cur.noun}<span>{series === 'active' ? `different people, last ${data.days} days` : `last ${data.days} days`}</span></>}
            </div>
            <div className="usage-bars" onMouseLeave={() => setPick(null)}>
              <span className="usage-max">{num(max)}</span>
              {bars.map((b, i) => (
                <button key={i} className={cn('ubar-hit', pick === i && 'on', pick != null && pick !== i && 'dim')}
                  onMouseEnter={() => setPick(i)} onFocus={() => setPick(i)} onClick={() => setPick(i)}
                  aria-label={`${b.label}: ${b.value} ${cur.noun}`}>
                  <span className="ubar" style={{ height: b.value ? `${Math.max(3, (b.value / max) * 100)}%` : 0 }} />
                </button>
              ))}
            </div>
            <div className="bar-axis"><span>{bars[0]?.label.split(' – ')[0]}</span><span>{data.days > 30 ? 'per week' : 'per day'}</span><span>Today</span></div>
            <details className="stat-table">
              <summary>Show as table</summary>
              <table>
                <thead><tr><th>{data.days > 30 ? 'Week' : 'Day'}</th><th>{cur.label}</th></tr></thead>
                <tbody>{[...bars].reverse().map((b) => <tr key={b.label}><td>{b.label}</td><td>{num(b.value)}</td></tr>)}</tbody>
              </table>
            </details>
          </section>

          <section className="card card-pad">
            <h2 className="usage-h">From sign-up to travelling <span className="muted">all time</span></h2>
            <div className="hbars">
              {FUNNEL.map((f) => {
                const v = data.funnel?.[f.key] || 0
                const base = data.funnel?.signedUp || 0
                return (
                  <div key={f.key} className="hbar-row">
                    <span className="hbar-label">{f.label}</span>
                    <span className="hbar-track"><span className="hbar" style={{ width: base ? `${Math.max(v ? 2 : 0, (v / base) * 100)}%` : 0 }} /></span>
                    <span className="hbar-val">{num(v)}<em>{f.key === 'signedUp' ? '' : pct(v, base)}</em></span>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="card card-pad">
            <h2 className="usage-h">Where people are going <span className="muted">upcoming trips</span></h2>
            {data.top?.length ? (
              <div className="hbars">
                {data.top.map((d) => (
                  <div key={d.name} className="hbar-row">
                    <span className="hbar-label ellipsis">{d.name}</span>
                    <span className="hbar-track"><span className="hbar" style={{ width: `${(d.trips / data.top[0].trips) * 100}%` }} /></span>
                    <span className="hbar-val">{num(d.trips)}<em>{d.trips === 1 ? 'trip' : 'trips'}</em></span>
                  </div>
                ))}
              </div>
            ) : <p className="muted small">No upcoming trips yet.</p>}
          </section>
        </>
      )}
    </div>
  )
}

// Made-up numbers for the local demo, where there is no real database to count.
function sampleUsage(n) {
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const day = (i) => { const d = new Date(); d.setDate(d.getDate() - i); return d.toISOString().slice(0, 10) }
  const make = (len, off) => Array.from({ length: len }, (_, i) => {
    const g = 1 + (len - i + off) * 0.004
    const wk = [0, 6].includes(new Date(day(i + off)).getDay()) ? 1.3 : 1
    const v = (b) => Math.round(b * g * wk * (0.7 + rnd() * 0.6))
    return { day: day(i + off), active: v(60), signups: v(9), trips: v(3), requests: v(7), accepted: v(4), messages: v(220), likes: v(85), comments: v(18) }
  }).reverse()
  const daily = make(n, 0)
  const prevDaily = make(n, n)
  const sum = (arr) => Object.fromEntries(['signups', 'trips', 'requests', 'accepted', 'messages', 'likes', 'comments'].map((k) => [k, arr.reduce((a, d) => a + d[k], 0)]))
  return {
    days: n,
    totals: { people: 1284, trips: 342, upcoming: 117, pending: 3, openReports: 1, activeToday: daily.at(-1).active },
    now: { ...sum(daily), active: Math.round(Math.max(...daily.map((d) => d.active)) * Math.min(6, 1 + n / 10)) },
    prev: { ...sum(prevDaily), active: Math.round(Math.max(...prevDaily.map((d) => d.active)) * Math.min(6, 1 + n / 10) * 0.9) },
    daily,
    funnel: { signedUp: 1284, profile: 1102, verified: 640, inTrip: 415, alerts: 538 },
    top: [{ name: 'Zanzibar', trips: 14 }, { name: 'Cape Town', trips: 11 }, { name: 'Marrakech', trips: 9 }, { name: 'Dubai', trips: 7 }, { name: 'Bali', trips: 5 }, { name: 'Accra', trips: 4 }],
  }
}
