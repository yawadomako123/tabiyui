// Supabase Edge Function: permanently deletes the signed-in person's account.
// The app calls it with the person's own login token, so it can only ever delete the caller.
// Order: their photos in Storage → their data (public.delete_account_data) → their login.
import { createClient } from 'jsr:@supabase/supabase-js@2'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })

// Every file in a person's folder, including sub-folders.
async function filesIn(bucket: string, folder: string): Promise<string[]> {
  const out: string[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: 1000, offset })
    if (error) throw error
    for (const f of data ?? []) {
      const path = `${folder}/${f.name}`
      if (f.id) out.push(path)
      else out.push(...await filesIn(bucket, path)) // a sub-folder
    }
    if (!data || data.length < 1000) return out
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return reply({ error: 'POST only' }, 405)

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: { user }, error: authError } = await admin.auth.getUser(token)
  if (authError || !user) return reply({ error: 'Not signed in' }, 401)

  const { confirm } = await req.json().catch(() => ({}))
  if (confirm !== 'DELETE') return reply({ error: 'Confirmation missing' }, 400)

  try {
    for (const bucket of ['media', 'verification']) {
      const files = await filesIn(bucket, user.id)
      for (let i = 0; i < files.length; i += 100) {
        const { error } = await admin.storage.from(bucket).remove(files.slice(i, i + 100))
        if (error) throw error
      }
    }
    const { error: dataError } = await admin.rpc('delete_account_data', { p_user: user.id })
    if (dataError) throw dataError
    const { error: userError } = await admin.auth.admin.deleteUser(user.id)
    if (userError) throw userError
    return reply({ deleted: true })
  } catch (e) {
    console.error('delete-account failed', user.id, e)
    return reply({ error: "Couldn't delete the account. Please try again." }, 500)
  }
})
