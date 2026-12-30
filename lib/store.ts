import { create } from "zustand";
import type { Language, Level } from "@/content/levels";
import type { AgeGroup, ClassFormat } from "@/content/courses";

export type GraphicsSetting = "auto" | "light" | "standard" | "cinematic";
export type ResolvedGraphics = "light" | "standard" | "cinematic";
export type DialogName = "placement" | "desk" | "graphics";

type Finder = { language: Language; level: Level; age: AgeGroup | "any"; format: ClassFormat | "any" };

type Experience = {
  finder: Finder;
  setFinder: (patch: Partial<Finder>) => void;
  /** Set once a niche has been chosen, so the scene can keep its lamp burning. */
  niche: { language: Language; level: Level } | null;
  chooseNiche: (language: Language, level: Level) => void;
  graphics: GraphicsSetting;
  setGraphics: (setting: GraphicsSetting) => void;
  resolved: ResolvedGraphics | null;
  setResolved: (resolved: ResolvedGraphics) => void;
  /** Why the visitor is seeing the illustrated version, when that was not their own choice. */
  fallback: "none" | "unsupported" | "slow" | "lost";
  setFallback: (reason: Experience["fallback"]) => void;
  dialog: DialogName | null;
  openDialog: (dialog: DialogName | null) => void;
  stop: number;
  setStop: (stop: number) => void;
};

export const useExperience = create<Experience>((set) => ({
  finder: { language: "en", level: "A1", age: "any", format: "any" },
  setFinder: (patch) => set((s) => ({ finder: { ...s.finder, ...patch } })),
  niche: null,
  chooseNiche: (language, level) => set((s) => ({ niche: { language, level }, finder: { ...s.finder, language, level } })),
  graphics: "auto",
  setGraphics: (graphics) => set({ graphics }),
  resolved: null,
  setResolved: (resolved) => set({ resolved }),
  fallback: "none",
  setFallback: (fallback) => set({ fallback }),
  dialog: null,
  openDialog: (dialog) => set({ dialog }),
  stop: 0,
  setStop: (stop) => set({ stop }),
}));

/** Per-frame values. Kept outside React so scrolling never re-renders the page. */
export const journey = { progress: 0, pointerX: 0, pointerY: 0 };

export const STOPS = 8;

/** Scroll distance of the journey. The remainder of the track lets the courtyard linger. */
export const travelLength = (track: HTMLElement) => track.offsetHeight - window.innerHeight * 1.5;

export function travelTo(stop: number, smooth = true) {
  const track = document.getElementById("passage-track");
  if (!track) return;
  const top = track.getBoundingClientRect().top + window.scrollY;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({
    top: top + (travelLength(track) * stop) / (STOPS - 1),
    behavior: smooth && !reduced ? "smooth" : "instant",
  });
}

export function goTo(id: string) {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const target = document.getElementById(id);
  // Long distances are cut rather than flown, so "skip" really is immediate.
  const far = target ? Math.abs(target.getBoundingClientRect().top) > window.innerHeight * 2.5 : false;
  target?.scrollIntoView({ behavior: reduced || far ? "instant" : "smooth", block: "start" });
  const heading = target?.querySelector<HTMLElement>("h2");
  heading?.focus({ preventScroll: true });
}
