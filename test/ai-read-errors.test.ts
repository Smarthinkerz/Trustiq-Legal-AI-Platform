import { beforeAll, describe, expect, it } from 'vitest'
import { HttpError } from '../src/lib/errors'
import { registered, setup } from './helpers'

let ctx: Awaited<ReturnType<typeof setup>>
beforeAll(async () => { ctx = await setup() })

// The three "read this document into the form" routes. A busy or slow AI service must say "try again",
// not "the AI could not read this document, type the details", which sends the lawyer to retype a readable file.
describe('document readers keep the AI service message', () => {
  const TEXT = 'Judgment and notice text long enough to read. Dated 2026-01-10. Number 118/2026. Pay within 15 days.'

  async function prepare() {
    const { c } = await registered(ctx.app)
    const k = await c.post('/api/cases', { title: 'Reader errors', jurisdiction: 'oman' })
    const d = await c.post('/api/documents', { title: 'Scan', content: TEXT, case_id: k.data.case.id })
    expect(d.status).toBe(201)
    const caseId = k.data.case.id as string
    const documentId = d.data.document.id as string
    return {
      c,
      routes: [
        ['/api/credentials/extract', { document_id: documentId }],
        [`/api/judgments/case/${caseId}/read`, { document_id: documentId }],
        [`/api/notices/case/${caseId}/read`, { document_id: documentId }]
      ] as const
    }
  }

  async function withComplete(fn: (args: any) => Promise<any>, run: () => Promise<void>) {
    const real = ctx.ai.complete
    ctx.ai.complete = fn
    try { await run() } finally { ctx.ai.complete = real }
  }

  it('passes a busy AI service through as 503 ai_busy', async () => {
    const { c, routes } = await prepare()
    await withComplete(async () => { throw new HttpError(503, 'ai_busy', 'The AI service is busy. Please retry in a moment.') }, async () => {
      for (const [url, body] of routes) {
        const r = await c.post(url, body)
        expect(r.status, url).toBe(503)
        expect(r.data.error.code, url).toBe('ai_busy')
      }
    })
  })

  it('passes a timeout through as 503 ai_unavailable', async () => {
    const { c, routes } = await prepare()
    await withComplete(async () => { throw new HttpError(503, 'ai_unavailable', 'The AI service took too long to respond. Please try again.') }, async () => {
      for (const [url, body] of routes) {
        const r = await c.post(url, body)
        expect(r.status, url).toBe(503)
        expect(r.data.error.message, url).toBe('The AI service took too long to respond. Please try again.')
      }
    })
  })

  it('still asks for typing when the reply cannot be read', async () => {
    const { c, routes } = await prepare()
    await withComplete(async () => ({ text: 'not json at all', model: 'fake', promptTokens: 1, completionTokens: 1 }), async () => {
      for (const [url, body] of routes) {
        const r = await c.post(url, body)
        expect(r.status, url).toBe(502)
        expect(r.data.error.code, url).toBe('ai_bad_output')
      }
    })
  })
})
