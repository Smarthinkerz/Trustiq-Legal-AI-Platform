import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A firm with one client, one case for that client and a portal login for the client.
async function portalClient(c: Awaited<ReturnType<typeof registered>>['c'], name: string) {
  const cl = await c.post('/api/clients', { name })
  const k = await c.post('/api/cases', { title: `${name} matter`, jurisdiction: 'oman', client_id: cl.data.client.id })
  const inv = await c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email: `portal-${crypto.randomUUID().slice(0, 8)}@example.test` })
  const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
  const portal = client(ctx.app)
  expect((await portal.post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)
  return { portal, clientId: cl.data.client.id as string, caseId: k.data.case.id as string }
}

const textFile = (body: string, name = 'note.txt', fields: Record<string, string> = {}) => {
  const fd = new FormData()
  fd.set('file', new File([body], name, { type: 'text/plain' }))
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

describe('client portal documents', () => {
  it('a client downloads only documents shared with them or uploaded by them', async () => {
    const firm = await registered(ctx.app)
    const a = await portalClient(firm.c, 'Client A')
    const b = await portalClient(firm.c, 'Client B')

    const doc = (title: string, clientId: string, shared: boolean) =>
      firm.c.post('/api/documents', { title, client_id: clientId, content: `${title} text`, shared_with_client: shared }).then((r) => r.data.document.id as string)
    const sharedA = await doc('Shared with A', a.clientId, true)
    const internalA = await doc('Internal note on A', a.clientId, false)
    const sharedB = await doc('Shared with B', b.clientId, true)

    expect((await a.portal.get(`/api/portal/documents/${sharedA}/download`)).status).toBe(200)
    // Not shared yet, or another client's document: both look like it does not exist.
    expect((await a.portal.get(`/api/portal/documents/${internalA}/download`)).status).toBe(404)
    expect((await a.portal.get(`/api/portal/documents/${sharedB}/download`)).status).toBe(404)
    expect((await a.portal.get('/api/portal/documents/not-a-uuid/download')).status).toBe(400)

    // A client of another firm cannot reach it either, and staff cannot use the portal route.
    const other = await portalClient((await registered(ctx.app)).c, 'Other firm client')
    expect((await other.portal.get(`/api/portal/documents/${sharedA}/download`)).status).toBe(404)
    expect((await firm.c.get(`/api/portal/documents/${sharedA}/download`)).status).toBe(403)
  })

  it('a client uploads to their own case only, and the firm sees the upload', async () => {
    const firm = await registered(ctx.app)
    const a = await portalClient(firm.c, 'Uploader A')
    const b = await portalClient(firm.c, 'Uploader B')

    expect((await a.portal.post('/api/portal/documents', textFile('x', 'x.txt', { case_id: b.caseId }))).status).toBe(404)
    expect((await a.portal.post('/api/portal/documents', textFile(''))).status).toBe(400)
    const exe = new FormData()
    exe.set('file', new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03])], 'tool.exe'))
    expect((await a.portal.post('/api/portal/documents', exe)).status).toBe(415)

    const up = await a.portal.post('/api/portal/documents', textFile('Signed tenancy contract text', 'tenancy.txt', { case_id: a.caseId, title: 'Tenancy contract' }))
    expect(up.status).toBe(201)
    const id = up.data.document.id as string
    expect(up.data.document.title).toBe('Tenancy contract')

    const dl = await a.portal.get(`/api/portal/documents/${id}/download`)
    expect(dl.status).toBe(200)
    expect(dl.data).toContain('Signed tenancy contract text')
    expect(dl.res.headers.get('cache-control')).toBe('private, no-store')
    expect((await b.portal.get(`/api/portal/documents/${id}/download`)).status).toBe(404)

    const seen = await firm.c.get(`/api/documents/${id}`)
    expect(seen.status).toBe(200)
    expect(seen.data.document).toMatchObject({ uploaded_by_client: true, case_id: a.caseId, client_id: a.clientId })
  })
})
