# Ferasat Pajouh v1.0 acceptance review

This file records what was verified by running checks, what was only reviewed in source, and what remains incomplete. It supersedes the milestone labels in the historical part of [PROGRESS.md](PROGRESS.md). `PLAN.md` is a historical Phase 1 snapshot; the repository never contained a 13-milestone PLAN, so the 13 milestones below are reconstructed from `MASTER_PROMPT.md` and the portal milestones in `PROGRESS.md`.

## v1.0 release candidate · 2026-12-30

The current review covers local synthetic data only. The older tables below are a coverage inventory. The release evidence here supersedes historical counts and duplicate-route notes.

| Requirement area | Evidence and limits |
|---|---|
| Public pages, §9 | The three lead forms now belong to routes-public.ts. The active schemas, normalization, 12-per-hour limits, 201 responses and audit events were preserved. The registry test loads every route and checks first-match ownership. The Finder regression clicks B1 in RTL and LTR, verifies phone and SMS links without activating them, denies clipboard access and checks the manual fallback. The portal and lead forms use PostgreSQL. The homepage desk remains browser-local. |
| Identity and administration, §§10–14 | The CLI refused the wrong database, created one first admin and refused a repeat on an isolated database. No bootstrap HTTP endpoint exists. Login throttling uses a single UTC database clock. Approval now checks the requested course and prerequisites, records exceptions, allocates a seat, joins class chat and creates an optional invoice within the same transaction. A completed enrollment cannot be reused. Withdrawal removes group membership atomically. Service requests can advance from approved to done. |
| Evaluation and learning, §§15–16, 19–21 | Manual and scheduled grades are filtered from progress and pass rewards until visible. Pass rewards use percentage scores. The roadmap uses the most recently enrolled active language and counts passed levels in that language. The skill tree uses CEFR order. Course-specific prerequisites are authoritative at enrollment. Full adaptive exams, interrupted attempts, personalized missions, reward inventory and every teacher grading path still lack comprehensive browser coverage. |
| Finance and communication, §§17–18 | Invoice creation and payment notices are transactional. Payment, adjustment, reversal and cancellation write one audit entry each. A discount locks its invoice and updates stored status. In-person payment records only. Push delivery is simulated. Storage quotas, content scanning and deployment-specific retention remain open. |
| Presentation, §§22–26 | The passage has six CEFR vaults and the academy has an interactive court and map. The avatar uses procedural geometry. Ready-made character assets and physical device sign-off remain outstanding. Browser animation callbacks are not GPU frame times. Keyboard and axe checks sample specific states and cannot certify WCAG conformance. |
| Security, §27 | Full and omit-dev audits each returned three high entries and zero critical. The installed omit-dev tree includes Prisma CLI via the optional peer. See [SECURITY.md](SECURITY.md). No breaking upgrade applied. The isolated backup matched 66 tables, 390 rows and 7 migrations, checked two lifecycle triggers and refused overwrite. Upload restoration is separate. |

### Release checks

- 69 route/viewport captures across the review, comprising 23 public and 46 authenticated views. No document overflow was detected at the sampled widths. The portal screenshots were refreshed after correcting the loading selector. The final gallery waits for content and distinguishes determinate onboarding/XP indicators from loading spinners. Five gallery axe samples returned no violations. Three additional bilingual dashboard tests passed keyboard navigation, focus restoration, reduced motion, reflow at 320 px and axe. The public gallery, graphics and simulated voice checks preceded the final build. Portal, accessibility and Finder results include targeted reruns on the final build.

- 32/32 desktop and 32/32 Pixel 7 emulation cases passed on separate local databases. These include all six lead submissions, password reset and revocation, throttling and expiry, seat contention, registration approval, linked invoice, withdrawal, service completion, grading, unpublished result isolation, certificate lifecycle and finance corrections.
- 197 unique registered method/path pairs were loaded. No duplicate or shadowed registration was found. This is a server-side count, distinct from the earlier client call-site inventory. It does not prove every endpoint's behavior.
- Standalone TypeScript passed. Biome checked 215 files with zero errors, 454 warnings and 193 infos. Both PostgreSQL integration tests passed with simulated delivery, including concurrent pass reward publication.

The fresh Next.js production build `5hGqSEaQ7oxqZZYLuWHi6` compiled and generated 10/10 pages. Vitest passed 64 tests. The Finder test passed on this build. Earlier in this review, the same passage and academy code passed the two academy and three graphics checks. Chrome reported ANGLE Intel Iris Xe D3D11 and 59.1 Standard / 21.9 Cinematic animation callbacks per second over 30 intervals. Cinematic is below the target on this run. Both simulated voice profiles passed. No live delivery, physical microphone, physical phone or screen reader was exercised.

## Historical integration results

- TypeScript, unit tests (61), Turbopack build and isolated desktop/mobile E2E (27 each) passed. This full run preceded the added voice recorder and upload tracing fix. Later targeted verification on a fresh production build passed voice capture, microphone refusal, sender-provided WebVTT, playback, guest and unrelated-account refusal on both profiles. Simulated microphone only. Final lint reported 458 warnings and zero errors. Runtime uploads were excluded from tracing. The upload route trace fell from 1,403 to 190 files with zero cache paths.
- The worker-only test used PostgreSQL and a simulated transport to exercise concurrent delivery, backoff, 410 removal and duplicate reminders. The browser subscription tests used ephemeral test keys. No real push was delivered.
- The backup drill with --keep matched 66 tables, 390 rows and 7 migrations, checked notification triggers and refused overwrite. Upload files require separate backups.
- Nine visual cases passed. The gallery covered 70 route/viewport pairs. Five axe scans reported no violations. Three additional keyboard tests checked all three portal dashboards in both languages at 320px with reduced motion, focus return and axe. These are sampled automated checks.
- Chrome reported Intel Iris Xe via D3D11. Standard and Cinematic reached ready with 44.7 and 23.4 browser animation callbacks per second respectively over 30 intervals. These are local observations, not GPU frame-time measurements. Light fallback and six gate labels were verified. See cache/review-screens and cache/final-gallery.log.

## Phase 1 results

| Check | Command | Result |
|---|---|---|
| TypeScript | `npm run typecheck` | Pass |
| Lint (pinned repo-local) | `npm run lint` | Biome 2.6.12; 191 files: 0 errors, 424 warnings, 141 infos |
| Unit tests | `npm test` | 50 passed (5 files) |
| Default build (Turbopack) | `npm run build` | Pass |
| Alternative build (Webpack) | `node node_modules/next/dist/bin/next build --webpack` | Pass |
| Desktop E2E | `npm run test:e2e -- --built` | 21 passed |
| Mobile E2E (Pixel 7) | same run | 21 passed |
| Backup/restore verification | `node --env-file=.env scripts/db-verify-backup.mjs` | Pass; 64 tables, 390 rows, 3 migrations matched; non-empty target refused; isolated DBs dropped |
| Admin visual route audit | gallery config, `-g "inspect admin"` | Passed in the earlier acceptance pass; not re-run after CSP change |
| Graphics/gallery visual suites | gallery config | Passed in the earlier acceptance pass; not re-run after CSP change |

E2E uses fresh `fp_check_*` databases per profile, with uploads in `cache/fp_check_*`. Retained test databases are intentional for diagnosis. Backup verification creates and then drops its own `fp_check_bk_*` databases.

### Remaining lint warnings

- 416 `lint/style/noNonNullAssertion`: mostly `user!.id` and `session!.id` in API handlers after `requireApiUser` role checks, plus tests and seed. Server-side authorization is unchanged; removing all assertions would be a broad refactor.
- 7 `lint/complexity/noImportantStyles`: intentional reduced-motion and print rules in `app/globals.css`.
- 1 `lint/style/noDescendingSpecificity`: shared `.admin-table` selector ordering; low-risk CSS note.
- 141 informational suggestions (e.g. `Math.pow`, template literals). No unresolved genuine lint errors.

### Changes verified in this pass

- **Repo-local lint**: `@biomejs/biome` 2.6.12 pinned in `devDependencies`; `npm run lint` runs against `app components scripts tests lib content proxy.ts`. Fixed all 26 errors and reduced warnings from 511 to 424 and infos from 144 to 141. Fixes included: control-character regex replaced with `\p{Cc}`, stable React keys, `fieldset` for button groups, `useCallback`-stable `T`, `next/image` for gallery plates, removal of `dangerouslySetInnerHTML` from JSON-LD, removal of dead code and 43 unused imports, real types instead of 18 `any` usages. Targeted `biome-ignore` comments are limited to non-DOM Three.js handlers, user-recorded audio without captions, native dialog backdrop clicks, the generic API JSON envelope and the intentional reload trigger.
- **CSP**: new `proxy.ts` generates a per-request nonce and sends a full CSP (`script-src 'self' 'nonce-…' 'strict-dynamic'`, no `'unsafe-inline'` for scripts; `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`; `img-src`/`media-src` limited to self/data/blob as needed). Both root layouts call `connection()` for dynamic rendering and `CourseJsonLd` receives the request nonce. `next.config.ts` keeps the base CSP for API responses. New E2E test verifies the policy and checks page load errors.
- **Sessions**: `clearSessionCookie` now uses the same `Secure` flag as `setSessionCookie` in production.
- **Historical Prisma review**. Prisma CLI moved to development dependencies. The previous claim that a dry-run package count proved its exclusion was unsupported. See the current inventory in SECURITY.md.
- **Backup and restore**: new `scripts/db-backup.mjs`, `db-restore.mjs`, `db-verify-backup.mjs`, `db-backup-lib.mjs`. Logical JSON row backup using `row_to_json`/`json_populate_recordset` and Prisma migrations for schema. Restore requires `CONFIRM_RESTORE_DB`, refuses the default demo database and refuses non-empty targets without override. Verified end to end on isolated databases.
- **Earlier pass changes retained**: teacher exam ownership after class reassignment (`ownExam`), messaging attachment ownership for all roles, admin academic management (prerequisites, sessions, enrollments, languages, levels), and their regression tests.

## 13-milestone audit

Status values: **Fully implemented and verified**, **Implemented but insufficiently tested**, **Partially implemented**, **Missing**, **Blocked by an external requirement**.

| # | Milestone | Status | Evidence and gaps |
|---|---|---|---|
| 1 | Foundation, architecture, documentation, bilingual shell | Fully implemented and verified | Two root layouts (fa RTL, en LTR), Prisma/PostgreSQL migrations, local assets, docs. Typecheck, both builds, 50 unit tests, 42 E2E tests and pinned lint pass. Historical PLAN/REQUIREMENTS gaps are explained in PROGRESS and this file. |
| 2 | Public website and public forms | Implemented but insufficiently tested | All listed public routes resolve through `components/public/dispatch.tsx`; gallery covers 22 public pages in both languages at rotating widths, overflow 0 and axe 0 on selected pages. Consultation, contact, placement appointment and registration forms have real endpoints. English contact, consultation and placement appointment E2E passed 6/6 across desktop and Pixel 7 emulation, including validation, retry, success text and database persistence. The duplicate registrations were removed during v1.0 review. Testimonials stay unpublished because no authentic content exists (intended). Teacher profiles stay empty until approved (intended). |
| 3 | Authentication, sessions, account security, password recovery | Fully implemented and verified | E2E auth suite (8 tests) covers registration, login by mobile/Persian national ID, uniform login errors, locale aliases, logout and guest redirects. Recovery workflow E2E covers admin approval, one-use token under concurrency and session revocation. Recovery approval and private summary tests also run for both profiles. |
| 4 | Student portal | Partially implemented | Every student nav section renders and is captured by the gallery; E2E covers dashboard, exam runner, assignment submission, speaking upload, report review data and notifications API. Persistent dashboard controls and resumable six-step onboarding passed desktop and mobile regression. Gamification remains in the virtual academy. |
| 5 | Teacher portal | Implemented but insufficiently tested | All nav sections and detail routes exist. E2E covers quiz creation/publish, assignment creation and grading with student feedback, speaking manual grade and result publication, and loss of access after reassignment (including new-teacher publish). Not individually E2E tested: availability editing, book/resource CRUD, report-card creation, review responses, announcements, class quiz UI flows. |
| 6 | Administrator portal | Implemented but insufficiently tested | All 15 nav sections are real `Records` screens; gallery inspects all 15 routes. E2E covers classroom persistence, enrollment completion, prerequisites, language/level edit, concurrent payment retry and recovery approval. Not individually E2E tested: most requests/leads transitions, user creation/suspension/password reset, announcements, surveys, gamification CRUD, notification sending, audit export, settings save. |
| 7 | Academic management, scheduling, enrollment | Implemented but insufficiently tested | Schema, services and admin UI cover terms, classrooms, courses, classes, books, prerequisites, capacity with row lock, sessions (auto-schedule and manual), conflict detection with authorized override fields, enrollment drop/complete, progression and certificates. Verified: capacity concurrency, classroom/course persistence, prerequisite storage, enrollment completion, reassignment. Prerequisite rejection and authorized exception verified. Scheduling overrides need more coverage. |
| 8 | Examination engine | Implemented but insufficiently tested | Question types (MCQ, MULTI, TRUE_FALSE, MATCHING, FILL_BLANK, SHORT_ANSWER, ESSAY, SPEAKING), fixed/randomized/adaptive modes, availability windows, server timers, answer autosave, flags, integrity events, attempt recovery, expiry worker, manual grading, result publication, answer-key protection and speaking file protection exist. Unit tests cover grading, question selection and adaptive stepping. E2E covers quiz start/save/submit/pass, speaking privacy + manual publish, reassignment. Not verified in a real browser: adaptive/randomized full flows, listening audio playback, expiry auto-submit via worker, network-interruption recovery. Real-device microphone recording is NOT verified. |
| 9 | Homework, resources and file protection | Implemented but insufficiently tested | E2E verifies assignment submit → teacher grade → student feedback and private speaking audio access. Uploads use size limit, MIME allowlist, magic-byte sniffing, random stored names and `private, no-store` delivery. Not E2E tested: resource uploader via UI, book CRUD, assignment attachment upload, rejected file-type/size responses. |
| 10 | Financial system | Implemented but insufficiently tested | Integer Rial arithmetic, invoice state unit tests (5), concurrent idempotent payment E2E, discount/reversal/adjustment/cancel services with row locks and audit logs. CSV export content still needs review. See the release results above for transaction coverage. No online gateway (excluded by design). |
| 11 | Communication, notifications, surveys | Partially implemented | Messaging (class groups, teacher/student/admin conversations), file/audio attachments, unread counts and read timestamps, support tickets, in-app notifications, announcements, surveys and notification preferences are implemented. PostgreSQL notifications trigger authenticated SSE refresh. Worker reminders cover scheduled classes, published class exams and assignments. Browser push needs VAPID configuration and a staging delivery test. |
| 12 | Report cards, certificates, gamification, personalized learning | Partially implemented | Report cards (four skills + review workflow), certificates with unique verification code, version/reissue/revoke, print layout, public verification, XP/level/coin ledgers, missions, achievements, shop, chests, inventory, avatar customization, leaderboards, privacy display names and rule-based roadmap/skill tree exist. Worker writes daily UTC academy snapshots. Class snapshots and personal history are implemented. The class panel uses the first active enrollment. E2E covers anonymous rankings, study activity and certificate issuance, public status, revocation and supersession. Reward shop and roadmap need broader regression coverage. |
| 13 | 3D passage, virtual academy, PWA, accessibility, localization, performance, security | Partially implemented | Lightweight no-WebGL fallback and Standard passage render are verified by `graphics.spec.ts` (synthetic headless Chrome; ~59 animation callbacks/sec recorded, not a real-GPU benchmark); 18 plates exist and were reviewed earlier. Gallery renders `/virtual-academy` and public/portal routes at 360–1920 px. PWA manifest, service worker and anonymous language-specific offline fallback pass E2E. Locale routes, RTL/LTR, Jalali dates, localized numbers/errors and themes exist. Nonce-based script CSP is implemented and tested. Backup/restore verified on isolated DB. Remaining gaps include physical mobile testing, screen readers, zoom, transcripts, external push delivery, three high dependency entries and inline style CSP. |

## Security findings

- Both full and production-only npm audit now list three high entries for one unresolved deepmerge-ts advisory through Prisma tooling. The scoped Effect override resolved the other two advisory IDs. See SECURITY.md. No major upgrades were applied.
- Verified from earlier work: stricter same-origin check, JSON content-type enforcement, streaming body cap, fail-closed rate limiter (503 when the limiter store fails), redacted teacher student-record fields, admin class reassignment updating class chat membership, and attachment ownership for all roles.
- New in this pass: nonce-based script CSP with `strict-dynamic` and no script `'unsafe-inline'`, `clearSessionCookie` aligned with the Secure cookie flag, file-name sanitizer uses Unicode control-character class, and audited backup/restore safety guards.
- Residual documented risks (SECURITY.md): `style-src 'unsafe-inline'` required by inline style attributes; no local `upgrade-insecure-requests`/HSTS (set at TLS proxy); shared local rate-limit bucket without `TRUST_PROXY`; storage quota/malware scanning absent; production encrypted backup/offsite/PITR and restore drill not performed; child-privacy legal process pending owner approval.

## External and real-device checks still required

1. Physical microphone capture for exams and messages. Permission-denied fallback was exercised with simulated chat input only.
2. Live browser push registration and delivery using authorized staging VAPID keys and HTTPS.
3. Sustained GPU frame-time and memory profiling on physical devices; manual visual review of all eight passage stops and the virtual academy 3D scenes.
4. Manual accessibility checks with assistive technology in Persian and English, keyboard-only traversal, zoom/reflow and reduced motion.
5. Production deployment review: HTTPS origin, `TRUST_PROXY`, HSTS/`upgrade-insecure-requests`, secret injection, production encrypted backup/offsite copies and restore drill, dependency upgrade approval.
6. Confirm final visual sign-off on supported physical devices.

## Working tree state

No commit, push, merge or deployment was performed. All recovery changes remain uncommitted in the working tree alongside the earlier uncommitted work. Test artifacts are under `cache/` (ignored) and `test-results/` (ignored). Backups are written under `backups/` (ignored) and must be stored encrypted.

### Academy follow-up
Two desktop visual cases passed after the final production build, covering the fallback map without WebGL and the reduced-motion court with software WebGL. The latter asserts six CEFR labels and nine destination controls. Reviewed cache/academy-court.png, cache/academy-map.png and cache/bell-{desktop,mobile}.png. See the historical integration results for the subsequent hardware-backed rendering checks. Avatar interaction remains a manual gate.
