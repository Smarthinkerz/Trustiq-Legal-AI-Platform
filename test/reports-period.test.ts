import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { gulfToday } from '../src/lib/dates'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })
afterEach(() => { vi.restoreAllMocks() })

// 01:30 in Muscat is still the previous day in UTC: the default period must end on the Gulf date.
function atMuscatEarlyMorning() {
  const now = new Date()
  const utc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 21, 30)
  return utc
}

describe('Reports default period', () => {
  it('ends on today in the Gulf between midnight and 04:00 Muscat', async () => {
    const { c } = await registered(ctx.app)
    const at = atMuscatEarlyMorning()
    const expectedTo = gulfToday(at)
    expect(expectedTo).not.toBe(new Date(at).toISOString().slice(0, 10))
    vi.spyOn(Date, 'now').mockReturnValue(at)

    const r = await c.get('/api/reports')
    expect(r.status).toBe(200)
    expect(r.data.to).toBe(expectedTo)
    expect(Date.parse(r.data.to) - Date.parse(r.data.from)).toBe(90 * 86400_000)

    const insights = await c.get('/api/reports/insights')
    expect(insights.status).toBe(200)
    expect(insights.data.to).toBe(expectedTo)
  })

  it('keeps an explicit period as given', async () => {
    const { c } = await registered(ctx.app)
    const r = await c.get('/api/reports?from=2026-01-01&to=2026-03-31')
    expect(r.data).toMatchObject({ from: '2026-01-01', to: '2026-03-31' })
  })
})
