"use client";
import { Records, action, choice, field, group, type Props } from "./Records";

export function AdminAnnouncements({ locale }: Props) {
  const fields = [
    field("titleFa"),
    field("titleEn"),
    field("bodyFa", "textarea"),
    field("bodyEn", "textarea"),
    choice("audience", "ALL", "STUDENTS", "TEACHERS"),
    field("pinned", "checkbox"),
    field("isPublished", "checkbox"),
  ];
  return (
    <Records
      locale={locale}
      path="announcements"
      groups={[
        group(
          "announcements",
          ["titleFa", "titleEn", "audience", "isPublished", "createdAt"],
          action("newRecord", "announcements", fields),
          (r) => [action("edit", "announcements/" + r.id, fields, "patch")],
        ),
      ]}
    />
  );
}
