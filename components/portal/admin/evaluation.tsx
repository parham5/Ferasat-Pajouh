"use client";
import { Records, action, choice, field, group, reference, type Props } from "./Records";

export function AdminEvaluation({ locale }: Props) {
  return (
    <Records
      locale={locale}
      path="evaluation"
      groups={[
        group("reportCards", ["student", "class", "overall", "reading", "writing", "speaking", "listening", "status"]),
        group("reviews", ["student", "reason", "teacherResponse", "adminDecision", "status"], undefined, (r) =>
          ["APPROVED", "REJECTED"].includes(String(r.status))
            ? []
            : [
                action("edit", "reviews/" + r.id + "/resolve", [
                  choice("status", "APPROVED", "REJECTED"),
                  field("adminDecision", "textarea"),
                ]),
              ],
        ),
        group(
          "certificates",
          ["student", "certificateNumber", "levelCode", "verificationCode", "status"],
          action("issue", "certificates", [reference("studentId", "students"), reference("classId", "classes")]),
          (r) => [
            action("reissue", "certificates/" + r.id + "/reissue", [field("reason")]),
            ...(r.status === "VALID" ? [action("revoke", "certificates/" + r.id + "/revoke", [field("reason")])] : []),
          ],
        ),
      ]}
    />
  );
}
