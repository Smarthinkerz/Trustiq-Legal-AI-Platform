import { afterEach, describe, expect, it, vi } from 'vitest'
import { gulfToday } from '../src/lib/dates'
import { intakeMessages } from '../src/services/lead-intake'

// 01:30 on 30 November in Muscat is still 29 November in UTC.
const EARLY_MUSCAT = Date.parse('2026-11-29T21:30:00Z')

afterEach(() => { vi.useRealTimers() })

describe('today in the Gulf', () => {
  it('moves to the next day at midnight in Muscat, not at midnight UTC', () => {
    expect(gulfToday(Date.parse('2026-11-29T19:59:59Z'))).toBe('2026-11-29')
    expect(gulfToday(Date.parse('2026-11-29T20:00:00Z'))).toBe('2026-11-30')
    expect(gulfToday(EARLY_MUSCAT)).toBe('2026-11-30')
  })

  it('gives the AI intake assistant the Gulf date', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(EARLY_MUSCAT)
    const msgs = intakeMessages({ id: '1', org_id: '1', name: 'A', email: null, phone: null, message: 'Hello', practice_area: null, language: 'en', created_at: new Date() }, { jurisdiction: 'oman' })
    expect(msgs[0]!.content).toContain('Today is 2026-11-30.')
  })
})
