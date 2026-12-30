# Runtime architecture

- Next App Router has independent fa/RTL and en/LTR root layouts. Public catch-all routes use localized metadata and the public dispatcher. Role sections enter separate portal shells. next.config.ts normalizes aliases before rendering.
- Client requests use lib/client/api.ts. The versioned API dispatches to lib/api/routes-* handlers. Session resolution checks the opaque cookie against a hashed server record and an active user. Authorization belongs in the handler for every resource, including direct file access.
- prisma/schema.prisma and prisma/migrations define PostgreSQL state. lib/services holds exam, payment and related business rules. scripts/worker.ts sweeps overdue attempts at 15-second intervals, up to 50 at a time. Monitor backlog and failures. The old homepage desk uses browser-local state independently.
- Uploaded content lives outside public with database metadata. Back up files and database together. public/sw.js only caches anonymous fallback pages and declines API and RSC interception.
- components/passage owns scene layout, geometry, shaders and camera. Mutable frame state avoids React updates per frame. components/virtual renders the independent virtual campus. Public assets and fonts are served locally.
