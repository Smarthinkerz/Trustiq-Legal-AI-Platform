import { beforeAll, describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { HttpError } from '../src/lib/errors'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// A PDF with no text layer, like a scanned law: its text can only be read with OCR.
async function scannedPdf() {
  const doc = await PDFDocument.create()
  doc.addPage([595, 842])
  return new Uint8Array(await doc.save())
}

const busy = async () => { throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please retry in a moment.') }

async function whileAiBusy<T>(run: () => Promise<T>): Promise<T> {
  const real = ctx.ai.complete
  ctx.ai.complete = busy
  try { return await run() } finally { ctx.ai.complete = real }
}

describe('Scanned files when the AI cannot read them', () => {
  it('library upload says the scan could not be read, not that the file has no text', async () => {
    const { c } = await registered(ctx.app)
    const form = new FormData()
    for (const [k, v] of Object.entries({ title: 'Labour Law', jurisdiction: 'oman', language: 'ar' })) form.set(k, v)
    form.set('file', new File([await scannedPdf()], 'labour-law.pdf', { type: 'application/pdf' }))
    const r = await whileAiBusy(() => c.post('/api/library/sources', form))
    expect(r.status).toBe(503)
    expect(r.data.error.code).toBe('ocr_failed')
    expect(r.data.error.message).toBe('This file is a scan and its text could not be read. The AI service is busy. Please retry in a moment. You can also paste the text instead.')
  })

  it('library import says the scan could not be read, not that the link is wrong', async () => {
    const { c } = await registered(ctx.app)
    const url = 'https://mjla.gov.om/files/scanned-law.pdf'
    ctx.web.pages.set(url, { type: 'application/pdf', body: await scannedPdf() })
    await c.post('/api/library/imports', { jurisdiction: 'oman', items: [{ url }] })
    await whileAiBusy(() => ctx.runImports())
    const item = (await c.get('/api/library/imports')).data.items.find((i: any) => i.url === url)
    expect(item.status).toBe('failed')
    expect(item.detail).toBe('The law is a scanned file and its text could not be read. The AI service is busy. Please retry in a moment.')
  })

  it('document upload is kept and warns that the scan could not be read', async () => {
    const { c } = await registered(ctx.app)
    const form = new FormData()
    form.set('file', new File([await scannedPdf()], 'judgment.pdf', { type: 'application/pdf' }))
    const r = await whileAiBusy(() => c.post('/api/documents/upload', form))
    expect(r.status).toBe(201)
    expect(r.data.warning).toBe('ocr_failed')

    // A scan the AI reads but finds empty is still reported as having little text.
    ctx.ai.nextReply = ''
    const again = new FormData()
    again.set('file', new File([await scannedPdf()], 'blank.pdf', { type: 'application/pdf' }))
    const blank = await c.post('/api/documents/upload', again)
    expect(blank.status).toBe(201)
    expect(blank.data.warning).toBe('little_text')
  })
})
