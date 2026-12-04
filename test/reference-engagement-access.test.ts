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

const TERMS = {
  scope: '1. Review the lease and advise on termination.', fee_arrangement: 'fixed', currency: 'OMR', fixed_fee: 1500,
  retainer_amount: 500, payment_terms_days: 15, vat_rate: 5, law: 'oman'
}

// A firm with a glossary term, a clause, a holiday and a matter with an engagement letter.
async function firm() {
  const owner = await registered(ctx.app)
  const term = (await owner.c.post('/api/glossary', { term_en: 'Secret Lessee', term_ar: 'المستأجر' })).data.term
  const clause = (await owner.c.post('/api/clauses', { title: 'Private indemnity wording', body_en: 'The Client shall indemnify the Firm against all losses.' })).data.clause
  const holiday = (await owner.c.post('/api/deadlines/holidays', { date: gulfDay(20), name: 'Firm retreat day', jurisdiction: null })).data.holiday
  const cl = (await owner.c.post('/api/clients', { name: 'Hidden Trading LLC', kind: 'company' })).data.client
  const k = (await owner.c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman', client_id: cl.id })).data.case
  const letter = await owner.c.post(`/api/engagements/case/${k.id}`, { language: 'en', terms: TERMS })
  expect(letter.status).toBe(201)
  expect([term, clause, holiday].every(Boolean)).toBe(true)
  return { owner, term, clause, holiday, k }
}

describe('glossary, clause library and holidays: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get('/api/glossary')).status).toBe(401)
    expect((await anon.post('/api/glossary', { term_en: 'A', term_ar: 'ب' })).status).toBe(401)
    expect((await anon.post('/api/glossary/import', { text: 'A = ب' })).status).toBe(401)
    expect((await anon.patch(`/api/glossary/${id}`, { note: 'x' })).status).toBe(401)
    expect((await anon.del(`/api/glossary/${id}`)).status).toBe(401)
    expect((await anon.get('/api/clauses')).status).toBe(401)
    expect((await anon.post('/api/clauses', { title: 'Anon', body_en: 'Text' })).status).toBe(401)
    expect((await anon.patch(`/api/clauses/${id}`, { title: 'Anon' })).status).toBe(401)
    expect((await anon.del(`/api/clauses/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/clauses/${id}/used`)).status).toBe(401)
    expect((await anon.post(`/api/clauses/${id}/translate`, { to: 'ar' })).status).toBe(401)
    expect((await anon.post('/api/deadlines/calculate', { start: gulfDay(0), amount: 10, unit: 'days', jurisdiction: 'oman' })).status).toBe(401)
    expect((await anon.get('/api/deadlines/holidays')).status).toBe(401)
    expect((await anon.post('/api/deadlines/holidays', { date: gulfDay(1), name: 'X' })).status).toBe(401)
    expect((await anon.del(`/api/deadlines/holidays/${id}`)).status).toBe(401)
  })

  it('lets staff use the firm\'s glossary, clauses and holidays but not change them or spend AI', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    expect((await staff.get('/api/glossary')).data.items).toHaveLength(1)
    expect((await staff.get('/api/clauses')).data.items).toHaveLength(1)
    expect((await staff.get('/api/deadlines/holidays')).data.items).toHaveLength(1)
    expect((await staff.post(`/api/clauses/${f.clause.id}/used`)).status).toBe(200)

    const calls = ctx.ai.calls.length
    expect((await staff.post('/api/glossary', { term_en: 'Staff term', term_ar: 'مصطلح' })).status).toBe(403)
    expect((await staff.post('/api/glossary/import', { text: 'Staff = موظف' })).status).toBe(403)
    expect((await staff.patch(`/api/glossary/${f.term.id}`, { note: 'changed' })).status).toBe(403)
    expect((await staff.del(`/api/glossary/${f.term.id}`)).status).toBe(403)
    expect((await staff.post('/api/clauses', { title: 'Staff clause', body_en: 'Text by staff.' })).status).toBe(403)
    expect((await staff.patch(`/api/clauses/${f.clause.id}`, { title: 'Renamed' })).status).toBe(403)
    expect((await staff.del(`/api/clauses/${f.clause.id}`)).status).toBe(403)
    expect((await staff.post(`/api/clauses/${f.clause.id}/translate`, { to: 'ar' })).status).toBe(403)
    expect((await staff.post('/api/deadlines/holidays', { date: gulfDay(30), name: 'Staff day off' })).status).toBe(403)
    expect((await staff.del(`/api/deadlines/holidays/${f.holiday.id}`)).status).toBe(403)
    expect(ctx.ai.calls.length).toBe(calls)

    expect(await ctx.db.one('SELECT term_en, note FROM glossary_terms WHERE id = $1', [f.term.id])).toMatchObject({ term_en: 'Secret Lessee', note: null })
    expect(await ctx.db.one('SELECT title FROM clauses WHERE id = $1', [f.clause.id])).toMatchObject({ title: 'Private indemnity wording' })
    expect(await ctx.db.query('SELECT 1 FROM org_holidays WHERE id = $1', [f.holiday.id])).toHaveLength(1)
  })

  it('keeps one firm out of another firm\'s glossary, clauses and holidays', async () => {
    const f = await firm()
    const b = await registered(ctx.app)
    const calls = ctx.ai.calls.length
    expect(JSON.stringify((await b.c.get('/api/glossary')).data)).not.toContain('Secret Lessee')
    expect(JSON.stringify((await b.c.get('/api/clauses')).data)).not.toContain('Private indemnity')
    expect(JSON.stringify((await b.c.get('/api/deadlines/holidays')).data)).not.toContain('Firm retreat')
    expect((await b.c.patch(`/api/glossary/${f.term.id}`, { note: 'changed' })).status).toBe(404)
    expect((await b.c.del(`/api/glossary/${f.term.id}`)).status).toBe(404)
    expect((await b.c.patch(`/api/clauses/${f.clause.id}`, { title: 'Renamed' })).status).toBe(404)
    expect((await b.c.del(`/api/clauses/${f.clause.id}`)).status).toBe(404)
    expect((await b.c.post(`/api/clauses/${f.clause.id}/used`)).status).toBe(404)
    expect((await b.c.post(`/api/clauses/${f.clause.id}/translate`, { to: 'ar' })).status).toBe(404)
    expect((await b.c.del(`/api/deadlines/holidays/${f.holiday.id}`)).status).toBe(404)
    // Another firm's holiday does not move this firm's deadlines.
    const calc = await b.c.post('/api/deadlines/calculate', { start: gulfDay(10), amount: 10, unit: 'days', jurisdiction: 'oman', roll_forward: true })
    expect(calc.status).toBe(200)
    expect(JSON.stringify(calc.data)).not.toContain('Firm retreat')
    expect(ctx.ai.calls.length).toBe(calls)

    expect(await ctx.db.one('SELECT term_en, note FROM glossary_terms WHERE id = $1', [f.term.id])).toMatchObject({ term_en: 'Secret Lessee', note: null })
    expect(await ctx.db.one('SELECT title, usage_count FROM clauses WHERE id = $1', [f.clause.id])).toMatchObject({ title: 'Private indemnity wording', usage_count: 0 })
    expect(await ctx.db.query('SELECT 1 FROM org_holidays WHERE id = $1', [f.holiday.id])).toHaveLength(1)
  })
})

describe('engagement letters: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/engagements/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/engagements/case/${id}`, { terms: TERMS })).status).toBe(401)
    expect((await anon.post(`/api/engagements/case/${id}/scope`, { language: 'en' })).status).toBe(401)
  })

  it('lets staff see a matter\'s letters but not prepare one, change fee terms or spend AI', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    const view = await staff.get(`/api/engagements/case/${f.k.id}`)
    expect(view.status).toBe(200)
    expect(view.data.letters).toHaveLength(1)

    const calls = ctx.ai.calls.length
    expect((await staff.post(`/api/engagements/case/${f.k.id}`, { terms: { ...TERMS, fixed_fee: 1 } })).status).toBe(403)
    expect((await staff.post(`/api/engagements/case/${f.k.id}/scope`, { language: 'en' })).status).toBe(403)
    expect(ctx.ai.calls.length).toBe(calls)
    expect(await ctx.db.query('SELECT 1 FROM engagement_letters WHERE case_id = $1', [f.k.id])).toHaveLength(1)
    expect(await ctx.db.one('SELECT fee_amount::float8 AS fee FROM cases WHERE id = $1', [f.k.id])).toMatchObject({ fee: 1500 })
  })

  it('keeps one firm out of another firm\'s engagement letters', async () => {
    const f = await firm()
    const b = await registered(ctx.app)
    const calls = ctx.ai.calls.length
    expect((await b.c.get(`/api/engagements/case/${f.k.id}`)).status).toBe(404)
    expect((await b.c.post(`/api/engagements/case/${f.k.id}`, { terms: { ...TERMS, fixed_fee: 1 } })).status).toBe(404)
    expect((await b.c.post(`/api/engagements/case/${f.k.id}/scope`, { language: 'en' })).status).toBe(404)
    expect(ctx.ai.calls.length).toBe(calls)
    expect(await ctx.db.query('SELECT 1 FROM engagement_letters WHERE case_id = $1', [f.k.id])).toHaveLength(1)
    expect(await ctx.db.one('SELECT fee_amount::float8 AS fee FROM cases WHERE id = $1', [f.k.id])).toMatchObject({ fee: 1500 })
  })
})
