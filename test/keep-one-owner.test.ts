import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A firm with two owners, each signed in on their own browser.
async function twoOwners() {
  const first = await registered(ctx.app)
  const inv = await first.c.post('/api/org/invites', { email: `owner-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@firm.test`, role: 'admin' })
  expect(inv.status).toBe(201)
  const token = new URL(inv.data.invite_url.replace('#/', '')).searchParams.get('token')!
  const second = client(ctx.app)
  const joined = await second.post('/api/auth/accept-invite', { token, name: 'Second Owner', password: 'Str0ngPassw0rd' })
  expect(joined.status).toBe(201)
  expect((await first.c.patch(`/api/org/members/${joined.data.user.id}`, { role: 'owner' })).status).toBe(200)
  const me = await first.c.get('/api/auth/me')
  return { a: first.c, aId: me.data.user.id as string, b: second, bId: joined.data.user.id as string, orgId: me.data.org.id as string }
}

async function activeOwners(orgId: string) {
  const [{ n }] = await ctx.db.query(`SELECT count(*)::int AS n FROM users WHERE org_id = $1 AND role = 'owner' AND deactivated_at IS NULL`, [orgId])
  return n as number
}

describe('a firm always keeps an owner', () => {
  it('two owners demoting each other at the same moment leave one owner', async () => {
    const { a, aId, b, bId, orgId } = await twoOwners()
    const results = await Promise.all([
      a.patch(`/api/org/members/${bId}`, { role: 'admin' }),
      b.patch(`/api/org/members/${aId}`, { role: 'admin' })
    ])
    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    expect(await activeOwners(orgId)).toBe(1)
  })

  it('two owners removing each other at the same moment leave one owner', async () => {
    const { a, aId, b, bId, orgId } = await twoOwners()
    const results = await Promise.all([
      a.del(`/api/org/members/${bId}`),
      b.del(`/api/org/members/${aId}`)
    ])
    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    expect(await activeOwners(orgId)).toBe(1)
  })

  it('an owner demoting the other while being removed by them leaves one owner', async () => {
    const { a, aId, b, bId, orgId } = await twoOwners()
    const results = await Promise.all([
      a.patch(`/api/org/members/${bId}`, { role: 'admin' }),
      b.del(`/api/org/members/${aId}`)
    ])
    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    expect(await activeOwners(orgId)).toBe(1)
  })

  it('one at a time still works and the last owner cannot step down', async () => {
    const { a, aId, b, bId, orgId } = await twoOwners()
    expect((await a.patch(`/api/org/members/${bId}`, { role: 'admin' })).status).toBe(200)
    expect((await a.patch(`/api/org/members/${aId}`, { role: 'admin' })).status).toBe(400)
    // The demoted admin cannot touch the remaining owner.
    expect((await b.patch(`/api/org/members/${aId}`, { role: 'lawyer' })).status).toBe(403)
    expect((await b.del(`/api/org/members/${aId}`)).status).toBe(403)
    expect(await activeOwners(orgId)).toBe(1)
  })
})
