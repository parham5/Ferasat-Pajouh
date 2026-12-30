"use client";
import { Messenger } from "../Messenger";
import type { Props } from "./Records";

export function AdminConversations({ locale }: Props) {
  const path = (id: string) => "admin/conversations/" + id + "/messages";
  return (
    <Messenger
      locale={locale}
      listPath="admin/conversations"
      messagesPath={path}
      sendPath={path}
      titleFa="گفت‌وگوها"
      titleEn="Conversations"
    />
  );
}
