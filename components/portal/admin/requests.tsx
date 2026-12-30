"use client";
import { Records, action, choice, field, group, reference, type Props } from "./Records";

export function AdminRequests({ locale }: Props) {
  const note = field("adminNote", "textarea", true);
  const lead = (key: string, columns: string[]) =>
    group(key, columns, undefined, (r) => [
      action(
        "edit",
        "leads/" + key.slice(0, -1) + "/" + r.id,
        [choice("status", "NEW", "CONTACTED", "SCHEDULED", "DONE", "CLOSED"), note],
        "patch",
      ),
    ]);
  return (
    <Records
      locale={locale}
      path="requests"
      exportKind="leads"
      groups={[
        group("registrations", ["student", "course", "status", "adminNote"], undefined, (r) =>
          r.status === "PENDING"
            ? [
                {
                  ...action("approve", "requests/registration/" + r.id + "/decide", [reference("classId", "classes"), field("exceptionNote", "textarea", true), field("createInvoice", "checkbox", true), field("amountRial", "number", true), note]),
                  payload: (v) => ({ ...v, action: "APPROVE" }),
                },
                {
                  ...action("reject", "requests/registration/" + r.id + "/decide", [note]),
                  payload: (v) => ({ ...v, action: "REJECT" }),
                },
              ]
            : [],
        ),
        group("services", ["student", "kind", "details", "status", "adminNote"], undefined, (r) => r.status === "PENDING" ? [action("edit", "requests/service/" + r.id + "/decide", [choice("action", "APPROVE", "REJECT", "COMPLETE"), note])] : r.status === "APPROVED" ? [action("edit", "requests/service/" + r.id + "/decide", [choice("action", "COMPLETE"), note])] : []),
        lead("consultations", ["fullName", "mobile", "message", "status", "adminNote"]),
        lead("contacts", ["fullName", "mobile", "email", "subject", "message", "status"]),
        lead("appointments", ["fullName", "mobile", "languageCode", "status", "adminNote"]),
        group("placements", ["user", "leadName", "leadMobile", "levelCode", "status"], undefined, (r) => [
          action("approve", "placements/" + r.id + "/convert", [choice("levelCode", "A1", "A2", "B1", "B2", "C1", "C2")]),
        ]),
      ]}
    />
  );
}
