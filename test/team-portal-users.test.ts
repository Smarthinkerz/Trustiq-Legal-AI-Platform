import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A firm with one client who has a client portal login.
async function firmWithPortalClient() {
  const firm = await registered(ctx.app)
  const cl = await firm.c.post('/api/clients', { name: 'Portal Client' })
  const inv = await firm.c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email: `portal-${crypto.randomUUID().slice(0, 8)}@example.test` })
  const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
  const portal = client(ctx.app)
  const accepted = await portal.post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })
  expect(accepted.status).toBe(201)
  const [row] = await ctx.db.query(`SELECT id FROM users WHERE client_id = $1 AND role = 'client'`, [cl.data.client.id])
  return { firm, portal, clientId: cl.data.client.id as string, portalUserId: row.id as string }
}

describe('client portal logins are not team members', () => {
  it('the team list, member count and pickers leave out client portal logins', async () => {
    const { firm, portalUserId } = await firmWithPortalClient()
    const members = await firm.c.get('/api/org/members')
    expect(members.status).toBe(200)
    const ids = members.data.items.map((m: any) => m.id)
    expect(ids).toContain(firm.me.user.id)
    expect(ids).not.toContain(portalUserId)
    expect(members.data.items.every((m: any) => m.role !== 'client')).toBe(true)
    expect((await firm.c.get('/api/org')).data.members).toBe(1)
  })

  it('a client portal login cannot be given a firm role or removed as a team member', async () => {
    const { firm, portal, portalUserId } = await firmWithPortalClient()
    const promote = await firm.c.patch(`/api/org/members/${portalUserId}`, { role: 'admin' })
    expect(promote.status).toBe(404)
    const [row] = await ctx.db.query('SELECT role, deactivated_at FROM users WHERE id = $1', [portalUserId])
    expect(row.role).toBe('client')
    // Still a client: no access to firm data.
    expect((await portal.get('/api/clients')).status).toBe(403)
    expect((await firm.c.del(`/api/org/members/${portalUserId}`)).status).toBe(404)
    const [after] = await ctx.db.query('SELECT deactivated_at FROM users WHERE id = $1', [portalUserId])
    expect(after.deactivated_at).toBeNull()
  })

  it('a matter cannot be assigned to a client portal login', async () => {
    const { firm, clientId, portalUserId } = await firmWithPortalClient()
    const create = await firm.c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman', client_id: clientId, assigned_to: portalUserId })
    expect(create.status).toBe(400)
    const ok = await firm.c.post('/api/cases', { title: 'Lease dispute', jurisdiction: 'oman', client_id: clientId, assigned_to: firm.me.user.id })
    expect(ok.status).toBe(201)
    const id = ok.data.case.id
    expect((await firm.c.patch(`/api/cases/${id}`, { assigned_to: portalUserId })).status).toBe(400)
    expect((await firm.c.get(`/api/cases/${id}`)).data.case.assigned_to).toBe(firm.me.user.id)
  })
})
