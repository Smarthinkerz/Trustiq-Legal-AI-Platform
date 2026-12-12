import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const tokenOf = (inviteUrl: string) => new URL(inviteUrl.replace('#', '')).searchParams.get('token')!
const address = (tag: string) => `${tag}-${crypto.randomUUID().slice(0, 8)}@example.test`

async function join(owner: any, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: address(role), role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: tokenOf(inv.data.invite_url), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return c
}

async function firmWithClient() {
  const firm = await registered(ctx.app)
  const cl = (await firm.c.post('/api/clients', { name: 'Invited Client' })).data.client
  return { firm, clientId: cl.id as string }
}

describe('client portal invitations', () => {
  it('a lawyer can cancel a pending portal invitation, and the link then stops working', async () => {
    const { firm, clientId } = await firmWithClient()
    const lawyer = await join(firm.c, 'lawyer')
    const email = address('wrong')
    const inv = await lawyer.post(`/api/clients/${clientId}/portal-invite`, { email })
    expect(inv.status).toBe(201)
    const pending = (await lawyer.get(`/api/clients/${clientId}/portal`)).data.invites
    expect(pending.map((i: any) => i.email)).toEqual([email])

    expect((await lawyer.del(`/api/clients/${clientId}/portal-invites/${pending[0].id}`)).status).toBe(200)
    expect((await lawyer.get(`/api/clients/${clientId}/portal`)).data.invites).toEqual([])
    const stranger = client(ctx.app)
    expect((await stranger.get(`/api/auth/invite/${tokenOf(inv.data.invite_url)}`)).status).toBe(400)
    const accept = await stranger.post('/api/auth/accept-invite', { token: tokenOf(inv.data.invite_url), name: 'Stranger', password: 'Str0ngPassw0rd' })
    expect(accept.status).toBe(400)
    expect(await ctx.db.query('SELECT 1 FROM users WHERE lower(email) = $1', [email])).toHaveLength(0)
    const [log] = await ctx.db.query(`SELECT 1 FROM audit_log WHERE action = 'portal.invite_cancelled' AND entity_id = $1`, [clientId])
    expect(log).toBeTruthy()
  })

  it('only the inviting firm can cancel, only through the right client, and not as support staff', async () => {
    const { firm, clientId } = await firmWithClient()
    const inv = await firm.c.post(`/api/clients/${clientId}/portal-invite`, { email: address('client') })
    const handle = (await firm.c.get(`/api/clients/${clientId}/portal`)).data.invites[0].id
    const other = await registered(ctx.app)
    expect((await other.c.del(`/api/clients/${clientId}/portal-invites/${handle}`)).status).toBe(404)
    const otherClient = (await firm.c.post('/api/clients', { name: 'Another Client' })).data.client
    expect((await firm.c.del(`/api/clients/${otherClient.id}/portal-invites/${handle}`)).status).toBe(404)
    const staff = await join(firm.c, 'staff')
    expect((await staff.del(`/api/clients/${clientId}/portal-invites/${handle}`)).status).toBe(403)
    expect((await firm.c.del(`/api/clients/${clientId}/portal-invites/not-a-handle`)).status).toBe(404)
    // Still usable after the refused attempts.
    expect((await client(ctx.app).get(`/api/auth/invite/${tokenOf(inv.data.invite_url)}`)).status).toBe(200)
  })

  it('portal invitations stay out of the team invitation list, and each kind is only replaced or revoked by its own screen', async () => {
    const { firm, clientId } = await firmWithClient()
    const email = address('shared')
    const team = await firm.c.post('/api/org/invites', { email, role: 'admin' })
    expect(team.status).toBe(201)
    // Inviting the same address to the portal must not cancel the pending admin invitation.
    const portal = await firm.c.post(`/api/clients/${clientId}/portal-invite`, { email })
    expect(portal.status).toBe(201)
    const teamList = (await firm.c.get('/api/org/invites')).data.items
    expect(teamList.map((i: any) => [i.email, i.role])).toEqual([[email, 'admin']])
    expect((await client(ctx.app).get(`/api/auth/invite/${tokenOf(team.data.invite_url)}`)).status).toBe(200)

    // The portal invitation cannot be revoked from Settings > Team, and a new team invitation leaves it in place.
    const portalHandle = (await firm.c.get(`/api/clients/${clientId}/portal`)).data.invites[0].id
    expect((await firm.c.del(`/api/org/invites/${portalHandle}`)).status).toBe(404)
    expect((await firm.c.post('/api/org/invites', { email, role: 'lawyer' })).status).toBe(201)
    expect((await firm.c.get(`/api/clients/${clientId}/portal`)).data.invites).toHaveLength(1)
    expect((await client(ctx.app).get(`/api/auth/invite/${tokenOf(portal.data.invite_url)}`)).status).toBe(200)
  })
})
