# فراست پژوه · Ferasat Pajouh v1.0

Bilingual academy site, three authenticated portals, the Passage of Languages and a virtual campus. This is a local teacher-review candidate. Start with the [review guide and screenshots](docs/RELEASE-1.0.md). See the [acceptance audit](docs/ACCEPTANCE.md), [progress log](docs/PROGRESS.md), [requirements](docs/REQUIREMENTS.md) and [security review](docs/SECURITY.md) for scope and limits.

## Run an existing Windows demo

From the configured project folder run `.\START.cmd` and open [Persian](http://localhost:3000/) or [English](http://localhost:3000/en). Use only a local demo database. The launcher applies migrations and starts a worker. Keep VAPID credentials unset for demonstrations. Use `.\STOP.cmd` when finished.

## Set up a fresh demo

Use Node 24, npm and Chrome. Work in the repository root. Preserve any existing .env and PostgreSQL data. For a fresh installation only, copy .env.example to .env and choose a new empty local database by matching FERASAT_PGDB and the database path in DATABASE_URL. Set FERASAT_PGPASSWORD to a unique random alphanumeric database password. Set DATABASE_URL to the PostgreSQL connection URI for postgres on 127.0.0.1 using that password, port 54329 and the chosen database. Fill all three SEED password settings before seeding. The following PowerShell sequence assumes an empty demo database.

```powershell
npm.cmd ci
npx.cmd prisma generate
node --env-file=.env scripts/pg-server.mjs start
npm.cmd run db:migrate
node --env-file=.env --import tsx scripts/seed.ts
.\START.cmd
```

START checks loopback settings, starts PostgreSQL if needed, deploys migrations, builds, runs Next and the exam worker, then opens [localhost](http://localhost:3000). Set LOCAL_WEBPACK=1 for a Webpack build. STOP.cmd signals only the managed application and worker. PostgreSQL stays available to other local clients. Do not run two builds against the same .next directory.

| Local role | Demo mobile | Password setting | Page |
|---|---|---|---|
| Student | See scripts/seed.ts | `SEED_STUDENT_PASSWORD` | /student |
| Teacher | See scripts/seed.ts | `SEED_TEACHER_PASSWORD` | /teacher |
| Admin | See scripts/seed.ts | `SEED_ADMIN_PASSWORD` | /admin |

Use the values in your private seed environment. No passwords are distributed. Choose three distinct random passwords of at least 16 characters, including letters and digits. Keep the database, environment files, test logs and uploads out of review materials. For non-demo installations follow [staging setup](docs/DEPLOYMENT.md).

Use /login or /en/login. Open the teacher's classes, create a published assignment, submit from the enrolled student's browser and return to the teacher for grading. Check feedback as the student. Use /verify?code=FP-VERIFY-A1-DEMO for the sample certificate. Demo credentials depend on seed settings. Never seed a live installation.

## Quality and operations

For Netlify use the [full-stack deployment guide](docs/DEPLOYMENT.md). A persistent Node service and PostgreSQL are required. The Windows launcher and local database are for development only.

`npm run lint` uses the pinned Biome 2.6.12 devDependency (`npm run typecheck`, `npm test`, `npm run test:e2e -- --built` and both builds cover the rest of the checks). Backups use the logical scripts: `node --env-file=.env scripts/db-backup.mjs`, restore with `CONFIRM_RESTORE_DB=<db> node --env-file=.env scripts/db-restore.mjs <file>`, and verify the procedure only on isolated `fp_check_*` databases with `node --env-file=.env scripts/db-verify-backup.mjs`. See [Testing](docs/TESTING.md) and [Deployment](docs/DEPLOYMENT.md). Backup files contain personal data; store them encrypted. Never restore over live data without explicit approval.

[Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [Decisions](docs/DECISIONS.md) · [Assets](docs/ASSETS.md) · [Testing](docs/TESTING.md) · [Deployment](docs/DEPLOYMENT.md)
