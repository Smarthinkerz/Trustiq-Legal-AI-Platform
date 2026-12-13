import { beforeAll, describe, expect, it } from 'vitest'
import { registered, setup } from './helpers'
import { isBadValue } from '../src/lib/errors'
// @ts-expect-error plain browser ESM without type declarations
import en from '../public/static/app/locales/en.js'
// @ts-expect-error plain browser ESM without type declarations
import ar from '../public/static/app/locales/ar.js'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A NUL character is valid JSON and passes text validation, but PostgreSQL cannot store or compare it.
describe('values the database refuses', () => {
  it('a search with a NUL character gets a clear 400, not a server error', async () => {
    const { c } = await registered(ctx.app)
    for (const path of ['/api/glossary?q=%00', '/api/clauses?q=%00']) {
      const r = await c.get(path)
      expect(r.status, path).toBe(400)
      expect(r.data.error.code).toBe('unsupported_value')
      expect(r.data.error.message).toMatch(/could not be saved/)
    }
  })

  it('a client name with a NUL character is refused with 400 and nothing is saved', async () => {
    const { c } = await registered(ctx.app)
    const r = await c.post('/api/clients', { name: 'Hamad\u0000 Al Busaidi', kind: 'individual' })
    expect(r.status).toBe(400)
    expect(r.data.error.code).toBe('unsupported_value')
    const list = await c.get('/api/clients')
    expect(JSON.stringify(list.data)).not.toContain('Hamad')
  })

  it('a NUL character in a matter title is refused with 400', async () => {
    const { c } = await registered(ctx.app)
    const { data: { client: cl } } = await c.post('/api/clients', { name: 'Sara Al Lawati', kind: 'individual' })
    const r = await c.post('/api/cases', { title: 'Lease\u0000 dispute', jurisdiction: 'oman', client_id: cl.id })
    expect(r.status).toBe(400)
    expect(r.data.error.code).toBe('unsupported_value')
  })

  it('only input value errors are treated as bad requests', () => {
    for (const code of ['22021', '22P05', '22001', '22003', '22007', '22008', '22P02', '23514']) expect(isBadValue({ code })).toBe(true)
    for (const code of ['23505', '23503', '42P01', '40001', '57014', undefined]) expect(isBadValue({ code })).toBe(false)
    expect(isBadValue(null)).toBe(false)
  })

  it('the app shows the reason in both languages', () => {
    expect(en['error.unsupported_value']).toMatch(/could not be saved/)
    expect(ar['error.unsupported_value']).toMatch(/تعذر حفظ/)
  })
})
