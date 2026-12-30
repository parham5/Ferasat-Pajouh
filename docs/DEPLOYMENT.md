# Release checklist

## Neon staging · 2026-12-30

Staging has all seven migrations. Do not initialize, reset or seed it. The ignored root file `.env.staging` contains the pooled `DATABASE_URL` and direct `DIRECT_URL`. Keep both private. Next does not automatically select this file. For a local staging smoke check after building, use `node --env-file=.env.staging node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3207` in a shell without existing database overrides. Use read-only checks. Leave the local launcher on its normal environment.

Prisma 6 reads DATABASE_URL from the schema. For future reviewed migrations inject the direct connection as DATABASE_URL for the migration process only. No schema edit is needed. Both endpoints must identify the same branch and database. Do not use a transaction pool for [LISTEN](https://neon.com/docs/connect/connection-pooling).

1. Reserve the canonical Netlify HTTPS origin. Use the Render configuration below from the same revision.
2. Set Netlify's FERASAT_SERVICE_ORIGIN to the Render HTTPS origin, APP_URL to the canonical site origin on both hosts and pooled DATABASE_URL in Netlify Functions. Keep DIRECT_URL off Netlify. Use the existing build configuration. Verify health, session isolation, authenticated files and live refresh before opening access. The empty database contains no login accounts. Provision an administrator separately only when authorized.
3. Before any future schema reconciliation, review the two foreign keys documented in PROGRESS.md. Do not use db push to resolve the difference automatically.

## Render staging

After cost and deployment approval, select the repository's [render.yaml](../render.yaml) on main in Render Blueprints. Applying it provisions two paid Starter services and a 1 GB disk. Automatic Git deploys are off. Initial provisioning can still start both processes, including worker writes. Use one instance per service. Confirm the region near Neon before provisioning.

| Service | Build | Start |
|---|---|---|
| Web | `npm ci --include=dev && npx --no-install prisma generate && npm run build` | `npm start -- --hostname 0.0.0.0 --port $PORT` |
| Worker | `npm ci --include=dev && npx --no-install prisma generate` | `npm run worker` |

- Both use `NODE_VERSION=24`, `NODE_ENV=production` and a separately supplied pooled Neon `DATABASE_URL`. Render supplies `PORT` for the web process. Keep dev dependencies installed for Prisma and tsx.
- Web only requires the unpooled Neon `DIRECT_URL` for LISTEN and `APP_URL` set to the canonical Netlify HTTPS origin without a trailing slash. The blueprint sets `FERASAT_SHORT_STREAM=1` and `UPLOAD_DIR=/var/data/ferasat/uploads` on the disk mounted at `/var/data/ferasat`. Back up this directory separately. The worker needs no disk.
- Leave `NETLIFY`, `FERASAT_SERVICE_ORIGIN`, seed variables, insecure-cookie overrides and VAPID settings unset on Render. No migration or seed command is part of this blueprint. The health path is `/api/v1/public/health`. The blueprint does not enforce ingress filtering. Configure the restrictions below separately, allowing Render health probes.

## Netlify with a persistent service

Netlify runs the dynamic Next.js web app and Prisma-backed API with the [Next.js adapter](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/). A second Node process host runs the same revision for file requests and the live stream, plus a supervised background worker. These processes can share one small persistent server. PostgreSQL may run on that server if access, backups and TLS are managed. Netlify Functions have [ephemeral runtimes](https://docs.netlify.com/build/functions/overview/). Local files and a continuous worker cannot depend on a function instance surviving.

1. Use the existing Neon staging database above. Never point a deploy preview at a live database. Skip the demo seed. Configure a limited database connection budget for serverless traffic. The listener needs a session-capable connection.
2. Deploy this revision on the persistent host with Node 24, `npm ci`, `npx --no-install prisma generate` and `npm run build`. Leave `NETLIFY` and `FERASAT_SERVICE_ORIGIN` unset there. Supervise `npm start` and one `npm run worker` process. Supply private `DATABASE_URL`, absolute durable `UPLOAD_DIR` outside the web root, `FERASAT_SHORT_STREAM=1` and `APP_URL` equal to the canonical Netlify HTTPS origin. Give the worker its own protected environment. Leave VAPID unset until approved.
3. Give this service a separate HTTPS origin. Limit ingress to the exact paths `/api/live`, `/api/files` and `/api/files/<id>`. Forward cookies, original Origin and request bodies intact, disable buffering and caching, and verify response streaming. The short stream reconnects after 18 seconds to allow for [proxy timeouts](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/). Do not trust unverified forwarding headers. Keep the service on the same release as the site.
4. Sign in at [Netlify](https://app.netlify.com/), select the existing project if present or import `parham5/Ferasat-Pajouh` from GitHub once. Use branch `main`, repository root, Node 24 and the checked-in `netlify.toml`. Build with `npx --no-install prisma generate && npm run build` and publish `.next`. Install development dependencies at build time. Do not select static export. Set the project name and confirm its assigned URL before enabling traffic.
5. In project environment variables, scope `FERASAT_SERVICE_ORIGIN` to builds and set it to the separate service origin with no trailing slash, path or credentials. Set `APP_URL` to the canonical HTTPS site origin for builds and functions. Set secret `DATABASE_URL` for functions to the same database using the app role. Do not expose it to untrusted preview builds. Do not use NEXT_PUBLIC for secrets. Do not run migration or seeding commands in the Netlify build. Missing service origin intentionally blocks a Netlify build.
6. Before accepting the deploy, check both language roots, `/finder`, `/en/login`, `/api/v1/public/health` (database up), guest rejection on `/api/v1/student/summary` and each authenticated portal. Verify authenticated upload and download across restarts, guest refusal, the largest allowed upload through the proxy, a live inbox refresh after reconnect, and worker expiry. If the hosting proxy cannot carry the required uploads or stream, keep access restricted and run the complete web app on the persistent Node host until the routing is validated.

## Private staging gate for v1.0

- [ ] Record the candidate build ID, dependency lock, schema migration list and last working deployment. Restrict staging access. Use synthetic records, isolated storage and a separate origin.
- [ ] Validate configuration and migrations below. Start with an empty database. Keep demo seed and reset commands out of the deployment job.
- [ ] Before serving traffic, provision the first administrator from a trusted one-off operator process. Inject `DATABASE_URL`, `CONFIRM_ADMIN_DB` (exact database name), `FIRST_ADMIN_FIRST_NAME`, `FIRST_ADMIN_LAST_NAME`, `FIRST_ADMIN_MOBILE` and `FIRST_ADMIN_PASSWORD` through the operator's secret store. Use a unique random password of at least 16 characters including a Latin letter and a digit. Run `npm run db:first-admin` once with the build tools installed. The transaction locks the user table, refuses an existing administrator and records an audit event. Remove the one-time inputs from the environment. No HTTP bootstrap endpoint exists.
- [ ] Verify TLS, forwarded address sanitization, session cookies, CSP, upload size limits, logs and rollback access. Confirm the application database role cannot perform schema changes. Restrict the migration and provisioning roles.
- [ ] Check `/api/v1/public/health`, both language roots, the finder, all three role boundaries, class enrollment, a mock receipt and reversal, exam expiry, private files and the offline page. Verify the worker and live inbox reconnect after restart.
- [ ] Keep outbound push disabled until approved. Complete the physical device, assistive technology and privacy checks in [ACCEPTANCE.md](ACCEPTANCE.md). Record the owner's decision on the Prisma tooling advisory.

### Rollback rehearsal

If login, role isolation, invoice reconciliation or migrations fail, stop ingress and pause the worker. Preserve incident logs without credentials. For compatible schemas, restore the previous application and worker artifacts together. For incompatible schemas, restore the pre-migration snapshot into a **new** database with the matching upload snapshot. Verify migration checksums, triggers, row digests, files and financial totals before switching connections. Reconcile any writes since the snapshot with the owner. Revoke stale sessions and push subscriptions if restoring historical state. Resume the worker once, smoke-test all roles and reopen ingress only after sign-off. Retain the failed installation for investigation.

Keep FERASAT_DEMO unset outside the local launcher and test runner. Keep the sample installation local. Never run START.cmd as a production service. Use a clean PostgreSQL instance and a distinct migration role. Provision a least-privilege app role, secure private storage, monitored encrypted backups, tested restoration, retention limits and a rollback plan. Review migrations on a replica first.

Configure DATABASE_URL, HTTPS APP_URL and UPLOAD_DIR outside the web root. Remove seed credentials and insecure-cookie overrides. Restrict direct access to the origin. Trust forwarding headers only behind a verified, sanitizing proxy. Set upload limits at the edge, enable TLS, HSTS and `upgrade-insecure-requests`, and test content policies against hydration, audio and WebGL. Use protected secret injection. The sample environment is for development.

## Build, migrations and runtime

`prisma` is a devDependency pinned to 6.19.1, matching `@prisma/client`. Next.js runtime code imports only `@prisma/client`; it does not need the Prisma CLI or `@prisma/config` at request time. However, `prisma migrate deploy`, `prisma generate`, the seed script and the `tsx` worker still need development tooling during build/deploy. Use this order:

1. `npm ci` (with devDependencies) in the build/migration phase.
2. `npx prisma generate` and a reviewed `npx prisma migrate deploy`.
3. `npm run build`.
4. Start `npm run start` and the supervised worker. If the runtime install uses `npm ci --omit=dev`, run migrations/generation/build before pruning and ensure the worker is compiled or `tsx` is available outside the pruned install. Inspect the deployed inventory for Prisma CLI and deepmerge-ts even when omitting development dependencies. Keep the web service separate from the migration image.

Do not run `db:seed` against a live installation. Check both locales and a synthetic transaction after release. Monitor worker backlog, DB latency, auth failures and storage capacity without request bodies, recovery links or student identifiers. Rehearse key rotation and session invalidation.

## Content Security Policy

`proxy.ts` adds a fresh nonce per page request and sets the full CSP. Next.js applies the nonce to its framework scripts; both root layouts call `connection()` so pages render dynamically. Production `script-src` is `'self' 'nonce-…' 'strict-dynamic'` with no `'unsafe-inline'`; `style-src` retains `'unsafe-inline'` for React inline style attributes. API responses keep the base CSP in `next.config.ts`. If a reverse proxy or CDN strips or rewrites the `Content-Security-Policy` response header, scripts will be blocked. The local HTTP demo does not send `upgrade-insecure-requests`; enable it with HSTS at the TLS edge.

## Backup and restore

`scripts/db-backup.mjs` writes a logical JSON snapshot of all application tables plus migration history. It is not a physical, WAL or point-in-time backup. Store backups encrypted, off the web server, with restricted access; they contain personal data and password hashes.

Restore procedure:

1. Create a fresh empty database and apply reviewed `prisma migrate deploy` migrations to it.
2. Set `CONFIRM_RESTORE_DB=<exact database name>`. For the default demo database `ferasat_pajouh`, also set `ALLOW_DEMO_DATABASE_RESTORE=yes`. A non-empty target requires `RESTORE_ALLOW_OVERWRITE=yes` and is otherwise refused.
3. Run `node --env-file=.env scripts/db-restore.mjs <backup.json>`. Inserts run in one transaction with foreign-key ordering and a row-count check before commit.
4. Verify application workflows on the restored database before switching traffic. Use a privileged restore role separate from the app role.

Verify the procedure with `node --env-file=.env scripts/db-verify-backup.mjs`. It creates, migrates, seeds, backs up, restores, compares and drops only unique `fp_check_bk_*` databases; never point it at production data.

Release gates include the open items in SECURITY.md, owner-approved academy content and child privacy process, end-to-end staff acceptance, production encrypted backup/offsite copies and a tested recovery drill. No release or remote publication was performed.

## Live inbox and reminders

Regenerate Prisma Client after installing pinned dependencies. Use a session-capable PostgreSQL connection for LISTEN. Allow streaming without buffering or caching /api/live. The Node process maintains one listener per loaded module. Connections renew after two minutes. Keep the existing worker running for exam expiry, five-minute reminder checks and daily academy ranking snapshots.

Web Push requires HTTPS and a matching VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_CONTACT on the web server and worker. NEXT_PUBLIC_VAPID_KEY remains a fallback for older installations. Only the public key is returned by the authenticated settings endpoint. Use a valid mailto or HTTPS contact. Store private material in a secret manager. To create keys on a trusted provisioning machine use the installed web-push CLI with generate-vapid-keys. Do not copy its output to logs or source control. Configure the web and worker processes together. Keep the keys stable. After rotation, sign-in or permission changes, users can re-enable alerts from the bell menu. Registration is session-bound. Push is optional and the inbox remains available.

The worker only sends generic notices. It leases batches for two minutes, retries transient failures with bounded exponential delay, and removes 404/410 endpoints. Revocation removes the device through a database trigger. Expired sessions are swept periodically. Push is best effort. A worker crash after delivery may result in a duplicate. Run an authorized staging check on supported devices before enabling live delivery. The --once worker never sends push.

Apply migrations through 20261229040000_study, including the notification triggers, before starting the updated services. Rehearse on an isolated copy and back up the database and private upload directory separately.
