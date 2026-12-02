import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const gulfDay = (days: number) => new Date(Date.parse(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' })) + days * 86_400_000).toISOString().slice(0, 10)

async function join(owner: any, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return c
}

const notice = { direction: 'outgoing', party: 'Harbor Contracting LLC', subject: 'Demand for payment of retention', method: 'notary', notice_date: gulfDay(-2), response_days: 15 }

// A firm with a matter that has a notice and a document, and a company client with a draft resolution.
async function firm() {
  const owner = await registered(ctx.app)
  const co = (await owner.c.post('/api/clients', { kind: 'company', name: 'Confidential Trading LLC' })).data.client
  const k = (await owner.c.post('/api/cases', { title: 'Retention dispute', jurisdiction: 'oman', client_id: co.id })).data.case
  const doc = (await owner.c.post('/api/documents', { title: 'Their notice', content: 'You must pay within 15 days.', case_id: k.id })).data.document
  const n = (await owner.c.post(`/api/notices/case/${k.id}`, notice)).data.notice
  expect(n).toBeTruthy()
  await owner.c.put(`/api/corporate/client/${co.id}`, { legal_form: 'llc', cr_number: '7654321', total_shares: '100', registered_address: 'Ruwi' })
  await owner.c.post(`/api/corporate/client/${co.id}/people`, { name: 'Salim Al Harthy', role: 'shareholder', shares: '100' })
  const r = await owner.c.post(`/api/resolutions/client/${co.id}`, { purpose: 'change_address', resolved_on: gulfDay(0), params: { address: 'Al Khuwair, Muscat' } })
  expect(r.status).toBe(201)
  return { owner, co, k, doc, n, res: r.data.resolution }
}

describe('legal notices: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/notices/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/notices/case/${id}`, notice)).status).toBe(401)
    expect((await anon.patch(`/api/notices/${id}`, { notes: 'x' })).status).toBe(401)
    expect((await anon.del(`/api/notices/${id}`)).status).toBe(401)
    expect((await anon.get('/api/notices/register')).status).toBe(401)
    expect((await anon.post(`/api/notices/case/${id}/read`, { document_id: id })).status).toBe(401)
  })

  it('lets staff read notices but not create, change or delete them', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    expect((await staff.get(`/api/notices/case/${f.k.id}`)).data.items).toHaveLength(1)
    expect((await staff.get('/api/notices/register')).status).toBe(200)
    expect((await staff.post(`/api/notices/case/${f.k.id}`, notice)).status).toBe(403)
    expect((await staff.patch(`/api/notices/${f.n.id}`, { notes: 'staff edit' })).status).toBe(403)
    expect((await staff.del(`/api/notices/${f.n.id}`)).status).toBe(403)
    const row = await ctx.db.one('SELECT notes FROM legal_notices WHERE id = $1', [f.n.id])
    expect(row!.notes).toBeNull()
    const lawyer = await join(f.owner.c, 'lawyer')
    expect((await lawyer.patch(`/api/notices/${f.n.id}`, { notes: 'Lawyer note' })).status).toBe(200)
  })

  it('keeps one firm out of another firm\'s notices, with no AI spend', async () => {
    const f = await firm()
    const other = await registered(ctx.app)
    expect((await other.c.get(`/api/notices/case/${f.k.id}`)).status).toBe(404)
    expect((await other.c.post(`/api/notices/case/${f.k.id}`, notice)).status).toBe(404)
    expect((await other.c.patch(`/api/notices/${f.n.id}`, { notes: 'changed' })).status).toBe(404)
    expect((await other.c.del(`/api/notices/${f.n.id}`)).status).toBe(404)
    const reg = await other.c.get('/api/notices/register')
    expect(reg.status).toBe(200)
    expect(JSON.stringify(reg.data)).not.toContain('Harbor Contracting')
    const calls = ctx.ai.calls.length
    expect((await other.c.post(`/api/notices/case/${f.k.id}/read`, { document_id: f.doc.id })).status).toBe(404)
    // Its own matter cannot read the first firm's document either.
    const own = (await other.c.post('/api/cases', { title: 'Own matter', jurisdiction: 'oman' })).data.case
    expect([400, 404]).toContain((await other.c.post(`/api/notices/case/${own.id}/read`, { document_id: f.doc.id })).status)
    expect(ctx.ai.calls.length).toBe(calls)
    expect(await ctx.db.one('SELECT 1 AS ok FROM legal_notices WHERE id = $1', [f.n.id])).toBeTruthy()
  })
})

describe('company resolutions: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.post(`/api/resolutions/client/${id}`, { purpose: 'change_address', resolved_on: gulfDay(0), params: { address: 'x' } })).status).toBe(401)
    expect((await anon.patch(`/api/resolutions/${id}`, { place: 'x' })).status).toBe(401)
    expect((await anon.post(`/api/resolutions/${id}/sign`, { signed_on: gulfDay(0) })).status).toBe(401)
    expect((await anon.del(`/api/resolutions/${id}`)).status).toBe(401)
    expect((await anon.get(`/api/resolutions/${id}/docx`)).status).toBe(401)
    expect((await anon.post(`/api/resolutions/client/${id}/ai`, { description: 'Move the registered office to Muscat.' })).status).toBe(401)
  })

  it('lets staff read and print resolutions but not draft, sign or delete them', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    expect((await staff.get(`/api/resolutions/client/${f.co.id}`)).status).toBe(200)
    expect((await staff.get(`/api/resolutions/${f.res.id}/docx`)).status).toBe(200)
    expect((await staff.post(`/api/resolutions/client/${f.co.id}`, { purpose: 'change_address', resolved_on: gulfDay(0), params: { address: 'Seeb' } })).status).toBe(403)
    expect((await staff.patch(`/api/resolutions/${f.res.id}`, { place: 'Sohar' })).status).toBe(403)
    expect((await staff.post(`/api/resolutions/${f.res.id}/sign`, { signed_on: gulfDay(0) })).status).toBe(403)
    expect((await staff.del(`/api/resolutions/${f.res.id}`)).status).toBe(403)
    const calls = ctx.ai.calls.length
    expect((await staff.post(`/api/resolutions/client/${f.co.id}/ai`, { description: 'Move the registered office to Seeb.' })).status).toBe(403)
    expect(ctx.ai.calls.length).toBe(calls)
    const row = await ctx.db.one('SELECT status FROM corporate_resolutions WHERE id = $1', [f.res.id])
    expect(row!.status).toBe('draft')
  })

  it('keeps one firm out of another firm\'s resolutions, with no AI spend', async () => {
    const f = await firm()
    const other = await registered(ctx.app)
    expect((await other.c.post(`/api/resolutions/client/${f.co.id}`, { purpose: 'change_address', resolved_on: gulfDay(0), params: { address: 'Seeb' } })).status).toBe(404)
    expect((await other.c.patch(`/api/resolutions/${f.res.id}`, { place: 'Sohar' })).status).toBe(404)
    expect((await other.c.post(`/api/resolutions/${f.res.id}/sign`, { signed_on: gulfDay(0), apply: true })).status).toBe(404)
    const calls = ctx.ai.calls.length
    expect((await other.c.post(`/api/resolutions/client/${f.co.id}/ai`, { description: 'Move the registered office to Seeb.' })).status).toBe(404)
    expect(ctx.ai.calls.length).toBe(calls)
    const row = await ctx.db.one('SELECT status FROM corporate_resolutions WHERE id = $1', [f.res.id])
    expect(row!.status).toBe('draft')
  })
})
