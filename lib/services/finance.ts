import { randomBytes } from "node:crypto";
import type { Prisma, DiscountType, InvoiceStatus, PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/db";

export class FinanceError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

/** All monetary values are integer Rial. No floating point arithmetic is used. */
export function computeDiscount(type: DiscountType, value: number, amountRial: number): number {
  if (amountRial <= 0 || value <= 0) return 0;
  if (type === "PERCENT") return Math.min(amountRial, Math.floor((amountRial * Math.min(100, value)) / 100));
  return Math.min(amountRial, Math.floor(value));
}

export type InvoiceShape = {
  amount: number;
  discountAmount: number;
  status: InvoiceStatus;
  payments: { amount: number; status: "COMPLETED" | "REVERSED" }[];
  adjustments: { amount: number }[];
};

export function computeInvoiceState(invoice: InvoiceShape) {
  const adjustments = invoice.adjustments.reduce((sum, item) => sum + item.amount, 0);
  const net = Math.max(0, invoice.amount - invoice.discountAmount + adjustments);
  const paid = invoice.payments.filter((p) => p.status === "COMPLETED").reduce((sum, p) => sum + p.amount, 0);
  const outstanding = Math.max(0, net - paid);
  let status: InvoiceStatus;
  if (invoice.status === "CANCELLED") status = "CANCELLED";
  else if (outstanding === 0) status = "PAID";
  else if (paid > 0) status = "PARTIAL";
  else status = "UNPAID";
  return { net, paid, outstanding, status };
}

const numberSuffix = () => randomBytes(3).toString("hex").toUpperCase();

export function makeInvoiceNumber(now = new Date()) {
  return `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${numberSuffix()}`;
}

export function makeReceiptNumber(now = new Date()) {
  return `RCP-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${numberSuffix()}`;
}

type Tx = Prisma.TransactionClient;

export async function lockInvoice(tx: Tx, invoiceId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
  if (rows.length === 0) throw new FinanceError(404, "INVOICE_NOT_FOUND");
}

export async function recalcInvoice(tx: Tx, invoiceId: string) {
  const invoice = await tx.invoice.findUniqueOrThrow({
    where: { id: invoiceId },
    include: { payments: { select: { amount: true, status: true } }, adjustments: { select: { amount: true } } },
  });
  const state = computeInvoiceState(invoice);
  const updated = await tx.invoice.update({ where: { id: invoiceId }, data: { status: state.status, paidAmount: state.paid } });
  return { invoice: updated, ...state };
}

export async function applyDiscountToInvoice(tx: Tx, invoiceId: string, code: string, studentId: string) {
  await lockInvoice(tx, invoiceId);
  const normalized = code.trim().toUpperCase();
  const discount = await tx.discountCode.findUnique({ where: { code: normalized } });
  if (!discount?.isActive) throw new FinanceError(400, "DISCOUNT_INVALID");
  if (discount.expiresAt && discount.expiresAt.getTime() < Date.now()) throw new FinanceError(400, "DISCOUNT_EXPIRED");
  if (discount.maxUses !== null && discount.usedCount >= discount.maxUses) throw new FinanceError(409, "DISCOUNT_EXHAUSTED");
  const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId }, include: { redemption: true } });
  if (invoice.redemption) throw new FinanceError(409, "DISCOUNT_ALREADY_APPLIED");
  if (invoice.status !== "UNPAID") throw new FinanceError(409, "INVOICE_HAS_PAYMENTS");
  const discountAmount = computeDiscount(discount.type, discount.value, invoice.amount);
  // Atomic usage guard prevents exceeding maxUses under concurrency.
  const used = await tx.discountCode.updateMany({
    where: { id: discount.id, isActive: true, ...(discount.maxUses !== null ? { usedCount: { lt: discount.maxUses } } : {}) },
    data: { usedCount: { increment: 1 } },
  });
  if (used.count !== 1) throw new FinanceError(409, "DISCOUNT_EXHAUSTED");
  await tx.discountRedemption.create({ data: { codeId: discount.id, studentId, invoiceId } });
  await tx.invoice.update({ where: { id: invoiceId }, data: { discountAmount } });
  return (await recalcInvoice(tx, invoiceId)).invoice;
}

export async function createInvoice(tx: Tx, input: {
  studentId: string;
  title: string;
  amount: number;
  dueDate: Date;
  termId?: string | null;
  enrollmentId?: string | null;
  notes?: string | null;
  discountCode?: string | null;
  createdBy?: string | null;
}) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new FinanceError(400, "INVALID_AMOUNT");
  const student = await tx.user.findFirst({ where: { id: input.studentId, role: "STUDENT" } });
  if (!student) throw new FinanceError(404, "STUDENT_NOT_FOUND");
  const invoice = await tx.invoice.create({
    data: {
      number: makeInvoiceNumber(),
      studentId: input.studentId,
      title: input.title,
      amount: input.amount,
      dueDate: input.dueDate,
      termId: input.termId || null,
      enrollmentId: input.enrollmentId || null,
      notes: input.notes || null,
      createdBy: input.createdBy || null,
    },
  });
  if (input.discountCode) await applyDiscountToInvoice(tx, invoice.id, input.discountCode, input.studentId);
  const fresh = await tx.invoice.findUniqueOrThrow({ where: { id: invoice.id }, include: { payments: true, adjustments: true } });
  return { invoice: fresh, ...computeInvoiceState(fresh) };
}

export async function recordPayment(input: {
  invoiceId: string;
  amount: number;
  method: PaymentMethod;
  idempotencyKey: string;
  actorId: string; ip?: string;
  paidAt?: Date;
  note?: string | null;
}) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new FinanceError(400, "INVALID_AMOUNT");
  if (!input.idempotencyKey || input.idempotencyKey.length < 8) throw new FinanceError(400, "IDEMPOTENCY_KEY_REQUIRED");

  return prisma.$transaction(async (tx) => {
    await lockInvoice(tx, input.invoiceId);
    const existing = await tx.payment.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
    if (existing) {
      if (existing.invoiceId !== input.invoiceId || existing.amount !== input.amount || existing.method !== input.method) throw new FinanceError(409, "IDEMPOTENCY_KEY_CONFLICT");
      const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { payments: true, adjustments: true } });
      return { payment: existing, duplicate: true, ...computeInvoiceState(invoice) };
    }
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { payments: true, adjustments: true } });
    if (invoice.status === "CANCELLED") throw new FinanceError(409, "INVOICE_CANCELLED");
    const state = computeInvoiceState(invoice);
    if (input.amount > state.outstanding) throw new FinanceError(409, "PAYMENT_EXCEEDS_BALANCE");
    const payment = await tx.payment.create({
      data: {
        receiptNumber: makeReceiptNumber(),
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        amount: input.amount,
        method: input.method,
        paidAt: input.paidAt ?? new Date(),
        recordedBy: input.actorId,
        idempotencyKey: input.idempotencyKey,
        note: input.note || null,
      },
    });
    const updated = await recalcInvoice(tx, invoice.id);
    if(updated.status==="PAID") await (await import("@/lib/api/registration")).settleRequest(tx,invoice.id,input.actorId,input.ip);
    await tx.auditLog.create({
      data: { actorId: input.actorId, ip: input.ip, actorRole: "ADMIN", action: "FINANCE_PAYMENT_RECORDED", entityType: "Payment", entityId: payment.id, metadata: { invoiceId: invoice.id, amount: input.amount, method: input.method } },
    });
    await tx.notification.create({ data: { userId: payment.studentId, type: "FINANCE", titleFa: "پرداخت شما ثبت شد", titleEn: "Payment recorded", bodyFa: `مبلغ ${input.amount.toLocaleString("fa-IR")} ریال — رسید ${payment.receiptNumber}`, bodyEn: `${input.amount.toLocaleString("en-US")} Rial — receipt ${payment.receiptNumber}`, link: "/student/finance" } });
    return { payment, duplicate: false, ...updated };
  }, {timeout:30000});
}

export async function reversePayment(input: { paymentId: string; reason: string; actorId: string; ip?: string }) {
  if (input.reason.trim().length < 3) throw new FinanceError(400, "REASON_REQUIRED");
  return prisma.$transaction(async (tx) => {
    const peek = await tx.payment.findUnique({ where: { id: input.paymentId } });
    if (!peek) throw new FinanceError(404, "PAYMENT_NOT_FOUND");
    await lockInvoice(tx, peek.invoiceId);
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: input.paymentId } });
    if (payment.status === "REVERSED") throw new FinanceError(409, "PAYMENT_ALREADY_REVERSED");
    const reversed = await tx.payment.update({
      where: { id: payment.id },
      data: { status: "REVERSED", reversedAt: new Date(), reversedBy: input.actorId, reversalReason: input.reason.trim() },
    });
    const updated = await recalcInvoice(tx, payment.invoiceId);
    await tx.auditLog.create({
      data: { actorId: input.actorId, ip: input.ip, actorRole: "ADMIN", action: "FINANCE_PAYMENT_REVERSED", entityType: "Payment", entityId: payment.id, metadata: { reason: input.reason, amount: payment.amount } },
    });
    return { payment: reversed, ...updated };
  }, {timeout:30000});
}

export async function addAdjustment(input: { invoiceId: string; amount: number; reason: string; actorId: string; ip?: string }) {
  if (!Number.isInteger(input.amount) || input.amount === 0) throw new FinanceError(400, "INVALID_AMOUNT");
  if (input.reason.trim().length < 3) throw new FinanceError(400, "REASON_REQUIRED");
  return prisma.$transaction(async (tx) => {
    await lockInvoice(tx, input.invoiceId);
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { payments: true, adjustments: true } });
    if (invoice.status === "CANCELLED") throw new FinanceError(409, "INVOICE_CANCELLED");
    const state = computeInvoiceState(invoice);
    if (state.net + input.amount < 0) throw new FinanceError(409, "ADJUSTMENT_BELOW_ZERO");
    if (state.net + input.amount < state.paid) throw new FinanceError(409, "ADJUSTMENT_BELOW_PAID");
    await tx.financialAdjustment.create({ data: { invoiceId: invoice.id, amount: input.amount, reason: input.reason.trim(), createdById: input.actorId } });
    const updated = await recalcInvoice(tx, invoice.id);
    if(updated.status==="PAID") await (await import("@/lib/api/registration")).settleRequest(tx,invoice.id,input.actorId,input.ip);
    await tx.auditLog.create({
      data: { actorId: input.actorId, ip: input.ip, actorRole: "ADMIN", action: "FINANCE_ADJUSTMENT", entityType: "Invoice", entityId: invoice.id, metadata: { amount: input.amount, reason: input.reason } },
    });
    return updated;
  }, {timeout:30000});
}

export async function cancelInvoice(input: { invoiceId: string; actorId: string; ip?: string; reason?: string }) {
  return prisma.$transaction(async (tx) => {
    await lockInvoice(tx, input.invoiceId);
    const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { payments: true, adjustments: true } });
    if (invoice.status === "CANCELLED") return invoice;
    if (await tx.registrationRequest.findFirst({where:{invoiceId:invoice.id,status:"CONFIRMED"}}))throw new FinanceError(409,"REQUEST_ALREADY_HANDLED");
    if (computeInvoiceState(invoice).paid > 0) throw new FinanceError(409, "INVOICE_HAS_PAYMENTS");
    const updated = await tx.invoice.update({ where: { id: invoice.id }, data: { status: "CANCELLED", notes: [invoice.notes, input.reason].filter(Boolean).join("\n") || null } });
    await tx.auditLog.create({ data: { actorId: input.actorId, ip: input.ip, actorRole: "ADMIN", action: "FINANCE_INVOICE_CANCELLED", metadata: { reason: input.reason || null }, entityType: "Invoice", entityId: invoice.id } });
    await (await import("@/lib/api/registration")).settleRequest(tx,invoice.id,input.actorId,input.ip);
    return updated;
  }, {timeout:30000});
}
