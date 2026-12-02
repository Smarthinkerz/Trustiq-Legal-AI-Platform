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

const chequeBase = { drawer: 'Harbor Builders LLC', bank: 'Bank Muscat', amount: '4000', cheque_date: gulfDay(-30) }
const leaseBase = { property: 'Unit 12, Qurum Heights', use: 'commercial', counterparty: 'Qurum Retail LLC', annual_rent: '12000', frequency: 'quarterly', notice_days: '60' }

// A firm with a matter that has a returned cheque and a client with an active lease.
async function firm() {
  const owner = await registered(ctx.app)
  const cl = (await owner.c.post('/api/clients', { kind: 'company', name: 'Confidential Holdings LLC' })).data.client
  const k = (await owner.c.post('/api/cases', { title: 'Cheque recovery claim', jurisdiction: 'oman', client_id: cl.id })).data.case
  const cheque = (await owner.c.post(`/api/cheques/case/${k.id}`, { ...chequeBase, cheque_no: '777001', returned_on: gulfDay(-10), return_reason: 'insufficient_funds' })).data.cheque
  expect(cheque).toBeTruthy()
  const lease = (await owner.c.post(`/api/leases/client/${cl.id}`, { ...leaseBase, starts_on: gulfDay(-100), ends_on: gulfDay(200) })).data.lease
  expect(lease).toBeTruthy()
  return { owner, cl, k, cheque, lease }
}

describe('returned cheques: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/cheques/case/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/cheques/case/${id}`, { ...chequeBase, cheque_no: '1' })).status).toBe(401)
    expect((await anon.patch(`/api/cheques/${id}`, { written_off: true })).status).toBe(401)
    expect((await anon.post(`/api/cheques/${id}/recovered`, { amount: '1', on: gulfDay(0) })).status).toBe(401)
    expect((await anon.del(`/api/cheques/${id}`)).status).toBe(401)
    expect((await anon.get(`/api/cheques/case/${id}/demand?drawer=x`)).status).toBe(401)
  })

  it('lets staff record cheques but only lawyers and above delete them', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    expect((await staff.get(`/api/cheques/case/${f.k.id}`)).status).toBe(200)
    expect((await staff.post(`/api/cheques/${f.cheque.id}/recovered`, { amount: '500', on: gulfDay(0) })).status).toBe(200)
    expect((await staff.del(`/api/cheques/${f.cheque.id}`)).status).toBe(403)
    expect(await ctx.db.one('SELECT 1 AS ok FROM case_cheques WHERE id = $1', [f.cheque.id])).toBeTruthy()
    const lawyer = await join(f.owner.c, 'lawyer')
    expect((await lawyer.del(`/api/cheques/${f.cheque.id}`)).status).toBe(200)
  })

  it('keeps one firm out of another firm\'s cheques', async () => {
    const f = await firm()
    const other = await registered(ctx.app)
    expect((await other.c.post(`/api/cheques/${f.cheque.id}/recovered`, { amount: '100', on: gulfDay(0) })).status).toBe(404)
    expect((await other.c.del(`/api/cheques/${f.cheque.id}`)).status).toBe(404)
    const demand = await other.c.get(`/api/cheques/case/${f.k.id}/demand?drawer=${encodeURIComponent(chequeBase.drawer)}`)
    expect(demand.status).toBe(404)
    const reg = await other.c.get('/api/cheques/register?show=all')
    expect(reg.status).toBe(200)
    expect(reg.data.items).toEqual([])
    const csv = await other.c.get('/api/cheques/register?format=csv&show=all')
    expect(String(csv.data)).not.toContain('777001')
    const row = await ctx.db.one('SELECT recovered::float8 AS recovered FROM case_cheques WHERE id = $1', [f.cheque.id])
    expect(row!.recovered).toBe(0)
  })
})

describe('leases: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get(`/api/leases/client/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/leases/client/${id}`, { ...leaseBase, starts_on: gulfDay(0), ends_on: gulfDay(300) })).status).toBe(401)
    expect((await anon.patch(`/api/leases/${id}`, { notes: 'x' })).status).toBe(401)
    expect((await anon.post(`/api/leases/${id}/renew`, { ends_on: gulfDay(600) })).status).toBe(401)
    expect((await anon.post(`/api/leases/payments/${id}`, { amount: '1', paid_on: gulfDay(0) })).status).toBe(401)
    expect((await anon.del(`/api/leases/${id}`)).status).toBe(401)
    expect((await anon.get(`/api/leases/${id}/notice?kind=non_renewal`)).status).toBe(401)
  })

  it('lets staff manage leases but only lawyers and above delete them', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    expect((await staff.get(`/api/leases/client/${f.cl.id}`)).status).toBe(200)
    expect((await staff.del(`/api/leases/${f.lease.id}`)).status).toBe(403)
    expect(await ctx.db.one('SELECT 1 AS ok FROM leases WHERE id = $1', [f.lease.id])).toBeTruthy()
    const lawyer = await join(f.owner.c, 'lawyer')
    expect((await lawyer.del(`/api/leases/${f.lease.id}`)).status).toBe(200)
  })

  it('keeps one firm out of another firm\'s leases', async () => {
    const f = await firm()
    const other = await registered(ctx.app)
    expect((await other.c.patch(`/api/leases/${f.lease.id}`, { notes: 'changed' })).status).toBe(404)
    expect((await other.c.post(`/api/leases/${f.lease.id}/renew`, { ends_on: gulfDay(600) })).status).toBe(404)
    expect((await other.c.del(`/api/leases/${f.lease.id}`)).status).toBe(404)
    expect((await other.c.post(`/api/leases/client/${f.cl.id}`, { ...leaseBase, starts_on: gulfDay(0), ends_on: gulfDay(300) })).status).toBe(404)
    // A lease in another firm cannot be linked to this firm's matter.
    const own = (await other.c.post('/api/clients', { name: 'Other Firm Client' })).data.client
    expect((await other.c.post(`/api/leases/client/${own.id}`, { ...leaseBase, starts_on: gulfDay(0), ends_on: gulfDay(300), case_id: f.k.id })).status).toBe(400)
    const reg = await other.c.get('/api/leases/register?show=all')
    expect(reg.status).toBe(200)
    expect(reg.data.items).toEqual([])
    const lease = await ctx.db.one('SELECT status, notes FROM leases WHERE id = $1', [f.lease.id])
    expect(lease).toMatchObject({ status: 'active', notes: null })
  })
})
