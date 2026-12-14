import { beforeAll, describe, expect, it } from 'vitest'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const address = (tag: string) => `${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@firm.test`

// A paid firm whose owner already uses one of `lawyers` lawyer seats.
async function firmWithSeats(lawyers: number, support: number) {
  const { c, me } = await registered(ctx.app)
  await ctx.db.query(
    `UPDATE organizations SET plan = 'professional', lawyer_seats = $2, support_seats = $3, plan_expires_at = now() + interval '1 year' WHERE id = $1`,
    [me.org.id, lawyers, support])
  return c
}

describe('team invitations respect the seats bought', () => {
  it('two invitations sent at the same moment for the last lawyer seat: only one is created', async () => {
    const c = await firmWithSeats(2, 1)
    const results = await Promise.all([
      c.post('/api/org/invites', { email: address('one'), role: 'lawyer' }),
      c.post('/api/org/invites', { email: address('two'), role: 'lawyer' })
    ])
    expect(results.map((r) => r.status).sort()).toEqual([201, 402])
    const seats = (await c.get('/api/org/members')).data.seats
    expect(seats).toMatchObject({ lawyer_seats: 2, lawyers_used: 2 })
  })

  it('a refused replacement keeps the earlier invitation to the same address', async () => {
    const c = await firmWithSeats(1, 1)
    const email = address('helper')
    expect((await c.post('/api/org/invites', { email, role: 'staff' })).status).toBe(201)
    // No lawyer seat is left, so changing the invitation to a lawyer is refused...
    expect((await c.post('/api/org/invites', { email, role: 'lawyer' })).status).toBe(402)
    // ...and the staff invitation that was already sent still stands.
    const items = (await c.get('/api/org/invites')).data.items
    expect(items.filter((i: any) => i.email === email).map((i: any) => i.role)).toEqual(['staff'])
  })

  it('sending the same invitation again replaces it without needing a free seat', async () => {
    const c = await firmWithSeats(2, 1)
    const email = address('again')
    expect((await c.post('/api/org/invites', { email, role: 'lawyer' })).status).toBe(201)
    expect((await c.post('/api/org/invites', { email, role: 'lawyer' })).status).toBe(201)
    const items = (await c.get('/api/org/invites')).data.items
    expect(items.filter((i: any) => i.email === email)).toHaveLength(1)
  })
})
