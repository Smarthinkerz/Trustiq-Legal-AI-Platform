# TrustIQ Legal agent status

## Run 2026-11-30 (third run of the day, Muscat, UTC+4)
- Started: 2026-11-30 11:21 Muscat
- State: IN PROGRESS

## Run 2026-11-30 (second run of the day, Muscat, UTC+4)
- Started: 2026-11-30 05:21 Muscat
- Finished: 2026-11-30 05:58 Muscat
- State: FINISHED

### Audited
- Baseline on main (03d5d48): npm ci, typecheck, CSS build and full suite all pass (73 files, 342 tests); npm audit 0. The repo has no lint script.
- Public copy: landing pages (src/landing.ts), page titles, API docs, legal pages and the English app strings (public/static/app/locales/en.js) for dash characters and British spellings.
- Uses of new Date().toISOString().slice(0, 10) in src (53). Most format stored DATE columns and are correct with the database in UTC; a handful meant "today" for people or the AI.

### Fixed and merged (merge commits, CI green)
- #92 American English and no dash characters in customer facing copy: landing (English and Arabic), page titles (now "Name | TrustiqLegal"), /developers, and every English app string. Proper names (Ministry of Labour, arbitration centres) kept. New test: test/public-copy.test.ts.
- #93 Gulf date for "today": AI lead intake prompt, lead reply notes, AI verification as_of (website writer, playbook review, client update drafts) and export file names. Shared helper src/lib/dates.ts. Daily digest email drops dash separators and says Trade license. New test: test/gulf-today.test.ts.
- Main now (96f6f0f): 75 test files, 347 tests passing, typecheck clean.

### Verified live
- NOT verified. The workspace network blocks app.trustiqlegal.com (proxy 502) and the web fetch permission was not answered. GitHub CLI token in this workspace is invalid, so deployment records were not checked this run. Last run found the Railway deployment inactive since 2026-11-15.

### Open pull requests
- None from this agent.

### Needs Fathi
- Hosting: unchanged from the previous run. Railway production appears stopped; decide whether to restore it or move hosting. Not touched.
- .dev.vars remains in git history (removed from the tree in #91); rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" (depends on the AI provider terms and DPA) and "Set up your firm in two minutes" on the landing page.
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if it is back, verify /health, /ready, /, /app, /developers and the landing pages, and revert at once if anything is broken.
2. Server side English copy still has British spellings and dashes: email bodies and generated documents (src/services/poa.ts "authorised", invoice line descriptions in src/routes/billing.ts, export.ts empty markers, case brief bullets). Invoice text is payments adjacent: review carefully, keep tests updated.
3. Table empty markers in the app views use an em dash; decide on a replacement (for example "None") and apply consistently.
4. Reports default date range (src/routes/reports.ts) still uses the UTC date; consider gulfToday with a test around 00:00 to 04:00 Muscat.
5. Missing route tests: admin, branding, firms, org, subscription, tasks, workspace have no dedicated test file; add focused auth and behavior tests (admin access first).
6. Clean up stale remote branches (sandbox/*, railway/*) only if Fathi approves.

## Run 2026-11-30 (Muscat, UTC+4)
- Started: 2026-11-30 00:19 Muscat
- Finished: 2026-11-30 01:23 Muscat
- State: FINISHED

### Audited
- Install (npm ci), typecheck, CSS build, full test suite, npm audit, README, SETUP_GUIDE, CI workflow, central API auth (deny by default for anonymous, client portal allowlist, platform admin check on /api/admin).
- Baseline on main (7bf66fe): typecheck and build passed; 4 of 339 tests failed on a host whose clock zone is Asia/Muscat; 6 dependency advisories (3 high).
- Tracked secrets file: .dev.vars was committed (contents not read).

### Fixed and merged (merge commits, CI green)
- #89 Run the embedded database (PGlite) in UTC so CURRENT_DATE matches the app's UTC dates. Fixed the 4 failures (practice insights, closing retention date, reports) and the real bug where new invoices, matters, clients and leads fell out of the default analytics period every night from midnight to 04:00 Muscat on an embedded install. New test: test/db-timezone.test.ts.
- #90 Lockfile updates clearing all 6 advisories (hono, @hono/node-server, undici, zod, nodemailer, source-map-js). npm audit: 0.
- #91 Removed the unused prototype files from the launch checklist, including three old scripts and styles still publicly served under /static and the tracked .dev.vars. New test: test/legacy-assets.test.ts.
- Main now: 73 test files, 342 tests passing.

### Verified live
- NOT verified. app.trustiqlegal.com is unreachable (connection fails). The last GitHub deployment record for "Trustiq-Legal / production" (Railway) is marked inactive since 2026-11-15, and merges #89 to #91 triggered no new deployment.

### Open pull requests
- None from this agent.

### Needs Fathi
- Hosting: the Railway production service appears stopped or removed (deployment inactive since 2026-11-15, domain unreachable). Decide whether to restore Railway or move hosting; it may be tied to the Alibaba csb-fra pause or the Supabase restore. Not touched by the agent.
- .dev.vars was committed to the repo (added 2026-10-12 in #39) and remains in git history. If it held any real key, rotate it with the provider.
- From the README launch checklist (outside the code): counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring on /ready, Tap merchant onboarding and live payment test, Thawani test then live payment, subscription VAT decision.
- Note: the hosted Postgres pool does not pin its time zone. If production Postgres is ever self hosted with a non UTC TimeZone, the same date drift would return; managed providers default to UTC.

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if it is back, verify /health, /ready, /, /app and the landing pages, and revert at once if anything is broken.
2. Audit for missing tests on routes without coverage (compare src/routes to test files) and add focused tests.
3. Review public site copy (src/landing.ts, src/pages, locale files) for unsupported claims, dash characters and British spellings in customer facing English.
4. Scan for other host clock zone assumptions (53 uses of toISOString().slice(0, 10) in src) where a Gulf day is meant.
5. Clean up stale remote branches (sandbox/*, railway/*) only if Fathi approves.
