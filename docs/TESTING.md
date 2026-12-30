# Reproducing acceptance

Current evidence and run boundaries are in [v1.0 acceptance](ACCEPTANCE.md). Counts in the older sections below describe earlier snapshots.

## v1.0 verification commands

Use a local PowerShell window in the repository root. Reserve port 3187 and avoid concurrent builds. The E2E runner creates fresh loopback databases and test VAPID keys. It does not send push. The tests use demo seed defaults. Avoid exporting production or custom seed variables to the test process.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
node scripts/e2e.mjs --project=desktop --worker-only
node scripts/e2e.mjs --built
$env:GALLERY = "cache/review-run"
node scripts/e2e.mjs --built --project=desktop --config=tests/visual/gallery.config.ts
node scripts/e2e.mjs --built --project=mobile --config=tests/visual/gallery.config.ts voice.spec.ts
node --env-file=.env scripts/db-verify-backup.mjs --keep
npm.cmd audit
npm.cmd audit --omit=dev
```

The worker-only command builds the application before the browser runs. Both audits return a nonzero exit while the dependency advisory is present. Retain reports locally. Treat traces as sensitive because they may contain cookies or form values.

## Lint (repo-local, pinned)

`@biomejs/biome@2.6.12` is a pinned devDependency. Run `npm run lint`; it runs `biome lint app components scripts tests lib content proxy.ts` and exits 0 when there are no errors. `biome.json` enables the Tailwind CSS directive parser. Do not rely on an external `cache/qa` install.

Resolved in this pass: all 26 errors, 43 unused imports, 8 optional-chain simplifications, 1 `instanceof Array` check, 18 explicit `any` casts/types, 8 unused variables, 6 unused parameters, 1 `<img>` converted to `next/image`, and dead code. Remaining warnings are categorized and reviewed:

| Warning category | Count | Disposition |
|---|---:|---|
| `lint/style/noNonNullAssertion` | 416 | Mostly `user!.id` / `session!.id` in API handlers after `requireApiUser` role checks, plus tests and seed. Authorization is still enforced server-side; removing every assertion would be a broad refactor outside this phase. |
| `lint/complexity/noImportantStyles` | 7 | Intentional `!important` in `prefers-reduced-motion` and `@media print` rules. |
| `lint/style/noDescendingSpecificity` | 1 | Existing shared `.admin-table` selector ordering; low risk, left for a dedicated CSS pass. |
| `lint/*` infos | 141 | Style suggestions such as `Math.pow`/template-literal hints and minor formatting preferences; no correctness impact. |

Targeted inline `biome-ignore` comments are used only where the rule is a false positive or no real alternative exists: Three.js mesh/group pointer handlers (not DOM elements), user-recorded audio with no caption source, native `<dialog>` backdrop click (Escape and focus trapping are native), the loosely typed API JSON `Rec` envelope, and the intentional `nonce` reload trigger in `useApi`. There are no file-level or global rule suppressions.

## Unit tests

Run `npm run typecheck` and `npm test`. Vitest covers validation, passwords, exams, placement and finance (50 tests in 5 files).

## End-to-end tests

`npm run test:e2e` builds with the default Next bundler and runs Chrome desktop and Pixel 7 emulation. Each project creates a unique isolated `fp_check_*` database on local Postgres and a private upload root. The runner migrates, seeds synthetic examples and runs the expiry worker once before browser execution. Close any process using localhost:3187 first. The suite expects standard demo credentials. Use `-- --webpack` to switch bundlers or `-- --built` only with a current build for this origin. Playwright failure traces can contain cookies and reset links; keep them private. Test databases are retained to avoid deleting data.

E2E files: acceptance, academic, auth, portal, reassignment, seats, speaking and workflows. `tests/e2e/acceptance.spec.ts` now also checks the nonce-based page CSP, the base API CSP and absence of page errors. `tests/e2e/academic.spec.ts` covers admin prerequisites, language/level edits and enrollment completion; `tests/e2e/reassignment.spec.ts` also checks the former/new teacher publish rule.

## Backup and restore verification

The embedded PostgreSQL build contains only server binaries (no `pg_dump`/`pg_restore`). Backup and restore are implemented in Node with `pg`:

- `node --env-file=.env scripts/db-backup.mjs [--output backups/file.json]` reads all application tables as JSON rows (`row_to_json`) plus applied migration names/checksums. The file contains personal data and must be stored encrypted and private.
- `CONFIRM_RESTORE_DB=<database> node --env-file=.env scripts/db-restore.mjs <backup.json>` restores into a migrated database. The target must match `CONFIRM_RESTORE_DB`; the default `ferasat_pajouh` database is refused unless `ALLOW_DEMO_DATABASE_RESTORE=yes`; a non-empty target is refused unless `RESTORE_ALLOW_OVERWRITE=yes`. Inserts run in one transaction with foreign-key ordering, and row counts are checked before commit.
- `node --env-file=.env scripts/db-verify-backup.mjs` creates two unique `fp_check_bk_*` databases, migrates/seeds the source, backs it up, restores into the empty target, compares every table row count and MD5 content digest plus migration history, checks that a non-empty target is refused, then drops only the two databases it created unless --keep is used. Use --keep for non-destructive drills.

Verified result: 66 tables, 390 rows, 7 migrations matched exactly; non-empty target refusal passed. Never point verification at real user data.

## Visual and accessibility

The visual suite needs a migrated, seeded `fp_check_*` database, `DATABASE_URL` on 127.0.0.1, `APP_URL` and `E2E_BASE_URL` both `http://localhost:3187`, `E2E_SERVER_COMMAND` set to `npm run start -- -p 3187 -H 127.0.0.1`, and `GALLERY` pointing to an empty directory under `cache`. Run `npx playwright test -c tests/visual/gallery.config.ts --project=desktop --output=cache/gallery-output`. The harness rotates widths and languages, checks document overflow, records navigation metrics, captures a viewport per route and audits selected pages with axe.

Against [WCAG 2.2](https://www.w3.org/TR/WCAG22/), automated results only cover selected tags and page states. Manual gates include keyboard traversal at zoom, touch targets, focus after errors, assistive technology in both languages, motion settings, voice alternatives, transcripts, non-color cues, timers and device permission denial. No blanket AA certification.

## Live inbox

Run npm run test:e2e -- live.spec.ts on isolated databases. The runner seeds and sweeps once. The test rejects non-loopback or non-fp_check_ targets, verifies guest stream refusal, invalid subscription rejection, authenticated refresh, keyboard focus and the notification layout on both profiles. No external push is required.

## Worker, graphics and recovery verification

- Use npm run test:e2e -- --project=desktop --worker-only --built for the isolated PostgreSQL worker test with a simulated Web Push transport. It covers concurrent leasing, delivery retry, dead endpoint removal and duplicate reminders. No real push service is contacted.
- Run npm run test:e2e -- --project=desktop --config=tests/visual/gallery.config.ts for screenshots, axe and graphics. The browser reports the WebGL renderer and requestAnimationFrame callback cadence. This is not a GPU frame-time benchmark.
- npm run db:verify-backup -- --keep retains its isolated databases and generated backup. Restrict access to those artifacts. Verification refuses non-loopback hosts and disables overwrite. Check separate encrypted file storage and off-site recovery in staging.

Additional visual tests exercise bilingual keyboard navigation with reduced motion and a simulated Chrome microphone. Camera and real microphone access are unnecessary. For both voice profiles use npm run test:e2e -- --config=tests/visual/gallery.config.ts voice.spec.ts. The --worker-only flag explicitly selects the worker test instead of browser tests.
