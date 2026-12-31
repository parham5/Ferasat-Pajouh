BEGIN;
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'COORDINATION';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'AWAITING_PAYMENT';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'CONFIRMED';
ALTER TYPE "RegistrationStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TABLE "RegistrationRequest" ADD COLUMN "invoiceId" TEXT, ADD COLUMN "exceptionNote" TEXT, ADD COLUMN "installmentReason" TEXT;
CREATE UNIQUE INDEX "RegistrationRequest_invoiceId_key" ON "RegistrationRequest"("invoiceId");
ALTER TABLE "RegistrationRequest" ADD CONSTRAINT "RegistrationRequest_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
COMMIT;
