# Recovery log

See the final v1.0 entry below for current evidence. Earlier entries record previous states.

## Phase 1 engineering review, 2026-12-29
 No commit, push or deployment was made.

Completed in this pass:

- **Repo-local lint**: added `@biomejs/biome` 2.6.12 as an exact devDependency and `npm run lint` (`biome lint app components scripts tests lib content proxy.ts`, 191 files). No external `cache/qa` tool is needed.
- **Lint errors**: resolved all 26 errors without blanket suppressions: Unicode control-character regex `\p{Cc}` for upload filenames; stable keys for breadcrumbs/prose/editorial/columns/availability rows/passage bays; `fieldset` for assessment button groups; `useCallback`-stable `T` in exam runner; `next/image` for gallery plates; JSON-LD no longer uses `dangerouslySetInnerHTML`; `useApi` reload trigger and native dialog backdrop have targeted justifications; Three.js mesh/group handlers and captionless recorded audio have targeted justifications.
- **Warnings triage**: 511 → 424 warnings; 144 → 141 infos. Fixed 43 unused imports, 8 optional chains, 1 `Array.isArray` check, 18 explicit `any` usages, 8 unused variables, 6 unused parameters, removed dead code (`resolvePoints`, unused publish helper, unused form state) and removed fake `FlashBar act={{} as any}` placeholders. Remaining warnings: 416 `noNonNullAssertion` (authenticated API handlers `user!`/session assertions and tests), 7 intentional `!important` in reduced-motion/print CSS, 1 CSS specificity warning. Documented in TESTING/ACCEPTANCE.
- **Prisma CLI separation**: moved `prisma` from `dependencies` to `devDependencies` at exact 6.19.1 (matching `@prisma/client@6.19.1`). Runtime code imports only `@prisma/client`, and `npm ci --omit=dev --dry-run` removes 60 packages including CLI tooling. Lock marks the CLI `devOptional` through `@prisma/client`'s optional peer, so `npm audit --omit=dev` still lists the 4 high tooling advisories; full audit also reports them. Migrations/generation/seed/worker still need dev tooling during build/deploy. No breaking Prisma 8 upgrade applied.
- **CSP**: added `proxy.ts` with a per-request nonce and full CSP. Production `script-src 'self' 'nonce-…' 'strict-dynamic'` (no script `unsafe-inline`), `style-src 'self' 'unsafe-inline'` for React inline styles, self/data/blob for images and media, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`. Both root layouts call `connection()` so pages render dynamically; `CourseJsonLd` uses the request nonce; API responses keep the base CSP in `next.config.ts`. Added E2E CSP regression test.
- **Session hardening**: `clearSessionCookie` now uses the same production `Secure` flag as `setSessionCookie`.
- **Backup and restore**: new `scripts/db-backup-lib.mjs`, `scripts/db-backup.mjs`, `scripts/db-restore.mjs`, `scripts/db-verify-backup.mjs` and npm scripts `db:backup`, `db:restore`, `db:verify-backup`. Embedded PostgreSQL has no pg_dump/pg_restore, so backup is logical JSON rows (`row_to_json`) plus migration history; restore inserts via `json_populate_recordset` in one transaction with foreign-key ordering and row-count checks, requires `CONFIRM_RESTORE_DB`, refuses the default demo database and refuses non-empty targets without `RESTORE_ALLOW_OVERWRITE=yes`. Verification runs only on created `fp_check_bk_*` databases and drops them: 64 tables, 390 rows, 3 migrations matched exactly; non-empty target refusal passed.
- **Docs**: updated ACCEPTANCE, SECURITY, TESTING, DEPLOYMENT, README, this log.

Key modified files this pass: `package.json`, `package-lock.json`, `proxy.ts` (new), `next.config.ts`, `app/(fa)/layout.tsx`, `app/(en)/layout.tsx`, `components/public/CourseJsonLd.tsx`, `lib/auth/session.ts`, `lib/client/api.ts`, `app/api/files/route.ts`, `components/portal/*`, `components/passage/Scene.tsx`, `components/virtual/AcademyScene.tsx`, `components/ui/*`, `lib/services/exam-engine.ts`, `scripts/*`, `tests/e2e/acceptance.spec.ts`, `docs/*`, `.gitignore`, `README.md`.

Checks after final code change: `npm run typecheck` pass; `npm run lint` exit 0 (0 errors, 424 warnings, 141 infos, 191 files); `npm test` 50/50; `npm run build` pass; `next build --webpack` pass; `npm run test:e2e -- --built` 21 desktop + 21 mobile passed; `node --env-file=.env scripts/db-verify-backup.mjs` pass; `npm audit --json` 4 high tooling entries; `npm ci --omit=dev --dry-run` removes 60 packages. Visual/gallery/graphics suites and admin visual audit were not re-run after the CSP change; E2E covers page loads, offline fallback and CSP.

Known issues: 4 high npm advisories remain in Prisma CLI/lock (devOptional; Prisma 8 upgrade requires approval); browser push notifications not implemented; ranking snapshots seeded only; manual WCAG/real-device/GPU checks pending; `style-src 'unsafe-inline'` retained; local HTTP demo lacks HSTS/upgrade-insecure-requests; backup is logical data only (not physical/WAL/PITR) and production encrypted backup/offsite drill remains.

Pending work / exact next action: Phase 1 scope complete. Next optional items: (1) visualize/re-run visual gallery and accessibility suites after CSP if visual sign-off required, (2) validate Prisma 8 upgrade under explicit approval, (3) runtime leaderboard snapshot writer, (4) manual accessibility/real-device checks.

---

# Recovery log — 2026-12-29 (final acceptance pass)

Current stage: final verification of the interrupted uncommitted work. No commit, push or deployment was made.

Completed in this pass:

- Verified the interrupted teacher-authorization and messaging-attachment changes. Removed the duplicate `createdById` check on teacher exam PATCH/publish so `ownExam` is the single rule (current class teacher for class exams; creator for personal exams). Former reassigned teachers still get 403; the new teacher can publish. Added regression assertions.
- Confirmed messaging attachment ownership for all roles and stale-detail guards in the messenger.
- Added admin academic management: course prerequisite editing, session list + manual session create/edit, enrollment list + completion, language edit and CEFR level edit; new `PATCH admin/languages/:code` and `PATCH admin/levels/:code`; bilingual labels in `content/copy.ts`; new E2E `tests/e2e/academic.spec.ts`.
- Added generic multi-checkbox (`checks`), `defaultChecked` and local datetime input support to the admin `Records` editor.
- Wrote `docs/ACCEPTANCE.md` with the 13-milestone audit, dependency exposure and remaining external/manual checks. Updated SECURITY and TESTING docs.

Modified files this pass: `lib/api/routes-teacher.ts`, `lib/api/routes-admin-academic.ts`, `components/portal/admin/Records.tsx`, `components/portal/admin/academic.tsx`, `content/copy.ts`, `tests/e2e/reassignment.spec.ts`, new `tests/e2e/academic.spec.ts`, new `docs/ACCEPTANCE.md`, `docs/PROGRESS.md`, `docs/SECURITY.md`, `docs/TESTING.md`.

Checks (all after the final code change): `npm run typecheck` pass; `npm test` 50/50; `npm run test:e2e -- --built` 20 desktop + 20 mobile passing; `npm run build` pass; `next build --webpack` pass; admin visual audit (`inspect admin`) pass at 360-1920 px, axe 0 on /admin; full gallery run earlier 6/6 pass (cache/final). Biome full scan (186 files) 26 errors, 511 warnings, 144 infos (known reviewed findings; see TESTING.md).

Known issues: four high npm audit entries are confined to the Prisma CLI (`prisma -> @prisma/config -> deepmerge-ts / effect`); browser push notifications are not implemented (external push service + VAPID + HTTPS); ranking snapshots are seeded only; script CSP incomplete; manual WCAG and real-device checks pending; Cinematic/real-GPU performance not measured. Full details in `docs/ACCEPTANCE.md`.

Pending work / exact next action: no interrupted verification remains. Next optional implementation items, in order: (1) runtime leaderboard snapshot writer and tests, (2) browser push notifications with VAPID configuration and fallback, (3) move `prisma` CLI to devDependencies or validate Prisma 8 upgrade, (4) manual accessibility and real-device microphone/GPU checks.

---

# Recovery at be8e399 (uncommitted)

Original status below is historical. Supersedes PLAN.md. No project Node processes on arrival. Existing PostgreSQL retained. Three migrations deployed and demo seed run in separate fp_check_89342. 50 unit tests passed. Saved UTF-8 specs and /student already correct. Reproduced /fa/login emitting /fa/login canonical. Browser baseline in cache/baseline.log. Next fix aliases, unsafe worker cache and verify builds.

Baseline 22/22 desktop and mobile, Turbopack passed. Browser evidence cache/before. Confirmed admin sections return literal loaded, ineffective plate lock, mobile clipping, tablet sidebar and axe violations. Changed routes, worker cache, layout and role bundles. Next replace admin stubs and check role workflows.

Admin work in progress. Added Records, native dialogs, forms and tables for requests, academics, finance, evaluation, users, announcements, surveys, rewards, audit, recoveries and tickets. Next validate server contracts, settings, notifications and role isolation.

Rendered and reviewed 18 plates (cache/plates) and 69 route captures (cache/screens). 26/28 combined tests, last two sign-ins rate limited. Split new runner by project with independent DB and uploads. Started teacher workflow fixes, role checks and speaking test. Next verify npm run test:e2e, gallery and startup.

30/30 Playwright passed on separate databases, including protected speaking uploads and manual publication. Added reset and homework cases. First launcher check caught a wrong browser response matcher in the new spec. Corrected and rerunning.

17/17 desktop passing, including new recovery and grade workflows. Added serialized seat reservation and conditional request decisions. New concurrent last-seat test pending. See docs for runtime, assets and deployment.

Mobile 16/17 in cache/final-suite.log. Drawer button focused before interaction ready. Added interactive guard and native dialog. Testing launcher and 18 cases per profile. Tightened reassigned-class exam, file and chat scope after Webpack compile, repeat default build for those changes.

Webpack compiled, local launcher start and stop verified, one-seat test passed. Webpack desktop 17/18, offline hydration error. Added script-free offline response policy and inline styles. Mobile passed 18/18. Added reassignment regression and improved messaging uploads. Next rerun default build and visual checks.

# Historical progress

> Status values: `Pending | In progress | Implemented but unverified | Verified | Blocked`.
> A requirement is marked **Verified** only when there is test evidence or a successful browser smoke run.

## Baseline (committed)

- Commit `8b0e3ed feat: complete portal shell, student portal, bilingual routes and docs`
- Commit `654538e feat: complete REST API layer, uploads, admin modules and bilingual content`
- Commit `f0238a5 feat: PostgreSQL schema, seed data and core domain services`
- Commit `31af3bf chore: baseline Netlify export and master directive`
- PostgreSQL (embedded) running on `127.0.0.1:54329`, DB `ferasat_pajouh`, seeded.
- Next.js dev server running on port 3000.

## Milestone 1 — Shared portal shell, auth guards, role navigation, bilingual routes

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| Portal server guard (`renderPortal`) | P-1.1 | Implemented but unverified | `components/portal/server.tsx` |
| PortalShell with sidebar, nav, bell inbox, theme | P-1.2 | Implemented but unverified | `components/portal/PortalShell.tsx` |
| Role-based navigation config | P-1.3 | Implemented but unverified | `components/portal/nav.ts` |
| Bilingual portal routes (fa + en) | P-1.4 | Implemented but unverified | `app/(fa)/{role}/[[...section]]` + `app/(en)/en/{...}` |
| PortalRouter client dispatcher | P-1.5 | Implemented but unverified | `components/portal/PortalRouter.tsx` |
| Shared UI kit | P-1.6 | Implemented but unverified | `components/portal/ui.tsx` |
| Notification inbox endpoints | P-1.7 | Implemented but unverified | `lib/api/routes-notifications.ts` |
| TypeScript type check | P-1.8 | Verified | `npx tsc --noEmit` passes |

## Milestone 2 — Complete student portal (including exam runner)

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| Dashboard (`student/summary`) | S-2.1 | Implemented but unverified | `components/portal/student/Core.tsx` |
| Classes + class detail | S-2.2 | Implemented but unverified | `student/classes`, `student/classes/:id` |
| Schedule | S-2.3 | Implemented but unverified | `student/schedule` |
| Notebook (notes CRUD) | S-2.4 | Implemented but unverified | `student/notes` |
| Requests (registration/service/placement) | S-2.5 | Implemented but unverified | `student/requests` |
| Materials & books | S-2.6 | Implemented but unverified | `student/resources` |
| Assignments + detail/submit | S-2.7 | Implemented but unverified | `student/assignments` |
| Exams list + attempt runner | S-2.8 | Implemented but unverified | `student/exams`, `student/attempts/:id` |
| Report cards + review request | S-2.10 | Implemented but unverified | `student/report-cards` |
| Learning roadmap + skill tree | S-2.11 | Implemented but unverified | `student/roadmap` |
| Finance | S-2.12 | Implemented but unverified | `student/finance` |
| Certificates | S-2.13 | Implemented but unverified | `student/certificates` |
| Messages | S-2.14 | Implemented but unverified | `student/conversations` |
| Tickets | S-2.15 | Implemented but unverified | `student/tickets` |
| Notifications | S-2.16 | Implemented but unverified | `student/notifications` |
| Surveys | S-2.17 | Implemented but unverified | `student/surveys` |
| Settings | S-2.18 | Implemented but unverified | `student/settings` |
| Student portal browser smoke test | S-2.19 | In progress | System Chrome smoke test pending |

## Milestone 3 — Teacher portal

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| Dashboard (`teacher/summary`) | T-3.1 | Implemented but unverified | `components/portal/teacher/Dashboard.tsx` |
| Classes + class detail + student detail | T-3.2 | Pending | Placeholder |
| Schedule | T-3.3 | Pending | Placeholder |
| Availability (PUT windows) | T-3.4 | Pending | Placeholder |
| Books CRUD | T-3.5 | Pending | Placeholder |
| Resources CRUD | T-3.6 | Pending | Placeholder |
| Assignments CRUD + submissions grade | T-3.7 | Pending | Placeholder |
| Questions CRUD | T-3.8 | Pending | Placeholder |
| Exams CRUD/publish/detail/attempts | T-3.9 | Pending | Placeholder |
| Attempt grading + publish results | T-3.10 | Pending | Placeholder |
| Report cards CRUD | T-3.11 | Pending | Placeholder |
| Grade review responses | T-3.12 | Pending | Placeholder |
| Class announcements | T-3.13 | Pending | Placeholder |
| Messages (via shared Messenger) | T-3.14 | Implemented but unverified | `components/portal/Messenger.tsx` |
| Settings | T-3.15 | Pending | Placeholder |

## Milestone 4 — Administrator portal

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| All admin sections | A-4.1..A-4.12 | Pending | `components/portal/AdminPortal.tsx` placeholders |

## Milestone 5 — End-to-end integration

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| E2E workflows | E-5.1..E-5.4 | Pending | Not started |

## Milestone 6 — PWA, offline fallback, worker, START/STOP, assets

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| PWA, plates, worker, scripts | M-6.1..M-6.5 | Pending | Not started |

## Milestone 7 — Testing, security, docs, final report

| Requirement | ID | Status | Evidence |
|---|---|---|---|
| Vitest + Playwright tests | T-7.1..T-7.2 | Blocked | Chromium download fails; system Chrome available |
| Remaining docs | T-7.7 | Pending | ARCHITECTURE, DESIGN, DECISIONS, TESTING, ASSETS, SECURITY, DEPLOYMENT |

## Known limitation

- Playwright Chromium download fails; system Chrome at `C:\Program Files\Google\Chrome\Application\chrome.exe`

### Phase 2
PortalShell guards sign-out until hydration (desktop trace lacked logout POST). student-phase2.spec uses registration sessions to avoid redundant logins and shared 429s. Dashboard and onboarding migration present. Pending isolated full run. Next: live inbox.

### Phase 3
app/api/live, PortalShell and client API subscribe to PostgreSQL inbox inserts. Worker adds reminders and opt-in Web Push. Migration required. Delivery unverified, --once skips delivery. Next: rankings and reward races.

### Phase 4
scripts/worker.ts records daily UTC academy ranks with stable ties. Existing transaction locks retained. Pending isolated worker verification. Next: motion.

### Phase 5
AcademyScene uses on-demand reduced motion, snaps lighting and camera, disables low-power MSAA. GPU verification pending. Next: portal popover.

### Phase 6
PortalShell constrains mobile notifications and restores bell focus. Screenshot pending. Next: stream reliability.

### Phase 7
Live stream suspends on hidden tabs and reconnects with refresh. Private responses no-store. Next: integration tests.

### Phase 8
Shared student/teacher message service fixes links and ownership. Read status uses incoming cursor and participant events. Fresh production rerun of live.spec next. Check push in staging only.

### Phase 2–8 verification
npm run typecheck, lint (444 warnings), 59 unit tests, Turbopack build and isolated desktop/mobile 27+27 passed before receipt follow-up. Reviewed cache/bell-{desktop,mobile}.png. Next: inspect cache/last-build.log and last-live.log for follow-up.

### Phase 8 follow-up
Fresh build and expanded live.spec passed on both profiles. Lint 441 warnings, no errors. Visual review found duplicate fallback tabs, dark lighting and absent A1 marker. Removed duplicate tabs, improved night fill and projected six keyboard-accessible gate buttons. Next: verify cache/academy-gates.log and review academy screenshots.

### Phase 8 graphics
Fresh production build and both academy visual checks passed. Verified A1–C2 and all nine destination controls with software WebGL, inspected cache/academy-{court,map}.png. Final lint 441 warnings, zero errors. Next: staging push, real-device graphics, manual accessibility and remaining acceptance checks. No release or real DB migration.

### Rankings and dependency review
Private academy/class ranks and own history in gamification.ts, worker and VirtualAcademy. Scoped Effect 3.22.1 override reduced npm audit high entries from four to three. Prisma remains 6.19.1. Next: verify rank isolation with isolated tests and implement push lifecycle.

### Push controls
PushControl, routes-notifications, migration 030000 add shared role-aware controls, browser permission handling and revoked-session deletion. Pending worker retry and isolated lifecycle checks. Next: worker and subscription test.

### Worker and lifecycle regression
alerts.ts leases pending deliveries with SKIP LOCKED and retries transient failures. Worker purges expired subscriptions. sw.js handles locale and role. scripts/e2e.mjs injects short-lived test keys and only runs --once. Next: verify retry, permission and privacy behavior.

### Activity integrity
StudyActivity migration, streak.ts and academy UI count real Tehran study dates. Removed arbitrary event selection. Resource study requires enrollment and deduplicates per resource/day. Homework writes and XP share transaction. Next: test concurrency and regenerate client.

### Recovery verification
Added loopback and non-overwrite guards plus --keep mode in db-verify-backup. New streak and overlapping submission tests. Next: isolated restore and integration results.

### Academic integrity
Completion locks active enrollment and atomically issues certificates. Serial issuance and explicit supersession in routes-admin-academic. academic.spec tests prerequisite rejection, override, duplicate issuance and public status. Backup --keep passed 66 tables, 390 rows, 7 migrations, triggers and refusal check. Next: consolidated verification.

### Verification start
TypeScript passed. Corrected implicit certificate identity type flagged by lint. Added passage mode attribute and exact Standard/Cinematic checks. Next: resume lint, unit, build, E2E and visual checks.

### Integration
Typecheck and Turbopack passed, lint 454 warnings and no errors. 61 unit tests passed. Chrome WebGL2 reports Intel Iris Xe via D3D11. E2E running. Next: GPU modes and bilingual axe checks.

### Worker test
Added opt-in isolated worker verification using Vitest stubbed transport and real PostgreSQL in tests/integration. Next: check desktop/mobile logs, run FP_WORKER_CHECK and gallery.

### Push timing
Isolated test found timestamp vs timestamptz boundary in alerts.ts on Asia/Tehran database. Made UTC explicit. Next: repeat mocked delivery test on a fresh isolated database.

### Integration results
54/54 Playwright passed on desktop and mobile, including certificate lifecycle, prerequisites, homework races and push subscription controls. Separate worker-only test passed after explicit UTC comparisons, no external delivery. Deployment, security and testing guides updated. Next: review cache/final-gallery.log and axe artifacts.

### A11y and messaging
Nine gallery/graphics checks passed, 70 route screenshots, axe clean for sampled pages. Six 320px bilingual portal keyboard flows passed. Intel Iris Xe callback cadence Standard 44.7, Cinematic 23.4 per second. Fixed GROUP and SUPPORT labels and added local recording/preview in VoiceDraft, Messenger and Inbox. Next: permission denial, simulated audio and access checks on fresh build.

### Voice validation
Recording, local preview, send and playback worked on both profiles. Final guest assertion expected 401 but file service intentionally returns 404. Test now checks matching missing-file behavior plus unrelated learner refusal. File route excludes runtime uploads from tracing after build flagged 543 cache files. Next: fresh upload and voice verification.

### Accessible audio
Voice tests passed on both profiles for simulated permission, send, playback, anonymous and nonmember refusal. Upload trace reduced from 1403 to 190 files, no cache or public assets. Lint prompted visible transcript guidance and captions from optional sender text. Next: verify WebVTT cues and rerun affected checks.

### Final local verification
VoiceDraft now uses temporary WebVTT object URLs. Both voice profiles passed after reload and role isolation checks (cache/voice-vtt.log). Final build with TypeScript passed and lint had 458 warnings, no errors. Full suite and subsequent targeted results in ACCEPTANCE.md. No live push, production changes, commit or deployment. Next: authorized HTTPS delivery test, physical mobile/microphone and screen-reader testing, deployment backup policy and approval for breaking deepmerge-ts fix. Preserve isolated drill artifacts.

### Public forms verification — 2026-12-30
The original Playwright snapshots showed "Submit" on all three English forms. The case-sensitive lowercase pattern missed it. Tests now target the exact label and scope validation alerts to the form to exclude the Next.js route announcer.

Fresh Next.js production build of2tGxgZsbGUeDWCanYmU passed TypeScript and generated 10/10 pages (build portion of cache/resume-forms.log). After the test-only alert selector correction, the isolated runner reused this build. Contact, consultation and placement appointment passed 3/3 desktop and 3/3 Pixel 7 emulation (cache/resume-final.log). Each case verified HTTP 400 with a visible alert, corrected submission returning 201, exact success text, hidden form input and cleared alert. Prisma matched the returned ID, full name, mobile and NEW status in separate local fp_check databases.

Static audit found registered handlers for 114 literal/template client calls and checked dynamic admin, messaging, student and teacher paths, including the loop registering push subscriptions. No missing endpoint identified in that scope. Registration alone does not verify behavior. All three lead POST routes are registered twice. register.ts loads routes-auth.ts first and matchRoute returns the first match. The later routes-public.ts definitions differ in validation, rate limits and response status. Both sets preserved pending consolidation.

## v1.0 review · 2026-12-30

Preserved the existing working tree and checked the local route handler guide. No commit, push, merge, production database operation, delivery or deployment. Local PostgreSQL was already running. New test databases used unique fp_check names. The backup drill used --keep. Protect cache files, database snapshots and traces.

### Implementation

- Moved the active lead handlers from routes-auth.ts to routes-public.ts and removed the shadowed versions. Retained Zod validation, digit normalization, HTTP 201 and audit actions. tests/registry.test.ts checks route uniqueness and actual first-match dispatch.
- Fixed the Finder link overlay caught by a real B1 click, copy failure feedback and bilingual labels. Corrected the portal gallery wait for the actual .spin class. Added class meeting URL management, suppressed reserved demo links, gated local demo notices and removed seed password logging.
- Unified enrollment prerequisites, protected completed enrollments, made group removal atomic, linked registration approval to the invoice transaction and enabled approved service completion. Added invoice cancellation UI, locked discount updates and removed duplicate finance audit writes. Tests check one payment on retry, one audit per operation, reversal, adjustment, full discount, overpayment refusal and repeat cancellation.
- Isolated unpublished results from roadmap averages, achievements and pass XP. Credit is based on percentage. The worker releases scheduled results. Concurrent publication checks one ledger entry. New CLI first-admin provisioning passed target mismatch, creation and duplicate refusal on an empty migrated local database.
- Initial E2E exposed a shared IP limit and a 13,324-second retry interval. Fixed UTC conversion in lib/api/core.ts and gave independent test clients separate reserved proxy addresses. A regression checks attempts 30 and 31 plus expiry. Mobile sign-in reached the success state before browser navigation and now awaits the document transition. No production limit was raised.

### Evidence

Build 5hGqSEaQ7oxqZZYLuWHi6 in cache/v1-release-build.log. Unit tests 64/64 in cache/v1-final-unit.log. Two worker integration cases in cache/v1-workers.log. Biome 0 errors, 454 warnings and 193 infos in cache/v1-quality.log. Backup matched 66 tables, 390 rows and 7 migrations including trigger checks and non-empty refusal in cache/v1-backup.log. Full and omit-dev audits each returned three high entries, no critical. No Prisma upgrade. Earlier screenshots and simulated voice evidence in cache/v1-visual.log and cache/v1-voice-mobile.log. Finder passed in cache/v1-finder.log. Curated teacher materials are under docs/screenshots/v1 and docs/RELEASE-1.0.md.

### Final local decision

Ready for a supervised teacher demonstration on synthetic data. No production sign-off. Standalone typecheck passed (cache/v1-type-final.log). The corrected release run passed 32 desktop and 32 emulated Pixel 7 cases (cache/v1-release-e2e.log). The registry contained 197 unique method/path pairs. The gallery covered 23 public and 46 portal views. Refreshed all portal captures and dashboard axe checks after correcting a stale spinner selector. Two persistent progress indicators were onboarding and XP bars with aria-valuenow. The corrected student gallery passed separately (cache/v1-student-gallery.log). The admin and teacher galleries and three bilingual keyboard cases passed in cache/v1-portal-gallery.log. The earlier failed Finder case was corrected and passed separately. The eight review screenshots exclude traces, credentials and real student records.

Next gate is a private staging rehearsal using docs/DEPLOYMENT.md. First verify dependency isolation, TLS, restricted operator access and the backup/rollback plan. Leave live push disabled until authorized. Physical devices, real microphone, screen readers, sustained graphics performance, content approval and child privacy controls remain open. See docs/ACCEPTANCE.md for coverage boundaries.

## Neon staging · 2026-12-30

Both direct and pooled endpoints reached PostgreSQL 18.7. Confirmed zero objects in public before prisma migrate deploy over the direct connection. All seven migration checksums matched local SQL, all finished, none rolled back. Prisma status was current. Verified 67 public tables including _prisma_migrations, both notification triggers and 66 pooled Prisma model counts with zero application rows. No reset, drop, seed or account provisioning.

Read-only migrate diff reported two differences. PushDevice.sessionId and StudyActivity.userId have ON UPDATE NO ACTION in the shipped SQL while the Prisma relations default to CASCADE. Both use ON DELETE CASCADE. No corrective DDL or schema edits. Review before changing parent IDs or generating further migrations.

The existing local production build with Neon returned 200 for both homepages, public health (database up), bootstrap and courses (empty), and 401 for a guest student summary. Verified a direct LISTEN subscription across statements without sending a notification. Added DIRECT_URL to ignored .env.staging and a fallback in app/api/live/route.ts. The listener edit was linted separately and was not in the existing build. Authenticated inbox delivery remains untested. Local .env unchanged. No commit, push or deployment. Next follow the Neon staging steps in DEPLOYMENT.md.

## Render staging preparation
Reviewed the direct listener fallback and added render.yaml for manual web and worker releases with a persistent upload disk. Validated the blueprint against Render's JSON schema. No services provisioned, deployment started or Neon data accessed during this step. See DEPLOYMENT.md for protected settings, commands and ingress requirements.
