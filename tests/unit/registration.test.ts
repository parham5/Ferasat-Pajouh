import { describe, it, expect, vi } from "vitest";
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
