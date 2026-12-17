import { Fragment, useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, SendHorizontal, MessagesSquare, Lock, Users, MessageCircle, Plane, ExternalLink,
  Phone, Video, Plus, ImagePlus, BarChart3, CalendarDays, Images, Info, PhoneIncoming, Flag as FlagIcon, EyeOff, ThumbsUp, Reply, Copy, Trash2, X,
} from 'lucide-react'
import TravelPanel from '../components/TravelPanel.jsx'
import PlanPanel from '../components/PlanPanel.jsx'
import { Checklist, Expenses } from '../components/CrewTools.jsx'
import { RateCrewDialog } from '../components/Reviews.jsx'
import { VoiceRecorder, VoicePlayer, PollCard, PollDialog, PhotoBubble } from '../components/ChatMedia.jsx'
import { PhotoGrid, AddPhotosButton } from '../components/Album.jsx'
import { Lightbox, ReportDialog, UserLink, Verified, MediaView } from '../components/kit.jsx'
import { Members, Cover, fmtDates } from '../components/bits.jsx'
import { Avatar, Button, Empty, Flag, cn } from '../components/ui.jsx'
import { saveMedia } from '../media.js'
import { readImage, readVideo } from '../lib.js'
import { useNav } from '../nav.js'
import {
  useDb, messagesFor, canChat, spotsLeft, sendMessage, sendMedia, markRead, unreadCount, msgPreview,
  setViewing, startCall, joinCall, inCall, isBlockedPair, toast, countdown, isPast, unratedCount, reactTo, unsendMessage, REACTIONS,
} from '../store.js'

// On wide screens the list and the open chat sit side by side.
export default function Chats({ chatId, setChatId, roomTab = 'chat', goDiscover }) {
  const db = useDb()
  const trips = Object.values(db.trips)
    .filter((t) => t.members.includes(db.meId))
    .map((t) => ({ t, last: messagesFor(t.id, db).at(-1) }))
    .sort((a, b) => (b.last?.createdAt || 0) - (a.last?.createdAt || 0))

  return (
    <div className={cn('chats', chatId && 'has-open')}>
      <aside className="chat-list">
        <header className="page-head chat-list-head">
          <h1>Chats</h1>
          <p className="muted">One chat per trip.</p>
        </header>
        {!trips.length && (
          <Empty icon={MessagesSquare} title="No chats yet" text="Join or host a trip. The chat opens as soon as someone joins.">
            <Button onClick={goDiscover}>Discover trips</Button>
          </Empty>
        )}
        <div className="chat-rows">
          {trips.map(({ t, last }) => {
            const open = canChat(t)
            const unread = open ? unreadCount(t.id, db) : 0
            return (
              <button key={t.id} className={cn('chat-row', chatId === t.id && 'active', !open && 'locked')} onClick={() => setChatId(t.id)}>
                <Cover trip={t} className="chat-thumb"><Flag code={t.country} size={14} /></Cover>
                <span className="chat-meta">
                  <span className="chat-title">{t.destination}<span className="muted xsmall"> · {t.members.length}/{t.groupSize}</span>{t.call && <Phone size={12} className="ok" />}</span>
                  <span className="muted small ellipsis">
                    {!open ? <><Lock size={12} /> Chat opens when the first traveler joins</>
                      : last ? `${last.system ? '' : (last.userId === db.meId ? 'You' : db.users[last.userId]?.name) + ': '}${msgPreview(last)}` : 'Say hello'}
                  </span>
                </span>
                {unread > 0 && <span className="dot-count">{unread}</span>}
              </button>
            )
          })}
        </div>
      </aside>
      <section className="chat-pane">
        {chatId ? <ChatRoom key={chatId + roomTab} tripId={chatId} initialTab={roomTab} back={() => setChatId(null)} />
          : <div className="chat-placeholder"><Empty icon={MessagesSquare} title="Pick a chat" text="Your trip conversations show up here." /></div>}
      </section>
    </div>
  )
}

const URL_RE = /(https?:\/\/[^\s]+)/g

// Turns links in a message into tidy buttons.
function Linkified({ text }) {
  return text.split(URL_RE).map((part, i) => {
    if (!/^https?:\/\//.test(part)) return part
    let host = part
    try { host = new URL(part).hostname.replace('www.', '') } catch {}
    return <a key={i} className="msg-link" href={part} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} />Open on {host}</a>
  })
}

const TABS = [
  { id: 'chat', label: 'Chat', icon: MessageCircle },
  { id: 'plan', label: 'Plan', icon: CalendarDays },
  { id: 'travel', label: 'Getting there', short: 'Travel', icon: Plane },
  { id: 'photos', label: 'Photos', icon: Images },
]

const PLAN_VIEWS = [{ id: 'days', label: 'Itinerary' }, { id: 'list', label: 'Checklist' }, { id: 'money', label: 'Expenses' }]
function PlanTabs({ trip }) {
  const [view, setView] = useState(() => sessionStorage.getItem('tabiyui-plan-view') || 'days')
  const pick = (v) => { setView(v); sessionStorage.setItem('tabiyui-plan-view', v) }
  const left = (trip.checklist || []).filter((c) => !c.done).length
  return (
    <>
      <div className="seg plan-seg" role="tablist" aria-label="Plan">
        {PLAN_VIEWS.map((v) => (
          <button key={v.id} role="tab" aria-selected={view === v.id} className={view === v.id ? 'on' : ''} onClick={() => pick(v.id)}>
            {v.label}{v.id === 'list' && left > 0 && <span className="count">{left}</span>}
          </button>
        ))}
      </div>
      {view === 'days' && <PlanPanel trip={trip} />}
      {view === 'list' && <Checklist trip={trip} />}
      {view === 'money' && <Expenses trip={trip} />}
    </>
  )
}

function ChatRoom({ tripId, initialTab, back }) {
  const db = useDb()
  const nav = useNav()
  const trip = db.trips[tripId]
  const [tab, setTab] = useState(initialTab)
  const [text, setText] = useState('')
  const [menu, setMenu] = useState(false)
  const [poll, setPoll] = useState(false)
  const [recording, setRecording] = useState(false)
  const [viewer, setViewer] = useState(null)
  const [reporting, setReporting] = useState(null)
  const [rating, setRating] = useState(false)
  const [action, setAction] = useState(null) // message whose reaction / reply bar is open
  const [replyTo, setReplyTo] = useState(null)
  const endRef = useRef(null)
  const inputRef = useRef(null)
  const msgs = trip ? messagesFor(tripId, db) : []

  useEffect(() => { setViewing(tab === 'chat' ? tripId : null); return () => setViewing(null) }, [tripId, tab])
  useEffect(() => {
    if (tab !== 'chat') return
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
    // Photos load after the first scroll and push the last message down, so scroll again once they're in.
    const t = setTimeout(() => endRef.current?.scrollIntoView({ block: 'end' }), 600)
    return () => clearTimeout(t)
  }, [msgs.length, tab])
  useEffect(() => { if (trip && tab === 'chat') markRead(tripId) }, [msgs.length, tab])

  if (!trip || !trip.members.includes(db.meId)) return <div className="chat-placeholder"><Empty icon={Lock} title="You're not in this trip" /></div>
  const open = canChat(trip)
  const photos = [...(trip.photos || [])].sort((a, b) => a.createdAt - b.createdAt)

  function send(e) {
    e.preventDefault()
    sendMessage(tripId, text, replyTo?.id)
    setText('')
    setReplyTo(null)
  }
  async function sendPhoto(e) {
    const file = e.target.files?.[0]
    setMenu(false)
    if (!file) return
    e.target.value = ''
    try {
      if (file.type.startsWith('video/')) {
        toast('Sending your video…', 'send')
        const v = await readVideo(file)
        sendMedia(tripId, 'video', { mediaId: await saveMedia(v.blob), poster: await saveMedia(v.poster), duration: v.duration, text: text.trim() })
      } else sendMedia(tripId, 'photo', { mediaId: await saveMedia(await readImage(file, 1400, 1400)), text: text.trim() })
      setText('')
    } catch (err) { console.error(err); toast(err.message || "Couldn't send that file", 'x') }
  }
  const call = (kind) => {
    if (!open) return toast('Calls open once someone joins the trip', 'info')
    startCall(tripId, kind)
  }

  return (
    <div className="room">
      <header className="room-head">
        <Button variant="ghost" size="icon" className="room-back" onClick={back} aria-label="Back to chats"><ArrowLeft size={18} /></Button>
        <button className="room-trip" onClick={() => nav.openTrip(trip.id)} aria-label="Trip details">
          <Cover trip={trip} className="chat-thumb"><Flag code={trip.country} size={14} /></Cover>
          <span className="grow min0">
            <span className="chat-title">{trip.destination} crew</span>
            <span className="muted xsmall ellipsis">{countdown(trip) ? `${countdown(trip)} · ${fmtDates(trip.start, trip.end).split(" · ")[0]}` : fmtDates(trip.start, trip.end)}</span>
          </span>
        </button>
        <div className="room-members">
          <Members trip={trip} users={db.users} size={26} />
          {spotsLeft(trip) > 0 && <span className="muted xsmall"><Users size={12} /> {spotsLeft(trip)} open</span>}
        </div>
        <Button variant="ghost" size="icon" disabled={!open} onClick={() => call('voice')} aria-label="Start a voice call"><Phone size={18} /></Button>
        <Button variant="ghost" size="icon" disabled={!open} onClick={() => call('video')} aria-label="Start a video call"><Video size={18} /></Button>
      </header>
      {trip.call && !inCall(trip, db) && (
        <div className="call-banner">
          <PhoneIncoming size={16} />
          <span className="grow">{db.users[trip.call.startedBy]?.name} started a {trip.call.kind} call · {trip.call.joined.length} in it</span>
          <Button size="sm" onClick={() => joinCall(trip.id)}>Join</Button>
        </div>
      )}
      {unratedCount(trip, db) > 0 && (
        <div className="call-banner rate-banner">
          <ThumbsUp size={16} />
          <span className="grow">How was {trip.destination}? Rate your travel buddies.</span>
          <Button size="sm" onClick={() => setRating(true)}>Rate</Button>
        </div>
      )}
      {rating && <RateCrewDialog trip={trip} onClose={() => setRating(false)} />}
      <div className="room-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={cn(tab === t.id && 'on')} onClick={() => setTab(t.id)}>
            <t.icon size={15} /><span className="tab-long">{t.label}</span><span className="tab-short">{t.short || t.label}</span>
            {t.id === 'plan' && trip.plan?.length > 0 && <span className="count">{trip.plan.length}</span>}
            {t.id === 'photos' && photos.length > 0 && <span className="count">{photos.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'travel' && <div className="room-scroll"><TravelPanel trip={trip} db={db} /></div>}
      {tab === 'plan' && <div className="room-scroll"><PlanTabs trip={trip} /></div>}
      {tab === 'photos' && (
        <div className="room-scroll">
          <div className="travel">
            <div className="plan-intro">
              <Images size={16} /><span className="small">Photos from the crew. Ones sent in the chat land here too, and after the trip the album shows on everyone's profile.</span>
              <AddPhotosButton tripId={trip.id} />
            </div>
            {photos.length ? <PhotoGrid trip={trip} db={db} onOpen={(i) => setViewer({ list: photos, i })} /> : <Empty icon={Images} title="No photos yet" text="Share inspiration now, and memories after the trip." />}
          </div>
        </div>
      )}

      {tab === 'chat' && <>
        <div className="msgs" onPointerDown={(e) => { if (action && !e.target.closest('.msg-actions, .msg-more, .pressable')) setAction(null) }}>
          {msgs.map((m, i) => {
            const day = dayLabel(m.createdAt)
            const divider = day !== (msgs[i - 1] && dayLabel(msgs[i - 1].createdAt)) && <div className="day-divider"><span>{day}</span></div>
            if (m.system) return <Fragment key={m.id}>{divider}<div className="sys">{m.text}</div></Fragment>
            const mine = m.userId === db.meId
            const u = db.users[m.userId]
            const first = !!divider || msgs[i - 1]?.userId !== m.userId || msgs[i - 1]?.system
            if (!mine && isBlockedPair(db.meId, m.userId, db)) return <Fragment key={m.id}>{divider}<div className="sys"><EyeOff size={12} /> Message from someone you blocked</div></Fragment>
            const quoted = m.replyTo && db.messages[m.replyTo]
            return (
              <Fragment key={m.id}>
                {divider}
                <div id={'msg-' + m.id} className={cn('msg', mine && 'mine', first && 'first', m.kind !== 'text' && 'msg-rich', action === m.id && 'msg-active')}>
                  {!mine && <span className="msg-avatar">{first && <button className="avatar-btn" onClick={() => nav.openUser(u.id)} aria-label={`${u?.name}'s profile`}><Avatar user={u} size={28} /></button>}</span>}
                  <div className="msg-col">
                    {!mine && first && <div className="msg-name"><UserLink user={u} /></div>}
                    {quoted && (
                      <button className="msg-quote" onClick={() => document.getElementById('msg-' + quoted.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                        <Reply size={12} /><span className="strong">{quoted.userId === db.meId ? 'You' : db.users[quoted.userId]?.name}</span><span className="ellipsis">{msgPreview(quoted)}</span>
                      </button>
                    )}
                    <Pressable disabled={m.unsent} onLongPress={() => setAction(action === m.id ? null : m.id)} onDoubleTap={() => reactTo(m.id, '❤️')}>
                      {m.unsent ? <div className="bubble bubble-unsent">{mine ? 'You removed this message' : 'Message removed'}</div>
                        : <Bubble m={m} db={db} trip={trip} onPhoto={() => setViewer({ list: [{ id: m.id, userId: m.userId, mediaId: m.mediaId, caption: m.text }], i: 0 })} />}
                    </Pressable>
                    <Reactions m={m} db={db} />
                    {(m.id === msgs.at(-1)?.id || msgs[i + 1]?.userId !== m.userId || msgs[i + 1]?.system) && <span className="msg-time">{clock(m.createdAt)}</span>}
                    {action === m.id && (
                      <div className="msg-actions" role="menu">
                        <div className="msg-emojis">{REACTIONS.map((e) => <button key={e} className={cn(m.reactions?.[e]?.includes(db.meId) && 'on')} onClick={() => { reactTo(m.id, e); setAction(null) }} aria-label={'React ' + e}>{e}</button>)}</div>
                        <div className="msg-buttons">
                          <button onClick={() => { setReplyTo(m); setAction(null); inputRef.current?.focus() }}><Reply size={14} />Reply</button>
                          {m.text && <button onClick={() => { navigator.clipboard?.writeText(m.text).then(() => toast('Copied', 'check')).catch(() => {}); setAction(null) }}><Copy size={14} />Copy</button>}
                          {mine ? <button className="danger" onClick={() => { unsendMessage(m.id); setAction(null); toast('Message removed', 'check') }}><Trash2 size={14} />Unsend</button>
                            : <button onClick={() => { setReporting({ type: 'message', id: m.id, userId: m.userId, label: 'this message' }); setAction(null) }}><FlagIcon size={14} />Report</button>}
                        </div>
                      </div>
                    )}
                  </div>
                  {!m.unsent && <button className="msg-more" onClick={() => setAction(action === m.id ? null : m.id)} aria-label="React or reply"><Plus size={13} /></button>}
                </div>
              </Fragment>
            )
          })}
          <div ref={endRef} />
        </div>
        {open && replyTo && (
          <div className="reply-bar">
            <Reply size={15} />
            <span className="grow min0"><span className="strong small">Replying to {replyTo.userId === db.meId ? 'yourself' : db.users[replyTo.userId]?.name}</span><span className="muted xsmall ellipsis">{msgPreview(replyTo)}</span></span>
            <Button size="icon" variant="ghost" onClick={() => setReplyTo(null)} aria-label="Cancel reply"><X size={16} /></Button>
          </div>
        )}
        {open ? (
          <form className="composer" onSubmit={send}>
            {!recording && (
              <div className="menu-wrap">
                <Button type="button" size="icon" variant="ghost" onClick={() => setMenu(!menu)} aria-label="Add photo or poll" aria-expanded={menu}><Plus size={20} /></Button>
                {menu && (
                  <div className="menu menu-up" role="menu">
                    <label className="menu-item" role="menuitem"><ImagePlus size={15} />Photo or video<input type="file" accept="image/*,video/*" hidden onChange={sendPhoto} /></label>
                    <button type="button" className="menu-item" role="menuitem" onClick={() => { setMenu(false); setPoll(true) }}><BarChart3 size={15} />Poll</button>
                  </div>
                )}
              </div>
            )}
            {!recording && <input ref={inputRef} className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Message your crew…" maxLength={1000} aria-label="Message" />}
            {text.trim() && !recording
              ? <Button size="icon" aria-label="Send"><SendHorizontal size={18} /></Button>
              : <VoiceRecorder tripId={tripId} onState={setRecording} />}
          </form>
        ) : <div className="composer locked"><Lock size={14} />Chat opens when someone joins</div>}
      </>}
      {poll && <PollDialog tripId={tripId} onClose={() => setPoll(false)} />}
      {viewer && <Lightbox photos={viewer.list} index={viewer.i} users={db.users} onClose={() => setViewer(null)} />}
      {reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}
    </div>
  )
}

const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
function dayLabel(t) {
  const d = new Date(t), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === y.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', ...(d.getFullYear() !== today.getFullYear() && { year: 'numeric' }) })
}

// Press and hold (or right-click) opens reactions and reply; a double tap sends a heart.
function Pressable({ children, onLongPress, onDoubleTap, disabled }) {
  const timer = useRef(null), lastTap = useRef(0), held = useRef(false)
  if (disabled) return children
  const clear = () => clearTimeout(timer.current)
  return (
    <div className="pressable"
      onPointerDown={(e) => { if (e.button) return; held.current = false; timer.current = setTimeout(() => { held.current = true; navigator.vibrate?.(15); onLongPress() }, 450) }}
      onPointerUp={clear} onPointerLeave={clear} onPointerCancel={clear} onPointerMove={(e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clear() }}
      onContextMenu={(e) => { e.preventDefault(); clear(); onLongPress() }}
      onClickCapture={(e) => { if (held.current) { e.preventDefault(); e.stopPropagation(); held.current = false } }}
      onClick={(e) => {
        if (e.target.closest('a, button, audio, input')) return
        const t = Date.now()
        if (t - lastTap.current < 300) { onDoubleTap(); lastTap.current = 0 } else lastTap.current = t
      }}>
      {children}
    </div>
  )
}

function Reactions({ m, db }) {
  const list = Object.entries(m.reactions || {}).filter(([, ids]) => ids.length)
  if (!list.length || m.unsent) return null
  return (
    <div className="reactions">
      {list.map(([e, ids]) => (
        <button key={e} className={cn('reaction', ids.includes(db.meId) && 'on')} onClick={() => reactTo(m.id, e)}
          title={ids.map((id) => id === db.meId ? 'You' : db.users[id]?.name).filter(Boolean).join(', ')}>
          {e}{ids.length > 1 && <span>{ids.length}</span>}
        </button>
      ))}
    </div>
  )
}

function Bubble({ m, db, trip, onPhoto }) {
  if (m.kind === 'photo') return <div className="bubble bubble-media"><PhotoBubble m={m} onOpen={onPhoto} />{m.text && <span className="caption"><Linkified text={m.text} /></span>}</div>
  if (m.kind === 'video') return <div className="bubble bubble-media"><MediaView item={{ type: 'video', mediaId: m.mediaId, poster: m.poster }} className="chat-video" controls />{m.text && <span className="caption"><Linkified text={m.text} /></span>}</div>
  if (m.kind === 'voice') return <div className="bubble"><VoicePlayer mediaId={m.mediaId} duration={m.duration} /></div>
  if (m.kind === 'poll') return <div className="bubble bubble-poll"><PollCard m={m} db={db} /></div>
  if (m.kind === 'call') {
    const live = trip.call?.id === m.callId
    const Icon = m.callKind === 'video' ? Video : Phone
    return (
      <div className="bubble bubble-call">
        <Icon size={16} /><span>{m.callKind === 'video' ? 'Video' : 'Voice'} call {live ? 'in progress' : 'ended'}</span>
        {live && !inCall(trip, db) && <Button size="sm" onClick={() => joinCall(trip.id)}>Join</Button>}
      </div>
    )
  }
  return <div className="bubble"><Linkified text={m.text} /></div>
}
