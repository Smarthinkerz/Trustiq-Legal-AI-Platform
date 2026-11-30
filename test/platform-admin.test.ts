import { beforeAll, describe, expect, it } from 'vitest'
import { hashToken } from '../src/lib/crypto'
import { isPlatformAdmin, isPlatformAdminEmail } from '../src/lib/platform-admin'
import { client, registered, setup } from './helpers'

// Two listed operator addresses; only the first has registered.
const OPS = 'ops-guard@trustiq.test'
const UNCLAIMED = 'second-ops@trustiq.test'
let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup({ PLATFORM_ADMIN_EMAILS: `${OPS}, ${UNCLAIMED}` }) })

describe('Platform admin access', () => {
  it('matches listed emails without case or spaces and never counts a client portal user', () => {
    const config = { platformAdminEmails: [OPS] }
    expect(isPlatformAdminEmail(config, ' Ops-Guard@TrustIQ.test ')).toBe(true)
    expect(isPlatformAdminEmail(config, 'someone@trustiq.test')).toBe(false)
    expect(isPlatformAdminEmail(config, null)).toBe(false)
    expect(isPlatformAdmin(config, { email: OPS, role: 'owner' })).toBe(true)
    expect(isPlatformAdmin(config, { email: OPS, role: 'client' })).toBe(false)
    expect(isPlatformAdmin(config, null)).toBe(false)
  })

  it('opens the operator console to a listed owner only, and anonymous callers get 401', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/admin/organizations')).status).toBe(401)
    const firm = await registered(ctx.app)
    expect(firm.me.is_platform_admin).toBe(false)
    expect((await firm.c.get('/api/admin/organizations')).status).toBe(403)
    expect((await firm.c.patch(`/api/admin/organizations/${firm.me.org.id}`, { plan: 'professional' })).status).toBe(403)

    const ops = await registered(ctx.app, { email: OPS })
    expect(ops.me.is_platform_admin).toBe(true)
    expect((await ops.c.get('/api/admin/organizations')).status).toBe(200)
  })

  it('refuses a firm invite for a listed address, so a firm cannot claim an unregistered operator email', async () => {
    const firm = await registered(ctx.app)
    const team = await firm.c.post('/api/org/invites', { email: UNCLAIMED.toUpperCase(), role: 'admin' })
    expect(team.status).toBe(403)
    expect(team.data.invite_url).toBeUndefined()

    const cl = await firm.c.post('/api/clients', { name: 'Portal Client', type: 'individual' })
    expect(cl.status).toBe(201)
    expect((await firm.c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email: UNCLAIMED })).status).toBe(403)

    // An ordinary address still works.
    expect((await firm.c.post('/api/org/invites', { email: 'paralegal-guard@firm.test', role: 'staff' })).status).toBe(201)
  })

  it('will not accept an invite to a listed address that was issued before the check existed', async () => {
    const firm = await registered(ctx.app)
    const token = 'legacy-invite-token-for-platform-admin-guard'
    await ctx.db.query(
      `INSERT INTO auth_tokens (id, kind, org_id, email, role, created_by, expires_at) VALUES ($1, 'invite', $2, $3, 'admin', $4, now() + interval '1 day')`,
      [hashToken(token), firm.me.org.id, UNCLAIMED, firm.me.user.id])
    const taker = client(ctx.app)
    const r = await taker.post('/api/auth/accept-invite', { token, name: 'Not The Operator', password: 'Str0ngPassw0rd' })
    expect(r.status).toBe(403)
    expect(await ctx.db.one('SELECT 1 FROM users WHERE lower(email) = $1', [UNCLAIMED])).toBeFalsy()
    // The token stays unused: the refusal rolled back.
    expect((await ctx.db.one<{ used_at: string | null }>('SELECT used_at FROM auth_tokens WHERE id = $1', [hashToken(token)]))!.used_at).toBeNull()
  })
})
