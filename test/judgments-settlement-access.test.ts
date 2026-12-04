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

// A firm with a matter that has a judgment (with one collection), a settlement authority and an offer.
async function litigationFirm() {
  const owner = await registered(ctx.app)
  const k = (await owner.c.post('/api/cases', { title: 'Confidential recovery claim', jurisdiction: 'oman', currency: 'OMR' })).data.case
  const made = await owner.c.post(`/api/judgments/case/${k.id}`, { judgment_date: gulfDay(-5), result: 'won', amount_awarded: 25000, appeal_days: 30, judgment_no: 'SECRET/77' })
  expect(made.status).toBe(201)
  const j = made.data.judgment
  const col = await owner.c.post(`/api/judgments/${j.id}/collections`, { collected_on: gulfDay(-1), amount: 1000, source: 'Bank attachment' })
  expect(col.status).toBe(201)
  const collection = (await owner.c.get(`/api/judgments/case/${k.id}`)).data.items[0].collections[0]
  expect((await owner.c.put(`/api/settlement/case/${k.id}/authority`, { position: 'receive', amount: 80000, given_on: gulfDay(-3), note: 'Private instruction' })).status).toBe(200)
  const offer = await owner.c.post(`/api/settlement/case/${k.id}`, { direction: 'theirs', amount: 70000, made_on: gulfDay(-2), expires_on: gulfDay(5), terms: 'Secret terms' })
  expect(offer.status).toBe(201)
  return { owner, k, j, collection, offer: offer.data.offer }
}

describe('judgments: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/judgments/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/judgments/case/${id}`, { judgment_date: gulfDay(0), result: 'won' })).status).toBe(401)
    expect((await anon.patch(`/api/judgments/${id}`, { summary: 'x' })).status).toBe(401)
    expect((await anon.del(`/api/judgments/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/judgments/${id}/collections`, { collected_on: gulfDay(0), amount: 1 })).status).toBe(401)
    expect((await anon.del(`/api/judgments/collections/${id}`)).status).toBe(401)
    expect((await anon.get('/api/judgments/register')).status).toBe(401)
    expect((await anon.post(`/api/judgments/case/${id}/read`, { document_id: id })).status).toBe(401)
  })

  it('lets staff read a matter\'s judgments but not change them or see the register', async () => {
    const f = await litigationFirm()
    const staff = await join(f.owner.c, 'staff')
    const view = await staff.get(`/api/judgments/case/${f.k.id}`)
    expect(view.status).toBe(200)
    expect(view.data.items).toHaveLength(1)

    expect((await staff.post(`/api/judgments/case/${f.k.id}`, { judgment_date: gulfDay(0), result: 'lost' })).status).toBe(403)
    expect((await staff.patch(`/api/judgments/${f.j.id}`, { result: 'lost' })).status).toBe(403)
    expect((await staff.del(`/api/judgments/${f.j.id}`)).status).toBe(403)
    expect((await staff.post(`/api/judgments/${f.j.id}/collections`, { collected_on: gulfDay(0), amount: 99 })).status).toBe(403)
    expect((await staff.del(`/api/judgments/collections/${f.collection.id}`)).status).toBe(403)
    expect((await staff.get('/api/judgments/register')).status).toBe(403)

    expect(await ctx.db.one('SELECT result FROM case_judgments WHERE id = $1', [f.j.id])).toMatchObject({ result: 'won' })
    expect(await ctx.db.query('SELECT 1 FROM case_judgments WHERE case_id = $1', [f.k.id])).toHaveLength(1)
    expect(await ctx.db.query('SELECT 1 FROM judgment_collections WHERE judgment_id = $1', [f.j.id])).toHaveLength(1)

    const lawyer = await join(f.owner.c, 'lawyer')
    expect((await lawyer.get('/api/judgments/register')).status).toBe(200)
    expect((await lawyer.patch(`/api/judgments/${f.j.id}`, { summary: 'Updated by the lawyer' })).status).toBe(200)
  })

  it('keeps one firm out of another firm\'s judgments', async () => {
    const f = await litigationFirm()
    const b = await registered(ctx.app)
    const calls = ctx.ai.calls.length
    expect((await b.c.get(`/api/judgments/case/${f.k.id}`)).status).toBe(404)
    expect((await b.c.post(`/api/judgments/case/${f.k.id}`, { judgment_date: gulfDay(0), result: 'lost' })).status).toBe(404)
    expect((await b.c.patch(`/api/judgments/${f.j.id}`, { result: 'lost' })).status).toBe(404)
    expect((await b.c.del(`/api/judgments/${f.j.id}`)).status).toBe(404)
    expect((await b.c.post(`/api/judgments/${f.j.id}/collections`, { collected_on: gulfDay(0), amount: 99 })).status).toBe(404)
    expect((await b.c.del(`/api/judgments/collections/${f.collection.id}`)).status).toBe(404)
    const reg = await b.c.get('/api/judgments/register')
    expect(reg.status).toBe(200)
    expect(JSON.stringify(reg.data)).not.toContain('SECRET/77')
    expect(ctx.ai.calls.length).toBe(calls)

    expect(await ctx.db.one('SELECT result FROM case_judgments WHERE id = $1', [f.j.id])).toMatchObject({ result: 'won' })
    expect(await ctx.db.query('SELECT 1 FROM case_judgments WHERE case_id = $1', [f.k.id])).toHaveLength(1)
    expect(await ctx.db.query('SELECT 1 FROM judgment_collections WHERE judgment_id = $1', [f.j.id])).toHaveLength(1)
    // Nothing landed on the other firm's calendar, and the appeal deadline stays on the right one.
    expect(await ctx.db.query('SELECT 1 FROM events e JOIN cases k ON k.id = e.case_id WHERE e.case_id = $1 AND e.org_id <> k.org_id', [f.k.id])).toHaveLength(0)
    expect(await ctx.db.query(`SELECT 1 FROM events WHERE case_id = $1 AND title LIKE 'Appeal deadline:%'`, [f.k.id])).toHaveLength(1)
  })
})

describe('settlement: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/settlement/case/${id}`)).status).toBe(401)
    expect((await anon.put(`/api/settlement/case/${id}/authority`, { position: 'receive', amount: 1 })).status).toBe(401)
    expect((await anon.post(`/api/settlement/case/${id}`, { direction: 'ours', amount: 1, made_on: gulfDay(0) })).status).toBe(401)
    expect((await anon.patch(`/api/settlement/${id}`, { amount: 2 })).status).toBe(401)
    expect((await anon.del(`/api/settlement/${id}`)).status).toBe(401)
    expect((await anon.get('/api/settlement/register')).status).toBe(401)
  })

  it('lets staff read the negotiation but not change it or see the register', async () => {
    const f = await litigationFirm()
    const staff = await join(f.owner.c, 'staff')
    expect((await staff.get(`/api/settlement/case/${f.k.id}`)).status).toBe(200)

    expect((await staff.put(`/api/settlement/case/${f.k.id}/authority`, { position: 'receive', amount: 1 })).status).toBe(403)
    expect((await staff.post(`/api/settlement/case/${f.k.id}`, { direction: 'ours', amount: 1, made_on: gulfDay(0) })).status).toBe(403)
    expect((await staff.patch(`/api/settlement/${f.offer.id}`, { status: 'accepted', responded_on: gulfDay(0), confirm_outside_authority: true })).status).toBe(403)
    expect((await staff.del(`/api/settlement/${f.offer.id}`)).status).toBe(403)
    expect((await staff.get('/api/settlement/register')).status).toBe(403)
    expect((await staff.get('/api/settlement/register?format=csv')).status).toBe(403)

    expect(await ctx.db.one('SELECT status, amount::float8 AS amount FROM settlement_offers WHERE id = $1', [f.offer.id])).toMatchObject({ status: 'open', amount: 70000 })
    expect(await ctx.db.query('SELECT 1 FROM settlement_offers WHERE case_id = $1', [f.k.id])).toHaveLength(1)

    const lawyer = await join(f.owner.c, 'lawyer')
    expect((await lawyer.get('/api/settlement/register')).status).toBe(200)
  })

  it('keeps one firm out of another firm\'s negotiation', async () => {
    const f = await litigationFirm()
    const b = await registered(ctx.app)
    expect((await b.c.get(`/api/settlement/case/${f.k.id}`)).status).toBe(404)
    expect((await b.c.put(`/api/settlement/case/${f.k.id}/authority`, { position: 'pay', amount: 1 })).status).toBe(404)
    expect((await b.c.post(`/api/settlement/case/${f.k.id}`, { direction: 'ours', amount: 1, made_on: gulfDay(0) })).status).toBe(404)
    expect((await b.c.patch(`/api/settlement/${f.offer.id}`, { status: 'withdrawn', responded_on: gulfDay(0) })).status).toBe(404)
    expect((await b.c.del(`/api/settlement/${f.offer.id}`)).status).toBe(404)
    const csv = await ctx.app.request('/api/settlement/register?format=csv&show=all', { headers: { cookie: b.c.cookie } })
    expect(csv.status).toBe(200)
    const text = await csv.text()
    expect(text).not.toContain('Confidential recovery')
    expect(text).not.toContain('Secret terms')

    expect(await ctx.db.one('SELECT status, amount::float8 AS amount FROM settlement_offers WHERE id = $1', [f.offer.id])).toMatchObject({ status: 'open', amount: 70000 })
    expect(await ctx.db.query('SELECT 1 FROM settlement_offers WHERE case_id = $1', [f.k.id])).toHaveLength(1)
  })
})
