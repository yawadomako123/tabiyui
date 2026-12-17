// World map of trips (Leaflet + OpenStreetMap tiles, free, no key).
// For heavy traffic later, switch the tile URL to a hosted provider (MapTiler, Stadia) with a key.
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// Rough on-screen size of a pin, so we can tell when two would overlap.
const PIN_H = 28
const pinW = (spot) => spot.list[0].destination.length * 7.2 + (spot.list.length > 1 ? 50 : 30)
const CLUSTER_W = 44

// Trips at the same spot share a pin. Pins that would overlap at the current zoom
// merge into one round "cluster" bubble with a count; tapping it zooms in until they split.
function layout(map, spots) {
  const items = []
  for (const s of [...spots].sort((a, b) => b.list.length - a.list.length)) {
    const p = map.latLngToLayerPoint(s.ll)
    const w = pinW(s)
    // Pins hang above their point, so compare boxes centred PIN_H/2 above it.
    const hit = items.find((it) => Math.abs(it.p.x - p.x) < (it.w + w) / 2 + 6 && Math.abs(it.p.y - p.y) < PIN_H + 6)
    if (hit) { hit.spots.push(s); hit.w = CLUSTER_W } else items.push({ p, w, spots: [s] })
  }
  return items
}

// trips: array. onPick(tripsAtThatPin, key)
export default function MapView({ trips, home, onPick, selectedKey }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const draw = useRef(() => {})

  useEffect(() => {
    map.current = L.map(el.current, { worldCopyJump: true, zoomControl: true, attributionControl: true }).setView([15, 15], 2)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    map.current.on('zoomend', () => draw.current())
    const ro = new ResizeObserver(() => map.current?.invalidateSize())
    ro.observe(el.current)
    return () => { ro.disconnect(); map.current.remove() }
  }, [])

  useEffect(() => {
    const spotMap = new Map()
    for (const t of trips) {
      if (t.destLat == null) continue
      const key = `${t.destLat.toFixed(1)},${t.destLon.toFixed(1)}`
      if (!spotMap.has(key)) spotMap.set(key, { key, ll: L.latLng(t.destLat, t.destLon), list: [] })
      spotMap.get(key).list.push(t)
    }
    const spots = [...spotMap.values()]

    draw.current = () => {
      const m = map.current, g = layer.current
      g.clearLayers()
      for (const it of layout(m, spots)) {
        if (it.spots.length === 1) {
          const { key, ll, list } = it.spots[0]
          const label = esc(list[0].destination) + (list.length > 1 ? ` <b>${list.length}</b>` : '')
          const icon = L.divIcon({ className: '', html: `<div class="map-pin${key === selectedKey ? ' on' : ''}">${label}</div>`, iconSize: null, iconAnchor: [0, 0] })
          L.marker(ll, { icon, title: list[0].destination, keyboard: true }).on('click', () => onPick(list, key)).addTo(g)
          continue
        }
        const all = it.spots.flatMap((s) => s.list)
        const names = [...new Set(it.spots.map((s) => s.list[0].destination))]
        const on = it.spots.some((s) => s.key === selectedKey)
        const bounds = L.latLngBounds(it.spots.map((s) => s.ll))
        const icon = L.divIcon({ className: '', html: `<div class="map-cluster${on ? ' on' : ''}">${all.length}</div>`, iconSize: null, iconAnchor: [0, 0] })
        const title = `${all.length} trips: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` and ${names.length - 4} more` : ''}. Tap to zoom in.`
        L.marker(m.layerPointToLatLng(it.p), { icon, title, keyboard: true, zIndexOffset: 500 })
          .on('click', () => {
            const z = Math.min(m.getBoundsZoom(bounds.pad(0.4)), m.getMaxZoom())
            // Already as close as it gets (spots almost on top of each other): show them all in the list.
            if (z <= m.getZoom()) onPick(all, it.spots[0].key)
            else m.flyToBounds(bounds.pad(0.4), { maxZoom: z, duration: 0.6 })
          }).addTo(g)
      }
      if (home?.lat != null) {
        L.marker([home.lat, home.lon], { icon: L.divIcon({ className: '', html: '<div class="map-home">You</div>', iconSize: null }), interactive: false, zIndexOffset: 1000 }).addTo(g)
      }
    }
    draw.current()
  }, [trips, selectedKey, home?.lat])

  return <div ref={el} className="map" role="application" aria-label="Map of trips" />
}

