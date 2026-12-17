import { useState, useEffect } from 'react'
import { Pencil, LogOut, FlaskConical, RotateCcw, ShieldCheck, Phone, Ban, Lightbulb, Check, X, Flag as FlagIcon, Trash2, Loader2, BarChart3, RefreshCw, UserPlus } from 'lucide-react'
import ProfileForm from './ProfileForm.jsx'
import { ProfileView } from './UserProfile.jsx'
import { Avatar, Button, Field, LogoLoader } from '../components/ui.jsx'
import { CheckinCard } from '../components/Safety.jsx'
import { MediaImg, Modal } from '../components/kit.jsx'
import { VisaCard } from '../components/Visa.jsx'
import { shareLink } from '../nav.js'
import { APP_NAME } from '../config.js'
import { SAFETY_TIPS } from '../config.js'
import { signOut, deleteAccount, supabase } from '../auth.js'
import { useDb, isRemote, switchUser, resetDemo, verificationOf, setEmergencyContact, blockedBy, unblockUser, reviewVerification, toast } from '../store.js'

export default function Profile({ authUser }) {
  const db = useDb()
  const user = db.users[db.meId]
  const [editing, setEditing] = useState(false)
  if (editing) return <ProfileForm initial={user} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />

  return (
    <>
      <ProfileView userId={db.meId} actions={<Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil size={14} />Edit</Button>} />
      <div className="page page-narrow page-tail">
        <VisaCard user={user} />
        <Button variant="outline" className="w-full" onClick={async () => {
          const r = await shareLink({ title: APP_NAME, text: `Come find travel buddies with me on ${APP_NAME}`, url: location.origin + (db.meId ? `/?u=${encodeURIComponent(db.meId)}` : '') })
          if (r === 'copied') toast('Invite link copied', 'link')
        }}><UserPlus size={16} />Invite friends to {APP_NAME}</Button>
        <SafetyCenter db={db} user={user} />
        <Button variant="outline" className="w-full" onClick={signOut}><LogOut size={16} />Sign out{authUser?.email ? ` (${authUser.email})` : ''}</Button>
        <p className="legal-links muted small"><a href="/privacy" target="_blank" rel="noreferrer">Privacy Policy</a> · <a href="/terms" target="_blank" rel="noreferrer">Terms of Service</a> · <a href="mailto:hello@nienalabs.com">Contact us</a></p>
        <DeleteAccount />
        {db.isAdmin && isRemote() && <UsageStats />}
        {db.isAdmin && <SafetyTeam db={db} />}
        {import.meta.env.DEV && !isRemote() && <DevBox db={db} />}
      </div>
    </>
  )
}

const SERIES = [
  { key: 'active', label: 'Active people' },
  { key: 'signups', label: 'Sign-ups' },
  { key: 'trips', label: 'New trips' },
  { key: 'messages', label: 'Messages' },
]
const fmtDay = (d) => new Date(d + 'T00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

// Admin-only counts from the admin_stats() database function. No personal details.
function UsageStats() {
  const [s, setS] = useState(null)
  const [err, setErr] = useState(false)
  const [series, setSeries] = useState('active')
  const [hover, setHover] = useState(null)
  const load = () => {
    setErr(false)
    supabase.rpc('admin_stats').then(({ data, error }) => { if (error) { console.error(error); setErr(true) } else setS(data) })
  }
  useEffect(load, [])
  const pct = (a, b) => (b ? Math.round((a / b) * 100) + '%' : '—')
  const tiles = s && [
    ['People', s.people, `+${s.people7} this week`],
    ['Active today', s.active1, `${s.active7} this week · ${s.active30} this month`],
    ['Verified', s.verified, `${s.pending} waiting`],
    ['Trips', s.trips, `${s.upcoming} upcoming · +${s.trips7} this week`],
    ['Join requests', s.requests, `${pct(s.accepted, s.requests)} accepted`],
    ['Messages', s.messages7, 'this week'],
    ['Alerts on', s.alertsOn, `${pct(s.alertsOn, s.profiles)} of profiles`],
    ['Open reports', s.openReports, s.openReports ? 'needs a look' : 'all clear'],
  ]
  const days = s?.daily || []
  const max = Math.max(1, ...days.map((d) => d[series]))
  const cur = SERIES.find((x) => x.key === series)
  return (
    <div className="card card-pad dev-box stats">
      <div className="dev-title stats-head"><BarChart3 size={16} />Usage
        <button className="icon-btn" aria-label="Refresh" onClick={load}><RefreshCw size={14} /></button>
      </div>
      {err ? <p className="muted small">Couldn't load the numbers. Try refresh.</p> : !s ? <LogoLoader size={36} inline label="Counting…" /> : (
        <>
          <div className="stat-grid">
            {tiles.map(([label, value, sub]) => (
              <div key={label} className="stat-tile">
                <span className="stat-label">{label}</span>
                <span className="stat-value">{value.toLocaleString()}</span>
                <span className="stat-sub">{sub}</span>
              </div>
            ))}
          </div>
          <div className="stat-chart">
            <div className="seg" role="tablist" aria-label="Chart">
              {SERIES.map((x) => <button key={x.key} role="tab" aria-selected={series === x.key} className={series === x.key ? 'on' : ''} onClick={() => setSeries(x.key)}>{x.label}</button>)}
            </div>
            <div className="chart-title">{cur.label} per day · last 14 days</div>
            <div className="bars" onMouseLeave={() => setHover(null)}>
              {days.map((d, i) => (
                <div key={d.day} className="bar-hit" onMouseEnter={() => setHover(i)} onTouchStart={() => setHover(i)} aria-label={`${fmtDay(d.day)}: ${d[series]}`}>
                  <div className="bar" style={{ height: d[series] ? `${Math.max(3, (d[series] / max) * 100)}%` : 0 }} />
                </div>
              ))}
              {hover != null && days[hover] && (
                <div className="bar-tip" style={{ left: `${Math.min(85, Math.max(15, ((hover + 0.5) / days.length) * 100))}%` }}>
                  <b>{days[hover][series]}</b> {cur.label.toLowerCase()}<span>{fmtDay(days[hover].day)}</span>
                </div>
              )}
            </div>
            <div className="bar-axis"><span>{days[0] && fmtDay(days[0].day)}</span><span>max {max}</span><span>Today</span></div>
            <details className="stat-table">
              <summary>Show as table</summary>
              <table>
                <thead><tr><th>Day</th>{SERIES.map((x) => <th key={x.key}>{x.label}</th>)}</tr></thead>
                <tbody>{[...days].reverse().map((d) => <tr key={d.day}><td>{fmtDay(d.day)}</td>{SERIES.map((x) => <td key={x.key}>{d[x.key]}</td>)}</tr>)}</tbody>
              </table>
            </details>
          </div>
        </>
      )}
    </div>
  )
}

function DeleteAccount() {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const close = () => { if (!busy) { setOpen(false); setTyped('') } }
  async function run() {
    setBusy(true)
    try {
      await deleteAccount()
    } catch (e) {
      console.error(e)
      toast("Couldn't delete your account. Check your connection and try again.", 'x')
      setBusy(false)
    }
  }
  return (
    <>
      <button className="link-danger" onClick={() => setOpen(true)}><Trash2 size={15} />Delete my account</button>
      <Modal open={open} onClose={close} title="Delete your account?" size="sm" footer={
        <>
          <Button variant="outline" onClick={close} disabled={busy}>Keep my account</Button>
          <Button variant="destructive" disabled={typed.trim().toUpperCase() !== 'DELETE' || busy} onClick={run}>
            {busy ? <><Loader2 size={15} className="spin" />Deleting…</> : 'Delete forever'}
          </Button>
        </>
      }>
        <div className="stack-sm">
          <p>This can't be undone. We'll permanently delete:</p>
          <ul className="plain-list">
            <li>Your profile, photos and trip albums</li>
            <li>Your selfie and ID from verification</li>
            <li>Your messages, requests, follows and saved trips</li>
          </ul>
          <p className="muted small">Trips you host that have other people in the crew pass to the next person who joined, so their plans and chat carry on. Trips with only you are deleted.</p>
          <Field label="Type DELETE to confirm">
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="DELETE" autoCapitalize="characters" autoComplete="off" />
          </Field>
        </div>
      </Modal>
    </>
  )
}

function SafetyCenter({ db, user }) {
  const v = verificationOf(user.id, db)
  const [contact, setContact] = useState(user.emergency || { name: '', phone: '' })
  const blocked = blockedBy(user.id, db)
  return (
    <div className="card card-pad stack">
      <div className="tp-head">
        <span className="tp-icon"><ShieldCheck size={16} /></span>
        <div><h3>Safety</h3><p className="muted small">Tools to help you travel with people you can trust.</p></div>
      </div>
      <div className="safety-row">
        <ShieldCheck size={18} className={v.status === 'approved' ? 'ok' : 'muted'} />
        <span className="grow"><span className="strong">Identity</span><span className="muted small block">{v.status === 'approved' ? `Verified with a selfie and ID on ${new Date(v.reviewedAt).toLocaleDateString()}` : 'Not verified yet'}</span></span>
      </div>
      <form className="stack-sm" onSubmit={(e) => { e.preventDefault(); setEmergencyContact({ name: contact.name.trim(), phone: contact.phone.trim() }); toast('Emergency contact saved', 'check') }}>
        <span className="strong small"><Phone size={14} /> Emergency contact</span>
        <p className="muted small">Someone at home you can quickly send your trip details to. Only you can see this.</p>
        <div className="grid-2">
          <Field label="Name"><input className="input" value={contact.name} onChange={(e) => setContact({ ...contact, name: e.target.value })} placeholder="e.g. Mum" maxLength={40} /></Field>
          <Field label="Phone"><input className="input" type="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} placeholder="+233 …" maxLength={20} /></Field>
        </div>
        <Button size="sm" variant="outline" disabled={!contact.name.trim() || !contact.phone.trim()}>Save contact</Button>
      </form>
      <p className="muted small">To send them a trip's details, open the trip's chat and go to Getting there.</p>
      <CheckinCard />
      {blocked.length > 0 && (
        <div className="stack-sm">
          <span className="strong small"><Ban size={14} /> Blocked</span>
          {blocked.map((id) => (
            <div key={id} className="safety-row"><Avatar user={db.users[id]} size={28} /><span className="grow">{db.users[id]?.name}</span><Button size="sm" variant="ghost" onClick={() => unblockUser(id)}>Unblock</Button></div>
          ))}
        </div>
      )}
      <details className="tips">
        <summary><Lightbulb size={15} />Safety tips for traveling with new people</summary>
        <ul>{SAFETY_TIPS.map((t) => <li key={t}>{t}</li>)}</ul>
      </details>
    </div>
  )
}

// Admins only (people listed in the admins table): review identity checks and reports.
function SafetyTeam({ db, demo }) {
  const pending = Object.entries(db.verifications).filter(([, v]) => v.status === 'pending').sort((a, b) => a[1].submittedAt - b[1].submittedAt)
  const reports = db.reports.filter((r) => r.status === 'open')
  const [open, setOpen] = useState(null)
  return (
    <div className={demo ? '' : 'card card-pad dev-box'}>
      {!demo && <div className="dev-title"><ShieldCheck size={16} />Safety team</div>}
      <span className="label">Identity checks waiting ({pending.length})</span>
      {pending.length ? pending.map(([id, v]) => {
        const u = db.users[id]
        return (
          <div key={id} className="review-block">
            <div className="review-row">
              <MediaImg mediaId={v.selfieId} className="review-img" alt="Selfie" onClick={() => setOpen(v.selfieId)} />
              <MediaImg mediaId={v.idId} className="review-img" alt="ID" onClick={() => setOpen(v.idId)} />
              <span className="grow small">
                <strong>{u?.name || 'New user'}</strong>{u?.age ? `, ${u.age}` : ''}{u?.city ? ` · ${u.city}` : ''}<br />
                <span className="muted">Pose asked: {v.pose}</span><br />
                <span className="muted">ID: {v.idType}</span>
              </span>
              <Button size="icon" variant="outline" aria-label="Approve" onClick={() => reviewVerification(id, true)}><Check size={16} /></Button>
              <Button size="icon" variant="outline" aria-label="Reject" onClick={() => {
                const note = prompt('Why? The person will see this.', 'the photos were unclear')
                if (note !== null) reviewVerification(id, false, note)
              }}><X size={16} /></Button>
            </div>
            {open && [v.selfieId, v.idId].includes(open) && <MediaImg mediaId={open} className="review-big" alt="" onClick={() => setOpen(null)} />}
          </div>
        )
      }) : <p className="muted small">No one waiting.{demo ? ' In this preview a pretend reviewer approves new checks after about 9 seconds.' : ''}</p>}

      <span className="label">Open reports ({reports.length})</span>
      {reports.length ? reports.map((r) => (
        <p key={r.id} className="small"><FlagIcon size={13} /> <strong>{r.reason}</strong>: {r.targetType} {r.targetType === 'user' ? db.users[r.targetId]?.name : r.targetType === 'comment' ? `“${db.comments?.[r.targetId]?.text?.slice(0, 80) || 'deleted'}”` : db.trips[r.targetId]?.destination || ''}
          {' '}<span className="muted">by {db.users[r.by]?.name || 'someone'}</span> {r.note && <span className="muted">"{r.note}"</span>}</p>
      )) : <p className="muted small">No reports.</p>}
    </div>
  )
}

function DevBox({ db }) {
  return (
    <div className="card card-pad dev-box">
      <div className="dev-title"><FlaskConical size={16} />Developer preview</div>
      <p className="muted small">Data lives on this device only and the other travelers are demo people. Sign in with Google to use the real database. This box doesn't appear in the published app.</p>
      <label className="label">View the app as</label>
      <select className="input" value={db.meId} onChange={(e) => switchUser(e.target.value)}>
        {Object.values(db.users).map((u) => <option key={u.id} value={u.id}>{u.name}{u.isBot ? ' (demo)' : ' (you)'}</option>)}
      </select>
      <SafetyTeam db={db} demo />
      <Button variant="ghost" size="sm" onClick={() => confirm('Reset all trips, chats and requests? Your profile stays.') && resetDemo()}><RotateCcw size={14} />Reset demo data</Button>
    </div>
  )
}
