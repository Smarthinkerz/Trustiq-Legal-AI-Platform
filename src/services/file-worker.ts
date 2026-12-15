import { createRequire } from 'node:module'
import { Worker } from 'node:worker_threads'

// ---------------------------------------------------------------------------
// Reads uploaded Word and PDF files in a worker thread with a memory and time
// limit. Both formats are compressed: a file of a few hundred kilobytes can
// expand to gigabytes, which on the main thread would stop every firm's
// requests or end the server. Here only that one file is refused.
// ---------------------------------------------------------------------------

/** The file needs more memory or time to open than one upload may use. */
export class FileTooComplexError extends Error {}

export type FileWorkerLimits = { heapMb: number; growthMb: number; timeoutMs: number }
const LIMITS: FileWorkerLimits = { heapMb: 768, growthMb: 1536, timeoutMs: 60_000 }
// Files read at the same moment; the rest wait for their turn.
const MAX_WORKERS = 2

const require = createRequire(import.meta.url)

// Plain JavaScript, since a worker thread does not go through the TypeScript loader.
const SOURCE = `
const { parentPort, workerData: d } = require('node:worker_threads')
const jobs = {
  async docx() {
    const { value } = await require(d.mammoth).extractRawText({ buffer: Buffer.from(d.bytes) })
    return value
  },
  async pdf() {
    const { extractText, getDocumentProxy } = require(d.unpdf)
    const { text } = await extractText(await getDocumentProxy(d.bytes), { mergePages: false })
    return text.join('\\n\\n')
  },
  async split() {
    const { PDFDocument } = require(d.pdfLib)
    const src = await PDFDocument.load(d.bytes, { ignoreEncryption: true })
    const total = Math.min(src.getPageCount(), d.maxPages)
    if (total <= d.perPart) return null
    const out = []
    for (let from = 0; from < total; from += d.perPart) {
      const to = Math.min(from + d.perPart, total)
      const part = await PDFDocument.create()
      const pages = await part.copyPages(src, Array.from({ length: to - from }, (_, i) => from + i))
      for (const pg of pages) part.addPage(pg)
      out.push({ from: from + 1, to, bytes: await part.save() })
    }
    return out
  }
}
jobs[d.job]().then((value) => parentPort.postMessage({ ok: true, value }), (err) => parentPort.postMessage({ ok: false, message: String(err && err.message || err) }))
`

let running = 0
const waiting: (() => void)[] = []
const acquire = async () => {
  if (running < MAX_WORKERS) { running++; return }
  await new Promise<void>((resolve) => waiting.push(resolve))
}
// A finished job hands its place straight to the next one waiting.
const release = () => {
  const next = waiting.shift()
  if (next) next()
  else running--
}

async function run<T>(job: string, bytes: Uint8Array, extra: Record<string, unknown>, limits: FileWorkerLimits): Promise<T> {
  await acquire()
  try {
    return await new Promise<T>((resolve, reject) => {
      // The worker gets its own copy; the caller still stores the original bytes.
      const copy = new Uint8Array(bytes)
      const worker = new Worker(SOURCE, {
        eval: true,
        execArgv: [],
        env: {},
        stdout: true,
        stderr: true,
        workerData: { job, bytes: copy, mammoth: require.resolve('mammoth'), unpdf: require.resolve('unpdf'), pdfLib: require.resolve('pdf-lib'), ...extra },
        transferList: [copy.buffer],
        resourceLimits: { maxOldGenerationSizeMb: limits.heapMb }
      })
      worker.stdout.resume()
      worker.stderr.resume()
      const finish = (fn: () => void) => {
        clearTimeout(timer)
        clearInterval(watch)
        void worker.terminate()
        fn()
      }
      const tooComplex = () => finish(() => reject(new FileTooComplexError('The file needs too much memory or time to open.')))
      const timer = setTimeout(tooComplex, limits.timeoutMs)
      // The heap limit does not count raw buffers (where files are decompressed), so the process is watched as well.
      const before = process.memoryUsage.rss()
      const watch = setInterval(() => {
        if (process.memoryUsage.rss() - before > limits.growthMb * 1048576) tooComplex()
      }, 100)
      worker.once('message', (m: { ok: true; value: T } | { ok: false; message: string }) =>
        finish(() => (m.ok ? resolve(m.value) : reject(new Error(m.message)))))
      worker.once('error', (err: Error & { code?: string }) =>
        err.code === 'ERR_WORKER_OUT_OF_MEMORY' ? tooComplex() : finish(() => reject(err)))
      worker.once('exit', () => finish(() => reject(new Error('The file reader stopped.'))))
    })
  } finally {
    release()
  }
}

export const readFileText = (bytes: Uint8Array, kind: 'docx' | 'pdf', limits: Partial<FileWorkerLimits> = {}) =>
  run<string>(kind, bytes, {}, { ...LIMITS, ...limits })

/** Splits a PDF into parts of `perPart` pages (at most `maxPages` in total); null when one part is enough. */
export const splitPdf = (bytes: Uint8Array, perPart: number, maxPages: number) =>
  run<{ from: number; to: number; bytes: Uint8Array }[] | null>('split', bytes, { perPart, maxPages }, LIMITS)
