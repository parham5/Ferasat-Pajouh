import { LEVELS, type Language, type Level } from "./levels";

export type AgeGroup = "children" | "teens" | "adults";
export type ClassFormat = "group" | "private" | "online";

export const AGE_GROUPS: readonly AgeGroup[] = ["children", "teens", "adults"];
export const CLASS_FORMATS: readonly ClassFormat[] = ["group", "private", "online"];

export type Course = { id: string; language: Language; level: Level; age: AgeGroup; format: ClassFormat };

/**
 * Starter catalogue, generated from the rules below until the academy supplies its real one.
 * It deliberately carries no fees, dates or teacher names.
 */
const HIGHEST: Record<AgeGroup, Level> = { children: "B1", teens: "C1", adults: "C2" };
const FORMATS: Record<AgeGroup, readonly ClassFormat[]> = {
  children: ["group", "private"],
  teens: CLASS_FORMATS,
  adults: CLASS_FORMATS,
};

export function findCourses(filter: { language: Language; level: Level; age: AgeGroup | "any"; format: ClassFormat | "any" }): Course[] {
  return AGE_GROUPS.filter((age) => filter.age === "any" || filter.age === age)
    .filter((age) => LEVELS.indexOf(filter.level) <= LEVELS.indexOf(HIGHEST[age]))
    .flatMap((age) =>
      FORMATS[age]
        .filter((format) => filter.format === "any" || filter.format === format)
        .map((format) => ({
          id: [filter.language, filter.level, age, format].join("-"),
          language: filter.language,
          level: filter.level,
          age,
          format,
        })),
    );
}

export function courseFromId(id: string): Course | null {
  const [language, level, age, format] = id.split("-") as [Language, Level, AgeGroup, ClassFormat];
  return findCourses({ language, level, age, format }).find((course) => course.id === id) ?? null;
}
