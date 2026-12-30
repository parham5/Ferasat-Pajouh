"use client";
import { Records, action, choice, field, group, type Field, type Props } from "./Records";

export function AdminGamification({ locale }: Props) {
  const title = [field("titleFa"), field("titleEn")];
  const shared = [field("code"), ...title, field("descriptionFa", "textarea"), field("descriptionEn", "textarea")];
  const active = field("isActive", "checkbox");
  const manage = (key: string, cols: string[], create: Field[], update: Field[] = title) =>
    group(key, [...cols, "isActive"], action("newRecord", key, create), (r) => [
      action("edit", key + "/" + r.id, [...update, active], "patch"),
    ]);
  const mission = [field("target", "number"), field("rewardXp", "number"), field("rewardCoins", "number")];
  const award = [field("threshold", "number"), field("xpReward", "number"), field("coinReward", "number")];
  const item = [field("nameFa"), field("nameEn"), field("priceCoins", "number")];
  return (
    <Records
      locale={locale}
      path="gamification"
      groups={[
        manage(
          "missions",
          ["titleFa", "titleEn", "period", "target", "rewardXp"],
          [...shared, choice("period", "DAILY", "WEEKLY", "SEASONAL", "ONBOARDING"), field("eventType"), ...mission],
          [...title, ...mission],
        ),
        manage(
          "achievements",
          ["titleFa", "titleEn", "threshold", "xpReward"],
          [...shared, field("conditionType"), ...award],
          [...title, ...award],
        ),
        manage(
          "items",
          ["nameFa", "nameEn", "kind", "priceCoins"],
          [
            ...item,
            field("slug"),
            choice("kind", "AVATAR_ITEM", "THEME", "FRAME", "TITLE", "CHEST"),
            choice("slot", "HAIR", "OUTFIT", "ACCESSORY", "HAT", "BACKGROUND", "FRAME", "THEME", "TITLE", "CHEST"),
          ],
          item,
        ),
        manage(
          "events",
          ["titleFa", "titleEn", "startsAt", "endsAt"],
          [field("slug"), ...shared.slice(1), field("startsAt", "datetime-local"), field("endsAt", "datetime-local")],
        ),
      ]}
    />
  );
}
