import { beforeAll, describe, expect, it } from 'vitest'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// The Starter plan allows 5 open cases.
const LIMIT = 5

async function starterFirm() {
  const r = await registered(ctx.app)
  await ctx.db.query(`UPDATE organizations SET plan = 'starter' WHERE id = $1`, [r.me.org.id])
  return r
}

async function openCases(c: any, n: number, status = 'active') {
  const ids: string[] = []
  for (let i = 0; i < n; i++) {
    const r = await c.post('/api/cases', { title: `Matter ${status} ${i}`, jurisdiction: 'oman', status })
    expect(r.status).toBe(201)
    ids.push(r.data.case.id)
  }
  return ids
}

const openCount = async (orgId: string) =>
  (await ctx.db.one(`SELECT count(*)::int AS n FROM cases WHERE org_id = $1 AND status <> 'closed'`, [orgId]))!.n

const upload = (c: any, csv: string) => {
  const form = new FormData()
  form.set('type', 'cases')
  form.set('file', new File([csv], 'sheet.csv'))
  return c.raw('POST', '/api/import', form)
}

describe('the open case limit holds for requests sent together', () => {
  it('two cases created at the same moment for the last open case: only one is created', async () => {
    const { c, me } = await starterFirm()
    await openCases(c, LIMIT - 1)
    const results = await Promise.all([
      c.post('/api/cases', { title: 'Last slot one', jurisdiction: 'oman' }),
      c.post('/api/cases', { title: 'Last slot two', jurisdiction: 'oman' })
    ])
    expect(results.map((r: any) => r.status).sort()).toEqual([201, 402])
    expect(await openCount(me.org.id)).toBe(LIMIT)
  })

  it('two closed cases reopened at the same moment for the last open case: only one reopens', async () => {
    const { c, me } = await starterFirm()
    await openCases(c, LIMIT - 1)
    const [a, b] = await openCases(c, 2, 'closed')
    const results = await Promise.all([
      c.patch(`/api/cases/${a}`, { status: 'active' }),
      c.patch(`/api/cases/${b}`, { status: 'active' })
    ])
    expect(results.map((r: any) => r.status).sort()).toEqual([200, 402])
    expect(await openCount(me.org.id)).toBe(LIMIT)
  })

  it('the same case reopened twice at once is not refused by its own reopening', async () => {
    const { c, me } = await starterFirm()
    await openCases(c, LIMIT - 1)
    const [a] = await openCases(c, 1, 'closed')
    const results = await Promise.all([
      c.patch(`/api/cases/${a}`, { status: 'active' }),
      c.patch(`/api/cases/${a}`, { status: 'active' })
    ])
    expect(results.map((r: any) => r.status)).toEqual([200, 200])
    expect(await openCount(me.org.id)).toBe(LIMIT)
  })

  it('a reopening that finishes while the same one is being checked does not count against it', async () => {
    const { c, me } = await starterFirm()
    await openCases(c, LIMIT - 1)
    const [a] = await openCases(c, 1, 'closed')
    // The other reopening lands right after this request has read the case as closed.
    const one = ctx.db.one
    let other: Promise<any> | null = null
    ctx.db.one = (async (sql: string, params?: unknown[]) => {
      const row = await one.call(ctx.db, sql, params as any)
      if (!other && sql.startsWith('SELECT status, client_id, opposing_party FROM cases')) {
        other = c.patch(`/api/cases/${a}`, { status: 'active' })
        await other
      }
      return row
    }) as typeof one
    try {
      expect((await c.patch(`/api/cases/${a}`, { status: 'active' })).status).toBe(200)
    } finally { ctx.db.one = one }
    expect((await other!).status).toBe(200)
    expect(await openCount(me.org.id)).toBe(LIMIT)
  })

  it('an import and a new case at the same moment cannot pass the limit together', async () => {
    const { c, me } = await starterFirm()
    await openCases(c, LIMIT - 2)
    const results = await Promise.all([
      upload(c, 'Title\nImported matter one\nImported matter two\n'),
      c.post('/api/cases', { title: 'Typed in matter', jurisdiction: 'oman' })
    ])
    expect(results.filter((r: any) => r.status === 402)).toHaveLength(1)
    expect(await openCount(me.org.id)).toBeLessThanOrEqual(LIMIT)
  })

  it('an enquiry converted into a case at the same moment as a new case: only one opens', async () => {
    const { c, me } = await starterFirm()
    await openCases(c, LIMIT - 1)
    const lead = (await c.post('/api/website/leads', { name: 'Salim Al Harthy', email: 'salim@example.test', message: 'Contract question.' })).data.lead
    const results = await Promise.all([
      c.post(`/api/website/leads/${lead.id}/convert`, { client: { name: 'Salim Al Harthy' }, case: { title: 'Contract review', jurisdiction: 'oman' } }),
      c.post('/api/cases', { title: 'Typed in matter', jurisdiction: 'oman' })
    ])
    // Whichever arrives first wins; the other is refused.
    expect(results.filter((r: any) => r.status === 402)).toHaveLength(1)
    expect(results.filter((r: any) => r.status === 200 || r.status === 201)).toHaveLength(1)
    expect(await openCount(me.org.id)).toBe(LIMIT)
  })
})
