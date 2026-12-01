import { beforeAll, describe, expect, it } from 'vitest'
import { registered, setup } from './helpers'

// GET /api/library/chunks/:id returns one passage of the law library with its citation.
// A firm reads its own passages and the shared library, never another firm's.
const ADMIN = 'ops-chunks@trustiq.test'
let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup({ PLATFORM_ADMIN_EMAILS: ADMIN }) })

type Client = Awaited<ReturnType<typeof registered>>['c']

async function upload(c: Client, fields: Record<string, string>) {
  const form = new FormData()
  for (const [k, v] of Object.entries(fields)) form.set(k, v)
  const r = await c.post('/api/library/sources', form)
  expect(r.status).toBe(201)
  return r.data.source.id as string
}

const chunkOf = async (sourceId: string) =>
  (await ctx.db.one<{ id: string }>('SELECT id FROM library_chunks WHERE source_id = $1 ORDER BY id LIMIT 1', [sourceId]))!.id

describe('library passage read', () => {
  it('returns own and shared passages and hides other firms', async () => {
    const firm = await registered(ctx.app)
    const other = await registered(ctx.app)
    const admin = await registered(ctx.app, { email: ADMIN })

    const own = await upload(firm.c, { title: 'Test Agencies Law', number: '91/2030', year: '2030', jurisdiction: 'oman', kind: 'royal_decree', language: 'en',
      text: 'Article 3\nAn agency contract must be registered with the Ministry within sixty days of its signature.' })
    const theirs = await upload(other.c, { title: 'Private Firm Notes Law', number: '92/2030', year: '2030', jurisdiction: 'oman', kind: 'royal_decree', language: 'en',
      text: 'Article 1\nThis passage belongs to another firm only.' })
    const shared = await upload(admin.c, { title: 'Shared Courts Law', number: '93/2030', year: '2030', jurisdiction: 'oman', kind: 'royal_decree', language: 'en', scope: 'platform',
      text: 'Article 2\nHearings are held in public unless the court orders otherwise.' })

    const ownRead = await firm.c.get(`/api/library/chunks/${await chunkOf(own)}`)
    expect(ownRead.status).toBe(200)
    expect(ownRead.data.passage.source_id).toBe(own)
    expect(ownRead.data.passage.text).toContain('sixty days')
    expect(ownRead.data.passage.citation).toEqual(expect.any(String))
    expect(ownRead.data.passage.citation.length).toBeGreaterThan(0)

    const sharedRead = await firm.c.get(`/api/library/chunks/${await chunkOf(shared)}`)
    expect(sharedRead.status).toBe(200)
    expect(sharedRead.data.passage.text).toContain('held in public')

    const otherRead = await firm.c.get(`/api/library/chunks/${await chunkOf(theirs)}`)
    expect(otherRead.status).toBe(404)
    expect(JSON.stringify(otherRead.data)).not.toContain('another firm')
  })

  it('rejects bad ids and anonymous requests', async () => {
    const { c } = await registered(ctx.app)
    expect((await c.get('/api/library/chunks/not-a-uuid')).status).toBe(400)
    expect((await c.get(`/api/library/chunks/${crypto.randomUUID()}`)).status).toBe(404)
    const anon = await ctx.app.request(`/api/library/chunks/${crypto.randomUUID()}`)
    expect(anon.status).toBe(401)
  })
})
