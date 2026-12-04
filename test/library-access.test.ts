import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

const ADMIN = 'ops-library-access@trustiq.test'
let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup({ PLATFORM_ADMIN_EMAILS: ADMIN }) })

type Client = ReturnType<typeof client>

async function join(owner: Client, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return c
}

async function upload(c: Client, title: string, text: string, extra: Record<string, string> = {}) {
  const form = new FormData()
  for (const [k, v] of Object.entries({ title, jurisdiction: 'oman', language: 'en', text, ...extra })) form.set(k, v)
  const r = await c.post('/api/library/sources', form)
  expect(r.status).toBe(201)
  return r.data.source.id as string
}

const LAW = (word: string) => `Article 1\nThe ${word} provisions apply to every contract.\n\nArticle 2\nA ${word} notice must be given in writing.`
const source = (id: string) => ctx.db.one('SELECT title, status, work_id, effective_from, effective_to FROM library_sources WHERE id = $1', [id])

describe('law library: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get('/api/library/sources')).status).toBe(401)
    expect((await anon.get(`/api/library/sources/${id}`)).status).toBe(401)
    expect((await anon.get(`/api/library/sources/${id}/file`)).status).toBe(401)
    expect((await anon.get(`/api/library/chunks/${id}`)).status).toBe(401)
    expect((await anon.get('/api/library/search?q=notice')).status).toBe(401)
    expect((await anon.post('/api/library/sources', new FormData())).status).toBe(401)
    expect((await anon.patch(`/api/library/sources/${id}`, { title: 'X' })).status).toBe(401)
    expect((await anon.post(`/api/library/sources/${id}/ocr-reviewed`)).status).toBe(401)
    expect((await anon.del(`/api/library/sources/${id}`)).status).toBe(401)
    expect((await anon.post(`/api/library/sources/${id}/relations`, { relation: 'amends', to_source_id: id })).status).toBe(401)
    expect((await anon.del(`/api/library/relations/${id}`)).status).toBe(401)
    expect((await anon.get('/api/library/imports')).status).toBe(401)
    expect((await anon.post('/api/library/imports', { jurisdiction: 'oman', items: [{ url: 'https://qanoon.om/p/2003/rd2003035/' }] })).status).toBe(401)
    expect((await anon.post('/api/library/imports/discover', { url: 'https://qanoon.om/' })).status).toBe(401)
    expect((await anon.post(`/api/library/imports/${id}/retry`)).status).toBe(401)
    expect((await anon.post('/api/library/imports/retry-failed')).status).toBe(401)
    expect((await anon.del('/api/library/imports')).status).toBe(401)
  })

  it('lets staff read and search the firm library but not add, change, link or import', async () => {
    const owner = await registered(ctx.app)
    const a = await upload(owner.c, 'Staff visible tenancy law', LAW('tenancy'))
    const b = await upload(owner.c, 'Staff visible tenancy regulation', LAW('regulation'))
    const staff = await join(owner.c, 'staff')

    expect(JSON.stringify((await staff.get('/api/library/sources?scope=org')).data)).toContain('Staff visible tenancy law')
    expect((await staff.get(`/api/library/sources/${a}`)).status).toBe(200)
    expect((await staff.get('/api/library/search?q=tenancy%20notice')).data.items.some((p: any) => p.source_id === a)).toBe(true)
    expect((await staff.get('/api/library/imports')).status).toBe(200)

    const form = new FormData()
    for (const [k, v] of Object.entries({ title: 'Staff upload', jurisdiction: 'oman', language: 'en', text: LAW('staff') })) form.set(k, v)
    expect((await staff.post('/api/library/sources', form)).status).toBe(403)
    expect((await staff.patch(`/api/library/sources/${a}`, { title: 'Renamed by staff' })).status).toBe(403)
    expect((await staff.del(`/api/library/sources/${a}`)).status).toBe(403)
    expect((await staff.post(`/api/library/sources/${b}/relations`, { relation: 'implements', to_source_id: a })).status).toBe(403)
    expect((await staff.post('/api/library/imports', { jurisdiction: 'oman', items: [{ url: 'https://qanoon.om/p/2003/rd2003035/' }] })).status).toBe(403)
    expect((await staff.post('/api/library/imports/discover', { url: 'https://qanoon.om/' })).status).toBe(403)
    expect((await staff.post('/api/library/imports/retry-failed')).status).toBe(403)
    expect((await staff.del('/api/library/imports')).status).toBe(403)

    expect(await source(a)).toMatchObject({ title: 'Staff visible tenancy law' })
    expect(await ctx.db.query('SELECT 1 FROM library_relations WHERE from_source_id = $1', [b])).toHaveLength(0)
    expect(await ctx.db.query(`SELECT 1 FROM library_sources WHERE title = 'Staff upload'`)).toHaveLength(0)
    expect(await ctx.db.query('SELECT 1 FROM library_imports WHERE org_id = $1', [owner.me.org.id])).toHaveLength(0)
  })

  it('keeps one firm out of another firm\'s private library', async () => {
    const a = await registered(ctx.app)
    const secret = await upload(a.c, 'Private memo on zakat', LAW('zakatprivate'))
    const chunk = await ctx.db.one('SELECT id FROM library_chunks WHERE source_id = $1 LIMIT 1', [secret])
    const b = await registered(ctx.app)
    const mine = await upload(b.c, 'B firm law', LAW('bfirm'))

    expect(JSON.stringify((await b.c.get('/api/library/sources')).data)).not.toContain('Private memo on zakat')
    expect((await b.c.get('/api/library/search?q=zakatprivate%20notice')).data.items.filter((p: any) => p.source_id === secret)).toHaveLength(0)
    expect((await b.c.get(`/api/library/sources/${secret}`)).status).toBe(404)
    expect((await b.c.get(`/api/library/sources/${secret}/file`)).status).toBe(404)
    expect((await b.c.get(`/api/library/chunks/${chunk!.id}`)).status).toBe(404)
    expect((await b.c.patch(`/api/library/sources/${secret}`, { title: 'Hijacked' })).status).toBe(404)
    expect((await b.c.del(`/api/library/sources/${secret}`)).status).toBe(404)
    expect((await b.c.post(`/api/library/sources/${mine}/relations`, { relation: 'repeals', to_source_id: secret })).status).toBe(404)
    expect((await b.c.post(`/api/library/sources/${secret}/relations`, { relation: 'implements', to_source_id: mine })).status).toBe(404)
    // A link the owning firm made is not reachable by another firm.
    const own = await upload(a.c, 'Private decree', LAW('decreeprivate'))
    const rel = await a.c.post(`/api/library/sources/${own}/relations`, { relation: 'implements', to_source_id: secret })
    expect(rel.status).toBe(201)
    expect((await b.c.del(`/api/library/relations/${rel.data.relation.id}`)).status).toBe(404)

    expect(await source(secret)).toMatchObject({ title: 'Private memo on zakat', status: 'in_force' })
    expect(await ctx.db.query('SELECT 1 FROM library_relations WHERE id = $1', [rel.data.relation.id])).toHaveLength(1)
  })

  it('stops a firm from changing a shared law, including by naming it as the replacement for its own text', async () => {
    const admin = await registered(ctx.app, { email: ADMIN })
    const shared = await upload(admin.c, 'Shared commercial law', LAW('commercialshared'), { scope: 'platform' })
    const before = await source(shared)
    const firm = await registered(ctx.app)
    const own = await upload(firm.c, 'Firm copy of an older commercial law', LAW('commercialold'))

    expect((await firm.c.patch(`/api/library/sources/${shared}`, { title: 'Changed by a firm' })).status).toBe(403)
    expect((await firm.c.del(`/api/library/sources/${shared}`)).status).toBe(403)
    expect((await firm.c.post(`/api/library/sources/${own}/relations`, { relation: 'repeals', to_source_id: shared })).status).toBe(403)
    expect((await firm.c.post(`/api/library/sources/${own}/relations`, { relation: 'amends', to_source_id: shared, to_article: '2' })).status).toBe(403)
    // Recording the shared law as replacing the firm's own text would rewrite the shared law's
    // version chain and start date for every firm.
    expect((await firm.c.post(`/api/library/sources/${shared}/relations`, { relation: 'replaces', to_source_id: own, effective_on: '2020-01-01' })).status).toBe(403)
    expect(await source(shared)).toEqual(before)
    expect(await source(own)).toMatchObject({ status: 'in_force', work_id: null })

    // Other links from the shared law to the firm's own text stay allowed: they only touch the firm's copy.
    expect((await firm.c.post(`/api/library/sources/${shared}/relations`, { relation: 'repeals', to_source_id: own, effective_on: '2020-01-01' })).status).toBe(201)
    expect(await source(shared)).toEqual(before)
    expect(await source(own)).toMatchObject({ status: 'repealed' })
  })
})
