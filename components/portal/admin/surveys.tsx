"use client";
import { Records, action, choice, field, group, type Props } from "./Records";

export function AdminSurveys({ locale }: Props) {
  return (
    <Records
      locale={locale}
      path="surveys"
      groups={[
        group(
          "surveys",
          ["titleFa", "titleEn", "isActive"],
          {
            ...action("newRecord", "surveys", [
              field("titleFa"),
              field("titleEn"),
              field("textFa"),
              field("textEn"),
              choice("type", "RATING", "TEXT"),
            ]),
            payload: ({ titleFa, titleEn, textFa, textEn, type }) => ({
              titleFa,
              titleEn,
              questions: [{ id: "q1", type, textFa, textEn, min: 1, max: 5 }],
            }),
          },
          (r) => [action("edit", "surveys/" + r.id, [field("isActive", "checkbox")], "patch")],
        ),
        group("responses", ["survey", "user", "answers"]),
      ]}
    />
  );
}
