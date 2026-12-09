import { beforeAll, describe, expect, it } from 'vitest'
import { client, registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])

async function firmWithPortalClient() {
  const firm = await registered(ctx.app)
  const c = firm.c
  const cl = await c.post('/api/clients', { name: 'Requested Client' })
  const k = await c.post('/api/cases', { title: 'Visa matter', jurisdiction: 'oman', client_id: cl.data.client.id })
  const email = `req-${crypto.randomUUID().slice(0, 6)}@example.test`
  const inv = await c.post(`/api/clients/${cl.data.client.id}/portal-invite`, { email })
  const token = new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token')!
  const portal = client(ctx.app)
  expect((await portal.post('/api/auth/accept-invite', { token, name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)
  return { c, portal, email, clientId: cl.data.client.id as string, caseId: k.data.case.id as string }
}

const upload = (portal: ReturnType<typeof client>, path: string, bytes: Uint8Array, name: string) => {
  const form = new FormData()
  form.set('file', new File([new Uint8Array(bytes)], name))
  return portal.post(path, form)
}

describe('document requests', () => {
  it('asks a client for documents, collects uploads in the portal and tracks review', async () => {
    const { c, portal, email, clientId, caseId } = await firmWithPortalClient()
    const created = await c.post('/api/document-requests', {
      client_id: clientId, case_id: caseId, title: 'Residency application', due_date: '2030-01-15', message: 'Clear scans please.',
      items: [{ label: 'Passport copy' }, { label: 'Signed power of attorney', note: 'Notarised' }]
    })
    expect(created.status).toBe(201)
    expect(created.data.portal_users).toBe(1)
    expect(created.data.items.map((i: any) => i.status)).toEqual(['pending', 'pending'])
    const mail = ctx.mails.find((m) => m.to === email && m.subject.startsWith('Documents requested'))
    expect(mail?.text).toContain('Passport copy')
    const id = created.data.request.id
    const [passport, poa] = created.data.items

    // The client sees the checklist and uploads a photo and a text file.
    const list = await portal.get('/api/portal/document-requests')
    expect(list.data.items[0].items.map((i: any) => i.label)).toEqual(['Passport copy', 'Signed power of attorney'])
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${passport.id}`, new Uint8Array([1, 2, 3]), 'x.exe')).status).toBe(415)
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${passport.id}`, PNG, 'passport.png')).status).toBe(201)
    // An unreadable PDF (e.g. a scan) is still accepted for a requested document.
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${passport.id}`, new TextEncoder().encode('%PDF-1.4 broken'), 'scan.pdf')).status).toBe(201)
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${passport.id}`, PNG, 'passport.png')).status).toBe(201)
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${poa.id}`, new TextEncoder().encode('I appoint my lawyer.'), 'poa.txt')).status).toBe(201)
    expect(ctx.mails.some((m) => m.subject.startsWith('Requested document received: Passport copy'))).toBe(true)

    let detail = await c.get(`/api/document-requests/${id}`)
    expect(detail.data.items.map((i: any) => i.status)).toEqual(['uploaded', 'uploaded'])
    const docId = detail.data.items[0].document_id
    const file = await ctx.app.request(`/api/documents/${docId}/file`, { headers: { cookie: c.cookie } })
    expect(file.headers.get('content-type')).toBe('image/png')
    const caseDocs = await c.get(`/api/documents?case_id=${caseId}`)
    expect(caseDocs.data.items.some((d: any) => d.title === 'Passport copy')).toBe(true)

    // Return one to the client, who uploads it again; then accept both.
    detail = await c.post(`/api/document-requests/${id}/items/${poa.id}/review`, { accepted: false, reason: 'Not signed' })
    expect(detail.data.items[1].status).toBe('rejected')
    expect(ctx.mails.some((m) => m.to === email && m.text.includes('Not signed'))).toBe(true)
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${poa.id}`, new TextEncoder().encode('Signed: client'), 'poa2.txt')).status).toBe(201)
    await c.post(`/api/document-requests/${id}/items/${passport.id}/review`, { accepted: true })
    expect((await c.get(`/api/document-requests/${id}`)).data.request.status).toBe('open')
    const done = await c.post(`/api/document-requests/${id}/items/${poa.id}/review`, { accepted: true })
    expect(done.data.request.status).toBe('completed')
    // Accepted items cannot be replaced.
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${poa.id}`, PNG, 'again.png')).status).toBe(409)
    const summary = await c.get(`/api/document-requests?client_id=${clientId}`)
    expect(summary.data.items[0]).toMatchObject({ items: 2, accepted: 2, status: 'completed' })
  })

  it('decides each upload once when the firm and the client act at the same time', async () => {
    const { c, portal, email, clientId } = await firmWithPortalClient()
    const created = await c.post('/api/document-requests', { client_id: clientId, title: 'Lease renewal', items: [{ label: 'Trade licence' }] })
    const id = created.data.request.id
    const item = created.data.items[0]
    const path = `/api/portal/document-requests/${id}/items/${item.id}`
    expect((await upload(portal, path, PNG, 'licence.png')).status).toBe(201)

    // A double submitted return emails the client once.
    const before = ctx.mails.filter((m) => m.to === email && m.subject.startsWith('Please upload again')).length
    const returns = await Promise.all([0, 1].map(() => c.post(`/api/document-requests/${id}/items/${item.id}/review`, { accepted: false, reason: 'Expired' })))
    expect(returns.map((r) => r.status).sort()).toEqual([200, 409])
    expect(ctx.mails.filter((m) => m.to === email && m.subject.startsWith('Please upload again')).length).toBe(before + 1)

    // The client uploads again while the firm accepts: either the accepted item stays accepted, or the firm is told the file changed.
    expect((await upload(portal, path, PNG, 'licence2.png')).status).toBe(201)
    const race = await Promise.all([c.post(`/api/document-requests/${id}/items/${item.id}/review`, { accepted: true }), upload(portal, path, PNG, 'licence3.png')])
    expect(race.map((r) => r.status).sort()).toContain(409)
    const detail = (await c.get(`/api/document-requests/${id}`)).data
    const row = await ctx.db.one(`SELECT count(*)::int AS n FROM documents WHERE client_id = $1 AND title = 'Trade licence'`, [clientId])
    if (race[0].status === 200) {
      // Accepted first: the late upload is refused and nothing new is filed.
      expect(detail.items[0].status).toBe('accepted')
      expect(detail.request.status).toBe('completed')
      expect(row).toEqual({ n: 2 })
    } else {
      // Uploaded first: the firm's accept is refused and the new file waits for review.
      expect(detail.items[0].status).toBe('uploaded')
      expect(row).toEqual({ n: 3 })
    }
  })

  it('sends one reminder when two reminder clicks arrive together', async () => {
    const { c, clientId } = await firmWithPortalClient()
    const r = await c.post('/api/document-requests', { client_id: clientId, title: 'Lease documents', items: [{ label: 'Signed lease' }] })
    const id = r.data.request.id
    const before = ctx.mails.filter((m) => m.subject.startsWith('Reminder: documents requested')).length
    const both = await Promise.all([0, 1].map(() => c.post(`/api/document-requests/${id}/remind`)))
    expect(both.map((x) => x.status).sort()).toEqual([200, 429])
    expect(ctx.mails.filter((m) => m.subject.startsWith('Reminder: documents requested')).length).toBe(before + 1)
  })

  it('reminds, cancels and keeps requests private to the client and firm', async () => {
    const { c, portal, clientId } = await firmWithPortalClient()
    const r = await c.post('/api/document-requests', { client_id: clientId, title: 'KYC', items: [{ label: 'Trade licence' }] })
    const id = r.data.request.id
    const remind = await c.post(`/api/document-requests/${id}/remind`)
    expect(remind.status).toBe(200)
    expect(remind.data.emailed).toBe(1)
    expect((await c.post(`/api/document-requests/${id}/remind`)).status).toBe(429)

    // Another firm and another client cannot see or upload to it.
    const other = await firmWithPortalClient()
    expect((await other.c.get(`/api/document-requests/${id}`)).status).toBe(404)
    expect((await upload(other.portal, `/api/portal/document-requests/${id}/items/${r.data.items[0].id}`, PNG, 'a.png')).status).toBe(404)
    expect((await portal.get('/api/document-requests')).status).toBe(403)

    expect((await c.post(`/api/document-requests/${id}/cancel`)).status).toBe(200)
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${r.data.items[0].id}`, PNG, 'a.png')).status).toBe(409)
    expect((await c.post('/api/document-requests', { client_id: clientId, case_id: other.caseId, title: 'Bad', items: [{ label: 'x' }] })).status).toBe(400)
  })
})

describe('document request emails when the mail server fails', () => {
  // Fails every send to one address while the test body runs, then restores the shared fake mailer.
  async function withMailDown<T>(to: string, fn: () => Promise<T>) {
    const send = ctx.mailer.send
    ctx.mailer.send = async (m) => { if (m.to === to) throw Object.assign(new Error('smtp ECONNECTION'), { code: 'ECONNECTION' }); return send(m) }
    try { return await fn() } finally { ctx.mailer.send = send }
  }

  it('tells the lawyer when the new request email could not be sent', async () => {
    const { c, email, clientId } = await firmWithPortalClient()
    const r = await withMailDown(email, () => c.post('/api/document-requests', { client_id: clientId, title: 'Bank letters', items: [{ label: 'Bank letter' }] }))
    expect(r.status).toBe(201)
    expect(r.data.portal_users).toBe(1)
    expect(r.data.emailed).toBe(0)
    expect(r.data.email_failed).toBe(1)
  })

  it('lets the lawyer send the reminder again when the mail server was down', async () => {
    const { c, email, clientId } = await firmWithPortalClient()
    const r = await c.post('/api/document-requests', { client_id: clientId, title: 'Payroll records', items: [{ label: 'Payroll sheet' }] })
    const id = r.data.request.id
    const failed = await withMailDown(email, () => c.post(`/api/document-requests/${id}/remind`))
    expect(failed.status).toBe(503)
    expect(failed.data.error.code).toBe('email_failed')

    // The mail server is back: the reminder goes out now, not an hour later, and only once.
    const sent = await c.post(`/api/document-requests/${id}/remind`)
    expect(sent.status).toBe(200)
    expect(sent.data.emailed).toBe(1)
    expect(ctx.mails.filter((m) => m.to === email && m.subject.startsWith('Reminder: documents requested'))).toHaveLength(1)
    expect((await c.post(`/api/document-requests/${id}/remind`)).status).toBe(429)
  })

  it('tells the lawyer when the email asking for a new upload could not be sent', async () => {
    const { c, portal, email, clientId } = await firmWithPortalClient()
    const r = await c.post('/api/document-requests', { client_id: clientId, title: 'Identity', items: [{ label: 'Passport copy' }] })
    const id = r.data.request.id
    const itemId = r.data.items[0].id
    expect((await upload(portal, `/api/portal/document-requests/${id}/items/${itemId}`, PNG, 'p.png')).status).toBe(201)
    const back = await withMailDown(email, () => c.post(`/api/document-requests/${id}/items/${itemId}/review`, { accepted: false, reason: 'Blurred' }))
    expect(back.status).toBe(200)
    expect(back.data.items[0].status).toBe('rejected')
    expect(back.data.emailed).toBe(0)
    expect(back.data.email_failed).toBe(1)
  })
})
