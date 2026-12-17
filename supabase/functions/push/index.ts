// Supabase Edge Function: sends Web Push notifications to people's phones, even when Tabiyui is closed.
// Called by database triggers (supabase/schema.sql) with { table, id } after a row is added to
// public.notifications or public.messages. The caller is not trusted: the row is re-read here, must be
// less than 2 minutes old, and each row is pushed at most once (public.push_log), so calling this by hand
// can't send anything that wasn't already going to be sent. "Verify JWT" can stay on: the triggers send the public anon key.
// Secrets (Edge Functions -> Secrets): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const vapid = { pub: Deno.env.get('VAPID_PUBLIC_KEY'), priv: Deno.env.get('VAPID_PRIVATE_KEY') }
if (vapid.pub && vapid.priv) webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:support@tabiyui.app', vapid.pub, vapid.priv)

// Notifications made by someone else for you. (Message and call alerts come from the messages table;
// "joined" alerts are ones your own app makes for you while it's open.)
const PUSH_TYPES = new Set(['request', 'accepted', 'declined', 'follow', 'newTrip', 'verified', 'visa', 'tripSoon', 'rateCrew', 'review', 'dreamTrip', 'ideaInterest', 'ideaTrip', 'checkin', 'comment'])

type Push = { title: string; body: string; url: string; tag: string; urgent?: boolean }

const preview = (m: Record<string, any>) => {
  if (m.kind === 'photo') return 'Sent a photo'
  if (m.kind === 'video') return 'Sent a video'
  if (m.kind === 'voice') return 'Voice note'
  if (m.kind === 'poll') return `Poll: ${m.poll?.question ?? ''}`
  const t = String(m.text ?? '')
  return t.length > 140 ? t.slice(0, 137) + '…' : t
}

function linkFor(n: Record<string, any>) {
  if (n.type === 'request') return '/?go=requests'
  if (['accepted', 'tripSoon', 'rateCrew'].includes(n.type) && n.tripId) return `/?chat=${encodeURIComponent(n.tripId)}`
  if (n.type === 'visa') return '/?go=visa'
  if (n.type === 'ideaInterest') return '/?go=ideas'
  if (n.tripId) return `/?trip=${encodeURIComponent(n.tripId)}`
  if (n.type === 'follow' && n.fromId) return `/?u=${encodeURIComponent(n.fromId)}`
  return '/?go=alerts'
}

async function fromNotification(row: Record<string, any>): Promise<[string[], Push] | null> {
  const n = row.data ?? {}
  if (!PUSH_TYPES.has(n.type)) return null
  return [[row.user_id], { title: 'Tabiyui', body: n.text ?? '', url: linkFor(n), tag: `${n.type}-${n.tripId ?? n.fromId ?? ''}`, urgent: n.type === 'checkin' }]
}

async function fromMessage(row: Record<string, any>): Promise<[string[], Push] | null> {
  const m = row.data ?? {}
  if (m.system || !row.user_id) return null
  const [{ data: trip }, { data: sender }, { data: blocks }] = await Promise.all([
    sb.from('trips').select('members, data').eq('id', row.trip_id).single(),
    sb.from('profiles').select('data').eq('id', row.user_id).single(),
    sb.from('blocks').select('blocker, blocked').or(`blocker.eq.${row.user_id},blocked.eq.${row.user_id}`),
  ])
  if (!trip) return null
  const blocked = new Set((blocks ?? []).map((b) => (b.blocker === row.user_id ? b.blocked : b.blocker)))
  const to = (trip.members as string[]).filter((id) => id !== row.user_id && !blocked.has(id))
  const name = sender?.data?.name ?? 'Someone'
  const dest = trip.data?.destination ?? 'your trip'
  const url = `/?chat=${encodeURIComponent(row.trip_id)}`
  if (m.kind === 'call') {
    return [to, { title: `${name} is calling`, body: `${m.callKind === 'video' ? 'Video' : 'Voice'} call in the ${dest} crew`, url, tag: `call-${row.trip_id}`, urgent: true }]
  }
  return [to, { title: `${dest} crew`, body: `${name}: ${preview(m)}`, url, tag: `chat-${row.trip_id}` }]
}

Deno.serve(async (req) => {
  if (!vapid.pub || !vapid.priv) return Response.json({ error: 'VAPID secrets are not set' }, { status: 500 })
  const { table, id } = await req.json().catch(() => ({}))
  if (!['notifications', 'messages'].includes(table) || typeof id !== 'string') return Response.json({ skipped: true })

  const { data: record } = await sb.from(table).select('*').eq('id', id).maybeSingle()
  if (!record || Date.now() - new Date(record.created_at).getTime() > 2 * 60 * 1000) return Response.json({ skipped: true })
  const { error: dup } = await sb.from('push_log').insert({ key: `${table}:${id}` })
  if (dup) return Response.json({ skipped: true }) // already pushed
  if (Math.random() < 0.02) await sb.from('push_log').delete().lt('at', new Date(Date.now() - 86400000).toISOString())

  const job = table === 'notifications' ? await fromNotification(record) : table === 'messages' ? await fromMessage(record) : null
  if (!job || !job[0].length) return Response.json({ sent: 0 })
  const [userIds, push] = job

  const { data: subs } = await sb.from('push_subscriptions').select('endpoint, p256dh, auth').in('user_id', userIds)
  let sent = 0
  const gone: string[] = []
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(push),
        { TTL: push.tag.startsWith('call-') ? 60 : 60 * 60 * 24, urgency: push.urgent ? 'high' : 'normal', topic: push.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) })
      sent++
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode
      if (code === 404 || code === 410) gone.push(s.endpoint) // the phone unsubscribed or the app was removed
      else console.error('push failed', code, (e as Error).message)
    }
  }))
  if (gone.length) await sb.from('push_subscriptions').delete().in('endpoint', gone)
  return Response.json({ sent, removed: gone.length })
})
