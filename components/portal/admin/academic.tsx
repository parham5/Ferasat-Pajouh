"use client";
import { Records, action, checks, choice, field, group, reference, type Field, type Props } from "./Records";

export function AdminAcademic({ locale }: Props) {
  const title = [field("titleFa"), field("titleEn")];
  const level = [choice("languageCode", "en", "tr"), choice("levelCode", "A1", "A2", "B1", "B2", "C1", "C2")];
  const dates = [field("startDate", "date"), field("endDate", "date")];
  const formats = ["PRIVATE", "GROUP", "ONLINE", "IN_PERSON"];
  const capacity = field("capacity", "number");
  const active = field("isActive", "checkbox");
  const room = [field("name"), capacity, active];
  const term = [field("nameFa"), field("nameEn"), ...dates, active];
  const book = [...title, ...level, active];
  const prerequisites: Field = { ...checks("prerequisiteLevels", "A1", "A2", "B1", "B2", "C1", "C2"), sourceKey: "prerequisites", itemKey: "requiredCode" };
  const course = [
    ...title,
    ...level,
    field("slug"),
    choice("ageGroup", "ADULTS", "TEENAGERS", "CHILDREN"),
    choice("format", ...formats),
    field("summaryFa", "textarea"),
    field("summaryEn", "textarea"),
    capacity,
    field("tuitionRial", "number", true),
    field("isPublished", "checkbox"),
    prerequisites,
  ];
  const cls = [
    field("code"),
    reference("courseId", "courses"),
    reference("teacherId", "teachers"),
    reference("termId", "terms"),
    reference("classroomId", "classrooms", true),
    choice("mode", ...formats),
    field("meetingUrl", "url", true),
    capacity,
    ...dates,
    choice("status", "PLANNED", "ACTIVE", "COMPLETED", "CANCELLED"),
  ];
  const newSession = (classId: string) =>
    action("newSession", "classes/" + classId + "/sessions", [
      field("startsAt", "datetime-local"),
      field("endsAt", "datetime-local"),
      choice("kind", "REGULAR", "MAKEUP", "EXAM", "PRIVATE"),
      field("roomName", "text", true),
      field("notes", "textarea", true),
      field("force", "checkbox", true),
      field("overrideReason", "textarea", true),
    ]);
  const sessionEdit = [
    choice("status", "SCHEDULED", "CANCELLED", "DONE"),
    field("startsAt", "datetime-local"),
    field("endsAt", "datetime-local"),
    field("roomName", "text", true),
    field("notes", "textarea", true),
  ];
  const complete = [
    field("finalGrade", "number"),
    field("exceptionPass", "checkbox", true),
    field("exceptionNote", "textarea", true),
    { ...field("issueCertificate", "checkbox", true), defaultChecked: true },
  ];
  const languageFields = [field("nameFa"), field("nameEn"), field("isActive", "checkbox")];
  const levelFields = [field("nameFa"), field("nameEn"), field("canFa", "textarea"), field("canEn", "textarea")];
  const manage = (key: string, cols: string[], fields: Field[]) =>
    group(key, cols, action("newRecord", key, fields), (r) => [action("edit", key + "/" + r.id, fields, "patch")]);
  return (
    <Records
      locale={locale}
      path="academic"
      groups={[
        group("classes", ["code", "course", "teacher", "capacity", "status"], action("newRecord", "classes", cls), (r) => [
          action("edit", "classes/" + r.id, cls, "patch"),
          action("enrollInstallment", "classes/" + r.id + "/enrollments", [reference("studentId", "students"), field("amountRial","number",true), field("installmentReason","textarea"), field("exceptionNote", "textarea", true)]),
          {
            ...action("schedule", "classes/" + r.id + "/auto-schedule", [
              field("startDate", "date"),
              field("sessionCount", "number"),
              choice("weekday", "0", "1", "2", "3", "4", "5", "6"),
              field("time", "time"),
              field("durationMinutes", "number"),
            ]),
            payload: (v) => {
              const [hour, minute] = String(v.time).split(":").map(Number);
              return {
                startDate: v.startDate,
                sessionCount: v.sessionCount,
                slots: [{ weekday: Number(v.weekday), startMinute: hour * 60 + minute, durationMinutes: v.durationMinutes }],
              };
            },
          },
          newSession(String(r.id)),
        ]),
        group("sessions", ["class", "startsAt", "endsAt", "kind", "status", "roomName"], undefined, (r) => [
          action("edit", "sessions/" + r.id, sessionEdit, "patch"),
        ]),
        group("enrollments", ["student", "class", "status", "finalGrade"], undefined, (r) =>
          r.status === "ACTIVE" ? [action("complete", "enrollments/" + r.id + "/complete", complete)] : [],
        ),
        manage("terms", ["nameFa", "nameEn", "startDate", "endDate", "isActive"], term),
        manage("classrooms", ["name", "capacity", "isActive"], room),
        manage("courses", ["titleFa", "titleEn", "levelCode", "capacity", "isPublished"], course),
        group("languages", ["code", "nameFa", "nameEn", "isActive"], undefined, (r) => [
          action("edit", "languages/" + r.code, languageFields, "patch"),
        ]),
        group("levels", ["code", "nameFa", "nameEn", "canFa", "canEn"], undefined, (r) => [
          action("edit", "levels/" + r.code, levelFields, "patch"),
        ]),
        manage("books", ["titleFa", "titleEn", "languageCode", "levelCode", "isActive"], book),
      ]}
    />
  );
}
