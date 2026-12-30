# Ferasat Pajouh v1.0 · Teacher review

This local candidate combines Persian and English public pages, the six-level passage, a virtual academy and student, teacher and administrator portals. Use a disposable demo database. The review does not require external messaging, purchases or real student information.

## Ten-minute walkthrough

1. Follow [local setup](../README.md). Open the [Persian homepage](http://localhost:3000/) and [English Finder](http://localhost:3000/en/finder). Select B1, change the age group and copy the selection. Phone and SMS links open external apps. Leave them unopened during review.
2. Use synthetic contact details on the consultation form. Find the new lead in **Admin → Requests**. Unlike the browser-only desk, forms write to PostgreSQL.
3. Use separate browser profiles for each role. As the teacher, open **EN-A2-ADULTS-GRP-01** and publish a short assignment. Submit it as the student, grade it as the teacher and check the returned feedback.
4. As the student, inspect the exam list, dashboard widgets and progress. Open the [virtual academy](http://localhost:3000/en/virtual-academy). Compare the six CEFR gates with the accessible map. The academy uses a spatial menu. It does not offer free roaming.
5. In admin, inspect a registration and the optional tuition invoice. Payment records represent payments collected offline. Use the [sample certificate](http://localhost:3000/en/verify?code=FP-VERIFY-A1-DEMO) to check verification.

## Screenshots

| Area | Local review captures |
|---|---|
| Passage | [Persian desktop](screenshots/v1/passage-fa.jpg) · [English mobile](screenshots/v1/passage-en-mobile.jpg) |
| Course Finder | [Persian mobile](screenshots/v1/finder-fa.jpg) · [English desktop](screenshots/v1/finder-en.jpg) |
| Virtual academy | [Six-level court](screenshots/v1/academy.png) |
| Sample portals | [Student onboarding](screenshots/v1/student-fa.jpg) · [Teacher dashboard](screenshots/v1/teacher-fa.jpg) · [Admin academic management](screenshots/v1/admin-en.jpg) |

## Changes for review

- One handler per public form, with normalized phone numbers, validation, throttling, audit records and HTTP 201 on creation.
- Shared enrollment checks for capacity, prerequisites and documented exceptions. Approval, class chat membership, optional tuition invoice and notices commit together.
- Single transactional audit entries for payment, reversal, adjustment and cancellation. Discounts serialize with payments and refresh the invoice status.
- Approved service requests can be completed. The Finder labels the copied selection and provides a fallback when clipboard access fails.
- Class editors can set or clear the meeting link. A reserved demo address no longer appears as an online classroom. The roadmap and pass rewards follow exam publication rules.
- A first-admin command for clean staging installations, redacted application error logging and no password output from seeding.

See [acceptance evidence](ACCEPTANCE.md), [security limits](SECURITY.md) and [staging and rollback](DEPLOYMENT.md). Keep live delivery disabled pending approval.
