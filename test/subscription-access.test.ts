import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

// Access checks only: who may see billing history and who may start a payment.
// All payment calls go to the fake Tap client; nothing leaves the test process.

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function member(owner: Awaited<ReturnType<typeof registered>>, role: 'admin' | 'lawyer' | 'staff') {
  const inv = await owner.c.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
  const c = client(ctx.app)
  expect((await c.post('/api/auth/accept-invite', { token, name: `${role} person`, password: 'Str0ngPassw0rd' })).status).toBe(201)
  return c
}

describe('subscription access', () => {
  it('requires sign in for every subscription endpoint', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/subscription')).status).toBe(401)
    expect((await anon.post('/api/subscription/checkout', { plan: 'starter' })).status).toBe(401)
    expect((await anon.post('/api/subscription/ai-pack', {})).status).toBe(401)
  })

  it('lets only owners and admins start a plan or AI pack payment', async () => {
    const owner = await registered(ctx.app)
    const before = ctx.tap.created.length
    for (const role of ['lawyer', 'staff'] as const) {
      const c = await member(owner, role)
      expect((await c.post('/api/subscription/checkout', { plan: 'professional' })).status).toBe(403)
      expect((await c.post('/api/subscription/ai-pack', {})).status).toBe(403)
    }
    expect(ctx.tap.created.length).toBe(before)
    const admin = await member(owner, 'admin')
    expect((await admin.post('/api/subscription/checkout', { plan: 'professional' })).status).toBe(200)
    expect(ctx.tap.created.length).toBe(before + 1)
  })

  it('shows each firm only its own payments', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    expect((await a.c.post('/api/subscription/checkout', { plan: 'starter' })).status).toBe(200)
    const mine = (await a.c.get('/api/subscription')).data.payments
    expect(mine).toHaveLength(1)
    expect((await b.c.get('/api/subscription')).data.payments).toEqual([])
  })

  it('rejects an unknown plan before contacting the payment provider', async () => {
    const owner = await registered(ctx.app)
    const before = ctx.tap.created.length
    expect((await owner.c.post('/api/subscription/checkout', { plan: 'platinum' })).status).toBe(400)
    expect(ctx.tap.created.length).toBe(before)
  })
})
