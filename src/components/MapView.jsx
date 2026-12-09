// World map of trips (Leaflet + OpenStreetMap tiles, free, no key).
// For heavy traffic later, switch the tile URL to a hosted provider (MapTiler, Stadia) with a key.
import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// trips: array; groups trips at the same spot into one pin. onPick(tripsAtThatPin)
export default function MapView({ trips, home, onPick, selectedKey }) {
  const el = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)

  useEffect(() => {
    map.current = L.map(el.current, { worldCopyJump: true, zoomControl: true, attributionControl: true }).setView([15, 15], 2)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    const ro = new ResizeObserver(() => map.current?.invalidateSize())
    ro.observe(el.current)
    return () => { ro.disconnect(); map.current.remove() }
  }, [])

  useEffect(() => {
    const g = layer.current
    g.clearLayers()
    const groups = new Map()
    for (const t of trips) {
      if (t.destLat == null) continue
      const key = `${t.destLat.toFixed(1)},${t.destLon.toFixed(1)}`
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(t)
    }
    for (const [key, list] of groups) {
      const label = esc(list[0].destination) + (list.length > 1 ? ` <b>${list.length}</b>` : '')
      const icon = L.divIcon({ className: '', html: `<div class="map-pin${key === selectedKey ? ' on' : ''}">${label}</div>`, iconSize: null, iconAnchor: [0, 0] })
      L.marker([list[0].destLat, list[0].destLon], { icon, title: list[0].destination, keyboard: true })
        .on('click', () => onPick(list, key)).addTo(g)
    }
    if (home?.lat != null) {
      L.marker([home.lat, home.lon], { icon: L.divIcon({ className: '', html: '<div class="map-home">You</div>', iconSize: null }), interactive: false }).addTo(g)
    }
  }, [trips, selectedKey, home?.lat])

  return <div ref={el} className="map" role="application" aria-label="Map of trips" />
}
