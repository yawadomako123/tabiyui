// The crew's shared packing list / to-dos, and shared expenses with "who owes whom".
import { useState } from 'react'
import { Plus, Trash2, ListChecks, Wallet, ArrowRight, HandCoins, Check, X } from 'lucide-react'
import { Avatar, Button, Field, cn } from './ui.jsx'
import {
  useDb, addCheckItem, toggleCheckItem, removeCheckItem, addExpense, removeExpense, recordPayment,
  setTripCurrency, balances, settlements, fmtMoney,
} from '../store.js'

const SUGGESTIONS = ['Passport', 'Visa', 'Travel insurance', 'Flight tickets', 'Hotel booking', 'Plug adaptor', 'Power bank',
  'Sunscreen', 'Medication', 'Local cash', 'SIM or eSIM', 'Copies of documents', 'Swimwear', 'Comfy shoes']

export function Checklist({ trip }) {
  const db = useDb()
  const [text, setText] = useState('')
  const items = trip.checklist || []
  const done = items.filter((c) => c.done).length
  const have = new Set(items.map((c) => c.text.toLowerCase()))
  const add = (t) => { addCheckItem(trip.id, t); setText('') }
  return (
    <div className="travel plan">
      <div className="plan-intro">
        <ListChecks size={16} />
        <span className="small">The crew's to-do and packing list. Tick things off as they're sorted.</span>
        <span className="muted small ml-auto">{done}/{items.length}</span>
      </div>
      {items.length > 0 && <div className="progress" aria-label={`${done} of ${items.length} done`}><span style={{ width: `${(done / items.length) * 100}%` }} /></div>}
      <form className="add-row" onSubmit={(e) => { e.preventDefault(); add(text) }}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Add something, e.g. Book airport taxi" maxLength={80} />
        <Button size="icon" aria-label="Add" disabled={!text.trim()}><Plus size={16} /></Button>
      </form>
      <ul className="check-list">
        {items.map((c) => (
          <li key={c.id} className={cn(c.done && 'done')}>
            <button className="check-box" role="checkbox" aria-checked={c.done} onClick={() => toggleCheckItem(trip.id, c.id)}>{c.done && <Check size={14} />}</button>
            <span className="grow min0">{c.text}
              {c.done && c.doneBy && <span className="muted xsmall"> · {c.doneBy === db.meId ? 'you' : db.users[c.doneBy]?.name}</span>}</span>
            <Button size="icon" variant="ghost" className="danger" aria-label={`Remove ${c.text}`} onClick={() => removeCheckItem(trip.id, c.id)}><Trash2 size={14} /></Button>
          </li>
        ))}
      </ul>
      <div className="suggest">
        <span className="muted xsmall">Quick add</span>
        <div className="chip-row">
          {SUGGESTIONS.filter((s) => !have.has(s.toLowerCase())).slice(0, 10).map((s) => (
            <button key={s} className="chip-btn" onClick={() => add(s)}><Plus size={12} />{s}</button>
          ))}
        </div>
      </div>
    </div>
  )
}

const CURRENCIES = ['USD', 'EUR', 'GBP', 'GHS', 'NGN', 'ZAR', 'KES', 'AED', 'MAD', 'EGP', 'TZS', 'XOF', 'CAD', 'JPY', 'THB', 'IDR', 'INR', 'TRY', 'BRL', 'MXN', 'AUD']

export function Expenses({ trip }) {
  const db = useDb()
  const [adding, setAdding] = useState(false)
  const cur = trip.currency || 'USD'
  const list = [...(trip.expenses || [])].sort((a, b) => b.createdAt - a.createdAt)
  const total = list.filter((e) => e.kind !== 'payment').reduce((s, e) => s + e.amount, 0)
  const bal = balances(trip)
  const settle = settlements(trip)
  const name = (id) => id === db.meId ? 'You' : db.users[id]?.name || 'Someone'
  const mine = bal[db.meId] || 0

  return (
    <div className="travel plan">
      <div className="plan-intro">
        <Wallet size={16} />
        <span className="small">Log what you pay for the crew and see who owes whom. Payments happen outside the app.</span>
        <select className="input input-sm ml-auto" value={cur} onChange={(e) => setTripCurrency(trip.id, e.target.value)} aria-label="Currency">
          {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      <div className="money-summary">
        <div><span className="muted xsmall">Crew spent</span><b>{fmtMoney(total, cur)}</b></div>
        <div><span className="muted xsmall">Your balance</span>
          <b className={mine > 0 ? 'pos' : mine < 0 ? 'neg' : ''}>{mine > 0 ? `You get ${fmtMoney(mine, cur)}` : mine < 0 ? `You owe ${fmtMoney(-mine, cur)}` : 'All square'}</b></div>
      </div>

      {settle.length > 0 && (
        <section className="tp-section">
          <header className="plan-day-head"><HandCoins size={16} /><span className="strong">To settle up</span></header>
          <ul className="settle-list">
            {settle.map((s, i) => (
              <li key={i}>
                <Avatar user={db.users[s.from]} size={22} /><span>{name(s.from)}</span><ArrowRight size={14} className="muted" />
                <Avatar user={db.users[s.to]} size={22} /><span className="grow min0 ellipsis">{name(s.to)}</span>
                <b>{fmtMoney(s.amount, cur)}</b>
                {(s.from === db.meId || s.to === db.meId) && (
                  <Button size="sm" variant="outline" onClick={() => confirm(`Mark ${fmtMoney(s.amount, cur)} from ${name(s.from)} to ${name(s.to)} as paid?`) && recordPayment(trip.id, s.from, s.to, s.amount)}>Mark paid</Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {adding ? <ExpenseForm trip={trip} cur={cur} onDone={() => setAdding(false)} />
        : <Button variant="outline" className="w-full" onClick={() => setAdding(true)}><Plus size={15} />Add an expense</Button>}

      <ul className="expense-list">
        {list.map((e) => (
          <li key={e.id} className={cn(e.kind === 'payment' && 'payment')}>
            <Avatar user={db.users[e.paidBy]} size={28} />
            <div className="grow min0">
              <span className="strong ellipsis">{e.kind === 'payment' ? `${name(e.paidBy)} paid ${name(e.split[0])}` : e.title}</span>
              <span className="muted xsmall">{e.kind === 'payment' ? 'Settled up' : `${name(e.paidBy)} paid · split ${e.split.length === trip.members.length ? 'with everyone' : `between ${e.split.length}`}`} · {new Date(e.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
            </div>
            <b>{fmtMoney(e.amount, cur)}</b>
            <Button size="icon" variant="ghost" className="danger" aria-label="Remove" onClick={() => confirm('Remove this from the expenses?') && removeExpense(trip.id, e.id)}><Trash2 size={14} /></Button>
          </li>
        ))}
        {!list.length && !adding && <li className="muted small plan-empty">No expenses yet. Add the villa, the taxi, that big dinner…</li>}
      </ul>
    </div>
  )
}

function ExpenseForm({ trip, cur, onDone }) {
  const db = useDb()
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState(db.meId)
  const [split, setSplit] = useState(trip.members)
  const ok = title.trim() && Number(amount) > 0 && split.length
  const toggle = (id) => setSplit((s) => s.includes(id) ? s.filter((x) => x !== id) : [...s, id])
  function save(e) {
    e.preventDefault()
    if (!ok) return
    addExpense(trip.id, { title, amount, paidBy, split })
    onDone()
  }
  return (
    <form className="card card-pad stack-sm expense-form" onSubmit={save}>
      <div className="grid-2">
        <Field label="What for"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Dinner at the beach" maxLength={60} autoFocus /></Field>
        <Field label={`Amount (${cur})`}><input className="input" inputMode="decimal" type="number" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" /></Field>
      </div>
      <Field label="Paid by">
        <select className="input" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
          {trip.members.map((id) => <option key={id} value={id}>{id === db.meId ? 'You' : db.users[id]?.name}</option>)}
        </select>
      </Field>
      <Field label="Split between" hint={split.length && Number(amount) > 0 ? `${fmtMoney(Number(amount) / split.length, cur)} each` : ''}>
        <div className="chip-row">
          {trip.members.map((id) => (
            <button type="button" key={id} className={cn('chip-btn', split.includes(id) && 'on')} aria-pressed={split.includes(id)} onClick={() => toggle(id)}>
              <Avatar user={db.users[id]} size={16} />{id === db.meId ? 'You' : db.users[id]?.name}
            </button>
          ))}
        </div>
      </Field>
      <div className="row-end">
        <Button type="button" variant="ghost" onClick={onDone}><X size={15} />Cancel</Button>
        <Button disabled={!ok}><Check size={15} />Add</Button>
      </div>
    </form>
  )
}
