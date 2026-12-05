import { fileStore, readFile, storeFile } from '../services/storage'
import { balances } from '../services/funds'
import { Hono } from 'hono'
import { z } from 'zod'
import { audit, auth, type AppEnv, type Ctx } from '../context'
import type { Queryable } from '../db'
import { badRequest, forbidden, HttpError, notFound } from '../lib/errors'
import { jsonBody, optUuid, uuidParam } from '../lib/http'
import { ACCEPTED_TYPES, cleanText, detectKind, extractText } from '../services/extract'
import { contentDisposition, renderDocx, safeFileName } from '../services/export'
import { insertDocument } from './documents'
import { invoiceDocxResponse } from './billing'
import { issueSigningToken, signingUrl } from '../services/signatures'
import { detectImage, loadDocumentRequest } from '../services/document-requests'
import { canPayOnline, ensurePayToken, onlinePaymentSettings, outstanding, payUrl } from '../services/invoice-payments'

// Everything here is scoped to the signed-in portal user's own client record.
function portalUser(c: Ctx) {
  const { user, org } = auth(c)
  if (user.role !== 'client' || !user.client_id) throw forbidden()
  return { user, org, clientId: user.client_id }
}

async function assertClientCase(db: Queryable, orgId: string, clientId: string, caseId: string) {
  const rows = await db.query('SELECT id FROM cases WHERE id = $1 AND org_id = $2 AND client_id = $3', [caseId, orgId, clientId])
  if (!rows.length) throw notFound('Case')
}

// Notifies the firm (responsible lawyers, or owners/admins) when a client acts in the portal.
export async function notifyFirm(c: Ctx, orgId: string, clientId: string, caseId: string | null, subject: string, text: string) {
  const { db, mailer, config, log } = c.get('deps')
  if (!mailer.configured) return
  const recipients = await db.query(
    `SELECT DISTINCT u.email FROM users u
      WHERE u.org_id = $1 AND u.deactivated_at IS NULL AND u.role <> 'client' AND u.notify_email AND (
        u.id IN (SELECT assigned_to FROM cases WHERE org_id = $1 AND client_id = $2 AND ($3::uuid IS NULL OR id = $3) AND assigned_to IS NOT NULL)
        OR u.role IN ('owner', 'admin'))`, [orgId, clientId, caseId])
  for (const r of recipients.slice(0, 10)) {
    await mailer.send({ to: r.email, subject, text: `${text}\n\n${config.appUrl}/app#/clients/${clientId}` }).catch((err) => log.warn('portal notification failed', { err }))
  }
}

const portalRoutes = new Hono<AppEnv>()

portalRoutes.get('/overview', async (c) => {
  const { org, clientId } = portalUser(c)
  const { db } = c.get('deps')
  const [client, cases, documents, invoices, unread] = await Promise.all([
    db.one('SELECT id, name, name_ar, email, phone FROM clients WHERE id = $1 AND org_id = $2', [clientId, org.id]),
    db.query(
      `SELECT k.id, k.reference, k.title, k.title_ar, k.status, k.jurisdiction, k.court, k.updated_at, u.name AS lawyer_name, u.email AS lawyer_email,
              nh.starts_at AS next_hearing, nh.all_day AS next_hearing_all_day,
              (SELECT count(*)::int FROM case_updates x WHERE x.case_id = k.id AND x.status = 'published' AND x.read_at IS NULL) AS unread_updates,
              (SELECT max(x.published_at) FROM case_updates x WHERE x.case_id = k.id AND x.status = 'published') AS last_update
         FROM cases k LEFT JOIN users u ON u.id = k.assigned_to
         -- An all-day hearing is saved at the start of its day (as early as 20:00 UTC the evening before), so it stays
         -- the next hearing for the whole of that day rather than dropping off at midnight.
         LEFT JOIN LATERAL (
           SELECT e.starts_at, e.all_day FROM events e
            WHERE e.case_id = k.id AND e.kind = 'hearing' AND (e.starts_at >= now() OR (e.all_day AND e.starts_at > now() - interval '1 day'))
            ORDER BY e.starts_at LIMIT 1) nh ON true
        WHERE k.org_id = $1 AND k.client_id = $2 ORDER BY (k.status = 'closed'), k.updated_at DESC`, [org.id, clientId]),
    db.query(
      `SELECT d.id, d.title, d.case_id, d.file_name, d.uploaded_by_client, d.updated_at FROM documents d
        WHERE d.org_id = $1 AND d.client_id = $2 AND (d.shared_with_client OR d.uploaded_by_client) ORDER BY d.updated_at DESC LIMIT 200`, [org.id, clientId]),
    db.query(
      `SELECT id, number, status, issue_date, due_date, currency, total, amount_paid, (status = 'issued' AND due_date < CURRENT_DATE) AS overdue
         FROM invoices WHERE org_id = $1 AND client_id = $2 AND status IN ('issued', 'paid') ORDER BY issue_date DESC`, [org.id, clientId]),
    db.query('SELECT count(*)::int AS n FROM client_messages WHERE org_id = $1 AND client_id = $2 AND NOT from_client AND read_at IS NULL', [org.id, clientId])
  ])
  if (!client) throw notFound('Client')
  const firm = await db.one('SELECT firm_name, firm_name_ar, phone, email, (logo IS NOT NULL) AS has_logo FROM branding WHERE org_id = $1', [org.id])
  const online = await onlinePaymentSettings(db, c.get('deps').config, org.id)
  for (const i of invoices) i.can_pay = i.status === 'issued' && outstanding(i) > 0 && canPayOnline(online, i.currency)
  return c.json({ client, cases, documents, invoices, unread_messages: unread[0].n, firm })
})

portalRoutes.get('/cases/:id', async (c) => {
  const { org, clientId } = portalUser(c)
  const id = uuidParam(c.req.param('id'), 'Case')
  const { db } = c.get('deps')
  const kase = await db.one(
    `SELECT k.id, k.reference, k.title, k.title_ar, k.status, k.jurisdiction, k.court, k.opposing_party, k.opened_on, k.closed_on, k.updated_at,
            u.name AS lawyer_name, u.email AS lawyer_email
       FROM cases k LEFT JOIN users u ON u.id = k.assigned_to WHERE k.id = $1 AND k.org_id = $2 AND k.client_id = $3`, [id, org.id, clientId])
  if (!kase) throw notFound('Case')
  const [events, documents, hearings, updates] = await Promise.all([
    db.query(`SELECT id, title, kind, starts_at, all_day, location FROM events WHERE case_id = $1 AND kind IN ('hearing', 'meeting') AND starts_at >= now() - interval '30 days' ORDER BY starts_at`, [id]),
    db.query(`SELECT id, title, file_name, uploaded_by_client, updated_at FROM documents WHERE case_id = $1 AND org_id = $2 AND (shared_with_client OR uploaded_by_client) ORDER BY updated_at DESC`, [id, org.id]),
    // Only the outcome and the update the firm chose to send; the lawyer's notes stay internal.
    db.query(
      `SELECT h.id, h.outcome, h.client_message, e.starts_at AS hearing_at, e.all_day AS hearing_all_day, n.starts_at AS next_hearing_at, n.all_day AS next_hearing_all_day
         FROM hearing_records h JOIN events e ON e.id = h.event_id LEFT JOIN events n ON n.id = h.next_event_id
        WHERE h.case_id = $1 AND h.org_id = $2 AND h.shared_with_client ORDER BY e.starts_at DESC`, [id, org.id]),
    db.query(
      `SELECT x.id, x.title, x.body, x.language, x.published_at, x.read_at, x.ai_drafted, u.name AS author_name FROM case_updates x LEFT JOIN users u ON u.id = x.published_by
        WHERE x.case_id = $1 AND x.org_id = $2 AND x.status = 'published' ORDER BY x.published_at DESC LIMIT 50`, [id, org.id])
  ])
  await db.query(`UPDATE case_updates SET read_at = now() WHERE case_id = $1 AND org_id = $2 AND status = 'published' AND read_at IS NULL`, [id, org.id])
  return c.json({ case: kase, events, documents, hearings, updates })
})

async function portalDocument(c: Ctx, id: string) {
  const { org, clientId } = portalUser(c)
  const doc = await c.get('deps').db.one(
    `SELECT id, title, content, language, file_name, mime_type, file_data, file_key FROM documents
      WHERE id = $1 AND org_id = $2 AND client_id = $3 AND (shared_with_client OR uploaded_by_client)`, [id, org.id, clientId])
  if (!doc) throw notFound('Document')
  return doc
}

portalRoutes.get('/documents/:id/download', async (c) => {
  const doc = await portalDocument(c, uuidParam(c.req.param('id'), 'Document'))
  await audit(c, 'portal.document_downloaded', 'document', doc.id)
  const bytes = await readFile(fileStore(), { data: doc.file_data, key: doc.file_key })
  if (bytes) {
    return new Response(Buffer.from(bytes), {
      headers: { 'content-type': doc.mime_type, 'content-disposition': contentDisposition(doc.file_name), 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store' }
    })
  }
  const [lh] = await c.get('deps').db.query('SELECT * FROM branding WHERE org_id = $1', [auth(c).org.id])
  const buf = await renderDocx({ title: doc.title, content: doc.content, language: doc.language, letterhead: lh ?? null })
  return new Response(new Uint8Array(buf), {
    headers: { 'content-type': ACCEPTED_TYPES.docx, 'content-disposition': contentDisposition(safeFileName(doc.title, 'docx')), 'cache-control': 'private, no-store' }
  })
})

portalRoutes.post('/documents', async (c) => {
  const { user, org, clientId } = portalUser(c)
  const { db, config } = c.get('deps')
  const form = await c.req.formData().catch(() => { throw badRequest('Expected a multipart form upload.') })
  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) throw badRequest('Choose a file to upload.')
  if (file.size > config.maxUploadBytes) throw new HttpError(413, 'file_too_large', 'This file is too large.')
  const caseId = typeof form.get('case_id') === 'string' && form.get('case_id') ? String(form.get('case_id')) : null
  if (caseId) await assertClientCase(db, org.id, clientId, uuidParam(caseId, 'Case'))
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = detectKind(bytes, file.name)
  if (!kind) throw new HttpError(415, 'unsupported_file', 'Upload a PDF, Word (.docx) or plain-text file.')
  const text = cleanText(await extractText(bytes, kind))
  const title = (typeof form.get('title') === 'string' && String(form.get('title')).trim()) || file.name.replace(/\.[^.]+$/, '')
  const document = await insertDocument(db, {
    orgId: org.id, userId: user.id, title: title.slice(0, 300), docType: 'correspondence', language: 'en', jurisdiction: null,
    source: 'upload', content: text.slice(0, 2_000_000), caseId, clientId, uploadedByClient: true,
    file: { name: file.name.slice(0, 255), mime: ACCEPTED_TYPES[kind], bytes }
  })
  await audit(c, 'portal.document_uploaded', 'document', document.id)
  await notifyFirm(c, org.id, clientId, caseId, `New document from client: ${title}`, `${user.name} uploaded "${title}" in the client portal.`)
  return c.json({ document: { id: document.id, title: document.title } }, 201)
})

portalRoutes.get('/document-requests', async (c) => {
  const { org, clientId } = portalUser(c)
  const { db } = c.get('deps')
  const rows = await db.query(
    `SELECT id FROM document_requests WHERE org_id = $1 AND client_id = $2 AND (status = 'open' OR completed_at > now() - interval '30 days')
      ORDER BY (status = 'open') DESC, created_at DESC LIMIT 50`, [org.id, clientId])
  const items = []
  for (const r of rows) {
    const d = (await loadDocumentRequest(db, org.id, r.id, clientId))!
    const k = d.request
    items.push({
      id: k.id, title: k.title, message: k.message, due_date: k.due_date, status: k.status, case_id: k.case_id, case_reference: k.case_reference, created_at: k.created_at,
      items: d.items.map((i: any) => ({ id: i.id, label: i.label, note: i.note, status: i.status, reject_reason: i.reject_reason, file_name: i.file_name, uploaded_at: i.uploaded_at }))
    })
  }
  return c.json({ items })
})

portalRoutes.post('/document-requests/:id/items/:itemId', async (c) => {
  const { user, org, clientId } = portalUser(c)
  const { db, config } = c.get('deps')
  const id = uuidParam(c.req.param('id'), 'Request')
  const itemId = uuidParam(c.req.param('itemId'), 'Item')
  const item = await db.one(
    `SELECT i.label, i.status, r.status AS request_status, r.case_id, r.title FROM document_request_items i JOIN document_requests r ON r.id = i.request_id
      WHERE i.id = $1 AND i.request_id = $2 AND r.org_id = $3 AND r.client_id = $4`, [itemId, id, org.id, clientId])
  if (!item) throw notFound('Requested document')
  if (item.request_status !== 'open' || item.status === 'accepted') throw new HttpError(409, 'conflict', 'This document is no longer needed.')
  const form = await c.req.formData().catch(() => { throw badRequest('Expected a multipart form upload.') })
  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) throw badRequest('Choose a file to upload.')
  if (file.size > config.maxUploadBytes) throw new HttpError(413, 'file_too_large', 'This file is too large.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = detectKind(bytes, file.name)
  const image = kind ? null : detectImage(bytes)
  if (!kind && !image) throw new HttpError(415, 'unsupported_file', 'Upload a PDF, Word (.docx), photo (JPG or PNG) or plain-text file.')
  // Scans and protected PDFs are still accepted here: the firm asked for this file, readable text or not.
  const text = kind ? cleanText(await extractText(bytes, kind).catch(() => '')) : ''
  const document = await db.tx(async (q) => {
    // Claim the item first: the firm may accept it or cancel the request while the file uploads, and then nothing is stored or filed.
    const claimed = await q.query(
      `UPDATE document_request_items i SET status = 'uploaded', uploaded_at = now(), reviewed_at = NULL, reject_reason = NULL
        WHERE i.id = $1 AND i.status <> 'accepted' AND EXISTS (SELECT 1 FROM document_requests r WHERE r.id = i.request_id AND r.status = 'open') RETURNING i.id`,
      [itemId])
    if (!claimed.length) throw new HttpError(409, 'conflict', 'This document is no longer needed.')
    const doc = await insertDocument(q, {
      orgId: org.id, userId: user.id, title: item.label.slice(0, 300), docType: 'correspondence', language: 'en', jurisdiction: null,
      source: 'upload', content: text.slice(0, 2_000_000), caseId: item.case_id, clientId, uploadedByClient: true,
      file: { name: file.name.slice(0, 255), mime: kind ? ACCEPTED_TYPES[kind] : image!.mime, bytes }
    })
    await q.query('UPDATE document_request_items SET document_id = $2 WHERE id = $1', [itemId, doc.id])
    await q.query('UPDATE document_requests SET updated_at = now() WHERE id = $1', [id])
    return doc
  })
  await audit(c, 'portal.requested_document_uploaded', 'document_request', id, { item: itemId, document: document.id })
  await notifyFirm(c, org.id, clientId, item.case_id, `Requested document received: ${item.label}`,
    `${user.name} uploaded "${item.label}" for the request "${item.title}". Review it in the client's document requests.`)
  return c.json({ ok: true, document: { id: document.id } }, 201)
})

portalRoutes.get('/invoices/:id/download', async (c) => {
  const { org, clientId, user } = portalUser(c)
  const id = uuidParam(c.req.param('id'), 'Invoice')
  const ok = await c.get('deps').db.query(`SELECT 1 FROM invoices WHERE id = $1 AND org_id = $2 AND client_id = $3 AND status IN ('issued', 'paid')`, [id, org.id, clientId])
  if (!ok.length) throw notFound('Invoice')
  await audit(c, 'portal.invoice_downloaded', 'invoice', id)
  return invoiceDocxResponse(c.get('deps').db, org.id, id, user.locale)
})

// Hands the client the invoice's payment page; payment itself happens on /pay/:token.
portalRoutes.post('/invoices/:id/pay', async (c) => {
  const { org, clientId } = portalUser(c)
  const id = uuidParam(c.req.param('id'), 'Invoice')
  const { db, config } = c.get('deps')
  const [inv] = await db.query(`SELECT id, status, total, amount_paid, currency FROM invoices WHERE id = $1 AND org_id = $2 AND client_id = $3 AND status IN ('issued', 'paid')`, [id, org.id, clientId])
  if (!inv) throw notFound('Invoice')
  if (!canPayOnline(await onlinePaymentSettings(db, config, org.id), inv.currency)) throw badRequest('Online payment is not available for this invoice. Please contact the firm.')
  if (inv.status !== 'issued' || outstanding(inv) <= 0) throw badRequest('This invoice has already been paid.')
  const url = payUrl(config, await ensurePayToken(db, org.id, id))
  await audit(c, 'portal.invoice_pay_opened', 'invoice', id)
  return c.json({ url: new URL(url).pathname })
})

portalRoutes.get('/messages', async (c) => {
  const { org, clientId } = portalUser(c)
  const { db } = c.get('deps')
  const items = await db.query(
    `SELECT m.id, m.body, m.from_client, m.case_id, k.reference AS case_reference, m.created_at, u.name AS sender_name
       FROM client_messages m LEFT JOIN users u ON u.id = m.sender_id LEFT JOIN cases k ON k.id = m.case_id
      WHERE m.org_id = $1 AND m.client_id = $2 ORDER BY m.created_at DESC LIMIT 200`, [org.id, clientId])
  await db.query('UPDATE client_messages SET read_at = now() WHERE org_id = $1 AND client_id = $2 AND NOT from_client AND read_at IS NULL', [org.id, clientId])
  return c.json({ items: items.reverse() })
})

portalRoutes.post('/messages', jsonBody(z.object({ body: z.string().trim().min(1).max(10_000), case_id: optUuid })), async (c) => {
  const { user, org, clientId } = portalUser(c)
  const b = c.req.valid('json')
  const { db } = c.get('deps')
  if (b.case_id) await assertClientCase(db, org.id, clientId, b.case_id)
  const msg = await db.one(
    'INSERT INTO client_messages (org_id, client_id, case_id, sender_id, from_client, body) VALUES ($1, $2, $3, $4, true, $5) RETURNING id, created_at',
    [org.id, clientId, b.case_id, user.id, b.body])
  await notifyFirm(c, org.id, clientId, b.case_id, `New message from ${user.name}`, `${user.name} wrote in the client portal:\n\n${b.body.slice(0, 2000)}`)
  return c.json({ message: msg }, 201)
})

// Documents the client has been asked to sign.
portalRoutes.get('/signatures', async (c) => {
  const { org, clientId, user } = portalUser(c)
  const items = await c.get('deps').db.query(
    `SELECT s.id, s.status AS signer_status, s.signed_at, r.id AS request_id, r.title, r.status, r.expires_at, r.created_at,
            (r.status = 'pending' AND r.expires_at < now()) AS expired
       FROM signature_signers s JOIN signature_requests r ON r.id = s.request_id
      WHERE s.org_id = $1 AND (s.client_id = $2 OR lower(s.email) = lower($3)) AND r.status <> 'cancelled'
      ORDER BY (s.status IN ('pending', 'viewed') AND r.status = 'pending') DESC, r.created_at DESC LIMIT 50`, [org.id, clientId, user.email])
  return c.json({ items })
})

// A fresh personal signing link for one of the client's own signature requests.
portalRoutes.post('/signatures/:id/open', async (c) => {
  const { org, clientId, user } = portalUser(c)
  const id = uuidParam(c.req.param('id'), 'Signature')
  const { db, config } = c.get('deps')
  const row = await db.one(
    `SELECT s.id FROM signature_signers s JOIN signature_requests r ON r.id = s.request_id
      WHERE s.id = $1 AND s.org_id = $2 AND (s.client_id = $3 OR lower(s.email) = lower($4)) AND r.status <> 'cancelled'`, [id, org.id, clientId, user.email])
  if (!row) throw notFound('Signature')
  return c.json({ url: signingUrl(config, await issueSigningToken(db, id)) })
})

export default portalRoutes

// The client's own statement of money the firm holds for them.
portalRoutes.get('/funds', async (c) => {
  const { org, clientId } = portalUser(c)
  const { db } = c.get('deps')
  const [bal, rows] = await Promise.all([
    balances(db, org.id, clientId!),
    db.query(
      `SELECT e.id, e.kind, e.delta, e.currency, to_char(e.entry_date, 'YYYY-MM-DD') AS entry_date, e.description, e.receipt_no, k.reference AS case_reference, i.number AS invoice_number
         FROM client_fund_entries e LEFT JOIN cases k ON k.id = e.case_id LEFT JOIN invoices i ON i.id = e.invoice_id
        WHERE e.org_id = $1 AND e.client_id = $2 ORDER BY e.entry_date DESC, e.created_at DESC LIMIT 500`, [org.id, clientId])
  ])
  return c.json({ balances: bal, entries: rows })
})
