import { strToU8, zipSync } from 'fflate'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import { beforeAll, describe, expect, it } from 'vitest'
import { extractText } from '../src/services/extract'
import { FileTooComplexError, readFileText, splitPdf } from '../src/services/file-worker'
import { parseSpreadsheet } from '../src/services/spreadsheet'
import { registered, setup } from './helpers'

// Word, PDF and Excel files are compressed, so a small upload can expand to gigabytes. One such file must be
// refused without stopping the server for everyone else, and ordinary files must read as before.
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const docx = (body: string) => zipSync({
  '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  '_rels/.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
  'word/document.xml': strToU8(`<?xml version="1.0"?><w:document xmlns:w="${W}"><w:body>${body}</w:body></w:document>`)
})
const para = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`
const pdf = async (pages: string[]) => {
  const d = await PDFDocument.create()
  const font = await d.embedFont(StandardFonts.Helvetica)
  for (const p of pages) d.addPage([400, 400]).drawText(p, { x: 20, y: 200, size: 12, font })
  return d.save()
}

describe('reading uploaded files', () => {
  it('reads ordinary Word and PDF files, Arabic included, and leaves the original bytes intact', async () => {
    const word = docx(para('First clause') + para('البند الثاني'))
    const size = word.length
    expect(await extractText(word, 'docx')).toBe('First clause\n\nالبند الثاني\n\n')
    expect(word.length).toBe(size)
    expect(await extractText(await pdf(['Page one', 'Page two']), 'pdf')).toBe('Page one\n\nPage two')
  })

  it('reads several files sent together', async () => {
    const out = await Promise.all([1, 2, 3, 4, 5].map((n) => extractText(docx(para(`File ${n}`)), 'docx')))
    expect(out.map((t) => t.trim())).toEqual(['File 1', 'File 2', 'File 3', 'File 4', 'File 5'])
  })

  it('splits a long PDF into parts and leaves a short one whole', async () => {
    const parts = await splitPdf(await pdf(['1', '2', '3', '4', '5']), 2, 4)
    expect(parts!.map((p) => [p.from, p.to])).toEqual([[1, 2], [3, 4]])
    expect((await PDFDocument.load(parts![1]!.bytes)).getPageCount()).toBe(2)
    expect(await splitPdf(await pdf(['1']), 2, 4)).toBeNull()
  })

  it('says a damaged file could not be read', async () => {
    await expect(extractText(strToU8('PK not a zip'), 'docx')).rejects.toMatchObject({ status: 422, code: 'unreadable_file' })
    await expect(extractText(strToU8('%PDF-1.4 nothing'), 'pdf')).rejects.toMatchObject({ status: 422, code: 'unreadable_file' })
  })

  it('refuses a file that needs too much memory or time, then reads the next one', async () => {
    const bomb = docx(para('a').repeat(60_000))
    expect(bomb.length).toBeLessThan(100_000)
    await expect(readFileText(bomb, 'docx', { heapMb: 32 })).rejects.toBeInstanceOf(FileTooComplexError)
    await expect(readFileText(bomb, 'docx', { timeoutMs: 1 })).rejects.toBeInstanceOf(FileTooComplexError)
    expect(await extractText(docx(para('Still here')), 'docx')).toBe('Still here\n\n')
  })
})

const xlsx = (sheet: string, extra: Record<string, string> = {}) => zipSync(Object.fromEntries(Object.entries({ 'xl/worksheets/sheet1.xml': sheet, ...extra }).map(([k, v]) => [k, strToU8(v)])))
const cell = (ref: string, text: string) => `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`

describe('reading Excel workbooks', () => {
  it('reads the first sheet in workbook order, whatever its file name', () => {
    const book = xlsx(`<sheetData><row r="1">${cell('A1', 'Wrong sheet')}</row></sheetData>`, {
      'xl/worksheets/sheet2.xml': `<sheetData><row r="1">${cell('A1', 'Right sheet')}</row></sheetData>`,
      'xl/workbook.xml': '<workbook><sheets><sheet name="Clients" sheetId="2" r:id="rId2"/><sheet name="Old" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>'
    })
    expect(parseSpreadsheet(book, 'a.xlsx')).toEqual([['Right sheet']])
  })

  it('keeps rows, cells and shared texts in place around empty ones', () => {
    const book = xlsx('<cols><col min="1"/></cols><sheetData><row r="1"/><row r="2"><c r="A2" t="s"><v>2</v></c><c r="B2"/><c r="C2"><v>7</v></c></row></sheetData>', {
      'xl/sharedStrings.xml': '<sst><si><t>zero</t></si><si/><si><r><t xml:space="preserve">two </t></r><r><t>&amp; more&#99999999;</t></r></si></sst>'
    })
    expect(parseSpreadsheet(book, 'a.xlsx')).toEqual([['two & more', '', '7']])
  })

  it('refuses a small workbook that expands beyond the limit', () => {
    const big = zipSync({ 'xl/worksheets/sheet1.xml': new Uint8Array(61 * 1024 * 1024) })
    expect(big.length).toBeLessThan(200_000)
    expect(() => parseSpreadsheet(big, 'a.xlsx')).toThrow(/too large to read/)
  })

  it('answers quickly for a sheet full of rows that never close', () => {
    const started = Date.now()
    expect(parseSpreadsheet(xlsx('<row>'.repeat(400_000)), 'a.xlsx')).toEqual([])
    expect(Date.now() - started).toBeLessThan(3000)
  })

  it('stops at the row limit', () => {
    const rows = Array.from({ length: 5002 }, (_, i) => `<row r="${i + 1}">${cell(`A${i + 1}`, 'x')}</row>`).join('')
    expect(() => parseSpreadsheet(xlsx(`<sheetData>${rows}</sheetData>`), 'a.xlsx')).toThrow(/more than 5000 rows/)
  })
})

describe('uploading a file that is too complex', () => {
  let ctx: Awaited<ReturnType<typeof setup>>
  beforeAll(async () => { ctx = await setup() })

  it('answers 422 and the server keeps working', async () => {
    const { c } = await registered(ctx.app)
    const form = new FormData()
    form.set('file', new File([new Uint8Array(docx(para('a').repeat(900_000)))], 'bomb.docx'))
    const r = await c.post('/api/documents/upload', form)
    expect(r.status).toBe(422)
    expect(r.data.error.code).toBe('file_too_complex')
    expect((await ctx.app.request('/health')).status).toBe(200)
    expect((await c.get('/api/documents')).data.items).toEqual([])
  }, 60_000)
})
