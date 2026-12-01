import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const muscatToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Muscat' })

// A firm with an owner plus one member of each other role, all signed in.
async function firm() {
  const owner = await registered(ctx.app)
  const join = async (role: 'admin' | 'lawyer' | 'staff') => {
    const inv = await owner.c.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
    expect(inv.status).toBe(201)
    const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
    const c = client(ctx.app)
    const r = await c.post('/api/auth/accept-invite', { token, name: `${role} person`, password: 'Str0ngPassw0rd' })
    expect(r.status).toBe(201)
    return { c, id: r.data.user.id as string }
  }
  return { owner, admin: await join('admin'), lawyer: await join('lawyer'), staff: await join('staff') }
}

describe('closing a matter: who can do what', () => {
  it('requires sign in', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/closing/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/closing/case/${id}`, { outcome: 'settled' })).status).toBe(401)
    expect((await anon.get('/api/closing/retention')).status).toBe(401)
    expect((await anon.put('/api/closing/settings', { retention_years: 5 })).status).toBe(401)
  })

  it('lets staff read the checklist but keeps closing, the register and retention settings to the right roles', async () => {
    const f = await firm()
    const { data: { case: k } } = await f.owner.c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman' })

    expect((await f.staff.c.get(`/api/closing/case/${k.id}`)).status).toBe(200)
    expect((await f.staff.c.post(`/api/closing/case/${k.id}`, { outcome: 'settled', override: true })).status).toBe(403)
    expect((await f.staff.c.get('/api/closing/retention')).status).toBe(403)
    for (const m of [f.staff, f.lawyer]) expect((await m.c.put('/api/closing/settings', { retention_years: 2 })).status).toBe(403)
    expect((await f.owner.c.get(`/api/closing/case/${k.id}`)).data.retention_years).toBe(10)
    expect((await f.owner.c.get(`/api/cases/${k.id}`)).data.case.status).not.toBe('closed')

    expect((await f.admin.c.put('/api/closing/settings', { retention_years: 7 })).status).toBe(200)
    const closed = await f.lawyer.c.post(`/api/closing/case/${k.id}`, { outcome: 'settled', override: true })
    expect(closed.status).toBe(200)
    expect(closed.data.case.status).toBe('closed')
    expect((await f.lawyer.c.get('/api/closing/retention?show=all')).data.items.map((i: any) => i.id)).toContain(k.id)
  })

  it('never shows or closes another firm\'s matter', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const { data: { case: open } } = await a.c.post('/api/cases', { title: 'Open matter of firm A', jurisdiction: 'uae' })
    const { data: { case: done } } = await a.c.post('/api/cases', { title: 'Closed matter of firm A', jurisdiction: 'uae' })
    expect((await a.c.post(`/api/closing/case/${done.id}`, { outcome: 'won', override: true, retain_until: muscatToday() })).status).toBe(200)

    const peek = await b.c.get(`/api/closing/case/${open.id}`)
    expect(peek.status).toBe(404)
    expect(JSON.stringify(peek.data)).not.toContain('Open matter of firm A')
    expect((await b.c.post(`/api/closing/case/${open.id}`, { outcome: 'settled', override: true })).status).toBe(404)
    expect((await a.c.get(`/api/cases/${open.id}`)).data.case.status).not.toBe('closed')

    const reg = await b.c.get('/api/closing/retention?show=all')
    expect(reg.status).toBe(200)
    expect(reg.data.items).toEqual([])
    const csv = await b.c.get('/api/closing/retention?show=all&format=csv')
    expect(csv.data).not.toContain('Closed matter of firm A')
    // Firm A's own register still lists it.
    expect((await a.c.get('/api/closing/retention?show=all')).data.items.map((i: any) => i.id)).toContain(done.id)
  })
})

describe('expert referrals: who can do what', () => {
  const referral = { expert_name: 'Eng. Salim Al Harthy', expert_type: 'engineering', referral_date: '2026-11-01' }

  it('requires sign in', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/experts/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/experts/case/${id}`, referral)).status).toBe(401)
    expect((await anon.patch(`/api/experts/${id}`, { notes: 'x' })).status).toBe(401)
    expect((await anon.del(`/api/experts/${id}`)).status).toBe(401)
    expect((await anon.get('/api/experts/register')).status).toBe(401)
  })

  it('lets staff read referrals but not create, change or delete them', async () => {
    const f = await firm()
    const { data: { case: k } } = await f.owner.c.post('/api/cases', { title: 'Construction claim', jurisdiction: 'oman' })
    const made = await f.lawyer.c.post(`/api/experts/case/${k.id}`, referral)
    expect(made.status).toBe(201)
    const id = made.data.referral.id

    expect((await f.staff.c.post(`/api/experts/case/${k.id}`, referral)).status).toBe(403)
    expect((await f.staff.c.patch(`/api/experts/${id}`, { expert_name: 'Changed by staff' })).status).toBe(403)
    expect((await f.staff.c.del(`/api/experts/${id}`)).status).toBe(403)

    const list = await f.staff.c.get(`/api/experts/case/${k.id}`)
    expect(list.status).toBe(200)
    expect(list.data.items).toHaveLength(1)
    expect(list.data.items[0].expert_name).toBe('Eng. Salim Al Harthy')
    expect((await f.staff.c.get('/api/experts/register')).data.items.map((r: any) => r.id)).toEqual([id])
  })

  it('never shows, changes or deletes another firm\'s referral', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const { data: { case: k } } = await a.c.post('/api/cases', { title: 'Firm A claim', jurisdiction: 'uae' })
    const { data: { referral: r } } = await a.c.post(`/api/experts/case/${k.id}`, { ...referral, scope: 'Secret scope of firm A' })

    const peek = await b.c.get(`/api/experts/case/${k.id}`)
    expect(peek.status).toBe(404)
    expect(JSON.stringify(peek.data)).not.toContain('Secret scope of firm A')
    expect((await b.c.post(`/api/experts/case/${k.id}`, referral)).status).toBe(404)
    expect((await b.c.patch(`/api/experts/${r.id}`, { expert_name: 'Changed by firm B' })).status).toBe(404)
    expect((await b.c.del(`/api/experts/${r.id}`)).status).toBe(404)

    const reg = await b.c.get('/api/experts/register?show=all')
    expect(reg.data.items).toEqual([])
    expect((await b.c.get('/api/experts/register?show=all&format=csv')).data).not.toContain('Firm A claim')

    const still = (await a.c.get(`/api/experts/case/${k.id}`)).data.items
    expect(still).toHaveLength(1)
    expect(still[0]).toMatchObject({ id: r.id, expert_name: 'Eng. Salim Al Harthy', scope: 'Secret scope of firm A' })
  })

  it('refuses a report document from another firm or another matter', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const { data: { case: k } } = await a.c.post('/api/cases', { title: 'Firm A claim', jurisdiction: 'uae' })
    const { data: { case: other } } = await a.c.post('/api/cases', { title: 'Another firm A matter', jurisdiction: 'uae' })
    const { data: { referral: r } } = await a.c.post(`/api/experts/case/${k.id}`, referral)

    const foreign = await b.c.post('/api/documents', { title: 'Firm B report', content: 'Report text of firm B.' })
    expect(foreign.status).toBe(201)
    const elsewhere = await a.c.post('/api/documents', { title: 'Report on another matter', content: 'Report text.', case_id: other.id })
    expect(elsewhere.status).toBe(201)
    for (const doc of [foreign.data.document, elsewhere.data.document]) {
      const res = await a.c.patch(`/api/experts/${r.id}`, { report_filed_on: '2026-11-20', report_document_id: doc.id })
      expect(res.status).toBe(400)
    }
    expect((await a.c.get(`/api/experts/case/${k.id}`)).data.items[0]).toMatchObject({ report_document_id: null, report_filed_on: null })
  })
})
