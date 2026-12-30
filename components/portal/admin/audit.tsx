"use client";
import { Records, group, type Props } from "./Records";

export function AdminAudit({ locale }: Props) {
  return (
    <Records
      locale={locale}
      path="audit"
      exportKind="audit"
      groups={[group("logs", ["createdAt", "actorRole", "action", "entityType", "entityId"])]}
    />
  );
}
