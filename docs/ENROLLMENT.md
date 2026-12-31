# v1.1 • Course requests and enrollment

## Student

Choose courses on the homepage and open the desk. Continue to registration in the same browser. Sign in or register as a student. The shortlist stays on this device. Unpublished combinations remain visible without a submit action. Select a listed course, optionally specify a class, preferred time and note, and submit. Each course has a separate request. Track it under Requests and check Finance for the invoice. Contact the academy to arrange payment. Online checkout remains disabled.

## Admin

1. Open Requests → Registrations. Review the phone number, preferred time and notes. Coordinate by phone and save the agreed class and student-facing note.
2. Issue an invoice for a matching open class. Enter the amount in rials when the catalog has no tuition. A prerequisite exception needs a separate explanation and must be enabled by policy.
3. Use Finance to find the invoice number. Apply a discount before the first payment. Record cash, card terminal or transfer receipts individually. Partial payment alone does not activate access.
4. Settlement activates enrollment and class messaging in the same transaction. To activate earlier use the explicit installment approval action and record the reason and agreed schedule. Direct academic enrollment also requires an installment agreement and issues an invoice.
5. Check the class roster and audit log. Outstanding installments remain in Finance.

## State and safeguards

PENDING → COORDINATION (optional) → AWAITING_PAYMENT → CONFIRMED. Before invoicing students can cancel and admins can reject. Cancelling an unpaid invoice cancels the associated request. A paid receipt must be reversed through the existing finance procedure before invoice cancellation. Confirmed enrollments require the existing withdrawal process. Legacy APPROVED and ENROLLED records remain intact.

A request does not hold a seat. Eligibility and capacity are checked again under the class lock at activation. A failed final payment rolls back the database transaction. Reconcile any physical receipt with finance before retrying. The invoice row serializes settlement and installment approval. Student locking and the partial unique index prevent duplicate open requests. Notifications are in-app.

Apply migrations 20261231010000 and 20261231010100 in sequence after a verified backup and duplicate check. The second uses committed PostgreSQL enum values. Do not reset or seed an existing database.
