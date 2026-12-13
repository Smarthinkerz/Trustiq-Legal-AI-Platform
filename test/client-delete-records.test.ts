import { beforeAll, describe, expect, it } from 'vitest'
import { registered, setup } from './helpers'
// @ts-expect-error plain browser ESM without type declarations
import en from '../public/static/app/locales/en.js'
// @ts-expect-error plain browser ESM without type declarations
import ar from '../public/static/app/locales/ar.js'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

describe('deleting a client', () => {
  it('deletes a client with no financial records', async () => {
    const { c } = await registered(ctx.app)
    const { data: { client: cl } } = await c.post('/api/clients', { name: 'Hamad Al Busaidi', kind: 'individual' })
    const r = await c.del(`/api/clients/${cl.id}`)
    expect(r.status).toBe(200)
    expect((await c.get(`/api/clients/${cl.id}`)).status).toBe(404)
  })

  it('refuses with a clear conflict, not a server error, when the client has an invoice', async () => {
    const { c } = await registered(ctx.app)
    const { data: { client: cl } } = await c.post('/api/clients', { name: 'Gulf Marine Services LLC', kind: 'company' })
    const inv = await c.post('/api/billing/invoices', { client_id: cl.id, fixed_lines: [{ description: 'Consultation', unit_price: 250 }] })
    expect(inv.status).toBe(201)
    const r = await c.del(`/api/clients/${cl.id}`)
    expect(r.status).toBe(409)
    expect(r.data.error.code).toBe('client_has_financial_records')
    expect(r.data.error.message).toMatch(/Archive the client instead/)
    expect((await c.get(`/api/clients/${cl.id}`)).status).toBe(200)
  })

  it('refuses when the client has client funds entries', async () => {
    const { c } = await registered(ctx.app)
    const { data: { client: cl } } = await c.post('/api/clients', { name: 'Sara Al Lawati', kind: 'individual' })
    const dep = await c.post(`/api/funds/client/${cl.id}/entries`, { kind: 'deposit', amount: 500, description: 'Retainer deposit' })
    expect(dep.status).toBe(201)
    const r = await c.del(`/api/clients/${cl.id}`)
    expect(r.status).toBe(409)
    expect(r.data.error.code).toBe('client_has_financial_records')
    expect((await c.get(`/api/clients/${cl.id}`)).status).toBe(200)
  })

  it('the app shows the reason in both languages', () => {
    expect(en['error.client_has_financial_records']).toMatch(/cannot be deleted/)
    expect(ar['error.client_has_financial_records']).toMatch(/لا يمكن حذف/)
  })
})
