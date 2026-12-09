import { beforeAll, describe, expect, it } from 'vitest'
import { createEmbeddingService, runEmbeddingBackfill, type EmbeddingService } from '../src/services/retrieval'
import { loadConfig } from '../src/config'
import { createLogger } from '../src/lib/logger'
import { setup } from './helpers'

type Ctx = Awaited<ReturnType<typeof setup>>

const httpError = (status: number) => Object.assign(new Error(`embedding request failed (${status})`), { status })

// A fake provider: refuses any input containing "REFUSE" with a 400, and fails everything while `down` is set.
function fakeProvider(model: string) {
  const svc: EmbeddingService & { calls: string[][]; down: number | null } = {
    configured: true, model, calls: [], down: null,
    async embed(texts) {
      svc.calls.push(texts)
      if (svc.down) throw httpError(svc.down)
      if (texts.some((t) => t.includes('REFUSE'))) throw httpError(400)
      return texts.map((t) => [t.length, 1, 0])
    }
  }
  return svc
}

async function addSource(ctx: Ctx, texts: string[]) {
  const [src] = await ctx.db.query<{ id: string }>(
    `INSERT INTO library_sources (jurisdiction, kind, title) VALUES ('oman', 'law', 'Backfill test law') RETURNING id`)
  const ids: string[] = []
  for (const [i, text] of texts.entries()) {
    const [row] = await ctx.db.query<{ id: string }>(
      `INSERT INTO library_chunks (source_id, ordinal, label, text, search) VALUES ($1, $2, $3, $4, to_tsvector('simple', $4)) RETURNING id`,
      [src!.id, i + 1, `Article ${i + 1}`, text])
    ids.push(row!.id)
  }
  return ids
}

async function embeddedModel(ctx: Ctx, id: string) {
  const [row] = await ctx.db.query<{ embedding_model: string | null; has: boolean }>(
    `SELECT embedding_model, embedding IS NOT NULL AS has FROM library_chunks WHERE id = $1`, [id])
  return row!.has ? row!.embedding_model : null
}

describe('library embedding backfill', () => {
  let ctx: Ctx
  beforeAll(async () => { ctx = await setup() })

  it('sets aside a passage the provider refuses and embeds the rest', async () => {
    const emb = fakeProvider('test-refuse-model')
    const ids = await addSource(ctx, ['first passage', 'this passage the provider will REFUSE', 'third passage', 'fourth passage'])

    await runEmbeddingBackfill({ db: ctx.db, log: ctx.log, embeddings: emb }, { batch: 2, max: 10_000 })
    expect(await embeddedModel(ctx, ids[0]!)).toBe('test-refuse-model')
    expect(await embeddedModel(ctx, ids[1]!)).toBeNull()
    expect(await embeddedModel(ctx, ids[2]!)).toBe('test-refuse-model')
    expect(await embeddedModel(ctx, ids[3]!)).toBe('test-refuse-model')

    // The next run does not send the refused passage again.
    emb.calls = []
    await runEmbeddingBackfill({ db: ctx.db, log: ctx.log, embeddings: emb }, { batch: 2, max: 10_000 })
    expect(emb.calls.flat().some((t) => t.includes('REFUSE'))).toBe(false)
  })

  it('keeps passages for the next run when the provider is busy or down', async () => {
    const emb = fakeProvider('test-busy-model')
    const ids = await addSource(ctx, ['busy one', 'busy two'])
    for (const status of [429, 503]) {
      emb.down = status
      await expect(runEmbeddingBackfill({ db: ctx.db, log: ctx.log, embeddings: emb }, { batch: 2, max: 10_000 })).rejects.toThrow(String(status))
      expect(await embeddedModel(ctx, ids[0]!)).toBeNull()
    }
    // Once the provider is back, the same passages are embedded.
    emb.down = null
    await runEmbeddingBackfill({ db: ctx.db, log: ctx.log, embeddings: emb }, { batch: 2, max: 10_000 })
    expect(await embeddedModel(ctx, ids[0]!)).toBe('test-busy-model')
    expect(await embeddedModel(ctx, ids[1]!)).toBe('test-busy-model')
  })
})

describe('embedding service', () => {
  const config = loadConfig({ NODE_ENV: 'test', APP_URL: 'http://localhost:8080', EMBEDDINGS_URL: 'http://embeddings.test/v1', EMBEDDINGS_MODEL: 'bge-m3' })
  const log = createLogger('error', true)

  it('reports the provider status so a refusal can be told from an outage', async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ error: { message: 'input too long' } }), { status: 400, headers: { 'content-type': 'application/json' } })) as typeof fetch
    const svc = createEmbeddingService(config, log, fetchImpl)
    await expect(svc.embed(['x'], 'passage')).rejects.toMatchObject({ status: 400 })
  })

  it('rejects a reply with fewer vectors than passages instead of saving empty vectors', async () => {
    const fetchImpl = (async () => new Response(JSON.stringify({ data: [{ index: 0, embedding: [1, 2] }] }), { status: 200, headers: { 'content-type': 'application/json' } })) as typeof fetch
    const svc = createEmbeddingService(config, log, fetchImpl)
    await expect(svc.embed(['a', 'b'], 'passage')).rejects.toThrow(/1 vectors for 2 passages/)
  })
})
