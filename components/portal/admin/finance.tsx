"use client";
import { Records, action, choice, field, group, reference, type Props } from "./Records";

export function AdminFinance({ locale }: Props) {
  const amount = field("amount", "number");
  const reason = field("reason");
  return (
    <Records
      locale={locale}
      path="finance"
      exportKind="finance"
      groups={[
        group(
          "invoices",
          ["number", "student", "title", "net", "paid", "outstanding", "status"],
          action("newRecord", "invoices", [
            reference("studentId", "students"),
            field("title"),
            amount,
            field("dueDate", "date"),
          ]),
          (r) =>
            r.status === "CANCELLED"
              ? []
              : [
                  ...(Number(r.outstanding) > 0
                    ? [
                        action("recordPayment", "invoices/" + r.id + "/payments", [
                          amount,
                          choice("method", "CASH", "POS_CARD", "BANK_TRANSFER"),
                        ]),
                        ...(r.status === "UNPAID" && !r.redemption ? [action("discounts", "invoices/" + r.id + "/discount", [field("code")])] : []),
                      ]
                    : []),
                  ...(Number(r.paid) === 0 ? [action("cancelInvoice", "invoices/" + r.id + "/cancel", [reason])] : []),
                  action("adjust", "invoices/" + r.id + "/adjustments", [amount, reason]),
                ],
        ),
        group("payments", ["student", "receiptNumber", "amount", "method", "status"], undefined, (r) =>
          r.status === "COMPLETED" ? [action("reverse", "payments/" + r.id + "/reverse", [reason])] : [],
        ),
        group(
          "discounts",
          ["code", "type", "value", "isActive"],
          action("newRecord", "discounts", [field("code"), choice("type", "PERCENT", "FIXED"), field("value", "number")]),
          (r) => [action("edit", "discounts/" + r.id, [field("isActive", "checkbox")], "patch")],
        ),
      ]}
    />
  );
}
