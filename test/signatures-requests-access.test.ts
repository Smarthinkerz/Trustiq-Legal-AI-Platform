import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

async function join(owner: any, role: 'lawyer' | 'staff') {
  const inv = await owner.post('/api/org/invites', { email: `${role}-${crypto.randomUUID().slice(0, 8)}@firm.test`, role })
  expect(inv.status).toBe(201)
  const c = client(ctx.app)
  const r = await c.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: `${role} person`, password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return c
}

async function portalUser(owner: any, clientId: string) {
  const email = `portal-${crypto.randomUUID().slice(0, 8)}@example.test`
  const inv = await owner.post(`/api/clients/${clientId}/portal-invite`, { email })
  expect(inv.status).toBe(201)
  const portal = client(ctx.app)
  const r = await portal.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: 'Client Person', password: 'Str0ngPassw0rd' })
  expect(r.status).toBe(201)
  return { portal, email }
}

const upload = (portal: ReturnType<typeof client>, path: string, name: string) => {
  const form = new FormData()
  form.set('file', new File([new TextEncoder().encode('Passport scan text')], name))
  return portal.post(path, form)
}

// A firm with a client on the portal, a matter, a document out for signature and an open document request.
async function firm() {
  const owner = await registered(ctx.app)
  const cl = (await owner.c.post('/api/clients', { name: 'Hidden Holdings LLC', email: 'hidden@example.test' })).data.client
  const k = (await owner.c.post('/api/cases', { title: 'Share transfer', jurisdiction: 'oman', client_id: cl.id })).data.case
  const doc = (await owner.c.post('/api/documents', { title: 'Confidential share purchase', content: 'SHARE PURCHASE AGREEMENT\n1. Price\nSecret price terms.', client_id: cl.id, case_id: k.id, language: 'en' })).data.document
  const sig = await owner.c.post('/api/signatures', { document_id: doc.id, signers: [{ name: 'Hidden Signer', email: 'signer@example.test', client_id: cl.id }], send_email: false })
  expect(sig.status).toBe(201)
  const req = await owner.c.post('/api/document-requests', { client_id: cl.id, case_id: k.id, title: 'Private onboarding papers', items: [{ label: 'Passport copy' }, { label: 'Trade licence' }] })
  expect(req.status).toBe(201)
  return { owner, cl, k, doc, sig: { id: sig.data.id as string }, req: req.data.request, items: req.data.items }
}

const sigRow = (id: string) => ctx.db.one('SELECT status FROM signature_requests WHERE id = $1', [id])
const reqRow = (id: string) => ctx.db.one('SELECT status FROM document_requests WHERE id = $1', [id])
const itemRows = (id: string) => ctx.db.query('SELECT status FROM document_request_items WHERE request_id = $1 ORDER BY position', [id])

describe('e-signatures and document requests: who can do what', () => {
  it('requires sign in on every route', async () => {
    const anon = client(ctx.app)
    const id = crypto.randomUUID()
    expect((await anon.get('/api/signatures')).status).toBe(401)
    expect((await anon.get(`/api/signatures/${id}`)).status).toBe(401)
    expect((await anon.post('/api/signatures', { document_id: id, signers: [{ name: 'Anon', email: 'a@example.test' }] })).status).toBe(401)
    expect((await anon.post(`/api/signatures/${id}/remind`)).status).toBe(401)
    expect((await anon.post(`/api/signatures/${id}/cancel`)).status).toBe(401)
    expect((await anon.get(`/api/signatures/${id}/signed-copy`)).status).toBe(401)
    expect((await anon.get('/api/document-requests')).status).toBe(401)
    expect((await anon.get(`/api/document-requests/${id}`)).status).toBe(401)
    expect((await anon.post('/api/document-requests', { client_id: id, title: 'Anon', items: [{ label: 'X' }] })).status).toBe(401)
    expect((await anon.post(`/api/document-requests/${id}/items/${id}/review`, { accepted: true })).status).toBe(401)
    expect((await anon.post(`/api/document-requests/${id}/remind`)).status).toBe(401)
    expect((await anon.post(`/api/document-requests/${id}/cancel`)).status).toBe(401)
  })

  it('lets staff follow signatures and requests but not send, chase, cancel or review them', async () => {
    const f = await firm()
    const staff = await join(f.owner.c, 'staff')
    // Upload one item so there is something to review.
    const { portal } = await portalUser(f.owner.c, f.cl.id)
    expect((await upload(portal, `/api/portal/document-requests/${f.req.id}/items/${f.items[0].id}`, 'passport.txt')).status).toBe(201)

    expect(JSON.stringify((await staff.get('/api/signatures')).data)).toContain('Confidential share purchase')
    expect((await staff.get(`/api/signatures/${f.sig.id}`)).status).toBe(200)
    expect(JSON.stringify((await staff.get('/api/document-requests')).data)).toContain('Private onboarding papers')
    expect((await staff.get(`/api/document-requests/${f.req.id}`)).status).toBe(200)

    const mails = ctx.mails.length
    expect((await staff.post('/api/signatures', { document_id: f.doc.id, signers: [{ name: 'Staff Signer', email: 'staff-signer@example.test' }] })).status).toBe(403)
    expect((await staff.post(`/api/signatures/${f.sig.id}/remind`)).status).toBe(403)
    expect((await staff.post(`/api/signatures/${f.sig.id}/cancel`)).status).toBe(403)
    expect((await staff.post('/api/document-requests', { client_id: f.cl.id, title: 'Staff request', items: [{ label: 'Anything' }] })).status).toBe(403)
    expect((await staff.post(`/api/document-requests/${f.req.id}/items/${f.items[0].id}/review`, { accepted: false, reason: 'Blurry' })).status).toBe(403)
    expect((await staff.post(`/api/document-requests/${f.req.id}/remind`)).status).toBe(403)
    expect((await staff.post(`/api/document-requests/${f.req.id}/cancel`)).status).toBe(403)
    expect(ctx.mails.length).toBe(mails)

    expect(await sigRow(f.sig.id)).toMatchObject({ status: 'pending' })
    expect(await ctx.db.query('SELECT 1 FROM signature_requests WHERE document_id = $1', [f.doc.id])).toHaveLength(1)
    expect(await reqRow(f.req.id)).toMatchObject({ status: 'open' })
    expect((await itemRows(f.req.id)).map((r: any) => r.status)).toEqual(['uploaded', 'pending'])
    expect(await ctx.db.query('SELECT 1 FROM document_requests WHERE client_id = $1', [f.cl.id])).toHaveLength(1)
  })

  it('keeps one firm out of another firm\'s signatures and requests', async () => {
    const f = await firm()
    const b = await registered(ctx.app)
    const bClient = (await b.c.post('/api/clients', { name: 'B Client' })).data.client
    const mails = ctx.mails.length

    expect(JSON.stringify((await b.c.get('/api/signatures')).data)).not.toContain('Confidential share purchase')
    expect(JSON.stringify((await b.c.get(`/api/signatures?document_id=${f.doc.id}`)).data)).not.toContain('Confidential')
    expect((await b.c.get(`/api/signatures/${f.sig.id}`)).status).toBe(404)
    expect((await b.c.post(`/api/signatures/${f.sig.id}/remind`)).status).toBe(404)
    expect((await b.c.post(`/api/signatures/${f.sig.id}/cancel`)).status).toBe(404)
    expect((await b.c.get(`/api/signatures/${f.sig.id}/signed-copy`)).status).toBe(404)
    // Sending another firm's document for signature, or naming another firm's client as signer.
    expect((await b.c.post('/api/signatures', { document_id: f.doc.id, signers: [{ name: 'Thief', email: 'thief@example.test' }] })).status).toBe(404)
    const bDoc = (await b.c.post('/api/documents', { title: 'B letter', content: 'Text to sign.', language: 'en' })).data.document
    expect((await b.c.post('/api/signatures', { document_id: bDoc.id, signers: [{ name: 'Thief', email: 'thief@example.test', client_id: f.cl.id }] })).status).toBe(400)

    expect(JSON.stringify((await b.c.get('/api/document-requests')).data)).not.toContain('Private onboarding')
    expect(JSON.stringify((await b.c.get(`/api/document-requests?client_id=${f.cl.id}`)).data)).not.toContain('Private onboarding')
    expect((await b.c.get(`/api/document-requests/${f.req.id}`)).status).toBe(404)
    expect((await b.c.post(`/api/document-requests/${f.req.id}/items/${f.items[0].id}/review`, { accepted: true })).status).toBe(404)
    expect((await b.c.post(`/api/document-requests/${f.req.id}/remind`)).status).toBe(404)
    expect((await b.c.post(`/api/document-requests/${f.req.id}/cancel`)).status).toBe(404)
    expect((await b.c.post('/api/document-requests', { client_id: f.cl.id, title: 'Fishing', items: [{ label: 'X' }] })).status).toBe(400)
    expect((await b.c.post('/api/document-requests', { client_id: bClient.id, case_id: f.k.id, title: 'Fishing', items: [{ label: 'X' }] })).status).toBe(400)
    expect(ctx.mails.length).toBe(mails)

    expect(await sigRow(f.sig.id)).toMatchObject({ status: 'pending' })
    expect(await reqRow(f.req.id)).toMatchObject({ status: 'open' })
    expect((await itemRows(f.req.id)).map((r: any) => r.status)).toEqual(['pending', 'pending'])
    expect(await ctx.db.query('SELECT 1 FROM signature_requests WHERE document_id = $1', [f.doc.id])).toHaveLength(1)

    // The firm itself still gets a conflict, not "not found", when a request is already cancelled.
    expect((await f.owner.c.post(`/api/signatures/${f.sig.id}/cancel`)).status).toBe(200)
    expect((await f.owner.c.post(`/api/signatures/${f.sig.id}/cancel`)).status).toBe(409)
    expect((await f.owner.c.post(`/api/document-requests/${f.req.id}/cancel`)).status).toBe(200)
    expect((await f.owner.c.post(`/api/document-requests/${f.req.id}/cancel`)).status).toBe(409)
    expect((await b.c.post(`/api/signatures/${f.sig.id}/cancel`)).status).toBe(404)
    expect((await b.c.post(`/api/document-requests/${f.req.id}/cancel`)).status).toBe(404)
  })

  it('keeps a portal client to their own requests and signatures, even within the same firm', async () => {
    const f = await firm()
    const other = (await f.owner.c.post('/api/clients', { name: 'Other Client' })).data.client
    const { portal } = await portalUser(f.owner.c, other.id)

    expect((await portal.get('/api/document-requests')).status).toBe(403)
    expect((await portal.get('/api/signatures')).status).toBe(403)
    expect(JSON.stringify((await portal.get('/api/portal/document-requests')).data)).not.toContain('Private onboarding')
    expect(JSON.stringify((await portal.get('/api/portal/signatures')).data)).not.toContain('Confidential share purchase')
    expect((await upload(portal, `/api/portal/document-requests/${f.req.id}/items/${f.items[0].id}`, 'passport.txt')).status).toBe(404)
    const signer = await ctx.db.one('SELECT id FROM signature_signers WHERE request_id = $1', [f.sig.id])
    expect((await portal.post(`/api/portal/signatures/${signer!.id}/open`)).status).toBe(404)
    expect((await itemRows(f.req.id)).map((r: any) => r.status)).toEqual(['pending', 'pending'])
  })
})
