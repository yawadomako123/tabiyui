import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Compass, Layers, Luggage, Plus, MessageCircle, User, Sun, Moon, Users as UsersIcon, Bell,
  Send, Check, Users, X, Rocket, Trash2, Info, ShieldCheck, Link2,
  BarChart3,
} from 'lucide-react'
import { APP_NAME } from './config.js'
import { useAuth } from './auth.js'
import { NavContext, captureInvite, peekInvite, clearInvite, readLink } from './nav.js'
import { useDb, useToasts, dismissToast, attachSession, detachSession, sessionReady, retrySession, pendingCount, unreadTotal, unreadNotifs, verificationOf } from './store.js'
import { Avatar, Logo, LogoLoader, Button, cn } from './components/ui.jsx'
import TripSheet from './components/TripSheet.jsx'
import AlbumModal from './components/Album.jsx'
import { VisaExplorer } from './components/Visa.jsx'
import CallScreen from './components/CallScreen.jsx'
import SignIn from './screens/SignIn.jsx'
import ProfileForm from './screens/ProfileForm.jsx'
import Verify from './screens/Verify.jsx'
import Discover from './screens/Discover.jsx'
import Travelers from './screens/Travelers.jsx'
import Explore from './screens/Explore.jsx'
import PostTrip from './screens/PostTrip.jsx'
import { CheckinBanner } from './components/Safety.jsx'
import Welcome, { welcomeSeen } from './components/Welcome.jsx'
import MyTrips from './screens/MyTrips.jsx'
import Chats from './screens/Chats.jsx'
import Profile from './screens/Profile.jsx'
import UserProfile from './screens/UserProfile.jsx'
import Notifications from './screens/Notifications.jsx'
import Admin from './screens/Admin.jsx'
import { CreateSheet, PostComposer, PostViewer } from './components/Posts.jsx'

const TOAST_ICONS = { send: Send, check: Check, users: Users, x: X, rocket: Rocket, trash: Trash2, info: Info, message: MessageCircle, shield: ShieldCheck, link: Link2, bell: Bell }

// Invite links (?trip=… or ?u=…) are remembered before anything else runs.
captureInvite()

function useTheme() {
  const [theme, setTheme] = useState(() => localStorage.getItem('tabiyui-theme')
    || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('tabiyui-theme', theme)
  }, [theme])
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))]
}

export default function App() {
  const { loading, user: authUser } = useAuth()
  const db = useDb()
  const [theme, toggleTheme] = useTheme()

  useEffect(() => {
    if (!loading && !authUser && db.meId) detachSession()
    if (authUser && db.meId !== authUser.id && (authUser.remote || !db.users[db.meId]?.isBot)) attachSession(authUser)
  }, [loading, authUser?.id])

  if (loading) return <div className="center-screen"><LogoLoader /></div>
  if (!authUser) return <><SignIn invite={peekInvite()} /><Toasts /></>
  // Wait for the signed-in person's data to load.
  if (db.loadError) {
    return (
      <div className="center-screen stack-center">
        <p className="muted">Couldn't reach {APP_NAME}. Check your connection.</p>
        <Button onClick={() => retrySession(authUser)}>Try again</Button>
      </div>
    )
  }
  if (!sessionReady(authUser, db)) return <div className="center-screen"><LogoLoader label="Getting your trips ready…" /></div>

  const meUser = db.users[db.meId]
  const needsProfile = !meUser || !meUser.age || !meUser.vibes?.length || !meUser.gender
  if (needsProfile) {
    return (
      <div className="onboarding">
        <div className="onboarding-brand"><Logo size={32} /><span>{APP_NAME}</span></div>
        <ProfileForm welcome initial={{ name: authUser.name, photo: authUser.photo, ...(meUser || {}) }} />
      </div>
    )
  }
  // Nobody gets in before their identity check is approved.
  if (!meUser.isBot && verificationOf(meUser.id, db).status !== 'approved') {
    return (
      <div className="onboarding">
        <div className="onboarding-brand"><Logo size={32} /><span>{APP_NAME}</span></div>
        <Verify />
        <Toasts />
      </div>
    )
  }
  return <Shell authUser={authUser} theme={theme} toggleTheme={toggleTheme} />
}

function Shell({ authUser, theme, toggleTheme }) {
  const db = useDb()
  const [tab, setTab] = useState('discover')
  const [chatId, setChatId] = useState(null)
  const [roomTab, setRoomTab] = useState('chat')
  const [viewUser, setViewUser] = useState(null)
  const [prevTab, setPrevTab] = useState('discover')
  const [sheetTrip, setSheetTrip] = useState(null)
  const [album, setAlbum] = useState(null)
  const [review, setReview] = useState(null)
  const [visaOpen, setVisaOpen] = useState(false)
  const [fromIdea, setFromIdea] = useState(null)
  const [fromSample, setFromSample] = useState(null)
  const [screenKey, setScreenKey] = useState(0) // bumped to reopen Explore or Swipe at a given view or search
  const [welcome, setWelcome] = useState(() => !welcomeSeen(db.meId))
  const [creating, setCreating] = useState(false) // the + button's "what do you want to share?"
  const [composing, setComposing] = useState(false)
  const [postView, setPostView] = useState(null) // { ids, index }
  const meUser = db.users[db.meId]
  const pending = pendingCount(db)
  const unread = unreadTotal(db)
  const alerts = unreadNotifs(db)

  const go = (t) => { setTab(t); setReview(null); setFromIdea(null); setFromSample(null); if (t !== 'chats') setChatId(null) }
  const goRequests = () => {
    const t = Object.values(db.trips).find((x) => x.ownerId === db.meId && Object.values(db.requests).some((r) => r.tripId === x.id && r.status === 'pending'))
    setTab('trips'); setReview(t?.id || null)
  }
  const nav = useMemo(() => ({
    go,
    openChat: (id, which = 'chat') => { setSheetTrip(null); setAlbum(null); setChatId(id); setRoomTab(which); setTab('chats') },
    openTrip: (id) => setSheetTrip(id),
    openUser: (id) => {
      setSheetTrip(null); setAlbum(null)
      if (id === db.meId) return go('profile')
      setTab((t) => { if (t !== 'user') setPrevTab(t); return 'user' })
      setViewUser(id)
    },
    openAlbum: (id) => { setSheetTrip(null); setAlbum(id) },
    openVisa: () => { setSheetTrip(null); setVisaOpen(true) },
    postFromIdea: (id) => { go('post'); setFromIdea(id) },
    postFromSample: (trip) => { setSheetTrip(null); go('post'); setFromSample(trip) },
    openExplore: (view = 'moments') => { sessionStorage.setItem('tabiyui-explore-view', view); setSheetTrip(null); setAlbum(null); setScreenKey((k) => k + 1); go('explore') },
    openIdeas: () => { sessionStorage.setItem('tabiyui-explore-view', 'ideas'); setSheetTrip(null); setScreenKey((k) => k + 1); go('explore') },
    openUsage: () => { setSheetTrip(null); setAlbum(null); go('usage') },
    openComposer: () => { setCreating(false); setComposing(true) },
    openPost: (id, ids) => { setSheetTrip(null); setAlbum(null); const list = ids || [id]; setPostView({ ids: list, index: Math.max(0, list.indexOf(id)) }) },
    openSwipe: (q = '') => { if (q) sessionStorage.setItem('tabiyui-swipe-q', q); setSheetTrip(null); setAlbum(null); setScreenKey((k) => k + 1); go('discover') },
  }), [db.meId])

  // Each screen starts at the top.
  useEffect(() => { document.querySelector('.main')?.scrollTo(0, 0); window.scrollTo(0, 0) }, [tab, viewUser])

  // Open a trip or profile someone was invited to, or what a tapped push notification points at.
  function openLink(link) {
    if (link.chat) return db.trips[link.chat]?.members.includes(db.meId) ? nav.openChat(link.chat) : nav.openTrip(link.chat)
    if (link.trip) return nav.openTrip(link.trip)
    if (link.user) return nav.openUser(link.user)
    if (link.post) return nav.openPost(link.post)
    if (link.go === 'requests') return goRequests()
    if (link.go === 'alerts') return go('alerts')
    if (link.go === 'visa') return nav.openVisa()
    if (link.go === 'ideas') return nav.openIdeas()
  }
  const openLinkRef = useRef(openLink)
  openLinkRef.current = openLink
  useEffect(() => {
    const inv = peekInvite()
    if (inv) { clearInvite(); openLinkRef.current(inv) }
    // A notification was tapped while the app was already open.
    const onMessage = (e) => {
      if (e.data?.type !== 'open') return
      const link = readLink(new URL(e.data.url).search)
      if (link) openLinkRef.current(link)
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage)
  }, [])

  const items = [
    { id: 'discover', label: 'Swipe', icon: Layers },
    { id: 'explore', label: 'Explore', icon: Compass },
    { id: 'post', label: 'Create', short: 'Post', icon: Plus, primary: true },
    { id: 'trips', label: 'My trips', short: 'Trips', icon: Luggage, badge: pending },
    { id: 'chats', label: 'Chats', icon: MessageCircle, badge: unread },
  ]

  return (
    <NavContext.Provider value={nav}>
      <div className={cn('shell', tab === 'chats' && chatId && 'in-room')}>
        <aside className="sidebar">
          <div className="brand"><Logo size={30} /><span>{APP_NAME}</span></div>
          <nav className="side-nav">
            {items.map((n) => (
              <button key={n.id} className={cn('side-item', tab === n.id && 'on', n.primary && 'side-primary')} onClick={() => (n.primary ? setCreating(true) : go(n.id))}>
                <n.icon size={18} />{n.label}
                {n.badge > 0 && <span className="dot-count">{n.badge}</span>}
              </button>
            ))}
            <button className={cn('side-item', tab === 'alerts' && 'on')} onClick={() => go('alerts')}>
              <Bell size={18} />Notifications{alerts > 0 && <span className="dot-count">{alerts}</span>}
            </button>
            {db.isAdmin && (
              <button className={cn('side-item', tab === 'usage' && 'on')} onClick={() => go('usage')}><BarChart3 size={18} />Usage</button>
            )}
          </nav>
          <div className="side-foot">
            <button className="side-item" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}{theme === 'dark' ? 'Light mode' : 'Dark mode'}</button>
            <button className={cn('side-user', tab === 'profile' && 'on')} onClick={() => go('profile')}>
              <Avatar user={meUser} size={32} />
              <span className="min0"><span className="strong ellipsis">{meUser.name}</span><span className="muted xsmall ellipsis">{authUser.email}</span></span>
            </button>
          </div>
        </aside>

        <header className="topbar">
          <div className="brand"><Logo size={28} /><span>{APP_NAME}</span></div>
          <div className="topbar-actions">
            <button className="icon-btn" onClick={() => go('alerts')} aria-label={`Notifications${alerts ? `, ${alerts} new` : ''}`}>
              <Bell size={18} />{alerts > 0 && <span className="dot-count top-dot">{alerts}</span>}
            </button>
            <button className="icon-btn" onClick={toggleTheme} aria-label="Toggle theme">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="avatar-btn" onClick={() => go('profile')} aria-label="Your profile"><Avatar user={meUser} size={30} /></button>
          </div>
        </header>

        <main className={cn('main', tab === 'chats' && 'main-flush', tab === 'explore' && 'main-explore')}>
          <CheckinBanner />
          {tab === 'discover' && <Discover key={screenKey} goPost={() => go('post')} goProfile={() => go('profile')} />}
          {tab === 'explore' && <Explore key={screenKey} />}
          {tab === 'travelers' && <Travelers />}
          {tab === 'post' && <PostTrip key={fromIdea || fromSample?.id || 'new'} ideaId={fromIdea} preset={fromSample} onPosted={() => go('trips')} />}
          {tab === 'trips' && <MyTrips key={review || 'trips'} initialReview={review} openChat={nav.openChat} goDiscover={() => go('discover')} goPost={() => go('post')} />}
          {tab === 'chats' && <Chats chatId={chatId} setChatId={(id) => { setChatId(id); setRoomTab('chat') }} roomTab={roomTab} goDiscover={() => go('discover')} />}
          {tab === 'profile' && <Profile authUser={authUser} />}
          {tab === 'alerts' && <Notifications goRequests={goRequests} />}
          {tab === 'usage' && <Admin back={() => go('profile')} goSafety={() => { go('profile'); setTimeout(() => document.getElementById('safety-team')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150) }} />}
          {tab === 'user' && viewUser && <UserProfile key={viewUser} userId={viewUser} back={() => go(prevTab)} />}
        </main>

        <nav className="bottom-nav">
          {items.map((n) => (
            <button key={n.id} className={cn('bn-item', tab === n.id && 'on', n.primary && 'bn-primary')} onClick={() => (n.primary ? setCreating(true) : go(n.id))} aria-label={n.label}>
              <span className="bn-icon"><n.icon size={n.primary ? 22 : 20} />{n.badge > 0 && <span className="dot-count">{n.badge}</span>}</span>
              {!n.primary && <span className="bn-label">{n.short || n.label}</span>}
            </button>
          ))}
        </nav>
        {sheetTrip && <TripSheet tripId={sheetTrip} onClose={() => setSheetTrip(null)} />}
        {album && <AlbumModal tripId={album} onClose={() => setAlbum(null)} />}
        {visaOpen && <VisaExplorer user={meUser} onClose={() => setVisaOpen(false)} />}
        {creating && <CreateSheet onClose={() => setCreating(false)} onPost={() => { setCreating(false); setComposing(true) }} onTrip={() => { setCreating(false); go('post') }} />}
        {composing && <PostComposer onClose={() => setComposing(false)} onPosted={() => { setComposing(false); sessionStorage.setItem('tabiyui-feed', 'foryou'); nav.openExplore('moments') }} />}
        {postView && <PostViewer key={postView.ids.join()} ids={postView.ids} index={postView.index} onClose={() => setPostView(null)} />}
        <CallScreen />
        {welcome && <Welcome userId={db.meId} onDone={() => setWelcome(false)} />}
        <Toasts />
      </div>
    </NavContext.Provider>
  )
}

function Toasts() {
  const toasts = useToasts()
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => {
        const Icon = TOAST_ICONS[t.icon] || Info
        return <div key={t.id} className="toast"><span className="toast-icon"><Icon size={15} /></span><span className="grow">{t.text}</span>{t.action && <button className="toast-action" onClick={() => { t.action.run(); dismissToast(t.id) }}>{t.action.label}</button>}</div>
      })}
    </div>
  )
}
