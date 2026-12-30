"use client";
import { Records, action, choice, field, group, type Props } from "./Records";

export function AdminUsers({ locale }: Props) {
  const names = [field("firstName"), field("lastName")];
  return (
    <Records
      locale={locale}
      path="users"
      exportKind="students"
      groups={[
        group(
          "users",
          ["firstName", "lastName", "role", "mobile", "status"],
          action("newRecord", "users", [
            ...names,
            choice("role", "STUDENT", "TEACHER", "ADMIN"),
            field("mobile", "tel"),
            field("password", "password"),
          ]),
          (r) => [
            action(
              "edit",
              "users/" + r.id,
              [...names, choice("status", "ACTIVE", "SUSPENDED", "PENDING"), field("email", "email", true)],
              "patch",
            ),
          ],
        ),
      ]}
    />
  );
}
