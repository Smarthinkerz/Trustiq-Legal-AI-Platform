# TrustIQ Legal agent status

## Run 2026-12-15 second run (Muscat, UTC+4)
- Started: 2026-12-15 11:22 Muscat
- Finished: 2026-12-15 12:20 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests or issues at start.
- Baseline on main 0b5c6a6: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 130 files, 596 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next steps 3 and 4): every route that reads files or large bodies, its limit, and the message shown when it refuses. Public pages (sign, pay, enquiry, chat, webhooks) all have small body limits. WhatsApp and KYC take no file bodies.
  1. SECURITY, fixed (#202): Word and PDF files were opened on the main thread without a limit. Reproduced locally: a 180 KB Word file (60 MB once opened) ended the server process; a 60 KB one blocked it for about 19 seconds; a small PDF did the same; a 2 MB Excel workbook used about 2 GB. Any account could upload one, including a trial or a client portal contact.
  2. Excel import bugs, fixed (#202): the workbook's sheet order was ignored, empty rows and shared texts shifted their neighbors, an invalid character code gave a 500.
  3. Refusals did not say why, fixed (#204): no limit named, general error only in Arabic for logos, imports and blog media, a voice note in the wrong format answered with document formats, the staff upload form fixed at 15 MB whatever MAX_UPLOAD_MB is.
- CI on PostgreSQL failed once in test/case-limit-lock.test.ts. Root cause was an app bug from #200, not the test: the early limit check on reopening a case ran outside the firm lock, so a double click could be told the plan was full. Fixed (#203).

### Fixed and merged (merge commits, code only, CI green on PGlite and PostgreSQL 16)
- #203 Reopening a case checks the open case limit only under the firm lock. New deterministic test, fails on old main. Merged as beed825.
- #202 Word and PDF files are read in a worker thread with memory and time limits (src/services/file-worker.ts); Excel files are limited by expanded size and read in linear time. New code file_too_complex (422), English and Arabic. New test/file-worker.test.ts (11 tests). Merged as d58e652.
- #204 Upload forms check the real limit before sending and name it; each refusal has its own code and message in English and Arabic. New test/upload-refusals.test.ts (10 tests). Checked in a browser on a local server (staff in English, portal in Arabic at phone width). Merged as 172070b.
- Full local suite with #202 and #204 together: 132 files, 617 passed, 18 skipped. Main CI on 172070b (all three merged): success.
- API note: the 413 code for blog media is now file_too_large (was payload_too_large).
- No migrations, no environment variables, nothing payment related.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched. Whichever is chosen, deploy current main: the version of 2026-10-19 does not have the #202 security fix.
- Archived client portal access, reuse of a deleted original's receipt number, session idle limit, re-inviting removed portal contacts, empty value marker, renewal reminders retry fix and remaining subscription and invoice dash changes, payments adjacent atomicity review: all still open as in the earlier 2026-12-15 run.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Main CI was green on 172070b; start from there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a Word and a PDF upload, an Excel import, a portal upload over the limit, Settings team, two factor sign in, an enquiry and a signature.
3. Next audit theme: other work on the main thread that a user's content can make slow or large: the signed PDF writer (src/services/signed-pdf.ts opens the original with pdf-lib), pattern matching on pages fetched by the library importer, Word export of very long documents, and comparison of two long documents.
4. Then: enquiry conversion (src/routes/website.ts) has the same early limit check outside the lock as #203. Converting the same enquiry twice at once can answer "plan full" instead of "already converted"; cosmetic, fix the same way.
5. Apply Fathi's answers once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-15 (Muscat, UTC+4)
- Started: 2026-12-15 05:21 Muscat
- Finished: 2026-12-15 05:50 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests or new issues at start.
- Baseline on main c8afd20: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 129 files, 594 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): per firm counters and sequences. No duplicate risk: case, invoice and client funds receipt numbers come from an atomic counter update on the firm row; originals receipts (per firm) and corporate resolution numbers (per company) take an advisory lock before max plus one. Observation only: deleting the newest original (owner or admin) lets the next original reuse its receipt number; this keeps the series without gaps, so left as is (see Needs Fathi if a printed receipt number must never repeat).
- Theme (next step 4): client portal. Every portal route is scoped to the signed in contact's own client; removing a contact deactivates it and deletes its sessions, and every request re-checks deactivation; deleting a client removes its portal users. Archived clients keep portal access (left as is: a past client may still need invoices and statements; see Needs Fathi).
- Gap found and fixed (#201): a client answering a document request in the portal was limited to 3 MB (the JSON body limit) instead of MAX_UPLOAD_MB (15 MB by default), so ordinary phone photos and scans were refused with "too large".

### Fixed and merged (merge commit, code only, CI green)
- #201 Document request answers from the portal take the normal upload size limit (src/app.ts). New test/request-upload-size.test.ts (2 tests; the 4 MB photo test fails on old main). PR CI success; merged as 0b5c6a6; main CI success.
- No migrations, no environment variables, nothing payment related.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment. Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- New, low priority: should archiving a client end its portal access? Today archived clients can still sign in to the portal.
- New, low priority: should a deleted original's receipt number ever be reused? Today the next original can take it.
- Session idle limit, re-inviting removed portal contacts, empty value marker, renewal reminders retry fix and remaining subscription and invoice dash changes, payments adjacent atomicity review: all still open as in the 2026-12-14 fourth run.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Main CI was green on 0b5c6a6; start from there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a portal upload of a 5 MB photo for a document request, Settings team, signed in devices, two factor sign in, a password reset, an enquiry and a signature.
3. Next audit theme: every other route that reads files or large bodies (staff document request review, KYC, signatures, website media, dictation, WhatsApp media) checked against its body limit and the limit stated in the UI and help.
4. Then: portal UI messages for refused uploads (too large, wrong type) in English and Arabic.
5. Apply Fathi's answers (idle limit, re-inviting removed portal contacts, archived client portal access, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-14 fourth run (Muscat, UTC+4)
- Started: 2026-12-14 23:22 Muscat
- Finished: 2026-12-14 23:46 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests or new issues at start.
- Baseline on main b919b11: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 128 files, 589 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): firm wide limits checked by a count then a write.
  1. Gap found and fixed (#200): the plan's open case limit was counted before the transaction that writes the case. Two requests sent together could both pass and leave the firm over its limit: two new cases, two reopened cases, an enquiry converted into a case, or a spreadsheet import racing a case typed in by hand.
  2. Monthly document limit: also a count then a write, but uploads run OCR between the check and the insert, so a lock would be held across slow work. The overshoot is at most the number of uploads sent at the same moment within one month. Left as is.
  3. AI request limit: by design a soft limit (checked before the AI call, recorded after it), so requests already running can pass it slightly. Left as is.
  4. 25 active API keys: count then insert, owner and admin only; two keys at once could make 26. Harmless sanity cap; left as is.
- Theme (next step 4): role changes during long running requests. Imports and exports run in one request of a few seconds with the role read at the start; every following request re-reads the role. No gap worth a change.

### Fixed and merged (merge commit, code only, CI green)
- #200 Keep the open case limit when cases are opened at the same moment. New lockFirmForCases (firm row lock) in src/services/usage.ts; case create, reopen, enquiry conversion and case import count again inside their transaction under the lock (early check kept so error order is unchanged). Reopening skips the check when another request already reopened the same case. New test/case-limit-lock.test.ts (5 tests, 4 fail on old main). Local full suite on the branch: 129 files, 594 passed, 18 skipped. PR CI success; merged as c8afd20; main CI success.
- No migrations, no environment variables, nothing payment related (plan limits and prices unchanged).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment. Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Session idle limit: sessions last 14 days from sign in whatever the activity. Decide whether to add an inactivity limit; the agent can add it as code only.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- Payments adjacent multi step writes not reviewed for atomicity (expense delete touching invoice ZATCA fields, pay page, AI pack purchase): approve a review if wanted.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Main CI was green on c8afd20; start from there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, creating and reopening a case at the plan limit, Settings team, signed in devices, two factor sign in, a password reset, an enquiry and a signature.
3. Next audit theme: other per firm counters and sequences outside the case sequence (invoice numbers are payments adjacent: read only; document and notice references, task numbering) for duplicates when created together.
4. Then: client portal flows end to end (upload limits, shared documents, a removed contact's open session) for anything missed since the 2026-12-12 run.
5. Apply Fathi's answers (idle limit, re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-14 third run (Muscat, UTC+4)
- Started: 2026-12-14 17:21 Muscat
- Finished: 2026-12-14 17:53 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests or new issues at start.
- Baseline on main bb2c1ff: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 126 files, 582 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): responses that clear the session cookie while a newer one is being set. loadSession clears the cookie whenever its session is not found, so a request sent with an old cookie that finishes after a new sign in could clear the new one. The window is a fraction of a second and needs a user action (sign out and sign in again, or a password reset, while another request is still running); the app does not poll, and a sign in never deletes the session it replaces. Left as is; noted for later if it is ever reported.
- Theme (next step 4): API keys. No gap: the Settings form defaults to 365 days (90 days or no expiry selectable), last use time and address are shown, a key stops working as soon as its creator is removed or becomes a client user, read only keys are refused on every non GET request under /api/v1 in the middleware. Minor: the 25 active key limit is a count then insert (two keys created together could make 26); left as is.
- New gap found while reading member management: the "keep at least one owner" check was a count then a separate update. Two owners demoting or removing each other at the same moment both passed and the firm was left with no owner. Fixed (#198).
- Same pattern in team invitations: two invitations sent together could both take the last paid seat, and a refused replacement (staff to lawyer with no lawyer seat left) had already deleted the earlier invitation. Fixed (#199). Client portal invitations have no seat limit and a duplicate is harmless; left as is.

### Fixed and merged (merge commit, code only, CI green)
- #198 Member role changes and removals run in one transaction with the firm row locked and re-read the acting user's role; another active owner must remain. New test/keep-one-owner.test.ts (4 tests, 2 fail on old main). Merged as 73445d8; main CI success.
- #199 Team invitation replace, seat check and insert in one transaction under the same lock. New test/invite-seats.test.ts (3 tests, 2 fail on old main). Merged as b919b11; main CI success.
- No migrations, no environment variables, nothing payment related (seat counts and prices unchanged).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Session idle limit: sessions last 14 days from sign in whatever the activity. Decide whether to add an inactivity limit; the agent can add it as code only.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- Payments adjacent multi step writes not reviewed for atomicity (expense delete touching invoice ZATCA fields, pay page, AI pack purchase): approve a review if wanted.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Main CI was green on b919b11; start from there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, Settings team (role change, remove member, invite with seats), signed in devices, two factor sign in, a password reset, an enquiry and a signature.
3. Next audit theme: other firm wide limits checked by a count then a write (cases, documents and AI request limits per plan, the 25 API key limit, library sources, website pages); apply the firm row lock where a limit can be passed by requests sent together and it is cheap.
4. Then: owner and admin only settings reachable by a user whose role changed during the request (the session loads the role once per request; check long running routes such as imports and exports).
5. Apply Fathi's answers (idle limit, re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-14 second run (Muscat, UTC+4)
- Started: 2026-12-14 11:21 Muscat
- Finished: 2026-12-14 12:15 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests or issues at start.
- Baseline on main 664f393: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 125 files, 576 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): session handling. No gap in role changes or removal from a firm (every request re-reads the user, role and deactivated_at; removal deletes sessions). Sessions are 14 days absolute with no idle limit (left as is; see Needs Fathi). Calendar feed refuses deactivated users; it is not rotated on password reset (left as is, the user can reset it in Settings). Gap found: sessions stored browser and IP but users could not see or end them. Fixed (#195).
- Theme (next step 4): invites when the address already has an account elsewhere. No gap: refused at invite time with a clear message; a race at acceptance rolls back without spending the invitation (one account per address is a product rule).
- Spot check of UPDATE and DELETE statements without org_id on the first line: all scoped on the following line.
- platform.test.ts digest race (next step 3): same mechanism as #194; fixed before it flakes (#196).
- Main CI on 3006a7a (after #196) failed in test/demo.test.ts: the second of two demo resets got 401 instead of 409. Root cause is an app bug, not the test: a request reaching the demo guard while a reset was moving the session ended the demo and cleared the session and access code cookies. Fixed (#197).

### Fixed and merged (merge commit, code only, CI green)
- #196 Platform digest test releases its own claim and retries (test only). Merged as 3006a7a.
- #195 Signed in devices: Settings, Profile lists active sessions (browser and system, IP, last activity, sign in date), marks this device, signs out one other device or all others. GET /api/auth/sessions, DELETE /api/auth/sessions/:id (16 character handle), POST /api/auth/sessions/sign-out-others; audited; English and Arabic; README and in app help updated. New test/active-sessions.test.ts (5 tests). Checked in a browser on a local server. Merged as b5d8070 (main CI success).
- #197 Demo guard answers 409 demo_resetting (cookies untouched) for a demo firm being replaced by a reset; a really ended session still gets demo_ended. New deterministic test fails on old main. Merged as bb2c1ff.
- Main CI on bb2c1ff (all three merged): success.
- No migrations, no environment variables, nothing payment related.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment (connection fails at the proxy). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Session idle limit: sessions last 14 days from sign in whatever the activity. Decide whether to add an inactivity limit (for example sign out after 24 hours or 7 days without use); the agent can add it as code only.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- Payments adjacent multi step writes not reviewed for atomicity (expense delete touching invoice ZATCA fields, pay page, AI pack purchase): approve a review if wanted.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Main CI was green on bb2c1ff; start from there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, Settings signed in devices (sign out another device), a demo reset double click, two factor sign in, a password reset, an enquiry and a signature.
3. Next audit theme: other requests that can clear cookies or end a session while a related change is in flight (loadSession clears the cookie whenever its session is not found; check sign in, demo access and invite acceptance responses that set a new cookie while an older request is still running).
4. Then: API keys (expiry defaults, revoke on member removal, read only enforcement on every write route under /api/v1, last used shown in Settings).
5. Apply Fathi's answers (idle limit, re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-14 (Muscat, UTC+4)
- Started: 2026-12-14 05:21 Muscat
- Finished: 2026-12-14 06:50 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests at start. GitHub Actions runs normally.
- Baseline on main 23a29cc: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 123 files, 569 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): turning two factor on and off. Gaps found and fixed (#192): turning it off accepted an app code that had just signed in (replay), did not accept a recovery code (someone who lost their phone could not turn it off), and a sign in waiting at the code step when two factor was turned off got a 500. The code fields forced a number keypad on phones, so recovery codes (letters) could not be typed. Decided not to count wrong codes on this route toward the sign in lockout (a stolen session could then lock the owner out); the per address auth rate limit still applies.
- Related gap found and fixed (#193): after a password reset or change, older reset links stayed valid for their two hours and a sign in started with the old password could still be finished with a code.
- Theme (next step 4): rate limits in process memory. No gap: every limiter is named and shared through the rate_limit_hits table when RATE_LIMIT_STORE=db (documented in README and .env.example). The in-memory demo feature cache is only a shortcut before a conditional database write.
- CI flake found: the expiring powers of attorney digest test failed once on PostgreSQL because test files share one database and other files' digest runs claim every user. Fixed in the test (#194).

### Fixed and merged (merge commit, code only, CI green)
- #193 Retire older reset links and waiting sign ins when the password changes. New test/retire-reset-links.test.ts (3 tests, all fail on old main). Merged as 0b0e5dc.
- #194 Keep the expiring powers of attorney digest test stable on PostgreSQL (test only). Merged as 3108a70.
- #192 Refuse a reused code when turning off two factor, accept a recovery code, no 500 for a waiting sign in, recovery codes typeable on phones (English and Arabic help text). New test/two-factor-disable-codes.test.ts (4 tests, 3 fail on old main). Main merged into the branch first and CI re-run green on the combined tree; merged as 664f393.
- Main CI on 664f393 (all three merged): success.
- No migrations, no environment variables, nothing payment related.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment (connection fails). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- Payments adjacent multi step writes not reviewed for atomicity (expense delete touching invoice ZATCA fields, pay page, AI pack purchase): approve a review if wanted.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Main CI was green on 664f393; start from there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, two factor sign in and turning it off with a recovery code, a password reset (an older link is refused), an enquiry and a signature.
3. Next audit theme: the same test isolation race may affect test/platform.test.ts (digest sent once for today, shared PostgreSQL database); make it claim only its own user if it flakes. Then look at session handling: idle and absolute session lifetime, session renewal on role change or removal from a firm, and the calendar feed token after a password reset (it is not rotated today; decide whether it should be).
4. Then: invite acceptance and portal invite flows when the invited address already has an account in another firm.
5. Apply Fathi's answers (re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-13 fourth run (Muscat, UTC+4)
- Started: 2026-12-13 23:21 Muscat
- Finished: 2026-12-13 23:56 Muscat
- State: FINISHED

### Audited
- GitHub Actions runs again: the runs for #188 and #189 on main completed with success (job "Test" ran, PGlite and PostgreSQL 16). The billing lock looks lifted. No new instructions from Fathi on GitHub, no open pull requests at start.
- Baseline on main fbd573a: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 122 files, 564 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): single use tokens and one time actions read then written without a lock. No gap in password reset, invite acceptance (team and portal), the two factor sign in token (#188), signing and declining (conditional status updates in a transaction), document request uploads, case update publish (conditional on draft). There is no separate email verification flow. Demo access codes are checked by the Hub and are meant to be reused. Gap found: two demo resets sent together each built a firm and moved the session twice, so a browser could be told the demo had ended while the code was valid. Fixed (#191).
- Theme (next step 4): TOTP code replay. Fixed without a migration (#190): the used time step is stored as an already used 'mfa' row in auth_tokens, which the CHECK constraint already allows.

### Fixed and merged (merge commit, code only, CI green)
- #190 Refuse an authenticator code that already signed in. matchTotpStep returns the step of a code; /api/auth/login/mfa records user plus step in the same transaction that claims the sign in token (ON CONFLICT DO NOTHING). A replayed code gets 401 "That code has already been used..." and the transaction rolls back so the sign in token can be retried with the next code. New test/totp-replay.test.ts (4 tests); 2 fail on old main. Local PGlite 123 files, 568 passed, 18 skipped; CI green. Merged as 0ce65e5.
- #191 Let only one of two demo resets sent together move the session. Conditional move (org_id still the old firm); the loser removes its new firm and answers 409. New test in test/demo.test.ts fails on old main. CI green. Merged as 23a29cc.
- Main CI on 23a29cc (both merged): success.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this environment (connection fails). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- GitHub Actions now runs again; nothing needed unless it stops.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- Payments adjacent multi step writes not reviewed for atomicity (expense delete touching invoice ZATCA fields, pay page, AI pack purchase): approve a review if wanted.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. CI works again: rely on GitHub Actions for each PR (PGlite and PostgreSQL 16), plus a local targeted test run that fails on old main. Local full suite takes about 8 minutes on 2 cores. Keep using a worktree per branch with node_modules linked and stage files by name.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a two factor sign in (a reused code is refused), an enquiry and a signature, plus the flows listed in earlier runs.
3. Next audit theme: two factor disable and enable confirm also accept a replayed code (session and password needed, lower risk); consider applying the same step record. Also /2fa/disable does not count failed codes toward the lockout.
4. Then: rate limits that live only in process memory (login, mfa, demo access) and how they behave with more than one instance; document or move to the database if cheap and migration free.
5. Apply Fathi's answers (re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-13 third run (Muscat, UTC+4)
- Started: 2026-12-13 17:22 Muscat
- Finished: 2026-12-13 17:58 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests at start. GitHub Actions still locked by the account billing issue (the runs for the last merges ended in failure with no job started). Verified locally instead.
- Baseline on main cf88d7b: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 120 files, 555 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): multi step writes outside a transaction. Scripted sweep of every write handler in src/routes for two or more writes without db.tx. Most routes already use transactions (36 route files); audit writes never fail a request (errors are logged). Lead to case conversion is already in one transaction.
  1. Security gap found and fixed (#188): the second sign in step (/api/auth/login/mfa) checked the code and only then marked the one time sign in token used, without a lock. Two requests sent together with the same token both signed in, and one recovery code could be spent twice. Turning on two factor twice at once could replace the recovery codes just shown.
  2. Password change and turning on two factor signed out other devices in a separate statement; now in the same transaction (#188).
  3. Left as is (harmless when the second write fails): removing a team member or portal login (every request checks deactivated_at anyway), invite replace (delete then insert of the same address), case update publish (emailed flag after send), WhatsApp test log, legal eval runs, workload reassign (one row per request). Not touched because payments adjacent: expense delete (invoice ZATCA fields), pay page, subscription AI pack, Tap and hub webhooks, firm signup request.
- Theme (next step 4): public pages outside /api with a NUL character. Gap found and fixed (#189): a NUL in the website enquiry form or the signing page (name or decline reason) gave a server error page, and a website chat message with one was answered by the AI (counted against the firm) and then lost.

### Fixed and merged (merge commit, code only)
- #188 Make the two factor sign in step and credential changes atomic. The sign in token is claimed and the recovery code spent in one transaction with conditional updates (the loser gets 401); 2FA enable only turns on once (second request 409); password change and 2FA enable revoke other sessions in the same transaction. New test/mfa-single-use.test.ts (5 tests); 3 fail on old main (both parallel requests got 200). No migration. Merged as 6ad32b1.
- #189 Accept public form text that contains a NUL character. New withoutNul helper (src/lib/http.ts) applied to the enquiry form, website chat and signing page bodies before validation (files untouched). New test/public-form-nul.test.ts (4 tests) fails on old main. No migration; payment pages untouched. Merged as fbd573a.
- Verification (CI could not run): #188 branch: typecheck clean; PGlite 121 files, 560 passed, 18 skipped; PostgreSQL 16, 121 files, 578 of 578. #189 branch: PGlite 121 files, 559 passed, 18 skipped. Combined tree (main with #188 plus #189): typecheck clean; PostgreSQL 16, 122 files, 582 of 582. Final main fbd573a is identical to the combined tested tree. No outbound requests in tests.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (connection fails). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- Payments adjacent multi step writes not reviewed for atomicity (expense delete touching invoice ZATCA fields, pay page, AI pack purchase): approve a review if wanted.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, ignored by .gitignore; stage files by name; npm run build first; do not edit files in the main clone while a baseline test run is going): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). The machine had 2 cores this run: a full suite took about 12 minutes each, so run them one or two at a time.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a two factor sign in, an enquiry and a signature, plus the flows listed in earlier runs.
3. Next audit theme: other single use tokens and one time actions read then written without a lock (password reset token, invite acceptance, email verification, demo access codes, portal invite acceptance, document request upload links). Send two requests at once in tests, as done for #188.
4. Then: TOTP code replay inside its time window (the same six digit code can be used again for a new sign in within about 30 to 90 seconds). Consider remembering the last used time step per user; this needs a new column, so it would be a migration: list under Needs Fathi before doing it.
5. Apply Fathi's answers (re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-13 second run (Muscat, UTC+4)
- Started: 2026-12-13 11:21 Muscat
- Finished: 2026-12-13 11:53 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub, no open pull requests. GitHub Actions still locked by the account billing issue (the runs for the last merges ended in failure with no job started). Verified locally instead.
- Baseline on main 94ecbf4: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 119 files, 549 passed, 18 PostgreSQL only skipped, plus one i18n failure caused by this run editing locale files while the baseline was running (passes on the clean branch). No lint script in the repo.
- Theme (next step 3): delete routes that can hit a database refusal. No new gap: every foreign key in src/db/migrations.ts has an ON DELETE rule; the only RESTRICT keys are invoices and client funds on clients (handled in #185) and the funds reversal link (funds entries are not deletable).
- Theme (next step 4): unhandled 500 paths. Probed all 460 /api routes in a scratch test (not committed) with a malformed id, a random id and a real id, odd query strings, an empty body and a body of oversized text, impossible dates and huge numbers. Validation catches almost everything. Gap found: a NUL character (valid JSON, passes validation) makes PostgreSQL refuse the value, so searches (glossary and clause library with q=%00) and any create form with such text answered 500. Fixed (#187). The other 5xx answers were expected (Google integration 503 when not configured; AI insights 502 from the test AI stub).

### Fixed and merged (merge commit, code only)
- #187 Answer 400, not 500, when the database refuses a value from the request. The error handler maps PostgreSQL input value errors (22021, 22P05, 22001, 22003, 22007, 22008, 22P02, 23514) on /api paths to 400 unsupported_value with an English and Arabic message, logged as a warning. Payment webhooks keep their old status so provider retries are unchanged. API docs mention the code and "honour" became "honor". New test/database-value-errors.test.ts (5 tests) fails on old main and passes with the fix. No migration.
- Verification (CI could not run), in a clean worktree of the final PR branch: typecheck clean; PGlite 120 files, 555 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 120 files, 573 of 573 passed. Merged as cf88d7b; main tree identical to the tested tree. No outbound requests in tests.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (connection fails). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and pickers. Decide the replacement and the agent will apply it everywhere.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, ignored by .gitignore; stage files by name; npm run build first; do not edit files in the main clone while a baseline test run is going): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 7 and 5 minutes; they can run at the same time.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a search with an odd character (clear message, no server error), plus the flows listed in earlier runs.
3. Next audit theme: multi step writes outside a transaction. Find routes that save in several statements without db.tx (create plus audit, import rows, lead to case conversion) where a later refusal (now 400) could leave half the record saved; wrap them and add tests.
4. Then: the public, unauthenticated pages outside /api (firm websites, enquiry form, signing links) with the same odd inputs; they still answer 500 for refused values by design of #187, so check whether any can reach the database with NUL text.
5. Apply Fathi's answers (re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-13 (Muscat, UTC+4)
- Started: 2026-12-13 05:21 Muscat
- Finished: 2026-12-13 05:54 Muscat
- State: FINISHED

### Audited
- No new instructions from Fathi on GitHub since the last run. GitHub Actions: still locked by the account billing issue (runs for the last merges ended in failure with no job started). Verified locally instead.
- Baseline on main 274f12f: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps); PGlite 118 files, 546 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 4): the portal screens (public/static/app/views/portal.js). No gap: every value goes through the escaping html template (no raw() in the portal), the firm email link is always mailto:, RTL icons flip, and matters, documents, invoices, hearings and messages each have an empty state; optional sections (updates, hearing notes, signatures, document requests) are hidden when empty, and side cards fall back to empty lists if their request fails. The upload modal accepts the same types the server allows. The only dash is the empty choice in the matter picker, which is the empty value marker still waiting for Fathi.
- Theme (next step 5): signing links and document request uploads. Upload to a cancelled or completed request is refused (checked again inside the transaction, so a cancel during upload stores nothing). Signing links survive a deleted client by design (the signer is a named person and email, the request keeps its record); a removed portal login can no longer open new links from the portal. Invoice pay links are payments, so not touched.
- New finding: deleting a client that has an invoice or a client funds entry failed with a 500 server error (ON DELETE RESTRICT), with no explanation for the firm. Fixed (#185). No other RESTRICT keys exist outside the funds ledger.

### Fixed and merged (merge commit, code only)
- #185 Explain why a client with invoices or funds records cannot be deleted. DELETE /api/clients/:id (and /api/v1) now answers 409 client_has_financial_records with an English and Arabic message suggesting archiving; API docs updated. No migration; invoice, payment and funds code untouched. New test/client-delete-records.test.ts (4 tests); the refusal tests got 500 on old main.
- Verification (CI could not run), in a clean worktree of the PR branch: typecheck clean; PGlite 119 files, 550 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 119 files, 568 of 568 passed. Merged as e319d67. No outbound requests in tests.
- #186 Stop tracking a node_modules link committed by mistake. #185 accidentally included a node_modules symlink from the verification worktree (it would point nowhere on a fresh clone or build server). Removed from the index; .gitignore now ignores node_modules as a folder or a link. Verified with a fresh npm ci, typecheck, build and PGlite 119 files, 550 passed. Main is now 94ecbf4. Lesson for next runs: never symlink node_modules into a worktree before git add -A; stage files by name.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (connection fails). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Removed portal contacts cannot be invited again (decision from the 2026-12-12 run still open).
- Renewal reminders and price notices retry fix, and the remaining subscription and invoice dash changes, still waiting for approval.
- Empty value marker: a lone dash is still used for "nothing" in tables and as the empty choice in pickers (matter, document, identity method, library link). Decide the replacement (for example "None" or a blank cell) and the agent will apply it everywhere.
- All other open items from the 2026-12-06 fourth run still stand.

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, now ignored by .gitignore; still stage files by name; npm run build first): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 7 and 5 minutes.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, deleting a client with an invoice (clear message in both languages), plus the flows listed in earlier runs.
3. Next audit theme: other delete routes that can hit a database refusal and answer 500 (cases with linked records, documents referenced by requests or signatures, users referenced by records, organization deletion requests). Add tests for any gap.
4. Then: unhandled 500 paths in general. Grep server logs logic for errors that should be 4xx (bad dates, oversized text in PATCH routes, check constraint violations 23514) and map them.
5. Apply Fathi's answers (re-inviting removed portal contacts, empty value marker, retry fix, dashes) once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-12 (Muscat, UTC+4; first recorded run since 2026-12-09)
- Started: 2026-12-12 23:21 Muscat
- Finished: 2026-12-12 23:50 Muscat
- State: FINISHED

### Audited
- No status entries were written between 2026-12-09 23:55 and this run. Since then Fathi merged #112 (subscription access tests) on 2026-12-10.
- GitHub Actions: still locked by the account billing issue (the run for the new merge ended in failure with no job started). Verified locally instead.
- Baseline on main 4c1fa4e: npm ci, typecheck clean, CSS build ok; PGlite 117 files, 543 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): the client portal side of the firm and client boundary.
  1. Every /api/portal route scopes by the signed in login's own client_id and org; internal hearing notes stay internal (only outcome and client message); only published case updates and shared or client uploaded documents are returned. Portal logins can reach only /api/portal, /api/auth and /api/reference.
  2. A removed (deactivated) portal login loses its sessions at once (sessions deleted, and every request checks deactivated_at); login, MFA and password reset refuse deactivated accounts; deleting a client deletes its portal logins. The calendar feed refuses client logins. API keys only act as firm roles.
  3. Gap found and fixed: a pending portal invitation could not be cancelled from the client's page (it stayed usable for 14 days, and only owners and admins could revoke it, from Settings > Team where it was mixed with team invitations). Sending a portal invitation also silently deleted a pending team invitation (for example an admin invite) to the same address. Fixed (#184).
- Theme (next step 4): other user references that should only accept firm members. No gap: case assignee, task assignee, court roll attendee and workload reassignment all require an active non client member; lead handled_by is always the signed in firm user; the remaining user ids are read filters only.

### Fixed and merged (merge commit, code only)
- #184 Let the firm cancel a pending client portal invitation. New DELETE /api/clients/:id/portal-invites/:handle (owner, admin, lawyer; audited as portal.invite_cancelled); the client page lists each pending invitation with a Cancel invitation button (English and Arabic). Settings > Team lists and revokes team invitations only, and each kind of invitation no longer replaces the other. New test/portal-invites.test.ts (3 tests) fails on old main and passes with the fix. No migration.
- Verification (CI could not run), in a clean worktree of the PR branch: typecheck clean; PGlite 118 files, 546 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 118 files, 564 of 564 passed. Main is now 274f12f, tree identical to the tested tree. No outbound requests in tests.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (the proxy cannot connect). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- None.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- A client contact whose portal access was removed can never be invited again (the old deactivated login keeps the email address, so a new invitation returns "A user with this email already exists"). Decide: reactivate the old login on a new invitation, or keep it blocked.
- Renewal reminders and price notices lose their email for good when the mail server fails. Approve the same retry fix used for the digest (subscription emails, so not made).
- Dashes still left on purpose, waiting for approval: subscription period line, Arabic subscription payment messages, invoice and receipt text, client funds case label, the empty value marker.
- All other open items from the 2026-12-06 fourth run still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, npm run build first): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 9 and 6 minutes.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a client page's pending invitation with Cancel, Settings > Team pending invitations, plus the flows listed in earlier runs.
3. If Fathi decides on re-inviting removed portal contacts, implement it (code only: reactivate the client login under the same client, new password through the invite).
4. Next audit theme: the portal screens themselves (public/static/app/views/portal.js): escaping of firm and client supplied text, Arabic layout, and empty and error states for each portal section; add view tests for any gap.
5. Then: signing links and invoice pay links after a portal login is removed or a client is deleted (should links issued earlier keep working?), and document request uploads after a request is cancelled.
6. If Fathi approves, apply the retry fix to renewal reminders and price notices, and the remaining subscription and invoice dash changes.
7. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-09 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-09 23:21 Muscat
- Finished: 2026-12-09 23:55 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (runs on main end in failure with no job started). Verified locally instead.
- Baseline on main f16380b: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps), PGlite 115 files, 536 passed, 18 PostgreSQL only skipped. No lint script in the repo.
- Theme (next step 3): authorization inside firms.
  1. Owner and admin only actions (team roles, invites, branding, audit log, API keys, data export, deletion requests) all call requireRole on the server; existing tests cover them (org-workspace-access, api-keys and the per module access tests).
  2. API keys act as their creator's current role, and read only keys are refused for any non GET at the middleware, so they cannot write anywhere. Support staff on subscription seats are blocked from every AI route through assertCanUseAi (covered in firm-billing.test.ts).
  3. Gap found and fixed: client portal logins (role client in the same users table) appeared in the team list and every assignee picker. In Settings > Team an admin's role picker could turn a portal login into a firm member, and a matter could be assigned to a portal login (who would then get that matter's internal payment notices). Fixed (#183).
- Theme (next step 4): CSV exports for formula injection. No gap: every register export (KYC, judgments via settlement, notices, leases, cheques, arbitration, onboarding, experts, closing, reports) goes through toCsv, which prefixes cells starting with =, +, -, @, tab or CR (plain numbers kept), and the AI log export has its own equivalent guard; test/practice-insights.test.ts covers it.

### Fixed and merged (merge commit, code only)
- #183 Keep client portal logins out of the team list and matter assignment. GET /api/org/members and the member count leave out role client; PATCH and DELETE /api/org/members/:id return 404 for a portal login; case create and edit reject a portal login as assignee (same rule tasks and the court roll already used). New test/team-portal-users.test.ts (3 tests) fails on old main and passes with the fix. No migration.
- Verification (CI could not run), in a clean worktree of the PR branch: typecheck clean; PGlite 116 files, 539 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 116 files, 557 of 557 passed. Main is now d17656d, tree identical to the tested tree. No outbound requests in tests.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (connection fails). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminders and price notices lose their email for good when the mail server fails. Approve the same retry fix used for the digest (subscription emails, so not made).
- Dashes still left on purpose, waiting for approval: subscription period line, Arabic subscription payment messages, invoice and receipt text, client funds case label, the empty value marker.
- All other open items from the 2026-12-06 fourth run still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, npm run build first): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 8 and 5 minutes.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, Settings > Team (no portal logins listed) and the case assignee picker, plus the flows listed in earlier runs.
3. Next audit theme: the client portal side of the same boundary. Check every /api/portal route and the portal screens for data a client should not see (internal notes, other clients' cases on shared matters, team member emails, invoice internals), and that a deactivated portal login loses its sessions.
4. Then: other user references that should only accept firm members (event attendees, lead handled_by, signature request owners, hearing prep assignees) for the role client gap found this run.
5. If Fathi approves, apply the retry fix to renewal reminders and price notices, and the remaining subscription and invoice dash changes.
6. Apply Fathi's answers on the open questions once given.
7. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-09 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-09 17:22 Muscat
- Finished: 2026-12-09 17:45 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs on main end in failure with no job started). Verified locally instead.
- Baseline on main 54d9290: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Security theme (next step 4 of the last run): rate limits and size limits on public, unauthenticated routes, and upload type checks. No gaps found:
  1. Firm site enquiry form: 64 KB body limit, same site check, per IP and per firm limits, honeypot field. Firm site chatbot: 32 KB, same site, per IP and per firm limits, falls back without AI when over the firm's limit.
  2. Landing assistant (/help/chat): 32 KB, origin check, 20 per IP per 10 minutes, 3000 a day overall. Firm signup request (/firms/request): 16 KB, origin check, 10 per IP an hour.
  3. Signing links (/sign): 512 KB on submit, separate view and submit limits per IP. Invoice pay page: 16 KB. Webhooks: 256 KB and a webhook limiter.
  4. Auth: register, login, MFA, forgot and reset password, accept invite, 2FA and change password each use the auth limiter (20 per 15 minutes per IP and action); account lockout after failed logins; demo access codes pause after failures. All /api routes share 600 per minute per IP plus a 3 MB JSON limit (uploads, audio and media have their own sizes).
  5. Uploads: documents, portal uploads and library sources detect the file type from its bytes (PDF, DOCX, images, text) and store the detected type, not the browser's; logos accept PNG, JPEG or WebP only with a byte check; blog media is sniffed. Files are served with nosniff and attachment disposition.
- Copy theme (next step 3): en and em dashes in numeric and date ranges, plus the remaining separators in app screens. Fixed (#182).

### Fixed and merged (merge commit, code only)
- #182 Show ranges with "to" and drop the last dash separators in app screens. New locale key common.range ("{from} to {to}", Arabic "{from} إلى {to}") used by the Hijri month range in the calendar header, receivables aging columns and law version dates; office hours placeholders read "Sun to Thu, 8:00 to 16:00"; unread page markers in scanned text read "Pages 9 to 16" (the OCR review list still recognizes older markers). Separators in the calendar overdue list, website timeline and lead to case title, client conflict line, case brief owner, AI review note and the rate input label now use a colon or middle dot. test/public-copy.test.ts now checks the range helper in both languages and every app screen module; the three new checks fail on old main and pass with the fix.
- Verification (CI could not run), in a clean worktree of the PR branch: typecheck clean; PGlite 115 files, 536 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 115 files, 554 of 554 passed. Main is now f16380b, tree identical to the tested tree. No outbound requests in tests.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (the proxy gets a 502 connecting: host down or no public DNS record). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminders and price notices lose their email for good when the mail server fails. Approve the same retry fix used for the digest (subscription emails, so not made).
- Dashes still left on purpose, waiting for approval: the firm subscription period line in Settings (would use the new "to" range, subscriptions), the Arabic subscription payment messages, invoice and receipt text (tap.ts receipt email, invoice Word export, invoice email subject, time and expense invoice lines), the client funds case label, and the lone empty value marker in tables. AI prompt text that customers do not see also keeps its dashes.
- All other open items from the 2026-12-06 fourth run still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, npm run build first): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 8 and 6 minutes. Do not edit files in a checkout while a suite runs in it.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, the reports aging table and calendar Hijri header in both languages, plus the flows listed in earlier runs.
3. Next audit theme: authorization inside firms. Check that staff and lawyer roles cannot reach owner or admin only actions (team, API keys, branding, data export, deletion requests) through every route and the /api/v1 equivalents, and that read only API keys cannot write. Add tests for any gap.
4. Then: CSV exports for formula injection (cells starting with =, +, -, @) across the registers (KYC, judgments, notices, leases, cheques, arbitration, onboarding).
5. If Fathi approves, apply the retry fix to renewal reminders and price notices, and the remaining subscription and invoice dash changes.
6. Apply Fathi's answers on the open questions once given.
7. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-09 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-09 11:21 Muscat
- Finished: 2026-12-09 11:41 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs on main end in failure with no job started). Verified locally instead.
- Baseline on main 3a186ea: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Audit theme (next steps 3 and 4 of the last run): library embedding backfill, library import worker, WhatsApp case update sends; then a scan of customer facing copy for dash characters.
  1. Library embedding backfill: one passage the provider permanently refuses blocked every later passage from hybrid search; a reply with fewer vectors than passages could save an empty vector and mark the passage done. Fixed (#180).
  2. Library import worker: safe. Stuck items are requeued after 15 minutes and failed after 3 attempts; failed imports show a reason and have retry routes.
  3. WhatsApp case update notices: safe. Each send is claimed with a unique row, failures are recorded and shown on the update (whatsapp_status).
  4. Copy: 16 Arabic app strings, case brief documents, the AI log export, two law import messages and several browser separators still used en or em dashes. Fixed (#181).
  5. Still with dashes, left on purpose: subscription payment messages (Arabic), invoice and receipt text, the lone empty value marker, numeric and date ranges (aging buckets 1 to 30, Hijri month ranges, library version date range, office hours placeholder), and AI prompt text that customers do not see.

### Fixed and merged (merge commit, code only)
- #180 Skip a library passage the embedding provider refuses. A batch refused with a 4xx (not 408 or 429) is embedded one by one and only the refused passage is set aside (in memory per database and model, tried again after a restart; no migration). 429, 5xx and network errors still stop the run for a later retry. The embedding service reports the HTTP status and rejects a short reply. New test/embedding-backfill.test.ts (fake provider).
- #181 Remove dash separators from Arabic strings, case briefs and import messages (copy only). test/public-copy.test.ts now checks the Arabic locale (except subscription.* keys) and the case brief, AI log and law import modules.
- Every new test fails on old main and passes with its fix. All tests use fakes; no outbound requests.
- Verification (CI could not run), on the combined tree: typecheck clean; PGlite 115 files, 534 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 115 files, 552 of 552 passed. Main is now 54d9290, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (the egress proxy cannot connect: host down or no public DNS record). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminders and price notices lose their email for good when the mail server fails. Approve the same retry fix used for the digest (subscription emails, so not made).
- New: the Arabic subscription messages (payment received, payment failed) still contain a dash. Approve a copy only change if wanted (payments adjacent).
- All other open items from the 2026-12-06 fourth run still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, npm run build first): PGlite full suite, then PostgreSQL 16 (/usr/lib/postgresql/16/bin; initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb -h /var/tmp -p 5433 -U trustiq trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 7 and 5 minutes. Do not switch branches in a checkout while a suite runs in it.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a law library question with hybrid retrieval, a case brief export, plus the flows listed in earlier runs.
3. Numeric and date ranges in customer copy (aging buckets, Hijri month range in i18n.js, library version dates, office hours placeholder): replace the en dash with a word ("to" / "إلى") through locale keys, with a browser view test.
4. Next audit theme: rate limits and input size limits on public, unauthenticated routes (firm site enquiry form, landing assistant chat, signing links, portal invites), and file upload type checks.
5. If Fathi approves, apply the retry fix to renewal reminders and price notices.
6. Apply Fathi's answers on the open questions once given.
7. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-09 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-09 05:21 Muscat
- Finished: 2026-12-09 05:47 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs on main end in failure with no job started). Verified locally instead.
- Baseline on main 26ba294: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Audit theme (next step 3): emails sent from request handlers whose failure the lawyer never sees, then the calendar sync and library embedding workers.
  1. Document requests: a new request said "The client has been notified" when the email failed; a returned upload gave no sign the client was not told; a failed reminder kept its one hour claim (no retry possible) and the screen said the client had no portal access. Fixed (#177).
  2. Client updates and firm messages to the client: an email failure was silent (update toast said only "published to the client portal"). Fixed (#178).
  3. Google Calendar sync worker: a failed sync was immediately claimable again, so one connection Google kept refusing was called 20 times in a single run (20 calls a minute) while other users waited; and a change that hit a short Google outage waited for the hourly refresh because the claim cleared needs_sync. Fixed (#179).
  4. Safe: signature invitations and reminders (UI shows emailed or "Not emailed. Share the link"), portal invites (UI shows the link when the email fails), portal and signing notifications to lawyers (logged, low impact).
  5. Found, not changed yet: library embedding backfill always takes the oldest unembedded passages first, so a batch the embedding provider permanently refuses (for example a 400 on one passage) would block every later passage. Needs a skip marker; next run.

### Fixed and merged (merge commit, code only)
- #177 Tell the lawyer when a document request email fails. emailClientPortalUsers returns sent and failed; create and return replies include email_failed; a reminder that reached no one gives its claim back and returns 503 email_failed. New tests in test/document-requests.test.ts. A second commit compares the claim time as text (PostgreSQL microseconds), found by the PostgreSQL run.
- #178 Tell the lawyer when a client update or message email fails (email_failed in both replies and in the audit entry; new English and Arabic strings). New test/client-email-failure.test.ts.
- #179 Retry failed calendar syncs on the next run, once per run. Two new tests in test/google-calendar.test.ts (fake Google can mark a calendar as down).
- Every new test fails on old main and passes with its fix. All tests use fakes; no outbound requests. test/helpers.ts now also returns the fake mailer.
- Verification (CI could not run), on the combined tree in /var/tmp/combo: typecheck clean; PGlite 114 files, 529 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 114 files, 547 of 547 passed. Main is now 3a186ea, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here (connection fails; the web fetch needed an approval no one was present to give). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminders and price notices lose their email for good when the mail server fails. Approve the same retry fix used for the digest (subscription emails, so not made).
- All other open items from the 2026-12-06 fourth run still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, npm run build first): PGlite full suite, then PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start with pg_ctl -o '-p 5433 -k /var/tmp', createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). About 6 and 5 minutes. Do not run targeted PostgreSQL tests on the same database while the full run is going (it caused a false failure this run).
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a document request reminder, a client update publish, a Google Calendar sync, plus the flows listed in earlier runs.
3. Library embedding backfill: skip a passage the provider permanently refuses (embed one by one after a failed batch, mark only the refused passage, keep retrying on 429 and 5xx), with tests using a fake embedding service.
4. Then the library import worker (runLibraryImports) and WhatsApp case update sends for stuck or repeated work.
5. If Fathi approves, apply the retry fix to renewal reminders and price notices.
6. Apply Fathi's answers on the open questions once given.
7. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-08 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-08 23:21 Muscat
- Finished: 2026-12-08 23:48 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs on main end in failure with no job started). Verified locally instead.
- Baseline on main 0f3e23a: npm ci, typecheck clean, npm audit 0 (production deps), PGlite suite green (one static asset test needs the CSS build first; passes after npm run build). No lint script in the repo.
- Audit theme (next step 3): background jobs that silently lose or repeat work, and client portal auth.
  1. Daily digest: each user was marked as done before the email was sent, so a short mail server outage lost that day's digest for every user. Fixed (#175).
  2. Enterprise fair use alert (internal email to the TrustIQ team): claimed before sending, so a failed email lost the alert for the month. Fixed (#176).
  3. WhatsApp reminders: safe. Each send is claimed with a unique row and a failure is recorded as failed with its error, visible in the WhatsApp log (no silent loss, no repeat).
  4. Renewal reminders and price notices have the same claim before send pattern (a failed email is not retried). Not changed: subscription related, listed under Needs Fathi.
  5. Client portal: every /api/portal route checks the client role and scopes queries to the signed in client's own record and firm; a client user is refused every other API prefix by the global guard. No gaps found.

### Fixed and merged (merge commit, code only)
- #175 Retry the daily digest when the mail server is down. A failed send releases the claim so the next run (15 minutes later) retries; an address the mail server rejects (EENVELOPE) is not retried; three failures in a row stop the run. New test/digest-retry.test.ts.
- #176 Send the fair use alert on the next run when the mail server fails. New test in test/firm-extras.test.ts.
- New tests fail on old main and pass with the fixes (one digest test guards rejected addresses and passes on both). All tests use fake mailers; no outbound requests.
- Verification (CI could not run), on the combined tree: typecheck clean; PGlite 113 files, 522 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 113 files, 540 of 540 passed. Main is now 26ba294, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here (connection fails). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- New: renewal reminders and price notices lose their email for good when the mail server fails (same pattern fixed for the digest). Approve the same retry fix; it was not made because it touches subscription emails.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked, run npm run build first): full suite on PGlite, then PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, port 5433, log /var/tmp/pg.log, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain both in one nohup job (about 7 and 6 minutes).
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, the daily digest log line, plus the flows listed in earlier runs.
3. Next audit theme: other emails sent from request handlers and jobs (signature reminders, client update emails, portal notifications, document request emails) for failures that are lost without the user knowing; then the Google Calendar sync and library embedding workers for stuck or repeated work.
4. If Fathi approves, apply the retry fix to renewal reminders and price notices.
5. Apply Fathi's answers on the open questions once given.
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-08 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-08 17:21 Muscat
- Finished: 2026-12-08 17:47 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (runs on main end in failure with no job started). Verified locally instead.
- Baseline on main ca2ed39: npm ci, typecheck clean, npm audit 0 (production deps), PGlite 108 files 507 passed (18 PostgreSQL only skipped), PostgreSQL 16 525 of 525. No lint script in the repo.
- Audit theme (next step 3): failure states of long running AI work.
  1. Lead intake: when the AI was busy or returned unreadable JSON, the function threw before the conflict check, so a website enquiry from the opposing party in a current matter showed no conflict warning. The AI call was also not counted when its reply could not be read. Fixed (#171).
  2. Dictation: a transcribed recording was lost when the file note step failed, so the lawyer had to upload and pay for transcription again; a 200 transcription reply that was not JSON was shown as "No speech was found". Fixed (#172).
  3. Scanned PDFs (library upload, law import, document upload): when OCR failed because the AI was busy, users were told the file had no text or the import link was wrong. Fixed (#173).
  4. AI chat usage undercount from the last run (first answer not counted when its regeneration fails). Fixed (#174).
  5. Safe: document translation (failed state with message, stall detection, retry, usage counted in finally).

### Fixed and merged (merge commit, code only)
- #171 Save the enquiry conflict check when the AI intake fails. New test/lead-intake-failure.test.ts.
- #172 Keep a dictation transcript when the file note step fails (transcript returned in error details and put back in the notes box; notes limit 40,000 characters; new English and Arabic message). New test/dictation-failure.test.ts.
- #173 Say when a scan could not be read instead of reporting no text (503 ocr_failed on library upload, clear import detail, ocr_failed warning on document upload with new English and Arabic message). New test/ocr-failure.test.ts.
- #174 Count the first chat answer when its regeneration fails. New test/ai-chat-usage.test.ts.
- Each new test fails on old main and passes with its fix (one dictation test guards typed notes and passes on both). All tests use fakes; no outbound requests.
- Verification (CI could not run), on the combined tree in /var/tmp/combo: typecheck clean; PGlite 112 files, 518 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 112 files, 536 of 536 passed. Main is now 0f3e23a, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here (connection fails). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in a detached worktree (node_modules linked): full suite on PGlite, then PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, port 5433, log /var/tmp/pg.log, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain both in one nohup job (about 7 and 7 minutes). Short targeted test files alongside are fine.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, an AI chat, a dictation, a library upload of a scanned PDF, a website enquiry, plus the flows listed in earlier runs.
3. AI error handling is now covered for chat, readers, lead intake, dictation, OCR and translation. Next audit theme: the other background jobs (email digests, reminders, scheduled reports, WhatsApp sends) for failures that are silently lost or repeated, and the client portal for missing auth checks on newer routes.
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-08 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-08 11:22 Muscat
- Finished: 2026-12-08 12:20 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (runs on main end in failure with no job started). Verified locally instead.
- Baseline on main 27884e9: npm ci, typecheck clean, npm audit 0 (production deps). No lint script in the repo.
- New audit theme (next step 3): error handling on AI routes (timeouts, provider errors, partial saves).
  1. AI client: the timeout was cleared as soon as response headers arrived, so a provider that stalled the body held the request open with no limit. A 200 reply that was not JSON (for example a proxy error page) became a generic 500. Fixed (#168).
  2. Power of attorney, judgment and notice readers: every error, including a busy or timed out AI service, was shown as "The AI could not read this document. Please type the details." Fixed (#169).
  3. AI chat: a new chat created its conversation before calling the AI, so a failed call left an empty conversation in the lawyer's list. Fixed (#170).
  4. Safe: every other AI route wraps only the JSON parse in its 502 message, and lets service errors through; lead intake re-run already passes service errors through; no other AI route writes to the database before the AI call (scripted scan).
  5. Noted, not changed: when a chat answer fails the citation check and the regeneration call then fails, the tokens of the first call are not counted in AI usage (small undercount).

### Fixed and merged (merge commit, code only)
- #168 Time out AI replies that stall after the headers arrive. Two new tests in test/ai-and-plans.test.ts.
- #169 Keep the AI service message when a document reader fails. New test/ai-read-errors.test.ts.
- #170 Leave no empty AI conversation when the AI call fails. New test/ai-chat-failure.test.ts.
- Each new test fails on old main and passes with its fix. All tests use fakes; no outbound requests.
- Verification (CI could not run), on the combined tree in /var/tmp/verify: PGlite 108 files, 507 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 108 files, 525 of 525 passed. Main is now ca2ed39, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here (shell proxy cannot connect; the web fetch needed an approval no one was present to give). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify merges locally in /var/tmp/verify (detached worktree, node_modules linked): full suite on PGlite, then PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, port 5433, log /var/tmp/pg.log, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain both in one nohup job (about 8 and 8 minutes). Do not run targeted tests while the full job runs; it slows both.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, an AI chat, a judgment read, plus the flows listed in earlier runs.
3. Continue AI error handling: streaming or long running AI jobs (background lead intake, library import OCR, dictation transcription) for clear failure states the user can see; the chat usage undercount in item 5 above.
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-08 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-08 05:21 Muscat
- Finished: 2026-12-08 05:41 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest run on main: job "test" with 0 steps). Verified locally instead.
- Baseline on main c0e30fb (same tree verified at the end of the last run): npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Race sweep, remaining POST action routes (next step 3):
  1. Resolutions: an edit sent while a resolution was being signed rewrote the wording of the signed resolution; a signature was checked for [●] gaps against wording replaced at the same moment; a lawyer deleting a draft as it was signed removed the signed resolution. Reproduced on PostgreSQL. Fixed (#166).
  2. Document request reminder: two clicks at once emailed the client twice. Reproduced on PGlite. Fixed (#167).
  3. Safe: engagement letter creation (writes only the fee fields sent), arbitration timetable import (inserts only), document request review and cancel (guarded updates), portal message and signing link (insert or new token only). Signature reminders have no rate limit by design (they return fresh links).
  4. Website blog post edits: writes only the fields sent; two edits at once could still clear both titles or publish an emptied body. Low impact, not changed.
  5. Race sweep is now complete for PATCH and POST action routes.

### Fixed and merged (merge commit, code only)
- #166 Lock a resolution before an edit or signature reads it (edit and sign lock the row and read it in one transaction; a lawyer delete only removes an unsigned resolution). Two new PostgreSQL tests in test/resolutions.test.ts.
- #167 Send one document request reminder when two clicks arrive together (the reminder time is claimed with a guarded update before emailing). New test in test/document-requests.test.ts.
- Each new test fails on old main and passed 3 runs in a row with its fix.
- Verification (CI could not run), on the combined tree in the /var/tmp/verify worktree: typecheck clean; PGlite 106 files, 501 passed, 18 PostgreSQL only skipped; PostgreSQL 16, 106 files, 519 of 519 passed. Main is now 27884e9, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (the proxy cannot connect to either host). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify every merge locally in a separate worktree (/var/tmp/verify, node_modules linked): full suite on PGlite, then PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start on port 5433 with its log in /var/tmp/pg.log, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain both in one nohup job (about 7 and 5.5 minutes). Targeted PostgreSQL tests can run alongside on a second database (createdb trustiq_t2).
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a resolution edit and signature, a document request reminder, plus the flows listed in earlier runs.
3. Race sweep is complete. Next audit theme: double submit on create routes that send email or notify (website contact form, enquiry follow ups) only where Fathi has answered the double submit questions; otherwise review error handling for AI routes (timeouts, provider errors return a clear message, no partial saves).
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-07 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-07 23:21 Muscat
- Finished: 2026-12-07 23:45 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs on main end with a job that never starts, 0 steps). Verified locally instead.
- Baseline on main f2e7b02: npm ci, typecheck clean, npm audit 0 (production deps). No lint script in the repo.
- Race sweep on POST action routes (next step 3):
  1. Hearing preparation AI note: the route read the checklist, waited for the AI (several seconds), then wrote its merged checklist back. A box ticked by a colleague during that wait was silently unticked. Reproduced in a test that holds the AI reply open. Fixed (#165).
  2. Safe: hearing outcome (unique key per hearing, the transaction rolls back the next hearing on a double submit), task and event edits (write only the fields sent), time capture accept (unique source key), signature cancel and credential revoke (single guarded update), clause translation and other AI drafting routes (return a draft, save nothing).

### Fixed and merged (merge commit, code only)
- #165 Keep hearing checklist ticks made while the AI note is written. The AI route re-reads the checklist under a lock on the hearing's event row before saving; the checklist save takes the same lock. New test in test/hearing-prep.test.ts fails on old main and passed 3 runs in a row with the fix.
- Verification (CI could not run), in a separate worktree on the PR branch: typecheck clean; PGlite 106 files, 500 passed, 16 PostgreSQL only skipped; PostgreSQL 16, 106 files, 516 of 516 passed. Main is now c0e30fb, tree identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (the proxy cannot connect to either host). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19), and both domains are unreachable. Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify every merge locally in a separate worktree (/var/tmp/verify, node_modules linked): full suite on PGlite, then PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start on port 5433 with its log in /var/tmp/pg.log, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain both in one nohup job (about 7.5 and 5 minutes). Do not start a full run in the main checkout and then edit files there.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a hearing prep checklist tick during an AI note, plus the flows listed in earlier runs.
3. Race sweep, remaining POST action routes: resolutions sign and apply (corporate register changes), engagement letter creation (case fee fields), arbitration timetable import (/steps with source ai), document request and portal actions not yet covered, website blog post edits (optional).
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-07 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-07 17:22 Muscat
- Finished: 2026-12-07 17:52 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs on main end with a job that never starts, 0 steps). Verified locally instead.
- Baseline on main 0f3df8c: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Race sweep, finish (next step 3):
  1. Originals register edit: a note saved at the same moment as a move to another safe wrote the old location back. Reproduced on PostgreSQL.
  2. Clauses: an English edit and an Arabic edit saved together each wrote the other language's old wording back. Reproduced on PostgreSQL.
  3. Playbook rules and library sources: safe (the update writes only the fields sent).
  4. Scripted sweep of every PATCH handler for a read, merge and write back with no lock found two more: cheques (fixed, see below) and website blog posts (low impact, not changed).
  5. Race sweep is now complete for PATCH routes.

### Fixed and merged (merge commit, code only)
- #162 Keep an original's new location when an edit is sent during a move. New PostgreSQL test in test/originals.test.ts.
- #163 Keep both languages when clause edits are sent together. New PostgreSQL test in test/playbook.test.ts.
- #164 Keep a cheque's complaint and return dates when edits are sent together (409 kept for an amount overtaken by a recovery recorded meanwhile). New PostgreSQL test in test/cheques.test.ts; the existing recovery race test now counts any lock wait on case_cheques.
- Each new test fails on old main and passed 3 runs in a row with its fix.
- Verification (CI could not run), on the combined tree in a separate worktree: typecheck clean; PGlite 106 files, 499 passed, 16 PostgreSQL only skipped; PostgreSQL 16, 106 files, 515 of 515 passed. Main is now f2e7b02, tree identical to the tested tree.
- Note for future runs: verify in a separate git worktree (/var/tmp/verify with node_modules linked); switching branches in the main checkout during a background run spoils it.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify every merge locally in a separate worktree: full suite on PGlite, then on PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start on port 5433 with its log in /var/tmp/pg.log, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain the two passes in one nohup background job (about 6 and 4.5 minutes).
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, an originals move plus note, a clause edit in both languages, a cheque complaint date, plus the flows listed in earlier runs.
3. Race sweep on POST action routes (not PATCH): look for actions that read a row outside a transaction and then write fields computed from it with no guard (for example status changes on tasks, hearings, deadlines). Website blog post edits: optional, same lock pattern.
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-07 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-07 11:22 Muscat
- Finished: 2026-12-07 12:10 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (latest runs end with no job started). Verified locally instead.
- Baseline on main e2e4a19: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Race sweep (next step 3), edits that read a row, merge the body and write every field back with no lock:
  1. Expert referrals: a filed report date and a note saved together; the note wrote the old values back, so the report date and the objections deadline were lost. Reproduced on PostgreSQL.
  2. Judgments: an appeal deadline and an enforcement file number saved together; the appeal deadline was written back as empty while its calendar entry stayed. Reproduced on PostgreSQL. The same stale write could undo an enforcement status set to collected by a payment recorded at the same moment.
  3. Arbitration timetable: a step marked done and a note saved together; the step was open again and its calendar entry reopened. Reproduced on PostgreSQL. Tribunal member edits had the same pattern.
  4. Company filings: an edit sent at the same moment as "mark done" took the locks in the opposite order and failed with a 500 (reproduced on PostgreSQL), or reopened the calendar entry of a filing already done. Register person edits had the same pattern.
  5. Still unlocked (next run): originals register edit (a stale edit can write back the old location after a custody move), clauses, playbook rules, library sources (low impact).

### Fixed and merged (merge commit, code only)
- #158 Apply expert referral edits sent together one after the other. New PostgreSQL test in test/experts.test.ts.
- #159 Apply judgment edits sent together one after the other. New PostgreSQL test in test/judgments.test.ts.
- #160 Apply arbitration timetable and tribunal edits one after the other. New PostgreSQL test in test/arbitration.test.ts.
- #161 Lock company filing and register edits before reading them. New PostgreSQL test in test/corporate.test.ts.
- Each new test fails on old main and passed 3 runs in a row with its fix.
- Verification (CI could not run), full suite on each combined tree before merging:
  - #158 + #159: PGlite 106 files, 499 passed, 11 PostgreSQL only skipped; PostgreSQL 16, 510 of 510 passed.
  - + #160: PGlite 499 passed, 12 skipped; PostgreSQL 16, 511 of 511 passed.
  - + #161: PGlite 499 passed, 13 skipped; PostgreSQL 16, 512 of 512 passed. Main is now 0f3df8c, identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify every merge locally: full suite on PGlite, then on PostgreSQL 16 (initdb as postgres into /var/tmp/pgdata with -U trustiq --auth=trust, start on port 5433 with its server log somewhere other than the test logs, createdb trustiq_test; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain the two passes in one nohup background job (about 6 and 5 minutes).
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, an expert report date, a judgment appeal deadline, an arbitration step marked done, a company filing marked done, plus the flows listed in earlier runs.
3. Race sweep, finish: originals register edit first (custody location), then clauses, playbook rules and library sources. Same fix pattern. In tests, wait for any lock wait in the test database (a request may queue on the calendar entry rather than the row).
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-07 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-07 05:22 Muscat
- Finished: 2026-12-07 06:05 Muscat
- State: FINISHED

### Audited
- GitHub Actions: still locked by the account billing issue (no job can start). Verified locally instead.
- Baseline on main c44b813: npm ci, typecheck clean, CSS build ok, npm audit 0 (production deps). No lint script in the repo.
- Race sweep (next step 3), PATCH routes that read a row, merge the body and write every field back:
  1. Client updates: the edit checked "draft" and then saved with no condition, so an edit arriving just after publishing rewrote text the client had already been sent. Publishing also emailed the text read before its claim, so a just-saved edit reached the portal but not the email. Reproduced on PostgreSQL.
  2. Leases: a change of rent or term checked "no rent recorded" outside any lock, then rewrote the schedule (deletes every instalment). Rent recorded in between was deleted. Reproduced on PostgreSQL (200 and the 500 recorded was gone).
  3. Legal notices: a note saved at the same moment as a recorded delivery wrote back the old values. Reproduced on PostgreSQL: delivery date lost, status back to sent, response deadline and calendar event moved two days early.
  4. Same unlocked read, merge and write pattern still present (lower impact or not yet reproduced): expert referrals (objection due date), judgments (appeal deadline), arbitration timetable steps and members, corporate people and filings, originals, clauses, playbook rules, library sources. Cheques and settlement were fixed earlier.

### Fixed and merged (merge commit, code only)
- #155 Never change a client update after it is sent (edit saves only while draft, 409 otherwise; publish emails the text returned by its claim). 2 new PostgreSQL tests in test/client-updates.test.ts, both fail on old main.
- #156 Keep recorded rent when a lease's terms change at the same moment (edit locks the instalments and checks again in its transaction; a payment whose instalment was just replaced gets a clear "reload the lease" message). 2 new PostgreSQL tests in test/leases.test.ts, both fail on old main.
- #157 Apply legal notice edits sent together one after the other (lock and read inside one transaction, as #154). New PostgreSQL test in test/notices.test.ts fails on old main.
- Verification (CI could not run): on the combined tree, typecheck clean; full suite on PGlite 106 files, 499 passed and 9 PostgreSQL only skipped; full suite on PostgreSQL 16, 106 files, 508 of 508 passed. Main is now e2e4a19, identical to the tested tree.
- Note for future runs: never run targeted PostgreSQL tests while a full PostgreSQL pass is using the same database (registration errors appear). Run the two full passes one after the other in the background.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- GitHub account billing lock: GitHub Actions still refuses to start jobs, so no CI runs. Fix the billing in GitHub settings (not touched by the agent).
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- All other open items from the 2026-12-06 fourth run below still stand (imports plan limit, billing Gulf dates, quota reset, renewal reminder date, admin sign in, .dev.vars key rotation, copy claims, launch checklist, empty value marker, dash separators in invoice and charge text, translation spelling, WhatsApp log and enquiry roles, API key on demotion, double submit questions).

### Next steps for the next run
1. Check whether GitHub Actions runs again. While locked, verify every merge locally: full suite on PGlite, then on PostgreSQL 16 (start one: /usr/lib/postgresql/16/bin, initdb as postgres into /var/tmp/pgdata with user trustiq, port 5433, TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Chain the two passes in one nohup background job (about 6 and 5 minutes).
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, a client update publish, a lease rent change, a notice delivery, plus the flows listed in earlier runs.
3. Race sweep, continue the list in Audited item 4: expert referrals and judgments first (objection and appeal deadlines), then arbitration steps. Same fix pattern as #157.
4. Apply Fathi's answers on the open questions once given.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-06 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-06 23:22 Muscat
- Finished: 2026-12-07 00:00 Muscat
- State: FINISHED

### Audited
- CI on main 1dc43b8 (last run's merges) finished green (next step 1).
- Baseline on main: npm ci, typecheck clean, npm audit 0 (production deps). No lint script in the repo.
- NEW BLOCKER: GitHub Actions no longer runs. Both PR runs this evening ended in seconds with "The job was not started because your account is locked due to a billing issue." Tests were run locally instead (see below).
- Race sweep (next step 3):
  1. KYC decision: the approval read the file, checked the blockers, then wrote the decision with no lock. Reproduced on PostgreSQL: a possible sanctions match saved at the same moment was approved (200). Compliance risk.
  2. Settlement offer edit: read, merge and write back every field with no lock. Reproduced on PostgreSQL: a correction to 800 (below the client's minimum of 1,000) and an acceptance sent together both returned 200; the stored result was an accepted offer of 1,200 (the correction was lost and the authority check ran on the stale amount).
  3. Already safe: lead convert (guarded update), portal requested document upload (claims the item first), corporate, cheque, lease and judgment flows fixed in earlier runs.
  4. Not changed (design choice, low impact): a double submitted website contact form creates two enquiries and emails the partners twice; a double submitted requested document upload stores two documents for the item (the second replaces the link). The public firm request form leads into checkout, so it was not touched.

### Fixed and merged (merge commit, code only)
- #153 Check a KYC approval against the answers it is recorded on (lock the file, read, check and record in one transaction). New PostgreSQL test in test/kyc.test.ts fails on old main, passed 3 runs in a row with the fix.
- #154 Apply settlement offer edits sent together one after the other (lock the offer, read and write in one transaction). New PostgreSQL test in test/settlement.test.ts fails on old main, passed 3 runs in a row with the fix.
- Verification (CI could not run): on the combined merge of both branches, typecheck clean, CSS build ok, full suite on PGlite 106 files, 499 passed and 4 PostgreSQL only skipped; full suite on PostgreSQL 16, 106 files, 503 of 503 passed. Main is now c44b813, identical to the tested tree.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only). Left for Fathi because it covers checkout routes.

### Needs Fathi
- NEW: GitHub account billing lock. GitHub Actions refuses to start jobs ("account is locked due to a billing issue"), so no CI runs on any push or pull request. Fix the billing in GitHub settings (the agent did not touch it). Until then the agent verifies every merge with the full suite locally on PGlite and PostgreSQL 16.
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Optional: ignore an identical website enquiry sent twice within a minute (one enquiry, one email)? And should a client's second upload for the same requested document replace the first or be refused while the first awaits review?
- Imports: the open case plan limit check for case imports still runs before the import transaction, so two case imports at once can both pass it. Subscription adjacent: approve moving the check inside the locked transaction if wanted.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Check whether GitHub Actions runs again (look at the latest run on main). While it is locked, verify every merge locally with the full suite on PGlite and on PostgreSQL 16 (start one: /usr/lib/postgresql/16/bin, data in /var/tmp/pgdata, port 5433, user trustiq, TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test). Run the PostgreSQL pass in the background: the two passes together take longer than one 10 minute tool call.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the dashboard, a KYC approval, a settlement offer acceptance, plus the flows listed in earlier runs.
3. Race sweep, remaining: other edit routes that read a row, merge the body and write every field back with no lock (search for "updateBody(" and check each PATCH handler: cases, clients, tasks, deadlines, hearings, engagements, poa, notices, resolutions, experts). Fix the ones where a lost update changes a legal or compliance outcome.
4. Apply Fathi's answers on the open questions above once given.
5. Test time: about 17% is import time (isolate: false would save time, but check shared state first).
6. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-06 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-06 17:21 Muscat
- Finished: 2026-12-06 17:47 Muscat
- State: FINISHED

### Audited
- Main 6c59fa2: CI on main finished green (next step 1 from the last run). npm ci, typecheck clean, npm audit 0 (production deps). Full suite on PGlite: 104 of 106 files pass; the only 2 failures were this run's new race tests, which fail on old main by design. No lint script in the repo.
- Local PostgreSQL 16 for race tests (data in /var/tmp/pgdata, port 5433; TEST_DATABASE_URL=postgres://trustiq@localhost:5433/trustiq_test).
- Race sweep (next step 3), "read then insert" checks:
  1. Any check backed by a unique index (hearing outcome per hearing, firm holidays, website address, user email, fund reversal, glossary) was safe for data, but the second of two identical requests got a 500 "Something went wrong". Reproduced: hearing outcome sent twice at once gave [201, 500] on PGlite and PostgreSQL.
  2. Starter playbook load: no lock and no unique index, so a double click loaded every starter clause and rule twice (confirmed on PostgreSQL).
  3. Owner deletion request: a double submit opened two identical requests and emailed the team twice (confirmed on both databases).
  4. Already safe: originals receipt numbers and resolution numbers (advisory locks), case and invoice numbers (atomic counters), originals moves (conditional update), Google Calendar sync (atomic claim), client imports (#147).

### Fixed and merged (merge commit, PR CI green on PGlite and PostgreSQL 16, code only)
- #150 Answer 409 instead of 500 when a duplicate request hits a unique index (global error handler; logs a warning with the constraint name). New tests in test/hearings.test.ts and test/deadlines.test.ts.
- #151 Load the starter playbook once (per firm advisory lock). New test in test/playbook.test.ts.
- #152 Open one deletion request on a double submit (check and insert in one locked transaction). New test in test/firm-extras.test.ts.
- Main now 1dc43b8. Local on merged main: typecheck clean; the 4 touched test files pass 17 of 17 on PGlite and on PostgreSQL 16. CI on the main push was still running at report time (each PR's CI was green).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here (proxy cannot connect). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Imports: the open case plan limit check for case imports still runs before the import transaction, so two case imports at once can both pass it. Subscription adjacent: approve moving the check inside the locked transaction if wanted.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Confirm CI on main (1dc43b8) finished green.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page, a matter page with an all-day deadline, a signing link, a resolution, the originals register, a lease renewal and rent payment, a cheque recovery and edit, a judgment collection, a corporate filing marked done, a client import, a hearing outcome, the starter playbook load and a deletion request.
3. Race sweep, remaining: public forms (website enquiry, firm request, portal document upload) for double submit side effects such as duplicate emails; settlement offers and KYC review steps; any other status transition done with a read then an unconditional update.
4. Remaining test time: about 19% is import time (isolate: false would save about 14 s, but check shared state first). Full suite takes about 9 minutes locally.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. If Fathi approves, billing Gulf dates, quota reset, the renewal reminder date and the import plan limit, each with a test.
7. Apply the empty marker decision once Fathi answers.
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-06 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-06 11:22 Muscat
- Finished: 2026-12-06 11:39 Muscat
- State: FINISHED

### Audited
- Baseline on main (b2f5d32): npm ci, typecheck clean, npm audit 0 (production deps). No lint script in the repo.
- New this run: a local PostgreSQL 16 for race tests. PGlite runs one transaction at a time, so races inside a transaction only show on PostgreSQL (CI runs the suite on both).
- Next steps 2 and 3 from the last run:
  1. Client import double submit: confirmed on PostgreSQL. Two identical imports at once created every client twice (and two case files naming a new client created it and the case twice).
  2. Cheque edit racing a recovery: the edit checked the new amount against a stale recovered total, so a cheque could end with 700 recovered on a 600 amount.
  3. Judgment collections: two collections at once that together settle the award left enforcement "in progress" (each transaction summed only its own row). Collections are uncapped by design.
  4. Portal invite double send: a resend replaces the old invite by design; a double click sends two emails with two working links. Low impact, not changed.
  5. Lease instalments have no amount edit endpoint, so the cheque edit issue does not apply there.

### Fixed and merged (merge commit, PR CI green on PGlite and PostgreSQL 16, code only)
- #147 Import each client and case once: the import transaction takes a per firm advisory lock first. New test in test/bulk-import.test.ts fails on old main on PostgreSQL ([2, 2] created); passed 3 runs in a row with the fix.
- #148 Never lower a cheque below what is recovered: the check is part of the edit's update (409 otherwise). New test in test/cheques.test.ts forces the ordering with a row lock on PostgreSQL; old main returned 200 and stored 600 with 700 recovered. Skipped on PGlite, ran and passed on the CI PostgreSQL pass.
- #149 Mark enforcement collected when two collections settle a judgment together: the collection transaction locks the judgment row first. New test in test/judgments.test.ts (PostgreSQL only) fails on old main (status stayed in_progress).
- Main now 6c59fa2. Local on merged main: typecheck clean; touched files 16 passed and 2 skipped on PGlite, 18 of 18 on PostgreSQL 16. CI on the main push was still running at report time (each PR's CI was green).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Imports: the open case plan limit check for case imports still runs before the import transaction, so two case imports at once can both pass it (duplicates themselves are now prevented by #147). Subscription adjacent: approve moving the check inside the locked transaction if wanted.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Confirm CI on main (6c59fa2) finished green.
2. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page, a matter page with an all-day deadline, a signing link, a resolution, the originals register, a lease renewal and rent payment, a cheque recovery and edit, a judgment collection, a corporate filing marked done and a client import.
3. Recheck earlier race tests that passed on PGlite only: any test written for a race inside a single transaction should be re-run against PostgreSQL (start one locally: /usr/lib/postgresql/16/bin, TEST_DATABASE_URL). Look for other "read then insert" dedupe steps inside a transaction without a lock (for example bulk actions, library and clause imports, calendar sync).
4. Remaining test time: about 19% is import time (isolate: false would save about 11 s, but check shared state first).
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. If Fathi approves, billing Gulf dates, quota reset, the renewal reminder date and the import plan limit, each with a test.
7. Apply the empty marker decision once Fathi answers.
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-06 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-06 05:22 Muscat
- Finished: 2026-12-06 05:45 Muscat
- State: FINISHED

### Audited
- Baseline on main (9903ef0): npm ci, typecheck, CSS build and full suite pass (106 files, 491 tests); no lint script in the repo.
- Next step 2 from the last run (race sweep, remaining candidates):
  - Time capture accept is already safe (unique source key per user, ON CONFLICT DO NOTHING). Tasks have no recurrence and the task update is idempotent. Deadline routes only calculate and manage holidays.
  - Three real bugs:
    1. Lease rent: the amount still due was checked before an unconditional paid = paid + amount, so two payments at once could record 1,400 paid on a 1,000 instalment.
    2. Cheque recoveries: same pattern, recovered could exceed the cheque amount.
    3. Corporate filings: the already done check ran before the transaction, so two done requests at once rolled a yearly filing forward twice (two next year filings, two calendar deadlines).
  - Import commit: a double submitted client import can create duplicate clients (existing clients are read inside the transaction but two transactions both see none), and two case imports at once can both pass the open case plan limit check. Not fixed this run (plan limit is subscription adjacent; needs a design choice).
  - Portal invite sent twice at once emails the client twice (the first link stops working). Minor, not fixed.

### Fixed and merged (merge commit, PR CI green, code only)
- #145 Never record more rent or cheque recovery than is owed: the cap is part of the update itself; the second request is refused (409, or 400 when the requests do not overlap). New tests in test/leases.test.ts and test/cheques.test.ts fail on old main ([200, 200]); passed 3 runs in a row.
- #146 Mark a yearly filing done once: the transaction claims the filing (only while not done) before rolling it forward; the second request rolls back. New test in test/corporate.test.ts fails on old main ([200, 200]).
- Note: CI runs the suite twice; in the second pass the requests did not overlap and the loser got 400 from the early check. The new tests accept 400 or 409 for the loser and assert the stored result.
- Main now b2f5d32. Local: typecheck clean, full suite 106 files, 493 and 492 tests on the two branches; touched files pass on merged main.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here (proxy cannot connect). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Imports: a case import submitted twice at once can pass the open case plan limit twice (plan limit is subscription adjacent). Approve guarding imports against double submits (for example one import at a time per firm) if wanted.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page, a matter page with an all-day deadline, a signing link, a resolution, the originals register, a lease renewal and rent payment, a cheque recovery and a corporate filing marked done.
2. Client import double submit: dedupe clients created by two concurrent imports (for example a per firm advisory lock inside the import transaction), with a concurrent test. Leave the case plan limit part for Fathi.
3. Race sweep, remaining: other "add to a running total" endpoints (judgment collections, fund or trust ledgers are payments adjacent so tests only), portal invite double send, and the cheque edit that lowers the amount while a recovery is recorded.
4. Remaining test time: about 19% is import time (isolate: false would save about 11 s, but check shared state first).
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
7. Apply the empty marker decision once Fathi answers.
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-05 (last run of the day, Muscat, UTC+4)
- Started: 2026-12-05 23:22 Muscat
- Finished: 2026-12-05 23:40 Muscat
- State: FINISHED

### Audited
- Baseline on main (6fee9db): npm ci, typecheck, CSS build and full suite pass; npm audit 0 (production deps). No lint script in the repo.
- Next step 2 from the last run (race sweep on one time steps):
  - Engagement letter acceptance runs through the signing flow (already guarded by #138). Client update publishing is already guarded (only a draft is published, mail sent once).
  - POA revoke and restore is an idempotent toggle; cheque recoveries are additive by design; arbitration stages, hearing prep checklist, the hearing roll attendee and onboarding settings are edit forms (last write wins by design). Imports create a new batch each time by design.
  - One real bug: lease renewal. The active check ran before the transaction and the update was unconditional, so two renew requests at once both created a new active lease (two rent schedules, two sets of deadlines).

### Fixed and merged (merge commit, PR CI green, code only)
- #144 Renew a lease once: the renewal only applies to a lease still active (scoped to the firm); the second request gets 409 and rolls back. New test in test/leases.test.ts fails on old main ([201, 201]); passed 3 runs in a row with the fix.
- Main now 9903ef0. Local run on the branch: typecheck clean, 106 files, 491 tests pass.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page, a matter page with an all-day deadline, a signing link, a resolution, the originals register and a lease renewal.
2. Race sweep, remaining candidates: lease rent payments and cheque recoveries sent twice (additive by design, but check whether a double submit can push paid above the instalment), KYC and conflict decisions that send mail, time capture conversions to time entries, task completion and recurring task spawning, deadline completion, and import commit (a double submitted import creates two batches).
3. Remaining test time: about 19% is import time (isolate: false would save about 11 s, but check shared state first).
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-05 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-05 05:22 Muscat
- Finished: 2026-12-05 05:50 Muscat
- State: FINISHED

### Audited
- Baseline on main (620ef6b): npm ci, typecheck, CSS build and full suite pass (106 files, 487 tests, 445 s); npm audit 0 (production deps). No lint script in the repo.
- Next step 2 from the last run ("do once" sweep): client portal uploads to document request items, KYC decisions, expert and judgment steps, originals movements and returns, resolution signing, notices and conflict overrides.
- Three real bugs (all check then act races, same class as #137 and #138):
  1. Resolution signing: two sign requests with "apply" at once both succeeded and wrote the change into the company record twice (two manager or signatory rows).
  2. Originals custody: a double submitted return logged two returns, and two movements racing each other could both apply.
  3. Document requests: a double submitted return to the client emailed the client twice; a client upload arriving while the firm accepted the item flipped an accepted item back to uploaded; an accept could approve a newer file the reviewer never saw.
- KYC decisions, experts, judgments and notices are edit forms (last write wins by design) with no outbound mail; judgment collections are separate records. Conflict overrides are logged on create and edit only. Nothing to fix there.
- Copy: generated corporate resolutions still read "To authorise" (three items) and the POA help said "Once notarised" (missed by #97 and #103).
- Housekeeping: a scratch benchmark script (tmp-m.mts) from an earlier run was committed in the repo root.

### Fixed and merged (merge commit, PR CI green, code only)
- #139 Sign a resolution once: the sign update only applies to a resolution not yet signed; the second request gets 409 and rolls back. New test in test/resolutions.test.ts fails on old main ([200, 200]).
- #140 Record an original's movement once: the custody update only applies while the original is still in the status that was checked. New test in test/originals.test.ts fails on old main ([200, 200]).
- #141 Removed tmp-m.mts from the repo root.
- #142 Decide each requested document once: the review only applies to the upload that was read (same status and document); a second return of an already returned item answers 409 (one email); the portal upload claims the item first inside one transaction and stores nothing if the item was accepted or the request closed meanwhile. New test in test/document-requests.test.ts fails on old main ([200, 200]); stable over 3 runs.
- #143 American spelling in generated resolutions ("authorize") and the POA help ("notarized"). Internal purpose id authorise_signatory unchanged. test/public-copy.test.ts now scans the resolutions module and notaris* spellings.
- Main now 6fee9db. Local run on main: typecheck clean, 106 files, 490 tests pass; npm audit 0.

### Verified live
- NOT verified. app.trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page, a matter page with an all-day deadline, a signing link, a resolution and the originals register.
2. Continue the race sweep on remaining one time steps: engagement letter acceptance by the client, POA revoke, lease renewals, cheque status steps (presented, bounced), arbitration stage moves, client update sending, hearing prep and roll actions, onboarding and import commits; pin each real bug with a concurrent request test.
3. Remaining test time: about 19% is import time (isolate: false would save about 11 s, but check shared state first).
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-04 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-04 23:21 Muscat
- Finished: 2026-12-04 23:50 Muscat
- State: FINISHED

### Audited
- Baseline on main (18439a5): npm ci, typecheck, CSS build and full suite pass (105 files, 481 tests, 353 s); npm audit 0 (production deps). No lint script in the repo.
- Next step 2 from the last run: firm website site, posts and media read again for role checks and firm scoping (including the public /f/:slug media route). All scoped; added a test that pins it.
- Next step 3 from the last run ("do once" flows): read matter closing, e-signature sign and decline, document requests, engagement letters and cheques. Two real bugs:
  1. Closing a matter: the already closed check ran before the transaction and the update was unconditional, so two close requests at once both succeeded (two activity entries, two closing letters).
  2. Public signing page: a decline overwrote the signer whatever its status, so a double submitted decline logged twice and emailed the firm twice, and a decline racing a signature could mark a signer who had signed as declined. A double submitted signature also emailed the firm twice.
- Engagement letters may be prepared again by design (each is a new version); document requests and signature cancel are already guarded.

### Fixed and merged (merge commit, PR CI green)
- #136 New test/website-access.test.ts (4 tests, tests only): 401 on all 23 website routes; staff read but cannot change the site, publish, upload, edit or delete media, or run the AI writer or image tool (no AI call); lawyers publish articles but cannot change the site; another firm gets 404 on articles and media, cannot borrow a cover, file an upload under the first firm's article or take its address, and its article cannot embed or serve the first firm's media.
- #137 Close a matter once: the close update only applies to a matter not yet closed; the second request gets 409 and rolls back. New test in test/closing.test.ts fails on old main ([200, 200]). Code only.
- #138 One signing decision per signer, one notice: decline only applies to a pending or viewed signer; the firm is emailed only when a decision was recorded. New test in test/signatures.test.ts fails on old main (two decline events). Code only.
- Main now 620ef6b. Suite now 106 files, 487 tests (local run on main: pass).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from here. Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page, a matter page with an all-day deadline and a signing link.
2. Continue the "do once" sweep: client portal uploads to a document request item, KYC decisions, expert and judgment steps, originals return (double return), resolutions and notices sending, and conflict check overrides; pin each with a concurrent request test.
3. Remaining test time: about 19% is import time (isolate: false would save about 12 s, but check shared state first).
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-04 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-04 17:22 Muscat
- Finished: 2026-12-04 17:46 Muscat
- State: FINISHED

### Audited
- Baseline on main (1ff9849): npm ci, typecheck, CSS build and full suite pass (104 files, 478 tests, 384 s). No lint script in the repo.
- Next step 2 from the last run: read credentials (powers of attorney), originals (custody register), corporate profiles and website (site, posts, media, leads) for role checks and firm scoping. All queries scoped to the firm and role checked.
- One real bug: a converted website enquiry could be set back to new through the API (the browser never offers it) and then converted again, creating a second client and matter. Two conversions sent at the same time could also both succeed.

### Fixed and merged (merge commit, PR CI green)
- #134 Keep a converted website enquiry converted: status changes on a converted enquiry answer 409 (notes still save); the convert step only marks an enquiry not yet converted, inside the same transaction. New checks in test/website.test.ts; fails on old main (200 instead of 409). Code only.
- #135 New test/client-records-access.test.ts (3 tests, tests only): 401 on all 26 credentials, originals and corporate routes; staff cannot revoke or delete a power of attorney, delete an original (lawyers cannot either) or delete a corporate person or filing; another firm gets 404 or empty lists everywhere, cannot link the first firm's matter, document or credential, and the AI extract makes no AI call.
- Main now 18439a5. Suite now 105 files, 481 tests (CI on main: success).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection from here). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test (invoice issue and due dates, overdue and aging, invoice number year, time entry and expense default dates, practice insights invoice windows).
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins? Same question for website enquiries: any staff member can mark an enquiry contacted or declined and edit its notes (no role check, by current design).
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page and a matter page with an all-day deadline.
2. Website access test still missing for the site, posts and media (staff cannot publish, change the site or upload; other firms get 404 on posts and media). Code read found them scoped; add a test that pins it.
3. Look for other "do once" flows that an API status change could reopen (engagement letters, signatures, closing checklists, cheques) and pin each with a test.
4. Remaining test time: about 20% is import time (isolate: false would save about 12 s, but check shared state first).
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
7. Apply the empty marker decision once Fathi answers.
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-04 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-04 11:23 Muscat
- Finished: 2026-12-04 12:06 Muscat
- State: FINISHED

### Audited
- Baseline on main (131ba0b): npm ci, typecheck, CSS build and full suite pass (102 files, 470 tests, 496 s); npm audit 0 (production deps). No lint script in the repo.
- Next step 2 from the last run (areas without an access test): read compare, tasks, events, the /api/v1 key routes, signatures, document requests, credentials, originals, library, website and corporate for role checks and firm scoping. Compare, tasks and events have no role checks by design (staff read documents, run AI translation and manage the calendar); every query is scoped to the firm; existing tests already cover compare and API key isolation.
- Two real bugs found:
  1. Cancelling a signature request or document request answered 409 for any id it could not update, including another firm's ids, which confirmed the id existed. Swept all routes for the same pattern: only these two.
  2. Shared law library: a firm lawyer could link a shared law as "replaces" one of the firm's own private sources. That relation rewrites the replacing source's work_id and effective_from, so it changed the shared law for every firm (versions list and point in time search). Only the reverse direction was guarded.

### Fixed and merged (merge commit, PR CI green, code only)
- #132 Cancel answers 404 unless the request belongs to the firm (409 kept for the firm's own closed requests). New test/signatures-requests-access.test.ts (4 tests): sign in on every route; staff follow but cannot send, remind, cancel or review; other firms get 404 and no mail is sent; a portal client cannot reach another client's request or signing link. Fails on old main.
- #133 Only platform admins may record a shared law as replacing another. New test/library-access.test.ts (4 tests): sign in on every route; staff read and search but cannot add, change, link or import; other firms get 404 on private sources, chunks and links; a shared law row is unchanged after every firm attempt. Fails on old main (201).
- Main now 1ff9849 (CI on main: success). Suite now 104 files, 478 tests.

### Verified live
- NOT verified. app.trustiqlegal.com still unreachable (proxy: connect unreachable). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test covering invoice issue date, default due date, overdue flags and aging (reports and client portal), invoice number year, time entry and expense default dates, and the practice insights invoice windows.
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins?
- Optional policy: an API key keeps working (at the lower role) when the admin who created it is demoted. Revoke keys on demotion instead?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page and a matter page with an all-day deadline.
2. Access tests still missing for credentials (powers of attorney: staff limits, isolation, extract AI), originals (custody register), website (site, posts, media, leads) and corporate profiles. Code read found them scoped; add tests that pin it.
3. Remaining test time: about 19% is import time (isolate: false would save about 12 s, but check shared state first).
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-04 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-04 05:22 Muscat
- Finished: 2026-12-04 05:40 Muscat
- State: FINISHED

### Audited
- Baseline on main (e435a27): npm ci, typecheck, CSS build and full suite pass (100 files, 458 tests, 349 s); npm audit 0 (production deps). No lint script in the repo.
- Next step 3 from the last run (route areas without a dedicated access test): global API guard checked (session required except the public auth list; client portal users limited to /api/portal, /api/auth, /api/reference). Read compare, judgments, settlement, glossary, clauses, deadlines and engagements for role checks and firm scoping: every query is scoped to the firm and every change has a role check. No access bug found. Judgments, settlement, glossary, clauses, holidays and engagement letters had no dedicated role and isolation tests; added them.

### Fixed and merged (merge commit, PR CI green, tests only)
- #130 test/judgments-settlement-access.test.ts (6 tests): 401 on every route; staff read but cannot record, change or delete judgments, collections, authority or offers, nor see either register; other firms get 404, nothing written, no AI call, nothing in their registers.
- #131 test/reference-engagement-access.test.ts (6 tests): 401 on every route; staff use glossary, clauses and holidays but cannot change them or run AI translation; staff see engagement letters but cannot prepare one (which rewrites fee terms) or draft the scope with AI; other firms get 404, nothing written, no AI call, another firm's holiday never moves a deadline.
- Main now 131ba0b (CI on main: success). Suite now 102 files, 470 tests.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (proxy reports connect unreachable). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test covering invoice issue date, default due date, overdue flags and aging (reports and client portal), invoice number year, time entry and expense default dates, and the practice insights invoice windows.
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling?
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page and a matter page with an all-day deadline.
2. Continue access tests for areas still without one: compare (redline and AI summary), signatures, document-requests, credentials, corporate, originals, library, website, tasks and events (staff limits and firm isolation, including the /api/v1 API key routes for clients, cases, documents, tasks, events and clauses).
3. Remaining test time: about 19% is import time; see whether the slowest files can be trimmed without losing coverage.
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-03 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-03 23:22 Muscat
- Finished: 2026-12-03 23:47 Muscat
- State: FINISHED

### Audited
- Baseline on main (b702d6e): npm ci, typecheck, CSS build and full suite pass (100 files, 457 tests, 392 s); npm audit 0 (production deps). No lint script in the repo.
- Next step 2 from the last run (remaining CURRENT_DATE and month uses outside billing): one real bug. The practice report's matters opened and closed per month chart ended on the UTC month, so between 00:00 and 04:00 Muscat on the first of a month a matter opened or closed then (dated on the Gulf day since #127) was left out of the chart. The browser reports view only renders the server's month labels. Firm site and landing footer years use the server clock (UTC); off for four hours on New Year's night only, left alone.
- Still on UTC and left alone (billing or subscription quota, needs approval): invoice overdue and aging in src/routes/reports.ts and src/routes/portal.ts, practice insights cash trend and 90 day recorded window, monthly AI and document quota windows in src/services/usage.ts, fair-use.ts and the admin AI count.

### Fixed and merged (merge commit, PR CI green)
- #129 Reports: matters by month end with the current Gulf month (series ends at the month of gulfToday()). New case in test/matter-gulf-day.test.ts (fake clock at 01:30 Muscat on 1 January 2027; fails on old main with last month 2026-12). Code only.
- Main now e435a27 (CI on main: success). Local full run on the branch: 100 files, 458 tests, all passing.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test covering invoice issue date, default due date, overdue flags and aging (reports and client portal), invoice number year, time entry and expense default dates, and the practice insights invoice windows. Between midnight and 04:00 Muscat these currently use the previous day.
- Monthly AI and document quotas reset at UTC month start (04:00 Muscat on the 1st). Subscription adjacent: approve moving the reset to Gulf midnight if wanted.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard, the reports page and a matter page with an all-day deadline.
2. Remaining test time: about 19% is import time; see whether the slowest files can be trimmed without losing coverage.
3. Look at gaps in route tests for areas without a dedicated access test (list src/routes files with no matching test mention) and add tests where an access check is missing.
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates, quota reset and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-03 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-03 17:22 Muscat
- Finished: 2026-12-03 17:52 Muscat
- State: FINISHED

### Audited
- Baseline on main (538e6a6): npm ci, typecheck, CSS build and full suite pass (99 files, 455 tests); npm audit 0 (production deps). No lint script in the repo. Secret scan of tracked files: only the AWS documentation example key in test/storage.test.ts (public sample, not a secret).
- Next step 2 from the last run (tasks on the Gulf day): confirmed and widened. Between 00:00 and 04:00 Muscat the database CURRENT_DATE is still yesterday (UTC), so: tasks due yesterday were not overdue (task list, practice insights overdue_tasks, Google Calendar task window); matters opened (new matter form, website enquiry conversion, spreadsheet import) or closed by status change got yesterday's date and retention was counted from yesterday; on New Year's night a new matter got last year's reference.
- Next step 3 (browser views placing events): only one real bug left. The matter page events list flagged an all-day deadline as overdue from Gulf midnight on its own due day. Roll and hearing outcome buttons allow recording on the hearing day, which is correct.
- Still on UTC and left alone (billing, needs approval): invoice issue and due dates, invoice numbers' year, time entry and expense default dates, practice insights invoice overdue and 90 day windows.

### Fixed and merged (merge commits, PR CI green)
- #127 Matter and task dates follow the Gulf day: gulfToday() passed to tasks.ts, practice-insights.ts (overdue_tasks), google-calendar.ts (task window), cases.ts (opened_on, closed_on, retain_until, reference year), website.ts (enquiry to matter), imports.ts (opened_on, closed_on, reference year). New test: test/matter-gulf-day.test.ts (fake clock at 01:30 Muscat on 1 January 2027; both tests fail on old main). Code only.
- #128 Matter page uses the shared eventOverdue rule for its overdue badge. Assertion added to test/calendar-all-day.test.ts (fails on old main). Code only.
- Main now b702d6e. Local full runs: #127 branch 100 files, 457 tests; #128 branch 99 files, 455 tests; all passing. CI on main green for 8e3d43c (#127); CI on main green for b702d6e (#128).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Billing dates on the Gulf day: approve one small code change with a test covering invoice issue date, default due date, overdue flags, invoice number year, time entry and expense default dates, and the practice insights invoice windows. Between midnight and 04:00 Muscat these currently use the previous day.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar, the dashboard and a matter page with an all-day deadline.
2. Look for any remaining non billing CURRENT_DATE or new Date().getFullYear() uses (reports month buckets in src/routes/reports.ts and practice insights trend use date_trunc on CURRENT_DATE; check whether month edges at Gulf midnight matter) and fix with a test.
3. Remaining test time: about 19% is import time; see whether the slowest files can be trimmed without losing coverage.
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, billing Gulf dates and the renewal reminder date, each with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-03 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-03 11:22 Muscat
- Finished: 2026-12-03 11:58 Muscat
- State: FINISHED

### Audited
- Baseline on main (f3fc132): npm ci, typecheck, CSS build and full suite pass (97 files, 448 tests, 328 s); npm audit 0. No lint script in the repo.
- Next step 2 from the last run (deadlines and the calendar grid): confirmed several bugs in the calendar view. The month grid filed all-day events on the viewer's local day (a lawyer in London saw them a day early); the event form filled in that earlier day, so saving an all-day event unchanged outside the Gulf moved it back a day for everyone; all-day events were saved at the browser's own midnight (east of the Gulf that stored the day before); the upcoming list compared against UTC midnight; the overdue list and workload deadlines printed the local day; an all-day deadline counted as overdue on its own due day.
- Dashboard (server): the upcoming list started at UTC midnight, so today's all-day events (saved at 20:00 UTC the day before) were missing all day; the overdue deadlines count flagged an all-day deadline on its own due day.
- Found but not fixed: tasks overdue (src/routes/tasks.ts, practice-insights), invoice overdue and default issue and due dates (src/routes/billing.ts) use CURRENT_DATE, which is the UTC day; between 00:00 and 04:00 Gulf time they lag a day (an invoice issued at 01:00 Muscat gets the previous day's date).

### Fixed and merged (merge commits, PR CI green)
- #125 Calendar all-day events: new browser helpers allDayStart, eventDay and eventOverdue in public/static/app/i18n.js, used by the calendar view, the hearing outcome form (next hearing) and the workload view; workload deadlines now return all_day; calendar fetch starts a day earlier so first-day all-day events load for viewers west of the Gulf. New test: test/calendar-all-day.test.ts (6 tests across 7 zones; all 6 fail on old main). Code only.
- #126 Dashboard day starts at Gulf midnight for the upcoming list and for all-day overdue deadlines. New test: test/dashboard-gulf-day.test.ts (fails on old main: 4 overdue instead of 2). Code only.
- Main now 538e6a6. Local full runs on each branch: all passing (98 files; 454 and 449 tests). CI on main green after #125.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Invoice dates: approve using the Gulf day (not UTC) for invoice issue date, default due date and overdue flags (billing, small code change with a test). Between midnight and 04:00 Muscat an issued invoice currently gets the previous day's date.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers, a firm site /f/:slug, the calendar and the dashboard with an all-day event.
2. Tasks overdue on the Gulf day: src/routes/tasks.ts, src/services/practice-insights.ts and google-calendar task window use CURRENT_DATE (UTC); switch to GULF_TODAY with a test (not billing).
3. Other browser views that place events on days (case view, hearing preparation, roll, client portal calendar if any): check timed versus all-day grouping with eventDay.
4. Remaining test time: about 19% is import time; see whether the slowest files can be trimmed without losing coverage.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. If Fathi approves, invoice Gulf dates and the renewal reminder date, each with a test.
7. Apply the empty marker decision once Fathi answers.
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-03 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-03 05:22 Muscat
- Finished: 2026-12-03 05:50 Muscat
- State: FINISHED

### Audited
- Baseline on main (7389b95): npm ci, typecheck, CSS build and full suite pass (96 files, 443 tests, 520 s locally); npm audit 0. No lint script in the repo.
- Next step 2 from the last run (browser views and all-day dates): confirmed the bug. Six views (calendar, case, dashboard, hearing preparation, workload, client portal) showed an all-day event's day in the viewer's own zone, so a client following a case from London or New York saw every all-day hearing one day early. The portal case list also showed an all-day next hearing with a clock time and dropped it at Gulf midnight on the hearing day.
- Next step 3 (slow suite): test bodies take about 212 s of about 1,040 worker seconds; most of the rest was about 100 fresh embedded databases each running every migration (about 3 s each). Loading a migrated snapshot takes about 0.4 s.

### Fixed and merged (merge commits, PR CI green, CI on main green)
- #123 All-day events show the picked day to every viewer: new fmtEventDate and allDayOf in public/static/app/i18n.js (same Gulf day rule as the server's allDayDate) used by all six views; portal returns next_hearing_all_day and keeps an all-day hearing as next hearing for its whole day. New test: test/all-day-dates-browser.test.ts (5 tests, checked under Muscat, Riyadh, London, New York and UTC; 4 fail on old main). Code only.
- #124 Test databases start from one migrated snapshot built in test/global-setup.ts (createDb takes an optional pgliteSnapshot; production unchanged). Local full run 520 s to 321 s. Real PostgreSQL CI run and evals/run.ts unchanged. Test tooling only.
- Main now f3fc132. Local full run with both changes: 97 files, 448 tests, all passing.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug, including a portal page with an all-day hearing.
2. Deadlines shown with plain fmtDate(starts_at) (calendar overdue list, workload deadlines): check whether they are all-day; if so switch to fmtEventDate with a test. Also check the calendar grid places all-day events on the Gulf day for a viewer outside the Gulf.
3. Remaining test time: about 19% is import time; see whether the slowest files (evals.test.ts at about 32 s, auth, org workspace access) can be trimmed without losing coverage.
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, fix the renewal reminder date to the Gulf calendar day with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-02 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-02 17:21 Muscat
- Finished: 2026-12-02 17:55 Muscat
- State: FINISHED

### Audited
- Baseline on main (313a9de): npm ci, typecheck, CSS build and full suite pass (95 files, 439 tests); npm audit 0. No lint script in the repo.
- Next step 3 from the last run (dates printed with toISOString): found a real bug class. The calendar saves an all-day event at the browser's local midnight (midnight Gulf time is 20:00 UTC the day before) and the registers save them at midnight Muscat time, but several outputs read the date in UTC and showed the day before. DATE columns parse to midnight UTC and other uses were fine.
- Slow suite: about 8.5 minutes locally on 2 cores (pool forks). Nothing obvious to share yet; CI finishes within its 15 minute limit.

### Fixed and merged (merge commits, PR CI green)
- #121 All-day events now show the day the lawyer picked in: the calendar feed (.ics), Google Calendar sync, the daily digest email (whose window also used UTC days, so the event missed its own day's email), the client hearing update and WhatsApp hearing reminder for an all-day next hearing, the AI prompts for client updates and case briefs, and the hearing outcome activity note. New helper allDayDate in src/lib/dates.ts; digest window uses Muscat day boundaries. New test: test/all-day-dates.test.ts (4 tests; 3 fail on old main). Code only.
- #122 pretest script runs the CSS build, so npm test passes on a fresh clone (legacy-assets no longer 404s). Dev tooling only.
- Main now 7389b95. Local full run on the fix branch: 96 files, 443 tests, all passing. CI on main for 7389b95 passed (confirmed 18:08 Muscat).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. Remaining all-day date reads in the browser views (calendar, roll, portal, dashboard, deadlines): they format in the browser's zone, so they are right for Gulf users; confirm the client portal shows all-day hearings on the picked day for a client outside the Gulf (likely same issue in reverse) and fix with a test if wrong.
3. Look at the slow suite: time each file (reporter verbose to a file), find the slowest, and see if setup can be shared.
4. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
5. If Fathi approves, fix the renewal reminder date to the Gulf calendar day with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-02 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-02 11:21 Muscat
- Finished: 2026-12-02 11:56 Muscat
- State: FINISHED

### Audited
- Baseline on main (f870988): npm ci, typecheck, CSS build and full suite pass (94 files, 432 tests); npm audit 0. No lint script in the repo.
- Arbitration and client due diligence (KYC) routes in code: every query firm scoped; role checks in place (staff read arbitration, only owners and admins decide KYC, staff kept off the KYC register). No bug found.
- Hearing preparation dates: found a real bug (below).
- Flaky test hunt: one extra full run on a fresh worktree failed test/legacy-assets.test.ts ("still serves the current app bundle") with 404 for /static/app.css. Cause: public/static/app.css is build output (gitignored) and that worktree had not run npm run build. So npm test on a fresh clone fails unless npm run build runs first; CI builds first, so CI is fine. This is the likely source of the earlier unexplained single failure. No product bug.
- Note: the full suite now takes about 9 to 10 minutes locally.

### Fixed and merged (merge commits, PR CI green, CI on main green)
- #119 Role and firm isolation tests for arbitration (anonymous 401 on every route; staff read only with no AI call; other firm 404 everywhere, empty register and CSV, cannot read the first firm's document through its own arbitration) and KYC (staff and lawyers fill in, only partners decide, staff cannot open the register, other firm 404, CSV leaks nothing). New test: test/arbitration-kyc-access.test.ts (6 tests). Tests only.
- #120 Bug fix: hearing preparation Word file name and sheet, and the AI prompt, used the UTC date. All-day hearings saved at midnight Gulf time (every arbitration timetable hearing, and any all-day hearing entered from a Gulf browser) printed one day early; timed hearings went to the AI in UTC. Now uses the zone of the matter's jurisdiction (zoneFor, as dictation does). Test added to test/hearing-prep.test.ts; it fails on old main and passes with the fix.
- Main now 313a9de. Local full run on main: 95 files, 439 tests, all passing.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. Make npm test self sufficient on a fresh clone (for example a pretest script that runs the CSS build), so legacy-assets does not fail without a prior build.
3. Other places that print event dates with toISOString (client updates email, Google Calendar export, workload, portal): check all-day events saved at midnight Gulf time print the right day; fix with tests where wrong.
4. Look at the slow suite (about 9 to 10 minutes): find the slowest files and see if setup can be shared.
5. Funds isolation tests (payments adjacent: tests only, leave for Fathi).
6. If Fathi approves, fix the renewal reminder date to the Gulf calendar day with a test.
7. Apply the empty marker decision once Fathi answers.
8. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-02 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-02 05:22 Muscat
- Finished: 2026-12-02 06:15 Muscat
- State: FINISHED

### Audited
- Baseline on main (0989c67): npm ci, typecheck, CSS build pass; npm audit 0. No lint script in the repo.
- Full suite: one run had 1 failed test out of 415. Three more full runs (one on the updated main, 92 files, 420 tests) all passed. The failing test name was not captured (output was cut off). A flaky test exists somewhere; not yet identified.
- Imports (/api/import) and onboarding (/api/onboarding) role and firm checks in code: correct. Imports writes only to the importing firm and matches duplicates per firm. Onboarding CSV dates come from to_char, so no zone issue.
- Cheques, leases, notices and resolutions routes in code: every query firm scoped, role checks in place. Notices GET /case/:id has no explicit role check but clients are blocked globally and staff reading is consistent with the register; left as is. No bug found.

### Fixed and merged (merge commits, PR CI green)
- #116 Role and firm isolation tests for spreadsheet imports and the matter onboarding register. New test: test/imports-onboarding-access.test.ts (5 tests).
- #117 Role and firm isolation tests for returned cheques and leases (staff cannot delete; other firm 404 on recoveries, deletes, demand letters, renewals; empty registers). New test: test/cheques-leases-access.test.ts (6 tests).
- #118 Role and firm isolation tests for legal notices and company resolutions (staff read only, no AI call; other firm 404 with no AI spend). New test: test/notices-resolutions-access.test.ts (6 tests).
- All tests only. Main now f870988 (94 files, 432 tests).

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. Find the flaky test: run the full suite in the foreground with output saved to a file (do not tail only) until a failure is captured, then fix the root cause.
3. Isolation tests for the remaining single test modules: arbitration and kyc; funds is payments adjacent (tests only, leave for Fathi).
4. Hearing preparation Word file prints the UTC date of the hearing; consider the court zone for consistency with the roll.
5. If Fathi approves, fix the renewal reminder date to the Gulf calendar day with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-01 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-12-01 23:22 Muscat
- Finished: 2026-12-01 23:48 Muscat
- State: FINISHED

### Audited
- Baseline on main (cb58f9c): npm ci, typecheck, CSS build and full suite pass (89 files, 400 tests); npm audit 0. No lint script in the repo.
- Role and firm checks in code for hearing preparation, court roll, team workload and power of attorney drafts (next steps from the last run): all queries firm scoped and role checks in place; no bug found.
- Script over the API mount table for modules with no 401/403/404 test: client updates, time suggestions, onboarding, imports, WhatsApp. Reviewed client updates (emails and messages clients) and time suggestions in code: correct. WhatsApp already has its own role tests. Note: GET /api/whatsapp (message log with client names and phone numbers) is open to every firm role including staff; staff already see client contact details elsewhere, so left as is.

### Fixed and merged (merge commits, PR CI green, CI on main green)
- #114 Role and firm isolation tests for hearing preparation (staff cannot run the AI note, other firm 404 with no AI spend and nothing written), court roll (staff cannot choose who attends; other firm sees nothing), team workload (other firm cannot view members or hand over hearings, tasks or matters) and power of attorney drafts (staff can draft but cannot be named; lawyers edit only their own details; other firm 404). New test: test/hearing-roll-workload-poa-access.test.ts (10 tests).
- #115 Role and firm isolation tests for client updates (staff read only, no AI call and no email; other firm 404 on every route with no email to the client) and time suggestions (a batch naming another firm's matter logs nothing). New test: test/client-updates-time-access.test.ts (5 tests).
- Both tests only. Main now 0989c67 (91 files, 415 tests).

### Verified live
- NOT verified. app.trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.
- Optional: should the WhatsApp message log be limited to owners and admins?

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. Isolation tests for the remaining modules with none: onboarding (/api/onboarding) and imports (/api/import, preview and run; mock all fetches).
3. Then modules with a single isolation test: arbitration, cheques, leases, resolutions, notices, kyc, funds (funds is payments adjacent: tests only).
4. Hearing preparation Word file prints the UTC date of the hearing; fine for normal court hours, but consider the court zone for consistency with the roll.
5. If Fathi approves, fix the renewal reminder date to the Gulf calendar day with a test.
6. Apply the empty marker decision once Fathi answers.
7. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-01 (third run of the day, Muscat, UTC+4)
- Started: 2026-12-01 17:22 Muscat
- Finished: 2026-12-01 17:50 Muscat
- State: FINISHED

### Audited
- Baseline on main (c110e35): npm ci, typecheck, CSS build and full suite pass (88 files, 393 tests); npm audit 0. No lint script in the repo.
- Remaining date handling on DATE columns (due_date, expires_on, due_on): every use either formats in UTC or goes through to_char in SQL, so with #110 all are correct on any host. No change needed.
- Test coverage of role and firm isolation per API module (script over the mount table vs tests). Closing and expert referral modules had no anonymous, role or other firm tests. Reviewed both route files: every query is firm scoped and role checks are in place; no bug found.
- Power of attorney and court roll scoping reviewed in code: correct.
- Renewal reminder email (runRenewalReminders, src/services/jobs.ts) prints the UTC date of plan_expires_at; a plan ending between 20:00 and 24:00 UTC would show the day before the Gulf date. Subscription adjacent, so reported, not changed.

### Fixed and merged (merge commit, PR CI green, CI on main green)
- #113 Role and firm isolation tests for closing a matter and expert referrals (anonymous 401, staff read only, retention settings for owners and admins, other firm 404 with no leaked text, registers and CSV exports firm scoped, report document must belong to the same matter). New test: test/closing-experts-access.test.ts (7 tests). Tests only.
- Main now cb58f9c.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection). Latest GitHub deployment record is still 2026-10-19; this merge triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only, CI green). Left for Fathi because it covers checkout routes.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- Renewal reminder date: approve showing the Gulf calendar date of plan expiry in the reminder email (subscription adjacent, small code change with a test).
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents and subscription and AI pack charge descriptions still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. Continue isolation test coverage on modules with thin tests: hearing-prep, court roll (role checks on export and attendee change), workload, poa draft download.
3. If Fathi approves, fix the renewal reminder date to the Gulf calendar day with a test.
4. Apply the empty marker decision once Fathi answers.
5. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.


## Run 2026-12-01 (second run of the day, Muscat, UTC+4)
- Started: 2026-12-01 11:21 Muscat
- Finished: 2026-12-01 11:46 Muscat
- State: FINISHED

### Audited
- Baseline on main (2079ab7): npm ci, typecheck, CSS build and full suite pass (86 files, 386 tests); npm audit 0. No lint script in the repo.
- Daily digest date handling, how Postgres DATE values are parsed on the managed database versus the embedded one, SQL built from template strings (all interpolations are constants or column names; no injection found), test coverage of admin, imports, integrations and subscription routes (admin, imports, integrations already covered).
- Findings: node-postgres turns DATE columns into midnight in the host zone, so on any host east of UTC every due date, expiry and hearing day printed with toISOString would be a day early (tests never saw it because the embedded database returns midnight UTC). The digest could send after midnight Muscat dated a day behind after a late start. Subscription routes had no anonymous, role or firm isolation tests.

### Fixed and merged (merge commits, PR CI green, combined tree also run locally: 88 files, 393 tests passing)
- #110 Postgres DATE columns parse as midnight UTC on any host (src/db/index.ts), matching the embedded database. Identical output on today's UTC host. New test: test/pg-date-parser.test.ts.
- #111 Daily digest sends only from 08:00 to midnight Muscat (04:00 to 20:00 UTC); a missed digest waits for the next morning. New test: test/digest-window.test.ts.
- Main now c110e35. CI on main passed.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (no connection). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- #112 Subscription access tests (tests only: anonymous 401, lawyer and staff 403 with no provider call, firm isolation of payment history, unknown plan rejected). Left for Fathi because it covers checkout routes; safe to merge once CI is green.

### Needs Fathi
- Merge #112 if happy (tests only, no payment code change).
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents (src/services/export.ts, src/routes/billing.ts, src/routes/funds.ts) and the subscription and AI pack charge descriptions ("plan – 1 month") still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- Should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. If Fathi merged #112, nothing else to do there; otherwise leave it open.
3. With DATE values now UTC on every host, review remaining getDate/getMonth/toLocaleDateString uses on DATE columns that assume local midnight (search src for getDate( and setHours( on due_date, expires_on, due_on).
4. Renewal reminder email date (runRenewalReminders uses UTC date of plan_expires_at): check whether it should show the Gulf date; it is subscription adjacent, so report rather than change.
5. Apply the empty marker decision once Fathi answers.
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-12-01 (first run of the day, Muscat, UTC+4)
- Started: 2026-12-01 05:21 Muscat
- Finished: 2026-12-01 05:59 Muscat
- State: FINISHED

### Audited
- Baseline on main (3ede375): npm ci, typecheck, CSS build and full suite pass (83 files, 377 tests); npm audit 0. No lint script in the repo.
- AI prompt language rules across src/services (every English output instruction), British spellings inside prompt text, remaining toISOString().slice(0, 10) uses on timestamps that reach people or the AI, untested GET /api/library/chunks/:id.
- Findings: client updates told the model to write "clear British English", and no other English prompt set a spelling rule, so client facing AI text could use British spelling; prompt wording said "Summarise", "organised", "notarisation"; the power of attorney footer said "notarisation". Enquiry "Received" date for the AI, the conversion note on a client and the saved AI case brief date used UTC (previous day from midnight to 04:00 Muscat).

### Fixed and merged (merge commits, PR CI green, combined tree also run locally: 86 files, 386 tests passing)
- #107 AI writes English with American spelling: one shared rule (src/lib/style.ts) on every English output instruction (assistant, analysis, drafting, case brief, compare, dictation, engagement letters, hearing prep, lead intake, playbook review, practice insights, client updates). Official names of laws, courts and authorities kept as written. Legal translation keeps its GCC legal English register. New test: test/ai-american-english.test.ts (also guards new prompts).
- #108 Tests for reading a library passage (own firm, shared library, other firm 404 without leaking text, bad id 400, anonymous 401). New test: test/library-chunks.test.ts.
- #109 Enquiry and brief dates use the Gulf calendar day (new gulfDate() helper). Signing link expiry kept in UTC on purpose (never overstates validity). New test: test/gulf-date.test.ts.
- Main now 2079ab7. CI on main passed.

### Verified live
- NOT verified. app.trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None from this agent.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents (src/services/export.ts, src/routes/billing.ts, src/routes/funds.ts) and the subscription description still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.
- New: should English legal translations (Arabic to English) also use American spelling? Left in GCC legal English register for now.

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. Daily digest uses the UTC date for "today"; correct when sent at 04:00 UTC, but a late start after 20:00 UTC would date it a day early. Consider gulfToday there with a test.
3. More missing route tests: subscription read only checks (no payments code changes), admin console actions, imports, integrations.
4. en-GB date formatting in generated documents (closing, engagement, hearings, jobs): shows "24 October 2026", which matches the prompt rule; leave unless Fathi wants "October 24, 2026".
5. Apply the empty marker decision once Fathi answers.
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-11-30 (fifth run of the day, Muscat, UTC+4)
- Started: 2026-11-30 23:21 Muscat
- Finished: 2026-11-30 23:55 Muscat
- State: FINISHED

### Audited
- Baseline on main (cba8cfb): npm ci, typecheck, CSS build and full suite pass (80 files, 370 tests); npm audit 0. No lint script in the repo.
- AI assistant product help (src/services/platform-help.ts), demo seed data, partner analytics CSV, English app strings: British spellings and labels that do not match the app.
- Date formatting without an explicit time zone across src (blog pages on firm websites and the TrustiqLegal blog).
- API endpoints never exercised by a test (script over src/app.ts mounts vs test files). Untested: portal document upload and download, 2FA disable, auth preferences, library chunk read, Tap subscription return and webhook (payments, left alone).
- Findings: assistant help told users to click "Summarise changes with AI" but the button says "Summarize changes with AI"; branding settings said "colour"; CSV headers "Utilisation %" and "Realisation %"; firm website article dates in UTC and platform blog dates in the server zone (a post published 00:00 to 04:00 Gulf time showed the previous day). Portal document and 2FA disable access checks reviewed in code and are correct; library chunk read is firm scoped.

### Fixed and merged (merge commits, PR CI green, combined tree also run locally: 83 files, 377 tests passing)
- #103 American English in assistant help, color settings labels, analytics CSV headers ("Billable share %", matching the app, and "Realization %") and demo seed. Copy guard extended (colour, utilis*, realis*, programme) and now covers platform-help, demo-seed and the reports route; new check that the help quotes the compare button label from the locale.
- #104 Blog dates show the publisher's calendar day: firm websites use the firm's home jurisdiction zone, the platform blog uses Asia/Muscat. New test: test/blog-date-zone.test.ts.
- #105 Tests for client portal document upload and download (shared only, other client and other firm 404, staff 403, own case only, file type checks). New test: test/portal-documents.test.ts.
- #106 Tests for turning off two-factor authentication and auth preferences. New test: test/two-factor-disable.test.ts.
- Main now 3ede375.

### Verified live
- NOT verified. app.trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None from this agent.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents (src/services/export.ts, src/routes/billing.ts, src/routes/funds.ts) and the subscription description still contain dash separators. Payments adjacent, left alone: approve a copy only change if wanted.

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /blog, /developers and a firm site /f/:slug.
2. AI prompt text written in British English (src/services/legal-prompts.ts "Summarise", lead-intake.ts "summarises", translation.ts, dictation.ts): check whether these steer English AI output to British spelling; if so, ask for American spelling in English output and test with the fake AI.
3. Small test for GET /api/library/chunks/:id (own firm, shared library, other firm 404).
4. Remaining toISOString().slice(0, 10) uses (46) that may reach people: review each quickly against gulfToday.
5. Apply the empty marker decision once Fathi answers.
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-11-30 (fourth run of the day, Muscat, UTC+4)
- Started: 2026-11-30 17:21 Muscat
- Finished: 2026-11-30 18:12 Muscat
- State: FINISHED

### Audited
- Baseline on main (5fdccbb): npm ci, typecheck, CSS build and full suite pass (78 files, 358 tests); npm audit 0. No lint script in the repo.
- Org and workspace routes (roles, firm isolation, templates, search, conflicts), date formatting without an explicit time zone, dash characters in server generated output, unmounted route modules.
- Findings: template {{today}} used the host zone (a UTC host dated letters the previous day from midnight to 04:00 Muscat); about 40 en and em dashes in emails, calendar titles, file names and generated documents; "colour" in a branding error; an unmounted placeholder branding module that faked logo uploads; one intermittently failing test (secret box tamper check).

### Fixed and merged (merge commits, PR CI green, combined tree also run locally: 80 files, 370 tests passing)
- #98 Template {{today}} uses the matter's court zone (or the firm's home jurisdiction); digest all day items formatted in UTC. New test: test/template-date.test.ts (forces a UTC process zone, clock at 01:30 Muscat).
- #99 Role and firm isolation tests for org and workspace routes (8 tests). Branding message now says "color". New test: test/org-workspace-access.test.ts.
- #100 No dash characters in email subjects and bodies, calendar and deadline titles, signed file names and generated documents (closing letter, hearing preparation, court roll, originals receipt, cheques demand, resolutions, POA signer). Divider between English and Arabic email parts is now "* * *". Guard added to test/public-copy.test.ts. Invoice and subscription text not touched (payments adjacent).
- #101 Secret box tamper test now flips a ciphertext bit (was flaky).
- #102 Removed unmounted src/routes/branding.ts placeholder; guard in test/legacy-assets.test.ts.
- Main now cba8cfb. CI on main passed.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable from this workspace (connection fails). Latest GitHub deployment record is still 2026-10-19; these merges triggered no deployment.

### Open pull requests
- None from this agent.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Email verification for admin accounts needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables and generated documents (a lone em dash): keep it, or replace with a word such as "None" or "Not set".
- Invoice and receipt documents (src/services/export.ts, src/routes/billing.ts, src/routes/funds.ts) and the subscription description still contain dash separators. They are payments adjacent, so the agent left them: approve a copy only change if wanted.

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /developers and landing pages.
2. Remaining dash characters and British spellings in AI facing help text that reaches users through the assistant (src/services/platform-help.ts: "trade licence", "authorise", "labour") and demo seed data (src/services/demo-seed.ts: "Analyse", "programme").
3. More missing route tests: subscription (read only checks, no payments code changes), admin console actions, imports, integrations.
4. Scan remaining Intl.DateTimeFormat and toISOString().slice(0, 10) uses in generated documents for host zone assumptions (hearing-prep facts, export dates).
5. Apply the empty marker decision once Fathi answers.
6. Clean up stale remote branches (sandbox/*, railway/*, merged agent/*) only if Fathi approves.

## Run 2026-11-30 (third run of the day, Muscat, UTC+4)
- Started: 2026-11-30 11:21 Muscat
- Finished: 2026-11-30 12:00 Muscat
- State: FINISHED

### Audited
- Baseline on main (96f6f0f): npm ci, typecheck, CSS build and full suite pass (75 files, 347 tests); npm audit 0. No lint script in the repo.
- Platform admin access (PLATFORM_ADMIN_EMAILS), invite and registration flows, tasks routes, reports default period, server generated English copy.
- Security finding: a firm owner could invite an unregistered address listed in PLATFORM_ADMIN_EMAILS, get the invite link back in the API response, accept it and open the operator console with every firm's data. The console check also did not exclude client portal users.

### Fixed and merged (merge commits, PR CI green, combined tree also run locally: 78 files, 358 tests passing)
- #94 Platform admin guard: one shared check (src/lib/platform-admin.ts) for the console, shared library and is_platform_admin; portal users never count; team and client portal invites refuse listed addresses; old invites to them cannot be accepted. README setup note. New test: test/platform-admin.test.ts.
- #95 Reports default period ends on gulfToday() for /api/reports and /api/reports/insights. New test: test/reports-period.test.ts (clock pinned to 01:30 Muscat).
- #96 Tests for tasks routes: lifecycle, checklist, firm isolation. New test: test/tasks.test.ts.
- #97 American spelling in server generated English (import warnings, checklists, company roles and filings, POA text, playbook, help, compare error). "Cheques" kept as the Gulf banking term. Guard added to test/public-copy.test.ts.
- Main now 5fdccbb. CI on main passed.

### Verified live
- NOT verified. app.trustiqlegal.com and trustiqlegal.com still unreachable (proxy 502, host down). Latest GitHub deployment record is still 2026-10-19 (status inactive since 2026-11-15); these merges triggered no deployment.

### Open pull requests
- None from this agent.

### Needs Fathi
- Hosting: Railway production still appears stopped (no deployment since 2026-10-19). Decide whether to restore Railway or move hosting. Not touched.
- After hosting is back: sign in once with every address in PLATFORM_ADMIN_EMAILS (or remove unused ones). Registration does not verify email ownership, so an unregistered listed address could still be claimed by someone registering it first. A proper fix (email verification for admin accounts) needs a database migration; ask before the agent builds it.
- .dev.vars remains in git history; rotate any real key it held.
- Copy claims to confirm: "Your documents are never used to train AI models" and "Set up your firm in two minutes".
- Launch checklist items outside the code (counsel review of /terms and /privacy, AI provider DPA, SMTP SPF/DKIM, backups and uptime monitoring, Tap and Thawani live payment tests, subscription VAT decision).
- Decide the empty value marker in app tables (currently an em dash in about 67 places): keep it, or replace with a word such as "None" or "Not set".

### Next steps for the next run
1. Re-check app.trustiqlegal.com and the Railway deployment; if back, verify /health, /ready, /, /app, /developers and landing pages.
2. More missing route tests: workspace (templates, conflicts, search isolation), branding, firms, org (invites, members, API keys), subscription (read only checks, no payments code changes).
3. Remaining dash characters in server generated English: email bodies and documents (src/services/export.ts, signatures.ts, document-requests.ts, matter-finance.ts, roll.ts). Invoice text is payments adjacent: review only.
4. Apply the empty marker decision once Fathi answers.
6. Clean up stale remote branches (sandbox/*, railway/*) only if Fathi approves.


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
