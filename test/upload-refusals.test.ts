import { strToU8, zipSync } from 'fflate'
import { beforeAll, describe, expect, it } from 'vitest'
import { registered, setup } from './helpers'
// @ts-expect-error plain browser ESM without type declarations
import ar from '../public/static/app/locales/ar.js'
// @ts-expect-error plain browser ESM without type declarations
import en from '../public/static/app/locales/en.js'

// A refused upload says why: the limit that applies to that file, or the formats that are accepted there.
// The code (and max_mb) is what the app turns into the reader's language.
let ctx: Awaited<ReturnType<typeof setup>>
let c: Awaited<ReturnType<typeof registered>>['c']
beforeAll(async () => {
  ctx = await setup({ MAX_UPLOAD_MB: '2.5', MAX_VIDEO_MB: '4' })
  c = (await registered(ctx.app)).c
})

const MB = 1024 * 1024
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const bytes = (size: number, head: number[] = []) => { const b = new Uint8Array(new ArrayBuffer(size)); b.set(head); return b }
const send = (path: string, field: string, content: Uint8Array<ArrayBuffer>, name: string, type = '', extra: Record<string, string> = {}) => {
  const form = new FormData()
  for (const [k, v] of Object.entries(extra)) form.set(k, v)
  form.set(field, new File([content], name, { type }))
  return c.raw('POST', path, form)
}

describe('files over the limit', () => {
  it('tells the app the exact upload limit', async () => {
    expect((await c.get('/api/auth/me')).data.limits).toEqual({ max_upload_mb: 2.5, max_video_mb: 4 })
  })

  // Just over the limit (refused by the route) and far over it (refused before the body is read).
  const cases: [string, string, string, number, Record<string, string>?][] = [
    ['documents', '/api/documents/upload', 'file', 2.5],
    ['library', '/api/library/sources', 'file', 2.5, { title: 'A law', jurisdiction: 'oman', kind: 'law' }],
    ['firm logo', '/api/org/branding/logo', 'logo', 1],
    ['blog images', '/api/website/media', 'file', 2.5],
    ['Excel import', '/api/import/preview', 'file', 10, { type: 'clients' }]
  ]
  for (const [what, path, field, limit, extra] of cases) {
    it(`${what}: names the limit`, async () => {
      const r = await send(path, field, bytes(limit * MB + 1, PNG), 'big.png', 'image/png', extra)
      expect(r.status).toBe(413)
      expect(r.data.error).toMatchObject({ code: 'file_too_large', details: { max_mb: limit } })
      const far = await send(path, field, bytes((limit + 3) * MB, PNG), 'big.png', 'image/png', extra)
      expect(far.status).toBe(413)
      expect(far.data.error.code).toBe('file_too_large')
      expect(far.data.error.details.max_mb).toBe(path.endsWith('media') ? 4 : limit)
    })
  }

  it('still limits ordinary requests to 3 MB', async () => {
    const r = await c.post('/api/clients', { name: 'x'.repeat(3.5 * MB) })
    expect(r.status).toBe(413)
    expect(r.data.error.code).toBe('payload_too_large')
  })
})

describe('files of the wrong type', () => {
  it('names the formats accepted for each upload', async () => {
    const junk = bytes(2000, [1, 2, 3])
    const code = async (r: Promise<any>) => (await r).data.error.code
    expect(await code(send('/api/documents/upload', 'file', junk, 'a.exe'))).toBe('unsupported_file')
    expect(await code(send('/api/website/media', 'file', junk, 'a.exe'))).toBe('unsupported_media')
    expect(await code(send('/api/org/branding/logo', 'logo', junk, 'a.svg', 'image/svg+xml'))).toBe('unsupported_logo')
    expect(await code(send('/api/org/branding/logo', 'logo', junk, 'a.png', 'image/png'))).toBe('unsupported_logo')
    const client = (await c.post('/api/clients', { name: 'Voice Client' })).data.client
    const kase = (await c.post('/api/cases', { title: 'Voice', client_id: client.id, jurisdiction: 'oman', practice_area: 'commercial' })).data.case
    expect(await code(send(`/api/ai/cases/${kase.id}/dictation`, 'file', junk, 'a.exe'))).toBe('unsupported_audio')
  })

  it('says what is wrong with a spreadsheet', async () => {
    const code = async (content: Uint8Array, name: string) => (await send('/api/import/preview', 'file', new Uint8Array(content), name, '', { type: 'clients' })).data.error.code
    expect(await code(bytes(600, [0xd0, 0xcf, 0x11, 0xe0]), 'old.xls')).toBe('sheet_old_excel')
    expect(await code(strToU8('PK broken'), 'a.xlsx')).toBe('sheet_unreadable')
    expect(await code(zipSync({ 'xl/workbook.xml': strToU8('<workbook/>') }), 'a.xlsx')).toBe('sheet_empty')
    expect(await code(strToU8('Name'), 'a.csv')).toBe('sheet_empty')
    expect(await code(strToU8('Name\n' + 'x\n'.repeat(5001)), 'a.csv')).toBe('sheet_too_many_rows')
  })

  it('has every message in both languages', () => {
    for (const k of ['file_too_large_mb', 'unsupported_requested_file', 'unsupported_media', 'unsupported_audio', 'unsupported_logo',
      'sheet_old_excel', 'sheet_too_many_rows', 'sheet_unreadable', 'sheet_empty', 'file_too_complex']) {
      expect(en[`error.${k}`], k).toBeTruthy()
      expect(ar[`error.${k}`], k).toMatch(/[؀-ۿ]/)
    }
  })
})
