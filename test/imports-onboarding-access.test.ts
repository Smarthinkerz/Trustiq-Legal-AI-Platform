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

const upload = (c: any, path: string, type: string, csv: string) => {
  const form = new FormData()
  form.set('type', type)
  form.set('file', new File([csv], 'sheet.csv'))
  return c.raw('POST', path, form)
}

const clientsCsv = (name: string) => `Name,Email\n${name},${crypto.randomUUID().slice(0, 8)}@example.test\n`

describe('spreadsheet imports: who can do what', () => {
  it('requires sign in for templates, previews and imports', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/import/template/clients')).status).toBe(401)
    expect((await upload(anon, '/api/import/preview', 'clients', clientsCsv('Anon Client'))).status).toBe(401)
    expect((await upload(anon, '/api/import', 'clients', clientsCsv('Anon Client'))).status).toBe(401)
  })

  it('lets lawyers import but not staff or portal clients, and writes nothing for them', async () => {
    const owner = await registered(ctx.app)
    const lawyer = await join(owner.c, 'lawyer')
    const staff = await join(owner.c, 'staff')
    const cl = (await owner.c.post('/api/clients', { name: 'Portal Holder LLC' })).data.client
    const inv = await owner.c.post(`/api/clients/${cl.id}/portal-invite`, { email: `portal-${crypto.randomUUID().slice(0, 8)}@example.test` })
    const portal = client(ctx.app)
    expect((await portal.post('/api/auth/accept-invite', { token: new URL(inv.data.invite_url.replace('#', '')).searchParams.get('token'), name: 'Client Person', password: 'Str0ngPassw0rd' })).status).toBe(201)

    for (const who of [staff, portal]) {
      expect((await upload(who, '/api/import/preview', 'clients', clientsCsv('Blocked Client'))).status).toBe(403)
      expect((await upload(who, '/api/import', 'clients', clientsCsv('Blocked Client'))).status).toBe(403)
      expect((await upload(who, '/api/import', 'cases', 'Title\nBlocked matter\n')).status).toBe(403)
    }
    expect((await portal.get('/api/import/template/cases')).status).toBe(403)
    const names = (await owner.c.get('/api/clients')).data.items.map((x: any) => x.name)
    expect(names).not.toContain('Blocked Client')
    expect((await owner.c.get('/api/cases')).data.items.map((x: any) => x.title)).not.toContain('Blocked matter')

    // Staff may still download the blank template.
    expect((await staff.get('/api/import/template/clients')).status).toBe(200)

    const preview = await upload(lawyer, '/api/import/preview', 'clients', clientsCsv('Lawyer Client'))
    expect(preview.status).toBe(200)
    expect(preview.data.valid).toBe(1)
    const done = await upload(lawyer, '/api/import', 'clients', clientsCsv('Lawyer Client'))
    expect(done.status).toBe(200)
    expect(done.data.created).toBe(1)
  })

  it('keeps imported records inside the importing firm', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    // Firm B already has a client with the same name; firm A's import must not link to it or skip it.
    const bClient = (await b.c.post('/api/clients', { name: 'Shared Name Holdings' })).data.client
    const done = await upload(a.c, '/api/import', 'cases', 'Title,Client\nHarbour lease claim,Shared Name Holdings\n')
    expect(done.status).toBe(200)
    expect(done.data).toMatchObject({ created: 1, clients_created: 1 })

    const aCase = (await a.c.get('/api/cases')).data.items.find((k: any) => k.title === 'Harbour lease claim')
    expect(aCase).toBeTruthy()
    expect(aCase.client_id).not.toBe(bClient.id)
    expect((await b.c.get('/api/cases')).data.items.map((k: any) => k.title)).not.toContain('Harbour lease claim')
    expect((await b.c.get('/api/clients')).data.items.filter((x: any) => x.name === 'Shared Name Holdings')).toHaveLength(1)

    // An import of the same client list in firm B is not treated as a duplicate of firm A's rows.
    const again = await upload(b.c, '/api/import', 'clients', clientsCsv('Firm A Only Client'))
    expect(again.data.created).toBe(1)
    await upload(a.c, '/api/import', 'clients', clientsCsv('Firm A Only Client'))
    expect((await a.c.get('/api/clients')).data.items.filter((x: any) => x.name === 'Firm A Only Client')).toHaveLength(1)
  })
})

describe('matter onboarding register: who can do what', () => {
  it('requires sign in and keeps staff and portal clients out', async () => {
    const anon = client(ctx.app)
    expect((await anon.get('/api/onboarding')).status).toBe(401)
    expect((await anon.get('/api/onboarding?format=csv')).status).toBe(401)
    expect((await anon.put('/api/onboarding/settings', { required: [] })).status).toBe(401)

    const owner = await registered(ctx.app)
    const staff = await join(owner.c, 'staff')
    expect((await staff.get('/api/onboarding')).status).toBe(403)
    expect((await staff.get('/api/onboarding?format=csv')).status).toBe(403)
    expect((await staff.put('/api/onboarding/settings', { required: [] })).status).toBe(403)
    // The firm's settings are unchanged after the refused attempt.
    expect((await owner.c.get('/api/onboarding')).data.required).toEqual(['conflict', 'kyc', 'poa', 'engagement'])
  })

  it('exports only the firm\'s own matters and settings apply to one firm', async () => {
    const a = await registered(ctx.app)
    const b = await registered(ctx.app)
    const cl = (await a.c.post('/api/clients', { name: 'Private Client Co' })).data.client
    expect((await a.c.post('/api/cases', { title: 'Firm A confidential matter', jurisdiction: 'oman', client_id: cl.id })).status).toBe(201)

    const csv = await b.c.get('/api/onboarding?format=csv')
    expect(csv.status).toBe(200)
    expect(String(csv.data)).not.toContain('Firm A confidential matter')
    expect(String(csv.data)).not.toContain('Private Client Co')

    expect((await b.c.put('/api/onboarding/settings', { required: ['conflict'] })).status).toBe(200)
    expect((await a.c.get('/api/onboarding')).data.required).toEqual(['conflict', 'kyc', 'poa', 'engagement'])
    expect((await b.c.get('/api/onboarding')).data.required).toEqual(['conflict'])
  })
})
