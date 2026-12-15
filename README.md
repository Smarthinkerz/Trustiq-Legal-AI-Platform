# TrustiqLegal

Bilingual (English/Arabic), AI-assisted practice-management platform for law firms in Oman and the GCC.

- **Matters & clients**: automatic case references, status and priority, responsible lawyer, notes timeline, conflict-of-interest check when adding clients, global search
- **Documents**: PDF/DOCX/TXT upload with text extraction and **Arabic OCR** for scanned PDFs, editor with version history and restore, branded Word export (RTL-aware), firm **templates** with merge fields
- **Client funds (advances / retainers)**: append-only ledger per client and currency for money received, paid on the client's behalf, refunded or applied to invoices; no overdrafts, corrections by reversal, numbered bilingual receipt vouchers (Word), a firm-wide holdings report and a statement in the client portal
- **KYC / AML due diligence**: per-client identity, beneficial owners, PEP and sanctions-screening record with a transparent risk score, partner approval (enhanced due diligence note for high risk), periodic reviews (1/2/3 years by risk), a firm-wide KYC register with CSV export, and warnings on cases and the dashboard
- **Powers of attorney & IDs**: track each client's POAs (وكالة, covering all or selected cases), civil IDs, passports, residence cards, commercial registrations and trade licences with expiry dates; AI reads the details from an uploaded scan; cases warn when their POA is missing or lapsing, the dashboard and daily email list renewals, and one click asks the client for the renewed copy through the portal
- **Voice notes on matters**: record in the browser or upload a WhatsApp voice note (Arabic or English); speech-to-text (`OPENAI_TRANSCRIBE_MODEL`, default `gpt-4o-transcribe`) plus AI turn it into a file note, tasks, court-local calendar dates and an optional client-portal update, all reviewed before saving
- **Compare / redline**: compare a document with an earlier version or another document (e.g. the counterparty's markup) with word-level redlining in Arabic and English, inline or side by side, Word redline export, and an AI summary of material changes from the client's point of view
- **Judgments and enforcement (الأحكام والتنفيذ)**: AI reads a judgment (Arabic or English, scanned or typed) into the form, then judgments with amounts and costs awarded, appeal deadlines on the calendar, enforcement files and a collections ledger, plus a firm-wide register of outstanding amounts by currency with CSV export
- **Court roll (جدول الجلسات)**: hearings by day and court with Hijri dates, who attends, the last hearing's outcome and next steps, a lawyer filter, and printable Word rolls in Arabic or English
- **Matter onboarding register**: conflict check, KYC, power of attorney and signed engagement letter for every open matter, with firm-configurable required checks, a not-ready filter, dashboard alert and CSV export
- **Engagement letters**: bilingual letters of engagement generated from a matter's scope and fee arrangement (hourly, fixed, capped, success fee), advance payment, VAT and governing law, sent for e-signature, with the signed status shown on the matter
- **Clause bank and contract playbook**: approved bilingual clauses inserted at the cursor, firm negotiation positions (standard, fallback, red flags), a GCC starter playbook, and AI review of any contract against the playbook with a weighted score and one-click fixes using the firm's own wording
- **Time capture**: suggested time entries from each lawyer's activity (hearings, drafting and revisions, reviews, signatures, client messages), editable and logged in one click, with a dashboard nudge for unlogged hours
- **Client updates**: AI-drafted plain-language progress reports for clients (Arabic or English) from client-safe matter facts, reviewed by the lawyer and published to the client portal with email and read receipts, plus a register of matters due an update
- **Legal notices**: AI reads a received or sent notice into the form; register of notices sent and received (notary, court bailiff, courier, email, WhatsApp), with the response deadline calculated from delivery and kept on the calendar, AI drafting from the legal notice template, CSV export and a dashboard warning
- **Court experts**: court-appointed expert referrals with fee deposit, submissions, report and objection deadlines kept on the calendar, report result and findings, a firm-wide register and a dashboard warning
- **Originals register**: custody of clients' original documents (cheques, title deeds, contracts, powers of attorney) with numbered bilingual receipts in and out, a movement history (moved, lodged with a court, retrieved, returned), a firm-wide register and a dashboard warning for originals still held on closed matters
- **Matter closing and file retention**: a closing checklist of everything still open (billing, client money, originals, tasks, deadlines, notices, experts, signatures, document requests, collections), outcome and summary, a bilingual closing letter, a retention date from the firm policy, and a retention register with a dashboard warning
- **Settlement negotiations**: offers made and received per matter with terms, without-prejudice marking and expiry on the calendar, the client's internal settlement instructions with out-of-authority warnings and a confirmed accept, the gap between the parties, a firm-wide register and a dashboard warning
- **Hearing preparation**: a page per upcoming hearing with the last outcome, open tasks, originals to bring, expert, notice and settlement status and recent documents; an AI preparation note (objectives, arguments, requests, what to bring, risks) with a shared checklist and a Word sheet
- **Team workload**: each member's next 14 days (matters, hearings, deadlines, overdue items, hours), court-clash detection (two courts on one day) with a dashboard warning, and one-click hand-over of hearings, deadlines, tasks and matters
- **Company secretarial (السجل المؤسسي)**: for corporate clients, the legal form, commercial registration, capital and issued shares, shareholders with ownership percentages, directors, managers and authorised signatories with signing authority, a bilingual register of shareholders and officers in Word, and yearly filings (CR and chamber renewals, AGM, audited accounts, tax returns) kept on the calendar and rolled forward when done, with a firm-wide register, CSV export and a dashboard warning
- **Corporate resolutions**: numbered bilingual resolutions of the shareholders, board or sole owner (appoint or remove a manager, authorise a signatory, open a bank account, grant a POA, change the address, approve accounts, or AI-drafted custom items), with the preamble, capital present and signature blocks taken from the company record; once signed, the change can be applied to the company record
- **Arbitration (التحكيم)**: institution (OCAC, DIAC, arbitrateAD, SCCA, QICCA, BCDR, KCAC, GCC CAC, ICC, LCIA, ad hoc), case number, seat, rules, amounts and outcome, the tribunal, and the procedural timetable on the calendar; AI reads a procedural order into dated steps for the lawyer to confirm; a firm-wide register with our next step, CSV export and a dashboard warning
- **Returned cheques (الشيكات المرتجعة)**: cheques on collection matters with return date and reason, complaint reference, recoveries and write-off, linked to the original held; a bilingual demand letter per drawer; a firm-wide register of amounts owed by currency with CSV export and a dashboard warning for cheques left without action
- **POA drafts (مسودة وكالة)**: bilingual power-of-attorney drafts for the notary by scope (general or specific litigation, company representation, real estate, collection, arbitration), naming the firm's advocates with their registration numbers, the company's signatory, the special powers stated expressly and the right to delegate; reachable from the client's IDs card and the case's missing-POA warning
- **Leases (عقود الإيجار)**: clients' tenancies as landlord or tenant with registration number, rent schedule, rent received and arrears, deposit, expiry and last notice day on the calendar, one-step renewal, bilingual notices of non-renewal or new terms, and a firm-wide register with CSV export and a dashboard warning
- **Bilingual contracts**: original and translation aligned paragraph by paragraph (clause numbers in Arabic or Latin digits as anchors), mismatches flagged, exported as a two-column Word contract with an optional prevailing-language clause
- **Legal translation (Arabic ⇄ English)**: translate any document into a linked copy in formal legal Arabic or English, chunked in the background for long files, with a firm **legal glossary** (paste lists like `Lessee = المستأجر`) applied to every part, progress, retry and a side-by-side compare view
- **GCC law library**: upload laws, royal decrees and judgments (file or pasted text), or **import from links** — paste many law URLs, or point it at a list page (e.g. mjla.gov.om) and it finds the laws across pages and imports them in the background, preferring the official PDF; only government legislation sites are fetched (`LIBRARY_IMPORT_DOMAINS` adds more); split into articles and indexed for Arabic and English full-text search; firm-private or platform-shared
- **AI** (OpenAI-compatible): research chat grounded in the law library with **article-level citations** ([S1]…), optional "library only" mode; drafting of 12 GCC document types; structured contract review with risk scoring
- **Code checks on AI output**: research answers and document drafts are checked after generation by code, with no model involved, and are withheld when a check still fails after one retry: quotes word for word against the source, each cited article exists in that instrument (and is not an article of the law's implementing regulation), the instrument was in force on the relevant date, and it belongs to the matter's jurisdiction. Results show under each answer and are kept in an **AI use and verification log** per document, exportable as a bilingual disclosure statement, CSV or JSON (QICDRC Practice Direction No. 1 of 2026)
- **Versioned law library**: in-force dates per version, point-in-time search ("law as of"), article-level repeal and amendment flags, and links between instruments (amends, repeals, implements, replaces)
- **Hybrid retrieval**: BM25 over normalised Arabic and English, plus optional BGE-M3 or multilingual-e5 embeddings and a bge-reranker-v2-m3 reranker, fused with reciprocal rank fusion
- **Standing GCC legal evaluation set**: citation traps, repealed law, GCC jurisdiction confusion, law versus regulation, and Arabic/English parity, run by platform admins against the live library and model
- **Tasks & checklists**: personal and matter tasks, bilingual checklists (litigation, arbitration, employment, corporate, real estate, commercial, family)
- **Time & billing**: time entries and expenses, per-lawyer rates, invoices with jurisdiction VAT (OM/UAE 5%, KSA 15%, BH 10%) and 3-decimal currencies, numbering, payments, bilingual tax-invoice Word export
- **Client portal**: clients see their matters, hearings, shared documents and issued invoices, upload files and message their lawyer
- **Calendar**: hearings, filings, deadlines and meetings; daily email digest; private ICS feed for Outlook/Google/Apple; **Google Calendar sync** that keeps a dedicated "TrustiqLegal" calendar in each lawyer's Google account up to date
- **Firm website & leads**: each firm can publish a bilingual website at `/f/<address>` with practice areas, contact details and an English/Arabic **blog**; an **AI blog writer** drafts, improves, translates and summarises articles; consultation requests land in a **leads inbox** that runs a conflict check and turns an enquiry into a client and case; an optional **website chatbot** answers visitors from the firm's own information; it is instructed not to give legal advice, and a code filter replaces replies that cite laws or read as advice and counts against the plan's AI allowance
- **E-signatures**: send any document for electronic signature from the document page; each signer gets a personal link (email, WhatsApp or the client portal), reviews the frozen text, types their name and can draw a signature; every step is recorded with time, IP and a SHA-256 fingerprint, and a signed Word copy with a signature page and audit trail is produced when everyone has signed
- **Reports**: hours by lawyer and matter, billable value, invoicing, receivables aging, case intake, AI usage
- **Security**: TOTP two-step verification with recovery codes, roles (owner/admin/lawyer/staff/client), audit log
- **Subscriptions**: free trial, Starter, Professional and Enterprise limits; self-serve monthly payment via **Tap Payments**, renewal reminders, platform admin console
- **Firm pricing**: Starter (OMR 199 / USD 519, 1 to 3 lawyers), Starter Plus (4 to 10 lawyers, OMR 199 plus OMR 35 / USD 90 per lawyer above 3, limits per lawyer), Professional (OMR 649 / USD 1,690, 10 lawyers, OMR 30 / USD 79 per lawyer up to 25) and Enterprise (unlimited under fair use). A "Firms" card on the pricing page opens a one-screen form with a live quote: Starter Plus and Professional side by side for 4 to 10 lawyers, Professional recommended when a Professional-only feature is needed, free support staff seats, annual billing at 10 months for 12, OMR for Oman and USD elsewhere at fixed prices. The same pricing file runs in the browser and on the server, which recalculates every quote
- **Firm subscriptions through the SmarThinkerz Hub**: the server signs the quote with `HUB_PARTNER_SECRET` and sends it to the Hub Team Checkout (`HUB_TEAM_CHECKOUT_URL`); the signed Hub webhook (`/webhooks/hub`) creates the firm, its admin (72-hour setup link), lawyer and support seats and firm-wide limits once per quote, extends the period on renewal, and after a failed renewal keeps the firm working for 7 days before it becomes read only. Seats are enforced on invitations and role changes; support staff can view, upload and organize but not use AI
- **Demo workspaces for SmarThinkerz sales hires**: on the normal sign-in page, "Have an access code? Enter it here" checks a Hub access code with the Hub's signed `/api/demo/validate` (the same call Hala makes; `HUB_PARTNER_SECRET`, `HUB_APP_ID`). A valid code opens a fresh invented firm, "Sample Law Firm (Demo)", seeded in English and Arabic with clients, cases, contracts, documents, events, tasks, time, invoices, clauses and glossary terms, with every feature including real AI. The code is never stored: it stays sealed in an HttpOnly cookie so the server can ask the Hub again (every `DEMO_RECHECK_SECONDS`, default 60), and a revoked or expired code ends the session at the next request after that. Demo firms are flagged `is_demo` and kept apart from real firms by database triggers; a demo cannot pay or subscribe, invite people, change account or firm settings, connect outside services, download or export files, or send email or WhatsApp (refused on the server). AI runs on SmarThinkerz's budget with a daily cap per session (`DEMO_AI_DAILY_CAP_USD`, default 3). Every screen shows a "Demo workspace" badge with "Reset demo". Each session is logged in `demo_sessions` (hire name from the Hub, start, features used, AI requests and cost, how it ended); demo firms are deleted once their session ends. Five failed codes per 15 minutes per address, then a pause
- **Usage extras**: 500 extra AI requests for OMR 25 / USD 65 (Settings → Plan & usage, paid through Tap); Enterprise fair use alerts to the team at 80% and 100% (never blocking); an admin report of the real AI cost per request and the pack margin (`/api/admin/ai-cost`); data deletion requests from the workspace owner, decided in the admin console
- **Public REST API** (`/api/v1`): owners and admins create read-only or read-write API keys in Settings → API keys for clients, cases, documents, time, expenses, invoices, tasks and calendar events and the clause bank; docs at `/developers`
- **Microsoft Word add-in**: a TrustiqLegal pane in Word (desktop and web) inserts clause bank wording in English or Arabic, saves selected text as a clause, and files the open .docx to a case. It signs in with an API key; the manifest is served at `/addin/manifest.xml` for sideloading or central deployment from the Microsoft 365 admin center
- **Installable** as an app (PWA) on phones and desktops

## Architecture

| Layer | Technology |
| --- | --- |
| Server | Node.js 22, [Hono](https://hono.dev), TypeScript (run with `tsx`) |
| Database | PostgreSQL 14+ (production); embedded [PGlite](https://pglite.dev) for local development and tests |
| Frontend | Dependency-free ES-module single-page app in `public/static/app`, Tailwind CSS compiled at build time |
| AI | Any OpenAI-compatible Chat Completions API (`OPENAI_BASE_URL`, `OPENAI_MODEL`) |
| Email | SMTP via Nodemailer |

```
src/
  index.tsx          process entry: config, DB, server, graceful shutdown
  app.ts             middleware (security headers, CSP, origin check, rate limits, sessions) and routes
  config.ts          environment validation
  db/                Postgres/PGlite adapter and versioned migrations
  routes/            auth, org (team, branding, audit, export), clients, cases, documents, events, ai, dashboard, admin
  services/          AI client, legal prompts, text extraction, DOCX export, plan usage
  pages/, landing.ts server-rendered landing (EN at /, AR at /ar), legal pages, app shell
public/static/app/   SPA: router, API client, i18n (locales/en.js, locales/ar.js), views
test/                Vitest suite (runs against PGlite, or real Postgres with TEST_DATABASE_URL)
```

## Local development

```bash
npm install
cp .env.example .env     # optional; everything has local defaults
npm run dev              # builds CSS, starts http://localhost:8080 with an in-memory database
```

- Set `PGLITE_DATA_DIR=.data/pglite` to keep local data between restarts.
- Set `OPENAI_API_KEY` to enable AI features. Without it, the app works and AI screens say AI is not enabled; it never returns placeholder answers.
- Without SMTP, invitation and password-reset emails are printed to the server log. Invitation links are also shown to admins in the UI.
- Run `npm run dev:css` in a second terminal to rebuild CSS while editing views.

### Checks

```bash
npm run typecheck
npm test                                    # embedded PGlite
TEST_DATABASE_URL=postgres://… npm test     # real PostgreSQL (schema is reset)
```

CI (`.github/workflows/ci.yml`) runs the typecheck, the CSS build and the test suite on both databases.

## Configuration

See `.env.example` for the full list. In production (`NODE_ENV=production`) the server refuses to start without:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string. Migrations run automatically on boot (safe with multiple replicas). |
| `APP_URL` | Public URL, e.g. `https://app.trustiqlegal.com`. Used for email links and to reject cross-site requests. |

Strongly recommended: `OPENAI_API_KEY`, `SMTP_*` + `MAIL_FROM`, `PLATFORM_ADMIN_EMAILS`, `SALES_EMAIL`, `SUPPORT_EMAIL`, and `DATABASE_SSL=true` for managed Postgres.

Google Calendar sync: create an OAuth client (type "Web application") in Google Cloud Console with the Google Calendar API enabled, add the redirect URI `${APP_URL}/api/integrations/google/callback`, and set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. Each user connects from Settings → Profile. The app asks only for the `calendar.app.created` scope, so it creates and manages its own "TrustiqLegal" calendar and cannot read or change the user's other calendars. Firm events (30 days back, 400 days ahead) and the user's open tasks are pushed one way; changes are picked up within a minute and every calendar is refreshed hourly. Refresh tokens are stored encrypted (AES-256-GCM) with a key derived from `ENCRYPTION_KEY`, or from `GOOGLE_CLIENT_SECRET` when that is not set; changing either means users reconnect. While the OAuth consent screen is in "Testing" mode, only the test users you add there can connect.

Online payments: set `TAP_SECRET_KEY` and `TAP_WEBHOOK_SECRET`, and in the Tap dashboard set the webhook URL to `${APP_URL}/webhooks/tap`. Checkout creates a hosted Tap charge, and the customer returns to `/billing/tap/return`, where the charge is re-fetched from Tap and reconciled. Webhooks are signature-checked (`hashstring` header), rate-limited, idempotent and audited in `webhook_events`. Each successful payment extends the plan by one month. Without `TAP_SECRET_KEY` the plan page falls back to "contact sales".

TrustiqLegal blog: the homepage links to `/blog` (and `/ar/blog`), which lists the published articles of one firm account, written in its normal blog editor (Website & leads → Blog). By default that is the firm of the platform admins (`PLATFORM_ADMIN_EMAILS`); set `PLATFORM_BLOG_SLUG` to a firm website's address slug to choose another. The firm website itself does not need to be published.

Invoice payments: each firm connects its own Tap account in Billing → Settings by pasting its Tap secret key, so client payments go straight to the firm. The key is checked with Tap, then stored encrypted (AES-256-GCM) with a key derived from `ENCRYPTION_KEY` (or, when that is not set, from `GOOGLE_CLIENT_SECRET` or `TAP_SECRET_KEY`). Set `ENCRYPTION_KEY` to a long random value before firms connect: changing it later means firms paste their key again. Clients pay at `/pay/<token>` (a link the firm copies or emails, or the Pay now button in the client portal). Each charge is re-fetched from Tap with the firm's key on return and on the webhook `${APP_URL}/webhooks/tap/invoices`, which is passed with each charge and verified with the firm's key, so firms need no webhook setup.

Thawani (Oman): a firm can also connect its own Thawani Checkout account in Billing → Settings (secret key, publishable key, and test or live mode). The secret key is checked with Thawani and sealed the same way as the Tap key. For invoices in OMR the payment page then offers Thawani next to Tap (or alone, when Tap is not connected); the client pays on Thawani's hosted page and returns to `/pay/thawani/return`, where the session is read back from Thawani with the firm's key and reconciled through the same code as Tap charges. A background check every 3 minutes settles clients who paid but closed the page before returning, and marks sessions still unpaid after a day as cancelled, so firms need no Thawani webhook setup. Amounts are sent in baisa (1 OMR = 1000 baisa; Thawani's minimum is 100 baisa).

WhatsApp reminders: each firm connects its own WhatsApp Business number (Meta WhatsApp Cloud API) in Settings → WhatsApp with the phone number ID and a permanent system-user access token. The token is checked with Meta and stored encrypted with the same `ENCRYPTION_KEY`. Business-initiated messages must use templates approved by Meta, so the firm creates the templates shown on that page (category Utility, English `en` and Arabic `ar`) in WhatsApp Manager. A worker runs every 15 minutes and messages only clients who agreed (recorded on the client with a timestamp). It sends hearing reminders about a day ahead, again if a hearing is moved; overdue-invoice reminders the day after the due date and then weekly, at most three, with the payment link; and reminders for documents still needed, after 3 days and then every 4 days, at most three, for clients with portal access. The client update notice (template `case_update_notice`) is sent when a lawyer publishes a client update, to opted-in portal clients; it is off until the firm switches it on in Settings → WhatsApp, because the template must be approved first. Each message is claimed in `whatsapp_messages` before sending, so several instances never send twice.

Court-grade research (law library and AI):

- **Verifier** (`src/services/verify.ts`) runs on every research answer and AI draft. Errors: a quote not found word for word in the cited source (diacritics and alef/ya/ta marbuta variants are tolerated, nothing else), an article number not in the cited instrument, an article that exists only in a linked instrument (law versus implementing regulation, or another version), a source not in force on the relevant date (unless the answer says so), a source from another jurisdiction (unless the user named that law), and citations to references that were not given. Warnings: amended sources, quotes from another article of the same instrument, laws named by number that are not in the library. The result is stored with the answer (`ai_messages.verification`).
- **Versioning**: each library source can have `effective_from`, `effective_to` and a version label. Link instruments from the source page (Add link): *replaces* makes a new version of a law and ends the old one on the given date; *repeals* or *amends* can target one article; *implements* links a regulation to its law and is told to the model with every passage. Chat takes an optional "law as of" date; the default is today, Gulf time.
- **AI use log** (`ai_use_log`): one entry per research answer, draft, analysis and case brief, with the model, sources, check result, SHA-256 of the output, and the lawyer who confirmed it. Link a research answer to a document from the API (`POST /api/ai/log/:id/attach`). Export from the document page or `GET /api/ai/log/export?document_id=…&format=txt|csv|json&lang=en|ar`.
- **Hybrid retrieval**: set `EMBEDDINGS_URL` to the base URL of an OpenAI-compatible embeddings endpoint (for example Hugging Face Text Embeddings Inference, Infinity or vLLM serving `BAAI/bge-m3`), and optionally `EMBEDDINGS_API_KEY` and `EMBEDDINGS_MODEL`. Set `RERANK_URL` to a Cohere-compatible `/rerank` endpoint serving `BAAI/bge-reranker-v2-m3` (`RERANK_API_KEY`, `RERANK_MODEL`). A background worker embeds library passages (about 500 every 30 seconds); each app instance keeps an int8 copy in memory for exact cosine search (`VECTOR_INDEX_MAX_CHUNKS`, default 150,000, about 1 KB each), so no Postgres extension is needed. Without these variables retrieval is BM25 only. Self-hosting the models in the region keeps library text and questions out of third-party services.
- **Evaluation set** (`src/services/legal-eval-cases.ts`): platform admins start a run with `POST /api/admin/legal-eval` (optionally `case_ids` and `languages`) and read results at `GET /api/admin/legal-eval/runs/:id`. Each case is asked in English and Arabic through the same retrieval, model and verifier. Cases whose expected law is not in the library are reported as coverage gaps. The instrument numbers in the set must be confirmed by a lawyer before results are relied on. A run uses one AI request per case and language.

AI evaluation sets (`evals/`): 709 generated cases across 13 AI features (judgment, notice, POA/ID and procedural order readers, client updates, clause translation, dictation, resolutions, compare, contract review, research chat, drafting and the website chatbot), at least 50 per feature, in Arabic and English, with trap cases (a missing value, a decoy date, an instruction hidden in a document, a law or article that does not exist, a question the library cannot answer). Each case runs through the real route, prompt, model and code checks on a fresh in-memory database and is graded by code; research cases use invented test instruments (decree year 2030) so an answer can only come from the library. `npx tsx evals/run.ts` prints the cost of one run without calling the model; `npx tsx evals/run.ts --live` (with `OPENAI_API_KEY`) runs it and writes a pass-rate report to `reports/evals/`. Use `--feature a,b` and `--limit n` for a partial run. Keyword search does not match an Arabic question to an English-only law (or the reverse) by itself. When a library-only research question finds nothing and the library holds laws in the other language, the question is translated once and searched again (the answer still comes only from the passages found). Keeping both language versions in the library, or enabling embeddings, avoids the extra call.

File storage: by default uploaded files (documents, law PDFs, files sent for signature, blog media) are stored in PostgreSQL. Set `STORAGE_DRIVER=s3` with `S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` to keep new files in any S3-compatible object store instead (requests are signed with AWS Signature Version 4; path-style URLs work with Oracle Cloud, MinIO, Ceph and AWS). Rows keep only the object key; rows written before the switch are still read from the database. `npx tsx scripts/move-files.ts to-store` moves existing files out of the database (and `to-db` brings them back); take a backup first. When a row is deleted, a database trigger queues its object and the hourly sweeper deletes it.

Several instances: rate limits are counted in memory per instance by default. Set `RATE_LIMIT_STORE=db` on every instance to share counts through PostgreSQL (each instance syncs every 2 seconds, so a limit can be exceeded by at most one sync interval of traffic). Background jobs claim their work in the database and are safe on several instances; set `RUN_WORKERS=false` on instances that should only serve requests.

Saudi e-invoicing (ZATCA): issued invoices of Saudi firms (jurisdiction KSA or currency SAR) carry the phase 1 QR code. For phase 2, each one also gets a UUID, an invoice counter (ICV) and the previous invoice's hash (PIH, starting from the ZATCA initial value), and its own SHA-256 hash is stored, forming the chain ZATCA requires. `GET /api/billing/invoices/:id/zatca.xml` exports the invoice as UBL 2.1 XML in the ZATCA layout, and `GET /api/billing/invoices/:id/zatca` lists what is still missing (seller CR and national address are set in Billing → Settings). Not yet done: the cryptographic stamp and clearance or reporting through the Fatoora API, which need each firm's ZATCA onboarding (CSID). Validate exports with the ZATCA SDK before relying on them.

`JWT_SECRET` is no longer used. Sessions are random tokens stored hashed in the database, so they can be revoked.

## Deployment (Railway)

1. Add a **PostgreSQL** service to the project and reference its `DATABASE_URL` from the app service.
2. Set `NODE_ENV=production`, `APP_URL`, `OPENAI_API_KEY`, SMTP variables and `PLATFORM_ADMIN_EMAILS`.
3. Deploy. `railway.json` runs `npm ci && npm run build`, starts with `npm start`, and health-checks `/ready`.
4. Register the first firm at `/app#/register` using an email listed in `PLATFORM_ADMIN_EMAILS` to get the admin console. Register every listed address yourself right after deploying: firms cannot invite a listed address, and client portal users never get the console.

A `Dockerfile` is included for other hosts. Health endpoints: `/health` (liveness) and `/ready` (database check).

To run several instances behind a load balancer, set `RATE_LIMIT_STORE=db` on all of them (see Configuration), and `STORAGE_DRIVER=s3` so files do not grow the database.

## Operations

- **Plans and billing**: with Tap configured, owners and admins pay monthly from Settings → Plan, which sets `plan_expires_at`. Enterprise and manually invoiced plans are set by a platform admin in `/app#/admin`; leave "paid until" blank for plans that never expire. Limits and self-serve prices live in `src/lib/plans.ts` and must match the landing page.
- **Expired trials and subscriptions** are read-only; users can still view and export data, and can renew. Owners and admins get a renewal email 5 days before expiry.
- **Background jobs** (in-process, safe with several instances): daily digest emails after 08:00 Gulf time, renewal reminders, and pruning of expired sessions, tokens and webhook audit rows.
- **Law library**: platform admins (`PLATFORM_ADMIN_EMAILS`) can publish laws to the shared library that every firm sees; firms can add their own private sources.
- **Backups**: enable automated backups and point-in-time recovery on the Postgres provider. With the default `STORAGE_DRIVER=db`, uploaded files are in the database, so database backups cover them; with `STORAGE_DRIVER=s3`, also turn on versioning and replication for the bucket.
- **Logs** are structured JSON, one line per request, with request IDs that are also shown to users on server errors.
- **Audit log**: sign-ins, record changes, downloads, exports and AI usage are recorded per organization.

## Security summary

- Passwords hashed with bcrypt (cost 12); account lockout after repeated failures; per-IP rate limits on auth endpoints
- HttpOnly, SameSite=Lax, Secure (in production) session cookies backed by revocable DB sessions; password changes and resets revoke other sessions
- Signed in devices: Settings, Profile lists each active session (browser, system, IP address, last activity) and lets the user sign out one device or every other device (`GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`, `POST /api/auth/sessions/sign-out-others`)
- Strict Content-Security-Policy (no inline scripts, no third-party script origins); Font Awesome and CSS are self-hosted
- Cross-origin state-changing requests rejected; request body size limits; uploads validated by content signature, not file extension; Word and PDF files are read in a worker thread with a memory and time limit, and Excel workbooks are limited by their expanded size, so one crafted file cannot stop the server
- Every query is scoped to the caller's organization, and tenant isolation is covered by tests
- AI prompts fence user documents and library passages as data and instruct the model not to invent citations; only sources the answer actually cites are shown; output is marked as requiring lawyer review
- API keys are shown once and stored as SHA-256 hashes; they act as their creator (capped to read-only when chosen), stop working if the creator is removed, are limited to 120 requests/min each, never accept browser cookies, and every change made with one is audit-logged with the key name
- Optional TOTP two-step verification (recovery codes stored hashed); enabling it signs out other sessions
- Client-portal users can only reach `/api/portal`, `/api/auth` and `/api/reference`, enforced centrally and covered by tests
- Payments: amounts are never taken from the browser; the charge is verified with Tap (amount, currency, organization) before a plan is extended

## Launch checklist (outside the code)

- [ ] Have counsel review `/terms` and `/privacy` (`src/pages/legal.ts`) and confirm the company details and governing law
- [ ] Sign a data-processing agreement with the AI provider; consider an in-region or Azure OpenAI endpoint via `OPENAI_BASE_URL` if clients require data residency
- [ ] Configure SMTP with SPF/DKIM on the sending domain
- [ ] Confirm prices, VAT treatment and plan limits (`src/lib/plans.ts`, `src/landing.ts`, locale files)
- [ ] Enable database backups and uptime monitoring on `/ready`
- [ ] Load the GCC laws you want in the shared library (as a platform admin: Law library → Add, visibility "Shared library")
- [ ] Thawani: run one test payment with Thawani's test keys (test mode) end to end, then one small live payment, before telling firms in Oman about it
- [ ] Tap: complete merchant onboarding, set `TAP_SECRET_KEY`/`TAP_WEBHOOK_SECRET`, register the webhook URL, and run one live payment end to end
- [ ] Decide on VAT for subscriptions (`PLATFORM_VAT_PERCENT`) once VAT-registered
