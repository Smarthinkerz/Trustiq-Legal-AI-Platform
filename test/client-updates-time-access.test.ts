import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function join(owner: any, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return { c, id: r.data.user.id as string }
}

// A firm whose client has portal access, with a lawyer and a staff member.
async function firm() {
  const owner = await registered(ctx.app)
  const cl = (await owner.c.post('/api/clients', { name: 'Al Noor Trading' })).data.client
  const k = (await owner.c.post('/api/cases', { title: 'Confidential supply claim', jurisdiction: 'oman', client_id: cl.id })).data.case
  const email = `portal-${crypto.randomUUID().slice(0, 8)}@example.test`
  const inv = await owner.c.post(`/api/clients/${cl.id}/portal-invite`, { email })
  const portal = client(ctx.app)
  expect((await portal.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)
  return { owner, lawyer: await join(owner.c, 'lawyer'), staff: await join(owner.c, 'staff'), k, email }
}

const draft = { language: 'en', title: 'Progress on your claim', body: 'We filed the reply memorandum today.' }

describe('client updates: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get('/api/client-updates/due')).status).toBe(401)
    expect((await anon.get(`/api/client-updates/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/client-updates/case/${id}`, draft)).status).toBe(401)
    expect((await anon.post(`/api/client-updates/case/${id}/draft`, { language: 'en' })).status).toBe(401)
    expect((await anon.patch(`/api/client-updates/${id}`, { title: 'Changed title' })).status).toBe(401)
    expect((await anon.del(`/api/client-updates/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/client-updates/${id}/publish`, { email: true })).status).toBe(401)
  })

  it('lets staff read updates but not write, change, delete or send them', async () => {
    const f = await firm()
    const u = (await f.lawyer.c.post(`/api/client-updates/case/${f.k.id}`, draft)).data.update
    expect(u.status).toBe('draft')

    expect((await f.staff.c.get(`/api/client-updates/case/${f.k.id}`)).status).toBe(200)
    expect((await f.staff.c.get('/api/client-updates/due')).status).toBe(200)
    const calls = ctx.ai.calls.length
    expect((await f.staff.c.post(`/api/client-updates/case/${f.k.id}`, draft)).status).toBe(403)
    expect((await f.staff.c.post(`/api/client-updates/case/${f.k.id}/draft`, { language: 'en' })).status).toBe(403)
    expect(ctx.ai.calls.length).toBe(calls)
    expect((await f.staff.c.patch(`/api/client-updates/${u.id}`, { title: 'Changed by staff' })).status).toBe(403)
    expect((await f.staff.c.del(`/api/client-updates/${u.id}`)).status).toBe(403)
    const sent = ctx.mails.length
    expect((await f.staff.c.post(`/api/client-updates/${u.id}/publish`, { email: true })).status).toBe(403)
    expect(ctx.mails.length).toBe(sent)
    const [row] = await ctx.db.query('SELECT status, title FROM case_updates WHERE id = $1', [u.id])
    expect(row).toEqual({ status: 'draft', title: draft.title })

    // The lawyer sends it; the client is emailed once.
    const pub = await f.lawyer.c.post(`/api/client-updates/${u.id}/publish`, { email: true, whatsapp: false })
    expect(pub.status).toBe(200)
    expect(ctx.mails.filter((m) => m.to === f.email && m.subject.startsWith(draft.title))).toHaveLength(1)
  })

  it('never shows, changes or sends another firm\'s update, and never emails its client', async () => {
    const a = await firm()
    const b = await registered(ctx.app)
    const u = (await a.owner.c.post(`/api/client-updates/case/${a.k.id}`, draft)).data.update

    const peek = await b.c.get(`/api/client-updates/case/${a.k.id}`)
    expect(peek.status).toBe(404)
    expect(JSON.stringify(peek.data)).not.toContain('Confidential supply claim')
    expect((await b.c.post(`/api/client-updates/case/${a.k.id}`, draft)).status).toBe(404)
    const calls = ctx.ai.calls.length
    expect((await b.c.post(`/api/client-updates/case/${a.k.id}/draft`, { language: 'en' })).status).toBe(404)
    expect(ctx.ai.calls.length).toBe(calls)
    expect((await b.c.patch(`/api/client-updates/${u.id}`, { title: 'Planted title' })).status).toBe(404)
    expect((await b.c.del(`/api/client-updates/${u.id}`)).status).toBe(404)
    const sent = ctx.mails.length
    expect((await b.c.post(`/api/client-updates/${u.id}/publish`, { email: true })).status).toBe(404)
    expect(ctx.mails.length).toBe(sent)

    const rows = await ctx.db.query('SELECT status, title FROM case_updates WHERE case_id = $1', [a.k.id])
    expect(rows).toEqual([{ status: 'draft', title: draft.title }])
    await ctx.db.query(`UPDATE cases SET created_at = now() - interval '40 days' WHERE id = $1`, [a.k.id])
    expect((await b.c.get('/api/client-updates/due')).data.items).toEqual([])
    expect((await a.owner.c.get('/api/client-updates/due')).data.items.map((i: any) => i.id)).toContain(a.k.id)
  })
})

describe('time suggestions: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/time-suggestions')).status).toBe(401)
    expect((await anon.post('/api/time-suggestions/accept', { items: [] })).status).toBe(401)
    expect((await anon.post('/api/time-suggestions/dismiss', { keys: ['abc'] })).status).toBe(401)
  })

  it('keeps the firm\'s client out and never logs time on another firm\'s matter', async () => {
    const a = await firm()
    const b = await registered(ctx.app)
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' })
    const item = { key: `manual:${crypto.randomUUID()}`, case_id: a.k.id, work_date: today, minutes: 60, description: 'Planted entry' }

    const bad = await b.c.post('/api/time-suggestions/accept', { items: [item] })
    expect(bad.status).toBe(400)
    // One bad matter in the batch stops the whole batch.
    const own = (await b.c.post('/api/cases', { title: 'Firm B matter', jurisdiction: 'oman' })).data.case
    expect((await b.c.post('/api/time-suggestions/accept', { items: [{ ...item, key: `manual:${crypto.randomUUID()}`, case_id: own.id }, item] })).status).toBe(400)
    expect(await ctx.db.query('SELECT 1 FROM time_entries WHERE case_id = ANY($1::uuid[])', [[a.k.id, own.id]])).toEqual([])

    // Staff of the same firm may log their own time on it.
    const ok = await a.staff.c.post('/api/time-suggestions/accept', { items: [item] })
    expect(ok.status).toBe(201)
    expect(ok.data.created).toBe(1)
    const [row] = await ctx.db.query('SELECT user_id FROM time_entries WHERE case_id = $1', [a.k.id])
    expect(row.user_id).toBe(a.staff.id)
  })
})
