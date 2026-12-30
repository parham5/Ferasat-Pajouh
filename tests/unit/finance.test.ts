import { describe, expect, it } from "vitest";
import { computeDiscount, computeInvoiceState } from "@/lib/services/finance";
import type { InvoiceStatus } from "@prisma/client";

const invoice = (over: Partial<{
  amount: number;
  discountAmount: number;
  status: InvoiceStatus;
  payments: { amount: number; status: "COMPLETED" | "REVERSED" }[];
  adjustments: { amount: number }[];
}> = {}) => ({
  amount: 1_000_000,
  discountAmount: 0,
  status: "UNPAID" as InvoiceStatus,
  payments: [],
  adjustments: [],
  ...over,
});

describe("computeDiscount", () => {
  it("computes percent discounts capped at the amount", () => {
    expect(computeDiscount("PERCENT", 20, 1_000_000)).toBe(200_000);
    expect(computeDiscount("PERCENT", 200, 1_000_000)).toBe(1_000_000); // capped at 100%
    expect(computeDiscount("PERCENT", 50, 0)).toBe(0);
  });

  it("computes fixed discounts capped at the amount", () => {
    expect(computeDiscount("FIXED", 250_000, 1_000_000)).toBe(250_000);
    expect(computeDiscount("FIXED", 2_000_000, 1_000_000)).toBe(1_000_000);
    expect(computeDiscount("FIXED", 0, 1_000_000)).toBe(0);
  });
});

describe("computeInvoiceState", () => {
  it("calculates net, paid and outstanding", () => {
    const state = computeInvoiceState(
      invoice({
        amount: 1_000_000,
        discountAmount: 200_000,
        payments: [{ amount: 500_000, status: "COMPLETED" }, { amount: 100_000, status: "REVERSED" }],
        adjustments: [{ amount: 50_000 }],
      })
    );
    expect(state.net).toBe(850_000); // 1,000,000 - 200,000 + 50,000
    expect(state.paid).toBe(500_000); // reversed excluded
    expect(state.outstanding).toBe(350_000);
    expect(state.status).toBe("PARTIAL");
  });

  it("marks fully paid and cancelled invoices", () => {
    expect(computeInvoiceState(invoice({ payments: [{ amount: 1_000_000, status: "COMPLETED" }] })).status).toBe("PAID");
    expect(computeInvoiceState(invoice({ status: "CANCELLED" })).status).toBe("CANCELLED");
  });

  it("never goes negative", () => {
    const state = computeInvoiceState(invoice({ payments: [{ amount: 2_000_000, status: "COMPLETED" }] }));
    expect(state.outstanding).toBe(0);
    expect(state.status).toBe("PAID");
  });
});
