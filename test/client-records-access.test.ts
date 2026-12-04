import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

type Client = ReturnType<typeof client>

async function join(owner: Client, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return c
}

const gulfDay = (offset: number) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Muscat' }).format(new Date())
  return new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86400_000).toISOString().slice(0, 10)
}

// A firm with one company client, a matter, a power of attorney, an original held in custody and a corporate record.
async function firmRecords(c: Client) {
  const { data: { client: co } } = await c.post('/api/clients', { name: `Al Noor Trading LLC ${crypto.randomUUID().slice(0, 4)}`, kind: 'company' })
  const { data: { case: k } } = await c.post('/api/cases', { title: 'Supply contract claim', jurisdiction: 'oman', client_id: co.id })
  const { data: { document } } = await c.post('/api/documents', { title: 'Power of attorney', content: 'General power of attorney number 118/2026 issued by the Notary Public, Muscat, valid until 2027-01-09.' })
  const poa = await c.post('/api/credentials', { client_id: co.id, kind: 'power_of_attorney', number: 'POA-118', expires_on: gulfDay(200) })
  expect(poa.status).toBe(201)
  const orig = await c.post('/api/originals', { client_id: co.id, case_id: k.id, received_on: gulfDay(-5), location: 'Safe A', items: [{ kind: 'cheque', description: 'Original security cheque', amount: 5000 }] })
  expect(orig.status).toBe(201)
  expect((await c.put(`/api/corporate/client/${co.id}`, { legal_form: 'llc', cr_number: '1234567', total_shares: 100 })).status).toBe(200)
  const person = await c.post(`/api/corporate/client/${co.id}/people`, { name: 'Salim Al Harthy', role: 'shareholder', shares: 60 })
  expect(person.status).toBe(201)
  const ob = await c.post(`/api/corporate/client/${co.id}/obligations`, { kind: 'agm', due_on: gulfDay(20), recurs_yearly: true })
  expect(ob.status).toBe(201)
  return { co, k, document, credential: poa.data.credential, original: orig.data.items[0], person: person.data.person, obligation: ob.data.obligation }
}

describe('powers of attorney, originals and corporate records: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    const calls: Promise<{ status: number }>[] = [
      anon.get('/api/credentials'), anon.get(`/api/credentials/case/${id}`), anon.post('/api/credentials', {}), anon.patch(`/api/credentials/${id}`, {}),
      anon.post(`/api/credentials/${id}/revoke`, {}), anon.del(`/api/credentials/${id}`), anon.post('/api/credentials/extract', { document_id: id }),
      anon.get(`/api/originals?client_id=${id}`), anon.post('/api/originals', {}), anon.patch(`/api/originals/${id}`, {}), anon.post(`/api/originals/${id}/move`, {}),
      anon.post('/api/originals/return', {}), anon.del(`/api/originals/${id}`), anon.get(`/api/originals/receipt?ids=${id}`), anon.get('/api/originals/register'),
      anon.get(`/api/corporate/client/${id}`), anon.put(`/api/corporate/client/${id}`, {}), anon.post(`/api/corporate/client/${id}/people`, {}),
      anon.patch(`/api/corporate/people/${id}`, {}), anon.del(`/api/corporate/people/${id}`), anon.post(`/api/corporate/client/${id}/obligations`, {}),
      anon.patch(`/api/corporate/obligations/${id}`, {}), anon.post(`/api/corporate/obligations/${id}/done`, {}), anon.del(`/api/corporate/obligations/${id}`),
      anon.get(`/api/corporate/client/${id}/register`), anon.get('/api/corporate/register')
    ]
    for (const r of await Promise.all(calls)) expect(r.status).toBe(401)
  })

  it('lets staff keep the records but not revoke or delete them', async () => {
    const owner = await registered(ctx.app)
    const r = await firmRecords(owner.c)
    const staff = await join(owner.c, 'staff')

    // Powers of attorney: staff record and update, only lawyers and up revoke or delete.
    expect((await staff.get(`/api/credentials?client_id=${r.co.id}`)).data.items).toHaveLength(1)
    expect((await staff.post('/api/credentials', { client_id: r.co.id, kind: 'civil_id', number: '12345678', expires_on: gulfDay(90) })).status).toBe(201)
    expect((await staff.patch(`/api/credentials/${r.credential.id}`, { scope: 'All courts' })).status).toBe(200)
    expect((await staff.post(`/api/credentials/${r.credential.id}/revoke`, {})).status).toBe(403)
    expect((await staff.del(`/api/credentials/${r.credential.id}`)).status).toBe(403)
    expect(await ctx.db.one('SELECT revoked_at FROM client_credentials WHERE id = $1', [r.credential.id])).toEqual({ revoked_at: null })

    // Originals: staff receive, move and hand back; only owners and admins delete from the custody register.
    expect((await staff.get('/api/originals/register')).data.items).toHaveLength(1)
    expect((await staff.post(`/api/originals/${r.original.id}/move`, { action: 'moved', on_date: gulfDay(0), location: 'Safe B' })).status).toBe(200)
    expect((await staff.del(`/api/originals/${r.original.id}`)).status).toBe(403)
    const lawyer = await join(owner.c, 'lawyer')
    expect((await lawyer.del(`/api/originals/${r.original.id}`)).status).toBe(403)
    expect(await ctx.db.one('SELECT location FROM client_originals WHERE id = $1', [r.original.id])).toEqual({ location: 'Safe B' })

    // Corporate record: staff update the profile, people and filings; only lawyers and up delete.
    expect((await staff.patch(`/api/corporate/people/${r.person.id}`, { shares: 70 })).status).toBe(200)
    expect((await staff.patch(`/api/corporate/obligations/${r.obligation.id}`, { title: 'Annual general meeting' })).status).toBe(200)
    expect((await staff.del(`/api/corporate/people/${r.person.id}`)).status).toBe(403)
    expect((await staff.del(`/api/corporate/obligations/${r.obligation.id}`)).status).toBe(403)
    expect(await ctx.db.one('SELECT 1 AS ok FROM corporate_people WHERE id = $1', [r.person.id])).toEqual({ ok: 1 })
    expect(await ctx.db.one('SELECT 1 AS ok FROM corporate_obligations WHERE id = $1', [r.obligation.id])).toEqual({ ok: 1 })
  })

  it('keeps every record inside its own firm', async () => {
    const x = await registered(ctx.app)
    const y = await registered(ctx.app)
    const r = await firmRecords(x.c)
    const aiCalls = ctx.ai.calls.length

    // Powers of attorney.
    expect((await y.c.get(`/api/credentials?client_id=${r.co.id}`)).data.items).toEqual([])
    expect((await y.c.get('/api/credentials?attention=true')).data.items).toEqual([])
    expect((await y.c.post(`/api/credentials/${r.credential.id}/revoke`, {})).status).toBe(404)
    expect((await y.c.del(`/api/credentials/${r.credential.id}`)).status).toBe(404)
    expect((await y.c.post('/api/credentials/extract', { document_id: r.document.id })).status).toBe(404)
    const own = (await y.c.post('/api/clients', { name: 'Other firm client' })).data.client
    expect((await y.c.post('/api/credentials', { client_id: own.id, kind: 'power_of_attorney', all_cases: false, case_ids: [r.k.id] })).status).toBe(400)
    expect((await y.c.post('/api/credentials', { client_id: own.id, kind: 'power_of_attorney', document_id: r.document.id })).status).toBe(400)
    expect((await y.c.post('/api/credentials', { client_id: own.id, kind: 'power_of_attorney', replaces: r.credential.id })).status).toBe(400)
    expect(await ctx.db.one('SELECT revoked_at, replaced_by FROM client_credentials WHERE id = $1', [r.credential.id])).toEqual({ revoked_at: null, replaced_by: null })
    expect(ctx.ai.calls.length).toBe(aiCalls)

    // Originals.
    expect((await y.c.get(`/api/originals?client_id=${r.co.id}`)).data.items).toEqual([])
    expect((await y.c.get('/api/originals/register')).data.items).toEqual([])
    expect((await y.c.post('/api/originals', { client_id: r.co.id, received_on: gulfDay(0), items: [{ description: 'Planted original' }] })).status).toBe(404)
    expect((await y.c.post('/api/originals', { client_id: own.id, case_id: r.k.id, received_on: gulfDay(0), items: [{ description: 'Planted original' }] })).status).toBe(400)
    expect((await y.c.patch(`/api/originals/${r.original.id}`, { location: 'Elsewhere' })).status).toBe(404)
    expect((await y.c.post(`/api/originals/${r.original.id}/move`, { action: 'returned', on_date: gulfDay(0), party: 'Someone' })).status).toBe(404)
    expect((await y.c.post('/api/originals/return', { ids: [r.original.id], on_date: gulfDay(0), party: 'Someone' })).status).toBe(404)
    expect((await y.c.get(`/api/originals/receipt?ids=${r.original.id}`)).status).toBe(404)
    expect((await y.c.del(`/api/originals/${r.original.id}`)).status).toBe(404)
    expect(await ctx.db.one('SELECT status, location FROM client_originals WHERE id = $1', [r.original.id])).toEqual({ status: 'held', location: 'Safe A' })
    expect(await ctx.db.query('SELECT 1 FROM original_movements WHERE original_id = $1', [r.original.id])).toHaveLength(1)

    // Corporate record.
    expect((await y.c.get(`/api/corporate/client/${r.co.id}`)).status).toBe(404)
    expect((await y.c.put(`/api/corporate/client/${r.co.id}`, { legal_form: 'llc', cr_number: '999' })).status).toBe(404)
    expect((await y.c.post(`/api/corporate/client/${r.co.id}/people`, { name: 'Planted director', role: 'director' })).status).toBe(404)
    expect((await y.c.del(`/api/corporate/people/${r.person.id}`)).status).toBe(404)
    expect((await y.c.post(`/api/corporate/client/${r.co.id}/obligations`, { kind: 'agm', due_on: gulfDay(5) })).status).toBe(404)
    expect((await y.c.patch(`/api/corporate/obligations/${r.obligation.id}`, { due_on: gulfDay(1) })).status).toBe(404)
    expect((await y.c.post(`/api/corporate/obligations/${r.obligation.id}/done`, { done_on: gulfDay(0) })).status).toBe(404)
    expect((await y.c.del(`/api/corporate/obligations/${r.obligation.id}`)).status).toBe(404)
    expect((await y.c.get(`/api/corporate/client/${r.co.id}/register`)).status).toBe(404)
    expect((await y.c.get('/api/corporate/register?show=all')).data.items).toEqual([])
    expect(await ctx.db.one(`SELECT cr_number FROM corporate_profiles WHERE client_id = $1`, [r.co.id])).toEqual({ cr_number: '1234567' })
    expect(await ctx.db.query('SELECT name FROM corporate_people WHERE client_id = $1', [r.co.id])).toEqual([{ name: 'Salim Al Harthy' }])
    expect(await ctx.db.one(`SELECT to_char(due_on, 'YYYY-MM-DD') AS due_on, done_on FROM corporate_obligations WHERE id = $1`, [r.obligation.id])).toEqual({ due_on: gulfDay(20), done_on: null })
    expect(await ctx.db.one('SELECT completed_at FROM events WHERE id = $1', [r.obligation.event_id])).toEqual({ completed_at: null })
  })
})
