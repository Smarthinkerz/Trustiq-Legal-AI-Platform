import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

// A client answering a document request from the portal may send a file up to MAX_UPLOAD_MB,
// like any other upload, not only up to the 3 MB allowed for JSON requests.
let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup({ MAX_UPLOAD_MB: '6' }) })

const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const png = (size: number) => { const b = new Uint8Array(new ArrayBuffer(size)); b.set(PNG_HEAD); return b }

async function requestedItem() {
  const { c } = await registered(ctx.app)
  const cl = await c.post('/api/clients', { name: 'Photo Client' })
  const email = `size-${crypto.randomUUID().slice(0, 6)}@example.test`
  const inv = await c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email })
  const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
  const portal = client(ctx.app)
  expect((await portal.post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)
  const created = await c.post('/api/document-requests', { client_id: cl.data.client.id, title: 'Identity', items: [{ label: 'Passport photo' }] })
  expect(created.status).toBe(201)
  return { portal, path: `/api/portal/document-requests/${created.data.request.id}/items/${created.data.items[0].id}` }
}

const send = (portal: ReturnType<typeof client>, path: string, bytes: Uint8Array<ArrayBuffer>) => {
  const form = new FormData()
  form.set('file', new File([bytes], 'passport.png', { type: 'image/png' }))
  return portal.post(path, form)
}

describe('document request uploads from the portal', () => {
  it('accepts a photo larger than 3 MB and within the upload limit', async () => {
    const { portal, path } = await requestedItem()
    const r = await send(portal, path, png(4 * 1024 * 1024))
    expect(r.status).toBe(201)
  })

  it('still refuses a file over the upload limit', async () => {
    const { portal, path } = await requestedItem()
    const r = await send(portal, path, png(8 * 1024 * 1024))
    expect(r.status).toBe(413)
  })
})
