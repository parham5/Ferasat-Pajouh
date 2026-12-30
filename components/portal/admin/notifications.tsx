"use client";
import { useState } from "react";
import { adminLabel } from "@/content/copy";
import { Editor, choice, field, action, type Props } from "./Records";
export function AdminNotifications({ locale }: Props) {
  const [sent, setSent] = useState(0);
  return (
    <section className="card space-y-4 p-5">
      {sent > 0 && <p role="status">{adminLabel(locale, "saved")}</p>}
      <Editor
        key={sent}
        data={{}}
        locale={locale}
        onSaved={() => setSent(sent + 1)}
        command={action("send", "notifications", [
          choice("target", "STUDENTS", "TEACHERS", "ALL"),
          choice("type", "SYSTEM", "CLASS", "EXAM", "ASSIGNMENT", "GRADE", "FINANCE"),
          field("titleFa"),
          field("titleEn"),
          field("bodyFa", "textarea"),
          field("bodyEn", "textarea"),
        ])}
      />
    </section>
  );
}
