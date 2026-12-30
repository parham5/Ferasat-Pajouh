export type Language = "fa" | "en" | "tr";
export type Level = "A1" | "A2" | "B1" | "B2" | "C1" | "C2";
export type Locale = "fa" | "en";

export const LANGUAGES: readonly Language[] = ["fa", "en", "tr"];
export const LEVELS: readonly Level[] = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const WORDS: Record<Level, Record<Language, string>> = {
  A1: { fa: "سلام", en: "Hello", tr: "Merhaba" },
  A2: { fa: "دوستی", en: "Friendship", tr: "Dostluk" },
  B1: { fa: "کشف", en: "Discovery", tr: "Keşif" },
  B2: { fa: "آزادی", en: "Freedom", tr: "Özgürlük" },
  C1: { fa: "آفرینش", en: "Creation", tr: "Yaratıcılık" },
  C2: { fa: "فرزانگی", en: "Wisdom", tr: "Bilgelik" },
};
