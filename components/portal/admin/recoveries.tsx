"use client";
import { Records, action, field, group, type Props } from "./Records";

export function AdminRecoveries({ locale }: Props) {
  return (
    <Records
      locale={locale}
      path="recoveries"
      groups={[
        group("recoveries", ["user", "identifier", "status", "createdAt"], undefined, (r) =>
          r.status === "PENDING"
            ? ["approve", "reject"].map((decision) =>
                action(decision, "recoveries/" + r.id + "/" + decision, [field("note", "textarea", true)]),
              )
            : [],
        ),
      ]}
    />
  );
}
