import { useRef, useState } from 'react'
import { Search, Compass, Plus, Navigation, Sparkles, MapPin, SlidersHorizontal, Layers, Map as MapIcon, X, Lightbulb } from 'lucide-react'
import SwipeDeck from '../components/SwipeDeck.jsx'
import MapView from '../components/MapView.jsx'
import FilterDialog, { EMPTY_FILTERS, applyFilters, countFilters } from '../components/Filters.jsx'
import { PassCard, Cover, fmtDates } from '../components/bits.jsx'
import { sampleTrips, SAMPLES_UNTIL, skippedSamples, skipSample, unskipSample } from '../samples.js'
import { Button, Empty, Flag, cn } from '../components/ui.jsx'
import { countryName } from '../config.js'
import { useNav } from '../nav.js'
import { useVisa, passportOf } from '../visa.js'
import { useDb, discoverDeck, visibleTrips, swipe, undoSwipe, toast, liveIdeas, vibeMatch } from '../store.js'
import { km } from '../geo.js'
import { IdeasView } from '../components/Ideas.jsx'

// Near me: closest destinations to your home city first. Best match: most travel vibes in common first.
function sortSamples(list, mode, user, db) {
  const scored = list.map((t) => ({ t, d: km(user, { lat: t.destLat, lon: t.destLon }) ?? 1e9, m: vibeMatch(user, t, db) }))
  scored.sort((a, b) => mode === 'nearby' ? a.d - b.d || b.m - a.m : b.m - a.m || a.d - b.d)
  return scored.map((x) => x.t)
}

const loadFilters = () => { try { return { ...EMPTY_FILTERS, ...JSON.parse(sessionStorage.getItem('tabiyui-filters')) } } catch { return EMPTY_FILTERS } }

export default function Discover({ goPost, goProfile }) {
  const db = useDb()
  const nav = useNav()
  const [q, setQ] = useState('')
  const [skipped, setSkipped] = useState(skippedSamples) // samples skipped on this device
  const [mode, setMode] = useState('nearby')
  const [view, setViewState] = useState(() => sessionStorage.getItem('tabiyui-discover-view') || 'swipe')
  const setView = (v) => { setViewState(v); sessionStorage.setItem('tabiyui-discover-view', v) }
  const [filters, setFiltersState] = useState(loadFilters)
  const [showFilters, setShowFilters] = useState(false)
  const [picked, setPicked] = useState(null)
  const last = useRef(null)
  const meUser = db.users[db.meId]
  const visa = useVisa(passportOf(meUser))

  const setFilters = (f) => { setFiltersState(f); sessionStorage.setItem('tabiyui-filters', JSON.stringify(f)) }
  const matchesSearch = (t) => !q || `${t.destination} ${countryName(t.country)}`.toLowerCase().includes(q.toLowerCase())
  // While there are few real trips, labelled sample trips fill the deck and the map (after the real ones).
  const showSamples = visibleTrips(db).length < SAMPLES_UNTIL
  const samples = showSamples ? sortSamples(applyFilters(sampleTrips().filter((t) => !t.womenOnly), { ...filters, following: false }, db, visa.rules).filter(matchesSearch), mode, meUser, db) : []
  const realDeck = applyFilters(discoverDeck(db, mode), filters, db, visa.rules).filter(matchesSearch)
  const deck = [...realDeck, ...samples.filter((t) => !skipped.has(t.id))]
  const realMap = applyFilters(visibleTrips(db), filters, db, visa.rules).filter(matchesSearch)
  const mapTrips = [...realMap, ...samples]
  const nFilters = countFilters(filters)
  const nIdeas = liveIdeas(db).length
  const count = view === 'swipe' ? deck.length : view === 'map' ? mapTrips.length : nIdeas

  function onSwipe(trip, dir) {
    if (trip.sample) {
      last.current = trip.id
      if (dir === 'right') { nav.postFromSample(trip); return }
      setSkipped(skipSample(trip.id))
      return
    }
    swipe(trip.id, dir)
    last.current = trip.id
    if (dir === 'right') toast(`Request sent to join ${trip.destination}`, 'send')
  }

  const list = picked?.trips || mapTrips

  return (
    <div className={cn('page', view === 'swipe' ? 'page-deck' : view === 'map' ? 'page-map' : 'page-ideas')}>
      <header className="page-head row-head">
        <div>
          <h1>Discover</h1>
          <p className="muted">{view === 'ideas' ? `${count} trip idea${count === 1 ? '' : 's'}` : <>{count} trip{count === 1 ? '' : 's'}<span className="hide-sm"> {samples.length > 0 ? 'to explore' : view === 'swipe' ? 'looking for travelers' : 'on the map'}</span></>}</p>
        </div>
        <div className="tabs-list" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === 'swipe'} className={cn(view === 'swipe' && 'on')} onClick={() => setView('swipe')}><Layers size={14} />Swipe</button>
          <button role="tab" aria-selected={view === 'map'} className={cn(view === 'map' && 'on')} onClick={() => setView('map')}><MapIcon size={14} />Map</button>
          <button role="tab" aria-selected={view === 'ideas'} className={cn(view === 'ideas' && 'on')} onClick={() => setView('ideas')}><Lightbulb size={14} />Ideas</button>
        </div>
      </header>

      <div className="discover-tools">
        {view === 'swipe' && (
          <div className="tabs-list" role="tablist" aria-label="Sort trips">
            <button role="tab" aria-selected={mode === 'nearby'} className={cn(mode === 'nearby' && 'on')} onClick={() => setMode('nearby')}><Navigation size={14} />Near me</button>
            <button role="tab" aria-selected={mode === 'match'} className={cn(mode === 'match' && 'on')} onClick={() => setMode('match')}><Sparkles size={14} />Best match</button>
          </div>
        )}
        <div className="search">
          <Search size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={view === 'ideas' ? 'Search ideas' : 'Search destinations'} aria-label="Search destinations" />
        </div>
        {view !== 'ideas' && <Button variant={nFilters ? 'default' : 'outline'} size="sm" className="filter-btn" aria-label="Filters" onClick={() => setShowFilters(true)}>
          <SlidersHorizontal size={15} /><span className="hide-sm">Filters</span>{nFilters > 0 && <span className="count">{nFilters}</span>}
        </Button>}
      </div>

      {meUser?.lat == null && (
        <div className="callout">
          <MapPin size={16} />
          <span>Add your home city so we can show you trips with travelers near you first.</span>
          <Button size="sm" variant="outline" onClick={goProfile}>Add city</Button>
        </div>
      )}

      {view === 'ideas' ? <IdeasView q={q} /> : view === 'swipe' ? (
        <>
          <SwipeDeck
            items={deck}
            onSwipe={onSwipe}
            onUndo={() => { if (!last.current) { toast('Nothing to undo yet', 'x'); return false } if (last.current.startsWith('sample_')) setSkipped(unskipSample(last.current)); else undoSwipe(last.current); last.current = null; return true }}
            onOpen={(t) => { if (!t.sample) nav.openTrip(t.id) }}
            rightLabel="Join"
            leftLabel="Skip"
            renderCard={(t) => <PassCard trip={t} db={db} mode={mode} />}
            empty={
              <Empty icon={Compass} title={q || nFilters ? 'No trips match' : "You've seen every trip"} text={q || nFilters ? 'Try fewer filters, or look at the map.' : 'Check back soon, or post your own and let travelers find you.'}>
                {nFilters > 0 ? <Button variant="outline" onClick={() => setFilters(EMPTY_FILTERS)}>Clear filters</Button> : <div className="row-gap"><Button onClick={goPost}><Plus size={16} />Post a trip</Button>{nIdeas > 0 && <Button variant="outline" onClick={() => setView('ideas')}><Lightbulb size={16} />See {nIdeas} trip idea{nIdeas === 1 ? '' : 's'}</Button>}</div>}
              </Empty>
            }
          />
          <p className="deck-hint muted small">Swipe right to ask to join, left to skip. On a keyboard, use the arrow keys.</p>
        </>
      ) : (
        <div className="map-layout">
          <MapView trips={mapTrips} home={meUser} selectedKey={picked?.key} onPick={(trips, key) => setPicked({ trips, key })} />
          <div className="map-list">
            <div className="map-list-head">
              <span className="strong small">{picked ? `${picked.trips[0].destination} · ${picked.trips.length} trip${picked.trips.length > 1 ? 's' : ''}` : 'All trips'}</span>
              {picked && <Button size="sm" variant="ghost" onClick={() => setPicked(null)}><X size={14} />Show all</Button>}
            </div>
            {list.length ? list.map((t) => (
              <button key={t.id} className={cn('card mini-trip', t.sample && 'mini-sample')} onClick={() => t.sample ? nav.postFromSample(t) : nav.openTrip(t.id)}>
                <Cover trip={t} className="mini-cover"><Flag code={t.country} size={16} /></Cover>
                <span className="min0">
                  <span className="strong">{t.destination}{t.members.includes(db.meId) && <span className="muted xsmall"> · You're in</span>}</span>
                  <span className="muted small">{fmtDates(t.start, t.end)}</span>
                  <span className="muted xsmall">{t.sample ? 'Sample trip · tap to post it as your own' : `Hosted by ${db.users[t.ownerId]?.name} · ${t.members.length}/${t.groupSize}`}</span>
                </span>
              </button>
            )) : <p className="muted small">No trips match these filters.</p>}
          </div>
        </div>
      )}

      {showFilters && <FilterDialog value={filters} onChange={setFilters} onClose={() => setShowFilters(false)} isWoman={meUser?.gender === 'woman'}
        resultCount={view === 'swipe' ? deck.length : mapTrips.length} />}
    </div>
  )
}
