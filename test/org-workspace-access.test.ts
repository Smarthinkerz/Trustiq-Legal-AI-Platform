import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup, TINY_PNG } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A firm with an owner plus one member of each other role, all signed in.
async function firm() {
  const owner = await registered(ctx.app)
  const join = async (role: 'admin' | 'lawyer' | 'staff') => {
    const inv = await owner.c.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
    expect(inv.status).toBe(201)
    const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
    const c = client(ctx.app)
    const r = await c.post('/api/auth/accept-invite', { token, name: `${role} person`, password: 'Str0ngPassw0rd' })
    expect(r.status).toBe(201)
    return { c, id: r.data.user.id as string }
  }
  return { owner, admin: await join('admin'), lawyer: await join('lawyer'), staff: await join('staff') }
}

describe('Organization settings by role', () => {
  it('keeps firm settings, team management and keys to owners and admins', async () => {
    const f = await firm()
    for (const m of [f.lawyer, f.staff]) {
      expect((await m.c.patch('/api/org', { name: 'Renamed by member' })).status).toBe(403)
      expect((await m.c.get('/api/org/invites')).status).toBe(403)
      expect((await m.c.post('/api/org/invites', { email: 'x@firm.test', role: 'staff' })).status).toBe(403)
      expect((await m.c.patch(`/api/org/members/${f.admin.id}`, { role: 'staff' })).status).toBe(403)
      expect((await m.c.del(`/api/org/members/${f.admin.id}`)).status).toBe(403)
      expect((await m.c.put('/api/org/branding', { primary_color: '#000000', accent_color: '#ffffff' })).status).toBe(403)
      expect((await m.c.del('/api/org/branding/logo')).status).toBe(403)
      expect((await m.c.get('/api/org/audit')).status).toBe(403)
      expect((await m.c.get('/api/org/api-keys')).status).toBe(403)
      expect((await m.c.post('/api/org/api-keys', { name: 'Member key' })).status).toBe(403)
      expect((await m.c.get('/api/org/export')).status).toBe(403)
      expect((await m.c.get('/api/org/deletion-requests')).status).toBe(403)
      expect((await m.c.post('/api/org/deletion-requests', { scope: 'workspace' })).status).toBe(403)
    }
    const org = await f.owner.c.get('/api/org')
    expect(org.data.org.name).not.toBe('Renamed by member')
    expect(org.data.members).toBe(4)

    // Members can still read the firm profile, team list and branding.
    expect((await f.staff.c.get('/api/org')).status).toBe(200)
    expect((await f.staff.c.get('/api/org/members')).status).toBe(200)
    expect((await f.staff.c.get('/api/org/branding')).status).toBe(200)
  })

  it('lets admins manage the team but keeps owner powers and the export to owners', async () => {
    const f = await firm()
    expect((await f.admin.c.get('/api/org/audit')).status).toBe(200)
    expect((await f.admin.c.patch(`/api/org/members/${f.lawyer.id}`, { role: 'staff' })).status).toBe(200)
    // An admin cannot make an owner, demote the owner, or remove the owner.
    expect((await f.admin.c.patch(`/api/org/members/${f.staff.id}`, { role: 'owner' })).status).toBe(403)
    expect((await f.admin.c.patch(`/api/org/members/${f.owner.me.user.id}`, { role: 'admin' })).status).toBe(403)
    expect((await f.admin.c.del(`/api/org/members/${f.owner.me.user.id}`)).status).toBe(403)
    // The full data export and deletion requests are for owners only.
    expect((await f.admin.c.get('/api/org/export')).status).toBe(403)
    expect((await f.admin.c.post('/api/org/deletion-requests', { scope: 'workspace' })).status).toBe(403)
    const exp = await f.owner.c.get('/api/org/export')
    expect(exp.status).toBe(200)
    expect(exp.res.headers.get('content-disposition')).toMatch(/^attachment; filename="trustiqlegal-export-\d{4}-\d{2}-\d{2}\.json"$/)
    // The export never includes password hashes or other secrets.
    expect(JSON.stringify(exp.data)).not.toMatch(/password|\$2[aby]\$/i)
  })

  it('ends the sessions of a removed member', async () => {
    const f = await firm()
    expect((await f.staff.c.get('/api/org')).status).toBe(200)
    expect((await f.owner.c.del(`/api/org/members/${f.staff.id}`)).status).toBe(200)
    expect((await f.staff.c.get('/api/org')).status).toBe(401)
    expect((await f.owner.c.del(`/api/org/members/${f.staff.id}`)).status).toBe(404)
  })

  it('keeps one firm out of another firm’s team, branding logo and keys', async () => {
    const a = await firm()
    const b = await registered(ctx.app)
    const form = new FormData()
    form.append('logo', new File([TINY_PNG], 'logo.png', { type: 'image/png' }))
    expect((await a.owner.c.raw('POST', '/api/org/branding/logo', form)).status).toBe(200)
    const key = await a.owner.c.post('/api/org/api-keys', { name: 'Firm A key' })
    expect(key.status).toBe(201)

    expect((await b.c.patch(`/api/org/members/${a.lawyer.id}`, { role: 'staff' })).status).toBe(404)
    expect((await b.c.del(`/api/org/members/${a.lawyer.id}`)).status).toBe(404)
    expect((await b.c.del(`/api/org/api-keys/${key.data.api_key.id}`)).status).toBe(404)
    expect((await b.c.get('/api/org/branding/logo')).status).toBe(404)
    expect((await b.c.get('/api/org/members')).data.items.map((m: any) => m.id)).not.toContain(a.lawyer.id)
    expect((await b.c.get('/api/org/audit')).data.items.some((e: any) => e.action === 'api_key.created')).toBe(false)
  })

  it('rejects bad colors in branding with an American English message', async () => {
    const { c } = await registered(ctx.app)
    const r = await c.put('/api/org/branding', { primary_color: 'navy', accent_color: '#ffffff' })
    expect(r.status).toBe(400)
    expect(JSON.stringify(r.data)).not.toMatch(/colour/i)
  })
})

describe('Workspace templates, search and conflicts', () => {
  it('lets support staff use templates but not change them', async () => {
    const f = await firm()
    const tpl = await f.lawyer.c.post('/api/workspace/templates', { name: 'Engagement letter', content: 'Dear {{client.name}}' })
    expect(tpl.status).toBe(201)
    const id = tpl.data.template.id
    expect((await f.staff.c.post('/api/workspace/templates', { name: 'Staff template', content: 'x' })).status).toBe(403)
    expect((await f.staff.c.patch(`/api/workspace/templates/${id}`, { name: 'Changed' })).status).toBe(403)
    expect((await f.staff.c.del(`/api/workspace/templates/${id}`)).status).toBe(403)
    expect((await f.staff.c.get(`/api/workspace/templates/${id}`)).status).toBe(200)
    expect((await f.staff.c.post(`/api/workspace/templates/${id}/generate`, {})).status).toBe(201)
    // The conflict decision log is for owners and admins.
    expect((await f.lawyer.c.get('/api/workspace/conflicts/log')).status).toBe(403)
    expect((await f.admin.c.get('/api/workspace/conflicts/log')).status).toBe(200)
  })

  it('keeps templates, search results and conflict matches inside each firm', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const cl = await a.c.post('/api/clients', { name: 'Zubair Unique Holdings', type: 'company' })
    expect(cl.status).toBe(201)
    const k = await a.c.post('/api/cases', { title: 'Zubair Unique arbitration', jurisdiction: 'oman', client_id: cl.data.client.id })
    expect(k.status).toBe(201)
    const tpl = await a.c.post('/api/workspace/templates', { name: 'Firm A letter', content: 'Private' })
    const id = tpl.data.template.id

    // Firm B sees none of firm A's records.
    const search = await b.c.get('/api/workspace/search?q=Zubair%20Unique')
    expect(search.status).toBe(200)
    expect(search.data.clients).toEqual([])
    expect(search.data.cases).toEqual([])
    const conflicts = await b.c.get('/api/workspace/conflicts?name=Zubair%20Unique%20Holdings')
    expect(conflicts.data.clients).toEqual([])
    expect(conflicts.data.conflict).toBe(false)
    expect((await b.c.get('/api/workspace/templates')).data.items.map((t: any) => t.id)).not.toContain(id)
    expect((await b.c.get(`/api/workspace/templates/${id}`)).status).toBe(404)
    expect((await b.c.patch(`/api/workspace/templates/${id}`, { content: 'Changed by firm B' })).status).toBe(404)
    expect((await b.c.del(`/api/workspace/templates/${id}`)).status).toBe(404)
    expect((await b.c.post(`/api/workspace/templates/${id}/generate`, {})).status).toBe(404)

    // Firm B cannot merge firm A's client or matter into its own template.
    const own = await b.c.post('/api/workspace/templates', { name: 'Firm B letter', content: '{{client.name}} {{case.title}}' })
    expect((await b.c.post(`/api/workspace/templates/${own.data.template.id}/generate`, { case_id: k.data.case.id })).status).toBe(400)
    expect((await b.c.post(`/api/workspace/templates/${own.data.template.id}/generate`, { client_id: cl.data.client.id })).status).toBe(400)

    // Firm A still finds its own records.
    const mine = await a.c.get('/api/workspace/search?q=Zubair%20Unique')
    expect(mine.data.clients.map((x: any) => x.id)).toContain(cl.data.client.id)
    expect(mine.data.cases.map((x: any) => x.id)).toContain(k.data.case.id)
    const still = await a.c.get(`/api/workspace/templates/${id}`)
    expect(still.data.template.content).toBe('Private')
  })

  it('needs a signed in user', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/workspace/search?q=test')).status).toBe(401)
    expect((await anon.get('/api/workspace/templates')).status).toBe(401)
    expect((await anon.get('/api/org')).status).toBe(401)
  })
})
