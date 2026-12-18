// Sends the same requests to two running servers and reports any difference in
// status, content type or body. Used to prove the API behaves the same under
// Next as it did under Nuxt. Local Supabase only (docs/supabase-local.md).
//
//   node --env-file=.env.local tests/contract/compare-api.mjs http://localhost:3001 http://localhost:3002
import { createHmac } from 'node:crypto'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
const { createClient } = createRequire(import.meta.url)('@supabase/supabase-js')

const [A, B] = process.argv.slice(2)
const url = process.env.SUPABASE_URL
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url ?? '')) throw new Error('Refusing to run: SUPABASE_URL is not local')

const admin = createClient(url, process.env.SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
const row = async (table, columns = '*', filter = q => q) => {
  const { data, error } = await filter(admin.from(table).select(columns)).limit(1).maybeSingle()
  if (error) throw new Error(`${table}: ${error.message}`)
  return data
}

const { data: { users } } = await admin.auth.admin.listUsers()
const tokens = { anon: null }
const org = await row('organizations')
const judgeMember = await row('contest_members', '*', q => q.eq('role', 'judge').eq('invitation_status', 'accepted').not('user_id', 'is', null))
const emailOf = id => users.find(u => u.id === id)?.email
const outsider = users.find(u => u.id !== org.owner_id && u.id !== judgeMember?.user_id)
for (const [role, email] of Object.entries({ owner: emailOf(org.owner_id), judge: emailOf(judgeMember?.user_id), other: outsider?.email })) {
  if (!email) { console.log(`no demo user for ${role}`); continue }
  const anon = createClient(url, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } })
  const { data, error } = await anon.auth.signInWithPassword({ email, password: 'demo1234' })
  if (error) throw new Error(`${role}: ${error.message}`)
  tokens[role] = data.session.access_token
}

// Start from a round that has participants, so every id belongs to one contest.
const contest = await row('contests', '*', q => q.eq('id', judgeMember.contest_id))
const { data: rps } = await admin.from('round_participants').select('*, rounds!inner(*, categories!inner(*))').eq('rounds.categories.contest_id', contest.id).limit(1)
const rp = rps[0]
const round = rp.rounds
const category = round.categories
const participant = await row('participants', '*', q => q.eq('id', rp.participant_id))
const none = '00000000-0000-4000-8000-000000000000'
const ids = { contest: contest.id, category: category.id, round: round.id, participant: participant.id, rp: rp.id }

// Values that differ between two calls to the same server.
const normalise = text => text
  .replaceAll(A, 'HOST').replaceAll(B, 'HOST')
  .replace(/token=[\w.-]+/g, 'token=T')
  .replace(/[0-9a-f-]{36}(?=-partitura)/g, 'UUID')
  .replace(/"durationMs":\d+/g, '"durationMs":0')
  .replace(/"(updated_at|created_at|generated_at|uploadedAt)":"[^"]*"/g, '"$1":"D"')

let checked = 0, failed = 0
async function call(base, method, path, { role = 'anon', body, headers = {}, raw } = {}) {
  const h = { ...headers }
  if (tokens[role]) h.authorization = `Bearer ${tokens[role]}`
  if (body !== undefined) h['content-type'] = 'application/json'
  const res = await fetch(base + path, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)), redirect: 'manual' })
  const buf = Buffer.from(await res.arrayBuffer())
  const type = res.headers.get('content-type')
  const binary = /pdf|octet|image/.test(type ?? '')
  return {
    status: res.status, type, cache: res.headers.get('cache-control'), disposition: res.headers.get('content-disposition'),
    nosniff: res.headers.get('x-content-type-options'), frame: res.headers.get('x-frame-options'),
    body: binary ? `binary ${buf.subarray(0, 5)} ~${Math.round(buf.length / 100)}` : normalise(buf.toString()),
  }
}
const seen = {}
async function same(method, path, opts = {}) {
  const [a, b] = [await call(A, method, path, opts), await call(B, method, path, opts)]
  checked++
  seen[a.status] = (seen[a.status] ?? 0) + 1
  if (a.status === 500) console.log(`both 500? ${method} ${path} [${opts.role ?? 'anon'}] A=${a.status} B=${b.status}`)
  const diff = Object.keys(a).filter(k => a[k] !== b[k])
  if (diff.length) {
    failed++
    console.log(`DIFF ${method} ${path} [${opts.role ?? 'anon'}]`)
    for (const k of diff) console.log(`   ${k}\n     A ${String(a[k]).slice(0, 300)}\n     B ${String(b[k]).slice(0, 300)}`)
  }
  return a
}

// ── Every GET route, as every role, with real and unknown ids ──────────────
const table = readFileSync(new URL('../../server/routes.ts', import.meta.url), 'utf8')
const gets = [...table.matchAll(/\['get', '([^']+)'/g)].map(m => m[1])
const all = [...table.matchAll(/\['(\w+)', '([^']+)'/g)].map(m => [m[1], m[2]])
const fill = (path, real) => path
  .replace(/\/contests\/:(id|slug)/, (_, k) => `/contests/${real ? (k === 'slug' ? contest.slug : ids.contest) : none}`)
  .replace('/categories/:id', `/categories/${real ? ids.category : none}`)
  .replace('/rounds/:id', `/rounds/${real ? ids.round : none}`)
  .replace('/scores/:roundId', `/scores/${real ? ids.round : none}`)
  .replace('/round-participants/:id', `/round-participants/${real ? ids.rp : none}`)
  .replace('/participants/:id', `/participants/${real ? ids.participant : none}`)
  .replace('/participants/:pid', `/participants/${real ? ids.participant : none}`)
  .replace(':orgId', real ? org.id : none)
  .replace('/profiles/:id', `/profiles/${real ? org.owner_id : none}`)
  .replace('/inscriptions/:token', `/inscriptions/${real ? contest.registration_token : 'nope'}`)
  .replace(/:(\w+)/g, none)
for (const path of gets) for (const real of [true, false]) for (const role of ['anon', 'owner', 'judge', 'other']) {
  await same('GET', fill(path, real), { role })
}

// ── Every write route with an empty body and unknown ids: gates and Zod ────
for (const [method, path] of all.filter(([m]) => m !== 'get')) {
  // Refused before any write: the ids do not exist. Excluded: account deletion.
  if (path === '/api/account' || path.includes('checkout') || path.includes('connect')) continue
  for (const role of ['anon', 'owner']) await same(method.toUpperCase(), fill(path, false), { role, body: {} })
}

// ── Errors ─────────────────────────────────────────────────────────────────
await same('GET', '/api/contests', { headers: { authorization: 'Bearer broken' } })
await same('PATCH', `/api/contests/${ids.contest}`, { role: 'owner', body: { status: 'nonsense' } })
await same('PATCH', `/api/contests/${ids.contest}`, { role: 'other', body: { name: 'x' } })
await same('POST', '/api/contests', { role: 'owner', raw: '{broken', headers: { 'content-type': 'application/json' } })
await same('POST', `/api/contests/${ids.contest}/categories`, { role: 'owner', body: { name: 'x'.repeat(300_000) } })
await same('GET', `/api/contests/${ids.contest}/participants?limit=2&offset=1&q=a%20b`, { role: 'owner' })

// ── Real writes that repeat cleanly: same value twice ──────────────────────
await same('PATCH', `/api/contests/${ids.contest}`, { role: 'owner', body: { description: contest.description ?? 'Descripción con acentos: ñ ü €' } })
await same('PATCH', `/api/participants/${ids.participant}`, { role: 'owner', body: { phone: participant.phone } })

// ── Multipart upload: 6 MB, over any default body limit a framework applies ─
// Opens a local contest with a published form that asks for a file, and puts
// everything back afterwards.
const { data: before } = await admin.from('contests').select('registration_open').eq('id', contest.id).single()
const published = await row('inscription_form_schemas', '*', q => q.eq('contest_id', contest.id).eq('is_published', true))
const fields = [...(published?.schema_json ?? []).filter(f => f.id !== 'contract_file'),
  { id: 'contract_file', type: 'file', label: 'Partitura', required: false, order: 99, width: 'full', accept: 'application/pdf', maxFiles: 5, maxSizeMB: 10 }]
const { data: temp, error: tempError } = await admin.from('inscription_form_schemas')
  .insert({ contest_id: contest.id, version: 9999, is_published: true, schema_json: fields, published_at: new Date().toISOString() }).select().single()
if (tempError) throw new Error(tempError.message)
await admin.from('contests').update({ registration_open: true }).eq('id', contest.id)
const form = (bytes, type) => {
  const f = new FormData()
  f.set('fieldId', 'contract_file')
  f.set('file', new Blob([bytes], { type }), 'partitura ñ.pdf')
  return f
}
const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(6 * 1024 * 1024, 0xff)])
const uploaded = []
for (const [label, bytes] of [['valid 6 MB PDF', pdf], ['fake PDF', Buffer.from('#!/bin/sh\necho hi')]]) {
  const res = await same('POST', `/api/public/inscriptions/${contest.registration_token}/upload`, { role: 'other', raw: form(bytes, 'application/pdf') })
  console.log(`upload ${label}:`, res.status, res.body.slice(0, 160).replace(/\s+/g, ' '))
}
const { data: rows } = await admin.from('inscription_uploads').select('*').eq('contest_id', contest.id).eq('field_id', 'contract_file')
for (const r of rows ?? []) {
  const key = Object.values(r).find(v => typeof v === 'string' && v.includes('/contract_file/'))
  const { data: blob } = await admin.storage.from('inscription-uploads').download(key)
  uploaded.push(Buffer.from(await blob.arrayBuffer()).equals(pdf))
  await admin.storage.from('inscription-uploads').remove([key])
}
console.log('stored files identical to the original:', uploaded)
await admin.from('inscription_uploads').delete().eq('contest_id', contest.id).eq('field_id', 'contract_file')
await admin.from('inscription_form_schemas').delete().eq('id', temp.id)
await admin.from('contests').update({ registration_open: before.registration_open }).eq('id', contest.id)

// ── Stripe webhook: the signature covers the exact bytes ───────────────────
const payload = JSON.stringify({ id: 'evt_contract', object: 'event', type: 'invoice.paid', data: { object: { note: 'ñ €  spaces' } } })
const t = Math.floor(Date.now() / 1000)
const sign = secret => `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex')}`
const good = await same('POST', '/api/stripe/webhook', { raw: payload, headers: { 'stripe-signature': sign('whsec_contract') } })
const bad = await same('POST', '/api/stripe/webhook', { raw: payload, headers: { 'stripe-signature': sign('whsec_other') } })
const none_ = await same('POST', '/api/stripe/webhook', {})
console.log('webhook statuses (want 200, 400, 400):', good.status, bad.status, none_.status)

console.log(`${checked} requests compared, ${failed} different. Statuses seen:`, seen)

// ── Rate limit: 60/min on the webhook, so it must trip at the same request ─
const tripAt = async base => {
  for (let i = 1; i <= 80; i++) if ((await call(base, 'POST', '/api/stripe/webhook', {})).status === 429) return i
  return null
}
console.log('429 on extra webhook request number:', await tripAt(A), await tripAt(B))
process.exitCode = failed ? 1 : 0
