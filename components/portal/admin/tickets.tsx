"use client";
import { Records, action, choice, field, group, type Props } from "./Records";

export function AdminTickets({ locale }: Props) {
  return (
    <Records
      locale={locale}
      path="tickets"
      groups={[
        group("tickets", ["user", "subject", "body", "replies", "status"], undefined, (r) => [
          action("reply", "tickets/" + r.id + "/replies", [
            field("body", "textarea"),
            choice("status", "ANSWERED", "CLOSED", "OPEN"),
          ]),
          action(
            "edit",
            "tickets/" + r.id,
            [choice("status", "OPEN", "ANSWERED", "CLOSED"), choice("priority", "HIGH", "NORMAL", "LOW")],
            "patch",
          ),
        ]),
      ]}
    />
  );
}
