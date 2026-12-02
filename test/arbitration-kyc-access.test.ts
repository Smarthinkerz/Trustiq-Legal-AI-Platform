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

const ORDER = `Procedural Order No. 1. The Respondent shall file its Statement of Defence by ${gulfDay(10)}. Hearing on ${gulfDay(40)}.`

// A firm with an arbitration that has a tribunal member, a timetable step and a matter document.
async function arbitrationFirm() {
  const owner = await registered(ctx.app)
  const k = (await owner.c.post('/api/cases', { title: 'Confidential construction dispute', jurisdiction: 'oman', practice_area: 'arbitration' })).data.case
  expect((await owner.c.put(`/api/arbitration/case/${k.id}`, { institution: 'ocac', institution_ref: 'OCAC/SECRET/1', our_side: 'claimant', commenced_on: gulfDay(-30) })).status).toBe(201)
  const member = (await owner.c.post(`/api/arbitration/case/${k.id}/members`, { name: 'Dr. Private Arbitrator', role: 'chair', nominated_by: 'co_arbitrators' })).data.member
  const step = (await owner.c.post(`/api/arbitration/case/${k.id}/steps`, { steps: [{ kind: 'submission', title: 'Statement of Claim', party: 'us', due_on: gulfDay(10) }] })).data.steps[0]
  const doc = (await owner.c.post('/api/documents', { title: 'Procedural order', content: ORDER, case_id: k.id })).data.document
  return { owner, k, member, step, doc }
}

describe('arbitration: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/arbitration/case/${id}`)).status).toBe(401)
    expect((await anon.put(`/api/arbitration/case/${id}`, { institution: 'ocac', our_side: 'claimant' })).status).toBe(401)
    expect((await anon.del(`/api/arbitration/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/arbitration/case/${id}/members`, { name: 'X', role: 'chair' })).status).toBe(401)
    expect((await anon.patch(`/api/arbitration/members/${id}`, { name: 'X' })).status).toBe(401)
    expect((await anon.del(`/api/arbitration/members/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/arbitration/case/${id}/steps`, { steps: [{ title: 'X', due_on: gulfDay(1) }] })).status).toBe(401)
    expect((await anon.patch(`/api/arbitration/steps/${id}`, { title: 'X' })).status).toBe(401)
    expect((await anon.del(`/api/arbitration/steps/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/arbitration/case/${id}/timetable/read`, { text: ORDER })).status).toBe(401)
  })

  it('lets staff read the arbitration but not change it or spend AI', async () => {
    const f = await arbitrationFirm()
    const staff = await join(f.owner.c, 'staff')
    const view = await staff.get(`/api/arbitration/case/${f.k.id}`)
    expect(view.status).toBe(200)
    expect(view.data.arbitration).toMatchObject({ institution_ref: 'OCAC/SECRET/1' })
    expect((await staff.get('/api/arbitration/register')).data.items).toHaveLength(1)

    expect((await staff.put(`/api/arbitration/case/${f.k.id}`, { institution: 'icc', our_side: 'respondent' })).status).toBe(403)
    expect((await staff.del(`/api/arbitration/case/${f.k.id}`)).status).toBe(403)
    expect((await staff.post(`/api/arbitration/case/${f.k.id}/members`, { name: 'Staff pick', role: 'co_arbitrator' })).status).toBe(403)
    expect((await staff.patch(`/api/arbitration/members/${f.member.id}`, { name: 'Renamed' })).status).toBe(403)
    expect((await staff.del(`/api/arbitration/members/${f.member.id}`)).status).toBe(403)
    expect((await staff.post(`/api/arbitration/case/${f.k.id}/steps`, { steps: [{ title: 'Staff step', due_on: gulfDay(5) }] })).status).toBe(403)
    expect((await staff.patch(`/api/arbitration/steps/${f.step.id}`, { due_on: gulfDay(90) })).status).toBe(403)
    expect((await staff.del(`/api/arbitration/steps/${f.step.id}`)).status).toBe(403)
    const calls = ctx.ai.calls.length
    expect((await staff.post(`/api/arbitration/case/${f.k.id}/timetable/read`, { text: ORDER })).status).toBe(403)
    expect(ctx.ai.calls.length).toBe(calls)

    // Nothing changed.
    expect(await ctx.db.one('SELECT institution FROM arbitrations WHERE case_id = $1', [f.k.id])).toMatchObject({ institution: 'ocac' })
    expect(await ctx.db.one('SELECT name FROM arbitration_members WHERE id = $1', [f.member.id])).toMatchObject({ name: 'Dr. Private Arbitrator' })
    expect(await ctx.db.one(`SELECT to_char(due_on, 'YYYY-MM-DD') AS d FROM arbitration_steps WHERE id = $1`, [f.step.id])).toMatchObject({ d: gulfDay(10) })
    expect(await ctx.db.query('SELECT 1 FROM arbitration_steps WHERE case_id = $1', [f.k.id])).toHaveLength(1)
    expect(await ctx.db.query('SELECT 1 FROM arbitration_members WHERE case_id = $1', [f.k.id])).toHaveLength(1)

    // A lawyer can.
    const lawyer = await join(f.owner.c, 'lawyer')
    expect((await lawyer.patch(`/api/arbitration/steps/${f.step.id}`, { notes: 'Draft ready' })).status).toBe(200)
  })

  it('keeps one firm out of another firm\'s arbitration, with no AI spend', async () => {
    const f = await arbitrationFirm()
    const other = await registered(ctx.app)
    expect((await other.c.get(`/api/arbitration/case/${f.k.id}`)).status).toBe(404)
    expect((await other.c.put(`/api/arbitration/case/${f.k.id}`, { institution: 'icc', our_side: 'respondent' })).status).toBe(404)
    expect((await other.c.del(`/api/arbitration/case/${f.k.id}`)).status).toBe(404)
    expect((await other.c.post(`/api/arbitration/case/${f.k.id}/members`, { name: 'Intruder', role: 'co_arbitrator' })).status).toBe(404)
    expect((await other.c.del(`/api/arbitration/members/${f.member.id}`)).status).toBe(404)
    expect((await other.c.post(`/api/arbitration/case/${f.k.id}/steps`, { steps: [{ title: 'Intruder step', due_on: gulfDay(5) }] })).status).toBe(404)
    expect((await other.c.patch(`/api/arbitration/steps/${f.step.id}`, { due_on: gulfDay(90) })).status).toBe(404)

    const reg = await other.c.get('/api/arbitration/register?show=all')
    expect(reg.status).toBe(200)
    expect(reg.data.items).toEqual([])
    const csv = await other.c.get('/api/arbitration/register?format=csv&show=all')
    expect(String(csv.data)).not.toContain('OCAC/SECRET/1')

    const calls = ctx.ai.calls.length
    expect((await other.c.post(`/api/arbitration/case/${f.k.id}/timetable/read`, { text: ORDER })).status).toBe(404)
    // Its own arbitration cannot read the first firm's document either.
    const own = (await other.c.post('/api/cases', { title: 'Own arbitration', jurisdiction: 'oman' })).data.case
    await other.c.put(`/api/arbitration/case/${own.id}`, { institution: 'ocac', our_side: 'claimant' })
    expect((await other.c.post(`/api/arbitration/case/${own.id}/timetable/read`, { document_id: f.doc.id })).status).toBe(400)
    expect(ctx.ai.calls.length).toBe(calls)

    expect(await ctx.db.one('SELECT institution FROM arbitrations WHERE case_id = $1', [f.k.id])).toMatchObject({ institution: 'ocac' })
    expect(await ctx.db.query('SELECT 1 FROM arbitration_steps WHERE case_id = $1', [f.k.id])).toHaveLength(1)
    expect(await ctx.db.query('SELECT 1 FROM arbitration_members WHERE case_id = $1', [f.k.id])).toHaveLength(1)
  })
})

const COMPLETE = {
  identity_verified: true, identity_method: 'in_person', nationality: 'Omani', residence_country: 'Oman', occupation: 'Trading',
  purpose: 'Commercial lease dispute', source_of_funds: 'Salary', sanctions_checked_on: gulfDay(-1), sanctions_lists: 'UN, OFAC'
}

describe('client due diligence: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/kyc/client/${id}`)).status).toBe(401)
    expect((await anon.put(`/api/kyc/client/${id}`, COMPLETE)).status).toBe(401)
    expect((await anon.post(`/api/kyc/client/${id}/decision`, { decision: 'approved' })).status).toBe(401)
    expect((await anon.get('/api/kyc/register')).status).toBe(401)
    expect((await anon.get('/api/kyc/register?format=csv')).status).toBe(401)
  })

  it('lets staff and lawyers fill in due diligence but only partners decide, and keeps the register from staff', async () => {
    const owner = await registered(ctx.app)
    const cl = (await owner.c.post('/api/clients', { name: 'Private Individual' })).data.client
    const staff = await join(owner.c, 'staff')
    const lawyer = await join(owner.c, 'lawyer')

    expect((await staff.put(`/api/kyc/client/${cl.id}`, COMPLETE)).status).toBe(200)
    expect((await staff.get(`/api/kyc/client/${cl.id}`)).data.status).toBe('in_progress')
    expect((await staff.post(`/api/kyc/client/${cl.id}/decision`, { decision: 'approved' })).status).toBe(403)
    expect((await lawyer.post(`/api/kyc/client/${cl.id}/decision`, { decision: 'approved' })).status).toBe(403)
    expect((await lawyer.post(`/api/kyc/client/${cl.id}/decision`, { decision: 'rejected', note: 'x' })).status).toBe(403)
    expect(await ctx.db.one('SELECT status, decided_by FROM client_kyc WHERE client_id = $1', [cl.id])).toMatchObject({ status: 'in_progress', decided_by: null })

    expect((await staff.get('/api/kyc/register')).status).toBe(403)
    expect((await staff.get('/api/kyc/register?format=csv')).status).toBe(403)
    expect((await lawyer.get('/api/kyc/register')).data.items).toHaveLength(1)

    const approved = await owner.c.post(`/api/kyc/client/${cl.id}/decision`, { decision: 'approved' })
    expect(approved.status).toBe(200)
    expect(approved.data.status).toBe('approved')
    // A later change by staff reopens the file for a partner to approve again.
    expect((await staff.put(`/api/kyc/client/${cl.id}`, { ...COMPLETE, occupation: 'Engineer' })).data).toMatchObject({ status: 'in_progress', kyc: { decided_at: null } })
  })

  it('keeps one firm out of another firm\'s due diligence', async () => {
    const a = await registered(ctx.app)
    const cl = (await a.c.post('/api/clients', { name: 'Hidden Client LLC', kind: 'company' })).data.client
    await a.c.put(`/api/kyc/client/${cl.id}`, { ...COMPLETE, beneficial_owners: [{ name: 'Secret Owner', ownership_pct: 100 }] })
    const b = await registered(ctx.app)
    expect((await b.c.get(`/api/kyc/client/${cl.id}`)).status).toBe(404)
    expect((await b.c.put(`/api/kyc/client/${cl.id}`, { ...COMPLETE, occupation: 'Changed' })).status).toBe(404)
    expect((await b.c.post(`/api/kyc/client/${cl.id}/decision`, { decision: 'rejected', note: 'x' })).status).toBe(404)
    const csv = await ctx.app.request('/api/kyc/register?format=csv', { headers: { cookie: b.c.cookie } })
    const text = await csv.text()
    expect(text).not.toContain('Hidden Client')
    expect(text).not.toContain('Secret Owner')
    expect(await ctx.db.one('SELECT occupation, status FROM client_kyc WHERE client_id = $1', [cl.id])).toMatchObject({ occupation: 'Trading', status: 'in_progress' })
  })
})
