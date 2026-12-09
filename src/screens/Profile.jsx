import { useState } from 'react'
import { Pencil, LogOut, FlaskConical, RotateCcw, ShieldCheck, Phone, Ban, Lightbulb, Check, X, Flag as FlagIcon } from 'lucide-react'
import ProfileForm from './ProfileForm.jsx'
import { ProfileView } from './UserProfile.jsx'
import { Avatar, Button, Field } from '../components/ui.jsx'
import { MediaImg } from '../components/kit.jsx'
import { SAFETY_TIPS } from '../config.js'
import { signOut } from '../auth.js'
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
        <SafetyCenter db={db} user={user} />
        <Button variant="outline" className="w-full" onClick={signOut}><LogOut size={16} />Sign out{authUser?.email ? ` (${authUser.email})` : ''}</Button>
        {db.isAdmin && <SafetyTeam db={db} />}
        {import.meta.env.DEV && !isRemote() && <DevBox db={db} />}
      </div>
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
        <p key={r.id} className="small"><FlagIcon size={13} /> <strong>{r.reason}</strong>: {r.targetType} {r.targetType === 'user' ? db.users[r.targetId]?.name : db.trips[r.targetId]?.destination || ''}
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
