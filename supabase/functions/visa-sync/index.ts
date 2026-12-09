// Supabase Edge Function: refreshes visa rules from the Passport Index dataset
// (github.com/ilyankou/passport-index-dataset, built from passportindex.org, MIT licence).
// Runs every Monday from pg_cron. public.visa_apply saves the rules, logs what changed in
// public.visa_changes and alerts people whose passport is affected.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const FILE = 'passport-index-tidy-iso2.csv'
const SOURCES = [
  `https://raw.githubusercontent.com/ilyankou/passport-index-dataset/master/${FILE}`,
  `https://cdn.jsdelivr.net/gh/ilyankou/passport-index-dataset@master/${FILE}`,
]

async function download(): Promise<string> {
  for (const url of SOURCES) {
    try {
      const res = await fetch(url)
      if (res.ok) return await res.text()
      console.warn('visa-sync: download failed', url, res.status)
    } catch (e) { console.warn('visa-sync: download failed', url, e) }
  }
  throw new Error('Could not download the visa data')
}

// When the dataset itself was last updated (shown in the app as "Data from …").
async function sourceDate(): Promise<string | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/ilyankou/passport-index-dataset/commits?path=${FILE}&per_page=1`,
      { headers: { 'User-Agent': 'visa-sync', Accept: 'application/vnd.github+json' } })
    const [c] = await res.json()
    return c?.commit?.committer?.date ?? null
  } catch { return null }
}

Deno.serve(async () => {
  try {
    const [csv, date] = await Promise.all([download(), sourceDate()])
    const rows = csv.trim().split(/\r?\n/).slice(1)
      .map((line) => line.split(','))
      .filter((r) => r.length === 3 && /^[A-Z]{2}$/.test(r[0]) && /^[A-Z]{2}$/.test(r[1]))
      .map(([p, d, req]) => [p, d, req.trim()])
    const { data, error } = await sb.rpc('visa_apply', { p_rows: rows, p_source: date })
    if (error) throw error
    console.log('visa-sync done', data)
    return Response.json({ ok: true, ...data, source: date })
  } catch (e) {
    console.error('visa-sync failed', e)
    return Response.json({ ok: false, error: String((e as Error)?.message ?? e) }, { status: 500 })
  }
})
