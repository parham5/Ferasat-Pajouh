> Historical snapshot. See docs/PROGRESS.md and docs/ACCEPTANCE.md for the recovery evidence and remaining gaps.

# Ferasat Pajouh — Requirement Matrix

> Stable requirement IDs. Statuses: `Pending | In progress | Implemented but unverified | Verified | Blocked`.

## Section 4 — Product identity

| ID | Description | Status | Evidence |
|---|---|---|---|
| R-4.1 | Persian name, English name | Verified | Brand in components |
| R-4.2 | Location: Tabriz, one branch | Verified | `lib/content/site.ts` |
| R-4.3 | Phone 09144102354 published | Verified | Confirmed phone only |
| R-4.4 | Languages: English, Istanbul Turkish | Implemented but unverified | `public/bootstrap` |
| R-4.5 | Age groups: children/teenagers/adults | Implemented but unverified | Schema + settings |
| R-4.6 | Class types: private/group/in-person/online | Implemented but unverified | Schema + API validation |
| R-4.7 | Persian RTL / English LTR | Verified | Two root layouts |
| R-4.8 | Brand color #FF6B00 | Verified | `app/globals.css` |
| R-4.9 | Never fabricate academy data | Verified | Contact details stay null |

## Section 5 — Zero budget

| ID | Description | Status | Evidence |
|---|---|---|---|
| R-5.1 | No paid APIs/subscriptions | Verified | Free/OSS stack |
| R-5.2 | No SQLite substitution | Verified | PostgreSQL embedded |
| R-5.3 | No paid SMS | Verified | Password + recovery tokens |
| R-5.4 | No commercial 3D assets | Verified | Procedural primitives |

## Section 6 — Technical foundation

| ID | Description | Status | Evidence |
|---|---|---|---|
| R-6.1 | Next.js App Router | Verified | `app/` structure |
| R-6.2 | React 19 / TypeScript strict | Verified | `tsc --noEmit` passes |
| R-6.3 | Tailwind CSS | Verified | Design tokens |
| R-6.4 | PostgreSQL + Prisma | Verified | Schema + migrations |
| R-6.5 | Zod validation | Verified | All API routes |
| R-6.6 | Server-side auth | Verified | Cookie-based sessions |
| R-6.7 | Three.js / R3F / Drei / GSAP | Verified | `components/virtual/` |
| R-6.8 | Vitest + Playwright | Installed | Dev deps present |
| R-6.9 | Git | Verified | 4 commits on master |

## Section 7 — Persistent documentation

| ID | File | Status |
|---|---|---|
| R-7.1 | AGENTS.md | Verified |
| R-7.2 | MASTER_PROMPT.md | Verified |
| R-7.3 | README.md | Verified |
| R-7.4 | docs/PROGRESS.md | Verified |
| R-7.5 | docs/REQUIREMENTS.md | Verified |
| R-7.6 | docs/ARCHITECTURE.md | Pending |
| R-7.7 | docs/DESIGN.md | Pending |
| R-7.8 | docs/DECISIONS.md | Pending |
| R-7.9 | docs/TESTING.md | Pending |
| R-7.10 | docs/ASSETS.md | Pending |
| R-7.11 | docs/SECURITY.md | Pending |
| R-7.12 | docs/DEPLOYMENT.md | Pending |

## Section 9 — Public website

| ID | Page | Status |
|---|---|---|
| R-9.1 | Homepage | Verified |
| R-9.22 | Maintenance page | Implemented but unverified |
| R-9.23 | Offline page | Pending |

## Section 10 — Auth & account management

| ID | Description | Status |
|---|---|---|
| R-10.1 | Three roles | Verified |
| R-10.2 | Student self-registration | Implemented but unverified |
| R-10.3 | Login via mobile/national ID | Implemented but unverified |
| R-10.14 | Audit logging | Verified |

## Exclusions

| ID | Excluded feature | Status |
|---|---|---|
| X-1 | Attendance | Not implemented |
| X-2 | Parent portal | Not implemented |
| X-3 | Online payment gateway | Not implemented |
| X-4 | AI tutor | Not implemented |
| X-5 | Mandatory SMS | Not implemented |
| X-6 | Paid external APIs | Not used |
| X-7 | Real-money rewards | Not implemented |
| X-8 | Student-to-student private messaging | Not implemented |
| X-9 | Unnecessary CMS | Not used |
| X-10 | Google Stitch | Not used |

## Section 23 — Virtual academy

| ID | Description | Status |
|---|---|---|
| R-23.1 | Independent immersive module | Verified |
| R-23.12 | Works without WebGL (2D fallback) | Verified |
| R-23.13 | Not loaded during admin/exam workflows | Verified |


## Section 10.5 — Teacher Portal

| ID | Description | Status | Evidence |
|---|---|---|---|
| R-10.5.1 | Dashboard with class overview, pending submissions, manual grading, review requests | Implemented but unverified | `components/portal/teacher/Dashboard.tsx` |
| R-10.5.2 | Class management with student records | Implemented but unverified | `components/portal/teacher/Classes.tsx`, `ClassDetail.tsx` |
| R-10.5.3 | Schedule across all seven weekdays | Implemented but unverified | `components/portal/teacher/Schedule.tsx` |
| R-10.5.4 | Availability windows (Mon-Sun, 9-21 MVP) | Implemented but unverified | `components/portal/teacher/Availability.tsx` |
| R-10.5.5 | Books CRUD | Implemented but unverified | `components/portal/teacher/Books.tsx` |
| R-10.5.6 | Resources CRUD | Implemented but unverified | `components/portal/teacher/Resources.tsx` |
| R-10.5.7 | Assignment creation and submission grading | Implemented but unverified | `components/portal/teacher/Assignments.tsx`, `AssignmentDetail.tsx` |
| R-10.5.8 | Question bank CRUD | Implemented but unverified | `components/portal/teacher/Questions.tsx` |
| R-10.5.9 | Exam builder with all question types | Implemented but unverified | `components/portal/teacher/Exams.tsx` |
| R-10.5.10 | Exam publishing, attempt monitoring, manual grading, result publication | Implemented but unverified | `components/portal/teacher/ExamDetail.tsx` |
| R-10.5.11 | Report cards and grade review requests | Implemented but unverified | `components/portal/teacher/ReportCards.tsx`, `Reviews.tsx` |
| R-10.5.12 | Class announcements | Implemented but unverified | `components/portal/teacher/Announcements.tsx` |
| R-10.5.13 | Messaging and notifications | Implemented but unverified | `components/portal/Messenger.tsx` |
| R-10.5.14 | Account settings | Implemented but unverified | `components/portal/teacher/Settings.tsx` |
## Section 10.6 — Administrator Portal

| ID | Description | Status | Evidence |
|---|---|---|---|
| R-10.6.1 | Dashboard with system overview | Implemented but unverified | components/portal/admin/dashboard.tsx |
| R-10.6.2 | Requests/leads CRM | Implemented but unverified | components/portal/admin/requests.tsx |
| R-10.6.3 | User management | Implemented but unverified | components/portal/admin/users.tsx |
| R-10.6.4 | Academic management (courses, terms, classrooms, classes) | Implemented but unverified | components/portal/admin/academic.tsx |
| R-10.6.5 | Evaluation (report cards, certificates) | Implemented but unverified | components/portal/admin/evaluation.tsx |
| R-10.6.6 | Finance (invoices, payments) | Implemented but unverified | components/portal/admin/finance.tsx |
| R-10.6.7 | Support tickets | Implemented but unverified | components/portal/admin/tickets.tsx |
| R-10.6.8 | Conversations | Implemented but unverified | components/portal/admin/conversations.tsx |
| R-10.6.9 | Announcements | Implemented but unverified | components/portal/admin/announcements.tsx |
| R-10.6.10 | Gamification CRUD | Implemented but unverified | components/portal/admin/gamification.tsx |
| R-10.6.11 | Notifications send | Implemented but unverified | components/portal/admin/notifications.tsx |
| R-10.6.12 | Surveys | Implemented but unverified | components/portal/admin/surveys.tsx |
| R-10.6.13 | Password recoveries | Implemented but unverified | components/portal/admin/recoveries.tsx |
| R-10.6.14 | Audit log | Implemented but unverified | components/portal/admin/audit.tsx |
| R-10.6.15 | System settings | Implemented but unverified | components/portal/admin/settings.tsx |
