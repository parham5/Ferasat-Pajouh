import { describe, it, expect, vi } from "vitest";
import { recalcInvoice } from "@/lib/services/finance";
import type { Prisma } from "@prisma/client";
import { decision, guardRequest, settleRequest } from "@/lib/api/registration";

describe("registration payment gate", () => {
	it("requires a substantive installment reason", () => {
		expect(
			decision.safeParse({ action: "INSTALLMENT", installmentReason: "  " })
				.success,
		).toBe(false);
	});
	it.each(["PENDING", "COORDINATION", "AWAITING_PAYMENT"])(
		"rejects an existing %s request",
		async (status) => {
			const tx = {
				$queryRaw: vi.fn(),
				registrationRequest: {
					findMany: vi.fn().mockResolvedValue([{ courseId: "course", status }]),
				},
			};
			await expect(
				guardRequest(
					tx as unknown as Prisma.TransactionClient,
					"student",
					"course",
				),
			).rejects.toMatchObject({ code: "DUPLICATE_REGISTRATION" });
			expect(tx.$queryRaw).toHaveBeenCalledOnce();
		},
	);
	it.each(["UNPAID", "PARTIAL"])(
		"does not enroll an %s invoice without approval",
		async (status) => {
			const tx = {
				registrationRequest: {
					findUnique: async () => ({
						status: "AWAITING_PAYMENT",
						studentId: "student",
					}),
				},
				invoice: {
					findUniqueOrThrow: async () => ({ studentId: "student", status }),
				},
				classGroup: { findUnique: vi.fn() },
			};
			await expect(
				settleRequest(
					tx as unknown as Prisma.TransactionClient,
					"bill",
					"admin",
				),
			).resolves.toBeUndefined();
			expect(tx.classGroup.findUnique).not.toHaveBeenCalled();
		},
	);
	it("does not activate an invoice belonging to someone else", async () => {
		const tx = {
			registrationRequest: {
				findUnique: async () => ({
					status: "AWAITING_PAYMENT",
					studentId: "student",
				}),
			},
			invoice: {
				findUniqueOrThrow: async () => ({ studentId: "other", status: "PAID" }),
			},
		};
		await expect(
			settleRequest(tx as unknown as Prisma.TransactionClient, "bill", "admin"),
		).rejects.toMatchObject({ code: "INVOICE_MISMATCH" });
	});
});

it("persists net receipts after discounts and reversals", async () => {
	const update = vi.fn();
	const invoice = {
		amount: 1000,
		discountAmount: 100,
		status: "UNPAID",
		payments: [
			{ amount: 300, status: "COMPLETED" },
			{ amount: 600, status: "REVERSED" },
		],
		adjustments: [],
	};
	const tx = { invoice: { findUniqueOrThrow: async () => invoice, update } };
	const result = await recalcInvoice(
		tx as unknown as Prisma.TransactionClient,
		"demo",
	);
	expect(result.outstanding).toBe(600);
	expect(update).toHaveBeenCalledWith({
		where: { id: "demo" },
		data: { status: "PARTIAL", paidAmount: 300 },
	});
});
