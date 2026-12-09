import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function firmWithPortalClient() {
  const firm = await registered(ctx.app)
  const c = firm.c
  const cl = await c.post('/api/clients', { name: 'Gulf Shipping' })
  const k = await c.post('/api/cases', { title: 'Cargo claim', jurisdiction: 'oman', client_id: cl.data.client.id })
  const email = `mailfail-${crypto.randomUUID().slice(0, 6)}@example.test`
  const inv = await c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email })
  const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
  expect((await client(ctx.app).post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)
  return { c, email, clientId: cl.data.client.id as string, caseId: k.data.case.id as string }
}

// Fails every send to one address while the test body runs, then restores the shared fake mailer.
async function withMailDown<T>(to: string, fn: () => Promise<T>) {
  const send = ctx.mailer.send
  ctx.mailer.send = async (m) => { if (m.to === to) throw Object.assign(new Error('smtp ECONNECTION'), { code: 'ECONNECTION' }); return send(m) }
  try { return await fn() } finally { ctx.mailer.send = send }
}

describe('client emails when the mail server fails', () => {
  it('publishes the update and reports the email that could not be sent', async () => {
    const { c, email, caseId } = await firmWithPortalClient()
    const d = await c.post(`/api/client-updates/case/${caseId}`, { language: 'en', title: 'Hearing moved', body: 'The court moved the hearing to next month.' })
    expect(d.status).toBe(201)
    const r = await withMailDown(email, () => c.post(`/api/client-updates/${d.data.update.id}/publish`, { email: true, whatsapp: false }))
    expect(r.status).toBe(200)
    expect(r.data.update.status).toBe('published')
    expect(r.data).toMatchObject({ emailed: 0, email_failed: 1 })

    // When the mail server works, nothing is reported as failed.
    const d2 = await c.post(`/api/client-updates/case/${caseId}`, { language: 'en', title: 'Hearing confirmed', body: 'The court confirmed the new hearing date.' })
    const ok = await c.post(`/api/client-updates/${d2.data.update.id}/publish`, { email: true, whatsapp: false })
    expect(ok.data).toMatchObject({ emailed: 1, email_failed: 0 })
  })

  it('posts a firm message and reports the email that could not be sent', async () => {
    const { c, email, clientId } = await firmWithPortalClient()
    const r = await withMailDown(email, () => c.post(`/api/clients/${clientId}/messages`, { body: 'Please call us about the cargo survey.' }))
    expect(r.status).toBe(201)
    expect(r.data.message.id).toBeTruthy()
    expect(r.data).toMatchObject({ emailed: 0, email_failed: 1 })
    const thread = await c.get(`/api/clients/${clientId}/messages`)
    expect(thread.data.items.map((m: any) => m.body)).toContain('Please call us about the cargo survey.')

    const ok = await c.post(`/api/clients/${clientId}/messages`, { body: 'Thank you.' })
    expect(ok.data).toMatchObject({ emailed: 1, email_failed: 0 })
  })
})
