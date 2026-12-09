// Live group calls: every phone connects straight to every other phone (WebRTC mesh, fine for a
// crew of up to about 6). Supabase Realtime carries the setup messages (offers, answers, network
// candidates) and presence (who is on the call, and whether their mic and camera are on).
// Audio and video never pass through Supabase.
//
// Only members of the trip's crew are connected to; anyone else who finds the call is ignored.
// Most networks connect with the free STUN servers below. Strict networks (some mobile carriers,
// offices) also need a TURN relay: set VITE_TURN_URLS (comma separated), VITE_TURN_USERNAME and
// VITE_TURN_CREDENTIAL, for example from Metered or Cloudflare.
import { useEffect, useRef, useState } from 'react'
import { supabase } from './auth.js'

const env = import.meta.env
const ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ...(env.VITE_TURN_URLS ? [{ urls: env.VITE_TURN_URLS.split(',').map((u) => u.trim()), username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }] : []),
]

// Returns { peers: { [userId]: { stream, state, mic, cam } }, present: [userIds], speaking: userId | null }
export function useCallMesh({ enabled, callId, meId, members, video, stream, mic, cam }) {
  const [peers, setPeers] = useState({})
  const [present, setPresent] = useState([])
  const [speaking, setSpeaking] = useState(null)
  const ref = useRef({ pcs: new Map(), pending: new Map(), channel: null, stream: null, members: [] })
  ref.current.members = members
  ref.current.stream = stream

  const patchPeer = (id, patch) => setPeers((p) => ({ ...p, [id]: { ...p[id], ...patch } }))
  const dropPeer = (id) => setPeers((p) => { const c = { ...p }; delete c[id]; return c })

  // Signalling channel + peer connections, once our own media is decided (stream or null).
  useEffect(() => {
    if (!enabled || !supabase || stream === undefined) return
    // A channel for this call may still be closing (leave and rejoin quickly); wait for it first.
    let cancelled = false, cleanup = null
    const stale = supabase.getChannels().filter((c) => c.topic === `realtime:call:${callId}`)
    Promise.all(stale.map((c) => supabase.removeChannel(c))).then(() => { if (!cancelled) cleanup = setup() })
    return () => { cancelled = true; cleanup?.() }

    function setup() {
    const r = ref.current
    const channel = supabase.channel(`call:${callId}`, { config: { broadcast: { self: false }, presence: { key: meId } } })
    r.channel = channel
    const send = (to, data) => channel.send({ type: 'broadcast', event: 'signal', payload: { ...data, from: meId, to } })
    const allowed = (id) => id !== meId && r.members.includes(id)

    function connect(id) {
      if (r.pcs.has(id)) return r.pcs.get(id)
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
      r.pcs.set(id, pc)
      if (r.stream) r.stream.getTracks().forEach((t) => pc.addTrack(t, r.stream))
      else {
        // No mic/camera permission: still receive everyone else.
        pc.addTransceiver('audio', { direction: 'recvonly' })
        if (video) pc.addTransceiver('video', { direction: 'recvonly' })
      }
      pc.onicecandidate = (e) => { if (e.candidate) send(id, { type: 'ice', candidate: e.candidate.toJSON() }) }
      pc.ontrack = (e) => {
        const s = e.streams[0] || new MediaStream([e.track])
        patchPeer(id, { stream: s })
      }
      pc.onconnectionstatechange = () => {
        patchPeer(id, { state: pc.connectionState })
        if (pc.connectionState === 'failed' && meId < id) {
          // Try again with fresh network routes.
          pc.restartIce?.()
          pc.createOffer({ iceRestart: true }).then((o) => pc.setLocalDescription(o)).then(() => send(id, { type: 'offer', sdp: pc.localDescription })).catch(console.error)
        }
      }
      patchPeer(id, { state: 'connecting' })
      return pc
    }
    function hangUp(id) {
      r.pcs.get(id)?.close()
      r.pcs.delete(id)
      r.pending.delete(id)
      dropPeer(id)
    }
    async function flush(id, pc) {
      for (const c of r.pending.get(id) || []) await pc.addIceCandidate(c).catch(() => {})
      r.pending.delete(id)
    }

    channel.on('broadcast', { event: 'signal' }, async ({ payload: m }) => {
      if (m.to !== meId || !allowed(m.from)) return
      try {
        if (m.type === 'offer') {
          const pc = connect(m.from)
          await pc.setRemoteDescription(m.sdp)
          await flush(m.from, pc)
          await pc.setLocalDescription(await pc.createAnswer())
          send(m.from, { type: 'answer', sdp: pc.localDescription })
        } else if (m.type === 'answer') {
          const pc = r.pcs.get(m.from)
          if (pc && pc.signalingState === 'have-local-offer') { await pc.setRemoteDescription(m.sdp); await flush(m.from, pc) }
        } else if (m.type === 'ice') {
          const pc = r.pcs.get(m.from)
          if (pc?.remoteDescription) await pc.addIceCandidate(m.candidate).catch(() => {})
          else r.pending.set(m.from, [...(r.pending.get(m.from) || []), m.candidate])
        } else if (m.type === 'hello') {
          // Someone (re)joined and wants a fresh connection from us.
          if (meId < m.from) { hangUp(m.from); offer(m.from) }
        }
      } catch (e) { console.error('Call signal failed', e) }
    })

    async function offer(id) {
      const pc = connect(id)
      await pc.setLocalDescription(await pc.createOffer())
      send(id, { type: 'offer', sdp: pc.localDescription })
    }

    channel.on('presence', { event: 'sync' }, () => {
      const state = channel.presenceState()
      const ids = Object.keys(state).filter(allowed)
      setPresent(ids)
      for (const id of ids) {
        const info = state[id][0] || {}
        patchPeer(id, { mic: info.mic !== false, cam: info.cam !== false })
        // The person with the smaller id starts each connection, so two offers never cross.
        if (!r.pcs.has(id) && meId < id) offer(id).catch(console.error)
      }
      for (const id of [...r.pcs.keys()]) if (!ids.includes(id)) hangUp(id)
    })

    channel.subscribe(async (status) => {
      if (status !== 'SUBSCRIBED') return
      await channel.track({ mic, cam, at: Date.now() })
      // Ask anyone already on the call with a smaller id to connect to us.
      for (const id of Object.keys(channel.presenceState()).filter(allowed)) if (id < meId) send(id, { type: 'hello' })
    })

    return () => {
      for (const id of [...r.pcs.keys()]) hangUp(id)
      supabase.removeChannel(channel)
      r.channel = null
      setPresent([])
      setPeers({})
    }
    }
  }, [enabled, callId, meId, stream === undefined])

  // Tell the others when the mic or camera is switched.
  useEffect(() => { ref.current.channel?.track({ mic, cam, at: Date.now() }).catch(() => {}) }, [mic, cam])

  // Who is talking: the loudest voice above a threshold, checked a few times a second.
  useEffect(() => {
    if (!enabled) return
    let ctx
    try { ctx = new (window.AudioContext || window.webkitAudioContext)() } catch { return }
    const meters = new Map()
    const meter = (id, s) => {
      if (!s?.getAudioTracks().length || meters.has(id)) return
      try {
        const a = ctx.createAnalyser(); a.fftSize = 512
        ctx.createMediaStreamSource(s).connect(a)
        meters.set(id, { a, buf: new Uint8Array(a.frequencyBinCount) })
      } catch {}
    }
    const id = setInterval(() => {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      if (ref.current.stream) meter(meId, ref.current.stream)
      setPeers((p) => { for (const [uid, v] of Object.entries(p)) meter(uid, v.stream); return p })
      let best = null, max = 0.035 // loudness (RMS) needed to count as talking
      for (const [uid, { a, buf }] of meters) {
        a.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) { const x = (v - 128) / 128; sum += x * x }
        const level = Math.sqrt(sum / buf.length)
        if (level > max) { max = level; best = uid }
      }
      setSpeaking(best)
    }, 350)
    return () => { clearInterval(id); ctx.close().catch(() => {}) }
  }, [enabled, meId])

  return { peers, present, speaking }
}
