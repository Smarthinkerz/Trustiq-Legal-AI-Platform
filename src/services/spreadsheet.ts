import { unzipSync, strFromU8 } from 'fflate'

// ---------------------------------------------------------------------------
// Minimal spreadsheet reader for bulk imports: CSV/TSV and Excel .xlsx (first
// worksheet). Returns rows of trimmed strings; Excel date cells come back as
// their serial number, which the importer converts where a date is expected.
// ---------------------------------------------------------------------------

// `code` lets the app show the reason in the reader's language.
export class SpreadsheetError extends Error {
  constructor(public code: 'sheet_old_excel' | 'sheet_too_many_rows' | 'sheet_unreadable' | 'sheet_empty' | 'file_too_complex', message: string) { super(message) }
}

const MAX_ROWS = 5000
const MAX_COLS = 60
// A workbook is compressed: a small file can expand to gigabytes. The parts the importer reads must stay within this.
const MAX_XLSX_BYTES = 60 * 1024 * 1024
const tooManyRows = () => new SpreadsheetError('sheet_too_many_rows', `The sheet has more than ${MAX_ROWS} rows. Split it into smaller files.`)

export function parseSpreadsheet(bytes: Uint8Array, fileName: string): string[][] {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b
  if (isZip) return trimRows(readXlsx(bytes))
  if (/\.xls$/i.test(fileName) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)) {
    throw new SpreadsheetError('sheet_old_excel', 'Old Excel (.xls) files are not supported. Save the sheet as .xlsx or CSV and try again.')
  }
  return trimRows(readCsv(decodeText(bytes)))
}

function trimRows(rows: string[][]): string[][] {
  const out = rows
    .map((r) => r.slice(0, MAX_COLS).map((v) => (v ?? '').replace(/ /g, ' ').trim()))
    .filter((r) => r.some((v) => v !== ''))
  if (out.length > MAX_ROWS + 1) throw tooManyRows()
  return out
}

// ---------------- CSV ----------------

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^﻿/, '')
  } catch {
    // Arabic CSVs saved by older Excel versions use the Windows Arabic code page.
    return new TextDecoder('windows-1256').decode(bytes)
  }
}

export function readCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const counts = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length - 1] as const)
  const delim = counts.sort((a, b) => b[1] - a[1])[0]![1] > 0 ? counts[0]![0] : ','
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else quoted = false
      } else field += ch
      continue
    }
    if (ch === '"' && field === '') quoted = true
    else if (ch === delim) { row.push(field); field = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(field); rows.push(row); row = []; field = ''
    } else field += ch
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row) }
  return rows
}

// ---------------- XLSX ----------------

const codePoint = (n: number) => (n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '')
const decodeXml = (s: string) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => codePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => codePoint(Number(d)))
  .replace(/&amp;/g, '&')

// Every <tag ...>inner</tag> or <tag .../> in order. Each character is looked at a fixed number of times, so a
// malformed sheet (thousands of tags that never close) cannot keep the server busy the way a pattern match could.
function* elements(xml: string, tag: string): Generator<{ attrs: string; inner: string }> {
  const open = `<${tag}`, close = `</${tag}>`
  let at = 0
  while ((at = xml.indexOf(open, at)) !== -1) {
    const start = at + open.length
    const next = xml[start]
    if (next !== '>' && next !== '/' && !/\s/.test(next ?? '')) { at = start; continue }
    const end = xml.indexOf('>', start)
    if (end === -1) return
    if (xml[end - 1] === '/') {
      yield { attrs: xml.slice(start, end - 1), inner: '' }
      at = end + 1
      continue
    }
    const stop = xml.indexOf(close, end + 1)
    if (stop === -1) return
    yield { attrs: xml.slice(start, end), inner: xml.slice(end + 1, stop) }
    at = stop + close.length
  }
}
const attr = (attrs: string, name: string) => {
  for (const m of attrs.slice(0, 2000).matchAll(/([\w:]+)="([^"]*)"/g)) if (m[1] === name) return decodeXml(m[2]!)
  return undefined
}
const first = (xml: string, tag: string) => elements(xml, tag).next().value as { attrs: string; inner: string } | undefined

// Text of a shared string or inline string: the concatenation of its <t> runs.
const runsText = (xml: string) => [...elements(xml, 't')].map((e) => decodeXml(e.inner)).join('')

const colIndex = (ref: string) => {
  let n = 0
  for (const ch of ref.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const WORKBOOK = 'xl/workbook.xml'
const RELATIONSHIPS = 'xl/_rels/workbook.xml.rels'
const SHARED = 'xl/sharedStrings.xml'

function readXlsx(bytes: Uint8Array): string[][] {
  const unzip = (wanted: (name: string) => boolean) => {
    let total = 0
    let tooBig = false
    let files: Record<string, Uint8Array>
    try {
      files = unzipSync(bytes, {
        filter: (f) => {
          if (tooBig || !wanted(f.name)) return false
          total += f.originalSize
          tooBig = total > MAX_XLSX_BYTES
          return !tooBig
        }
      })
    } catch {
      throw new SpreadsheetError('sheet_unreadable', 'The file could not be opened as an Excel workbook.')
    }
    if (tooBig) throw new SpreadsheetError('file_too_complex', 'The workbook is too large to read once it is opened. Split it into smaller files.')
    return files
  }
  const names: string[] = []
  const index = unzip((n) => { names.push(n); return n === WORKBOOK || n === RELATIONSHIPS })
  const text = (files: Record<string, Uint8Array>, name: string) => (files[name] ? strFromU8(files[name]!) : '')
  // The first sheet in workbook order, resolved through the workbook relationships.
  const sheet = first(text(index, WORKBOOK), 'sheet')
  const rid = sheet && attr(sheet.attrs, 'r:id')
  let target: string | undefined
  if (rid) for (const r of elements(text(index, RELATIONSHIPS), 'Relationship')) if (attr(r.attrs, 'Id') === rid) { target = attr(r.attrs, 'Target'); break }
  if (target) target = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`
  const sheetName = target && names.includes(target) ? target : names.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort()[0]
  if (!sheetName) throw new SpreadsheetError('sheet_empty', 'The workbook has no worksheet.')
  const files = unzip((n) => n === sheetName || n === SHARED)
  const shared = [...elements(text(files, SHARED), 'si')].map((e) => runsText(e.inner))
  const rows: string[][] = []
  for (const r of elements(text(files, sheetName), 'row')) {
    const row: string[] = []
    for (const c of elements(r.inner, 'c')) {
      const ref = attr(c.attrs, 'r')?.match(/^([A-Z]{1,3})\d+$/i)?.[1]
      const idx = ref ? colIndex(ref) : row.length
      if (idx >= MAX_COLS) continue
      const type = attr(c.attrs, 't')
      const v = first(c.inner, 'v')?.inner
      let value = ''
      if (type === 's') value = shared[Number(v)] ?? ''
      else if (type === 'inlineStr') value = runsText(c.inner)
      else if (type === 'b') value = v === '1' ? 'TRUE' : 'FALSE'
      else value = v != null ? decodeXml(v) : ''
      while (row.length < idx) row.push('')
      row[idx] = value
    }
    // Formatted but empty rows below the data are common and do not count.
    if (row.some((v) => v.trim() !== '')) rows.push(row)
    if (rows.length > MAX_ROWS + 1) throw tooManyRows()
  }
  return rows
}
