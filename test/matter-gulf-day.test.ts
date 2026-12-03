import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { registered, setup } from './helpers'

// Matter dates follow the Gulf calendar day. Between midnight and 04:00 in Muscat the UTC day is still yesterday,
// and the database's CURRENT_DATE is the UTC day: a task due yesterday was not yet overdue, a matter opened or
// closed in those hours got yesterday's date, and on New Year's night a new matter got last year's reference.

// 01:30 on 1 January 2027 in Muscat is still 31 December 2026 in UTC.
const EARLY_MUSCAT = Date.parse('2026-12-31T21:30:00Z')
const GULF_DAY = '2027-01-01'
const UTC_DAY = '2026-12-31'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => {
  ctx = await setup()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(EARLY_MUSCAT)
})
afterAll(() => { vi.useRealTimers() })

const day = (v: unknown) => String(v ?? '').slice(0, 10)

describe('matter dates and the Gulf day', () => {
  it('marks a task overdue from the Gulf day after it was due', async () => {
    const { c, me } = await registered(ctx.app)
    for (const [title, due] of [['Due yesterday', UTC_DAY], ['Due today', GULF_DAY]]) {
      expect((await c.post('/api/tasks', { title, due_date: due })).status).toBe(201)
    }
    const items = (await c.get('/api/tasks?scope=all')).data.items as any[]
    const overdue = Object.fromEntries(items.map((t) => [t.title, t.overdue]))
    expect(overdue).toEqual({ 'Due yesterday': true, 'Due today': false })

    const insights = await c.get(`/api/reports/insights?from=2026-12-01&to=${GULF_DAY}`)
    expect(insights.status).toBe(200)
    const lawyer = insights.data.lawyers.find((l: any) => l.id === me.user.id)
    expect(lawyer.overdue_tasks).toBe(1)
  })

  it('opens and closes a matter on the Gulf day, with this year’s reference', async () => {
    const { c } = await registered(ctx.app)
    const created = await c.post('/api/cases', { title: 'New Year matter', jurisdiction: 'oman' })
    expect(created.status).toBe(201)
    const kase = created.data.case
    expect(day(kase.opened_on)).toBe(GULF_DAY)
    expect(kase.reference.startsWith('2027-')).toBe(true)

    const closed = await c.patch(`/api/cases/${kase.id}`, { status: 'closed' })
    expect(closed.status).toBe(200)
    expect(day(closed.data.case.closed_on)).toBe(GULF_DAY)
  })

  it('counts a matter opened and closed on the first Gulf day of the month in that month', async () => {
    const { c } = await registered(ctx.app)
    const created = await c.post('/api/cases', { title: 'First of the month', jurisdiction: 'oman' })
    expect(created.status).toBe(201)
    expect((await c.patch(`/api/cases/${created.data.case.id}`, { status: 'closed' })).status).toBe(200)

    const report = await c.get('/api/reports')
    expect(report.status).toBe(200)
    const months = report.data.cases_by_month as { month: string; opened: number; closed: number }[]
    expect(months).toHaveLength(12)
    expect(months.at(-1)).toEqual({ month: '2027-01', opened: 1, closed: 1 })
    expect(months[0].month).toBe('2026-02')
  })
})
