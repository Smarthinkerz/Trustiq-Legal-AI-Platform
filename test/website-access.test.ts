import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup, TINY_PNG } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

type Client = ReturnType<typeof client>

async function join(owner: Client, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return c
}

const upload = (c: Client, extra: Record<string, string> = {}) => {
  const fd = new FormData()
  fd.set('file', new File([new Uint8Array(TINY_PNG)], 'cover.png'))
  for (const [k, v] of Object.entries(extra)) fd.set(k, v)
  return c.post('/api/website/media', fd)
}

// A firm with a published site, one image and one draft article that uses it as its cover.
async function firmSite() {
  const owner = await registered(ctx.app)
  const slug = `firm-${crypto.randomUUID().slice(0, 8)}`
  expect((await owner.c.put('/api/website/site', { slug, published: true, tagline: 'Employment law in Muscat' })).status).toBe(200)
  const media = (await upload(owner.c)).data.media
  const post = await owner.c.post('/api/website/posts', { title: 'Unpaid wages', body: `Intro\n\n![Office](media:${media.id})`, cover_media_id: media.id, status: 'draft' })
  expect(post.status).toBe(201)
  return { ...owner, slug, media, post: post.data.post }
}

const aiCalls = () => ctx.ai.calls.length + ctx.ai.imagePrompts.length

describe('firm website, articles and media: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    const calls: Promise<{ status: number }>[] = [
      anon.get('/api/website/site'), anon.put('/api/website/site', {}),
      anon.get('/api/website/posts'), anon.get(`/api/website/posts/${id}`), anon.post('/api/website/posts', {}), anon.patch(`/api/website/posts/${id}`, {}), anon.del(`/api/website/posts/${id}`),
      anon.get('/api/website/media'), anon.get(`/api/website/media/${id}`), anon.post('/api/website/media', {}), anon.post('/api/website/media/generate', {}),
      anon.patch(`/api/website/media/${id}`, {}), anon.del(`/api/website/media/${id}`), anon.post('/api/website/preview', {}), anon.post('/api/website/writer', {}),
      anon.get('/api/website/leads'), anon.post('/api/website/leads', {}), anon.patch(`/api/website/leads/${id}`, {}), anon.del(`/api/website/leads/${id}`),
      anon.post(`/api/website/leads/${id}/intake`, {}), anon.post(`/api/website/leads/${id}/reply-draft`, {}), anon.post(`/api/website/leads/${id}/reply`, {}),
      anon.post(`/api/website/leads/${id}/convert`, {})
    ]
    for (const r of await Promise.all(calls)) expect(r.status).toBe(401)
  })

  it('lets staff read the site and articles but not change, publish or upload', async () => {
    const f = await firmSite()
    const staff = await join(f.c, 'staff')
    expect((await staff.get('/api/website/site')).data.site.slug).toBe(f.slug)
    expect((await staff.get('/api/website/posts')).data.items).toHaveLength(1)
    expect((await staff.get(`/api/website/posts/${f.post.id}`)).status).toBe(200)
    expect((await staff.get('/api/website/media')).data.items).toHaveLength(1)

    const before = aiCalls()
    expect((await staff.put('/api/website/site', { slug: f.slug, published: false })).status).toBe(403)
    expect((await staff.post('/api/website/posts', { title: 'Staff article', status: 'published' })).status).toBe(403)
    expect((await staff.patch(`/api/website/posts/${f.post.id}`, { status: 'published' })).status).toBe(403)
    expect((await staff.del(`/api/website/posts/${f.post.id}`)).status).toBe(403)
    expect((await upload(staff)).status).toBe(403)
    expect((await staff.patch(`/api/website/media/${f.media.id}`, { alt: 'Changed' })).status).toBe(403)
    expect((await staff.del(`/api/website/media/${f.media.id}`)).status).toBe(403)
    expect((await staff.post('/api/website/media/generate', { title: 'Wages' })).status).toBe(403)
    expect((await staff.post('/api/website/writer', { action: 'draft', language: 'en', topic: 'Wages' })).status).toBe(403)
    expect(aiCalls()).toBe(before)

    expect(await ctx.db.one('SELECT published FROM firm_sites WHERE slug = $1', [f.slug])).toEqual({ published: true })
    expect(await ctx.db.one('SELECT status FROM blog_posts WHERE id = $1', [f.post.id])).toEqual({ status: 'draft' })
    expect(await ctx.db.one('SELECT count(*)::int AS n FROM blog_posts WHERE org_id = (SELECT org_id FROM blog_posts WHERE id = $1)', [f.post.id])).toEqual({ n: 1 })
    expect(await ctx.db.one('SELECT alt FROM blog_media WHERE id = $1', [f.media.id])).toEqual({ alt: null })
  })

  it('lets lawyers write and publish articles but only owners and admins change the site', async () => {
    const f = await firmSite()
    const lawyer = await join(f.c, 'lawyer')
    expect((await lawyer.put('/api/website/site', { slug: f.slug, published: false })).status).toBe(403)
    expect(await ctx.db.one('SELECT published FROM firm_sites WHERE slug = $1', [f.slug])).toEqual({ published: true })
    expect((await lawyer.patch(`/api/website/posts/${f.post.id}`, { status: 'published' })).status).toBe(200)
    expect((await upload(lawyer, { post_id: f.post.id })).status).toBe(201)
  })

  it('keeps each firm\'s articles and media to itself', async () => {
    const a = await firmSite()
    const b = await firmSite()

    // Reading, changing or deleting another firm's article or media looks like it does not exist.
    expect((await b.c.get(`/api/website/posts/${a.post.id}`)).status).toBe(404)
    expect((await b.c.patch(`/api/website/posts/${a.post.id}`, { title: 'Taken over', status: 'published' })).status).toBe(404)
    expect((await b.c.del(`/api/website/posts/${a.post.id}`)).status).toBe(404)
    expect((await b.c.get(`/api/website/media/${a.media.id}`)).status).toBe(404)
    expect((await b.c.patch(`/api/website/media/${a.media.id}`, { alt: 'Taken over' })).status).toBe(404)
    expect((await b.c.del(`/api/website/media/${a.media.id}`)).status).toBe(404)
    expect((await b.c.get('/api/website/posts')).data.items.map((p: any) => p.id)).toEqual([b.post.id])
    expect((await b.c.get('/api/website/media')).data.items.map((m: any) => m.id)).toEqual([b.media.id])

    // Another firm cannot use the first firm's image as a cover, file an upload under its article or take its web address.
    expect((await b.c.post('/api/website/posts', { title: 'Borrowed cover', cover_media_id: a.media.id })).status).toBe(400)
    expect((await b.c.patch(`/api/website/posts/${b.post.id}`, { cover_media_id: a.media.id })).status).toBe(400)
    expect((await upload(b.c, { post_id: a.post.id })).status).toBe(400)
    expect((await b.c.post('/api/website/media/generate', { title: 'Wages', post_id: a.post.id })).status).toBe(400)
    expect((await b.c.put('/api/website/site', { slug: a.slug, published: true })).status).toBe(409)

    // Pointing an article at the first firm's media neither embeds it, claims it nor makes it public.
    const preview = await b.c.post('/api/website/preview', { body: `![x](media:${a.media.id})` })
    expect(preview.data.html).not.toContain(a.media.id)
    expect((await b.c.post('/api/website/posts', { title: 'Borrowed picture', body: `![x](media:${a.media.id})`, status: 'published' })).status).toBe(201)
    expect((await ctx.app.request(`/f/${b.slug}/media/${a.media.id}`)).status).toBe(404)

    // Nothing of the first firm changed.
    expect(await ctx.db.one('SELECT title, status FROM blog_posts WHERE id = $1', [a.post.id])).toEqual({ title: 'Unpaid wages', status: 'draft' })
    expect(await ctx.db.one('SELECT alt, post_id FROM blog_media WHERE id = $1', [a.media.id])).toEqual({ alt: null, post_id: a.post.id })
    expect(await ctx.db.one('SELECT slug, published FROM firm_sites WHERE slug = $1', [a.slug])).toEqual({ slug: a.slug, published: true })
    // Its draft's image stays private on its own public site too.
    expect((await ctx.app.request(`/f/${a.slug}/media/${a.media.id}`)).status).toBe(404)
  })
})
