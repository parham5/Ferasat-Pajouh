import { create } from "zustand";
import { courseFromId } from "@/content/courses";
import { LANGUAGES, LEVELS, type Language, type Level } from "@/content/levels";

const KEY = "ferasat.desk";

type Saved = { courses: string[]; placement: { language: Language; level: Level } | null };
type Desk = Saved & {
  load: () => void;
  toggle: (id: string) => void;
  setPlacement: (placement: Saved["placement"]) => void;
};

/** Personal shortlist, kept on the visitor's own device. Unknown entries are dropped on load. */
function read(): Saved {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "{}") as Partial<Saved>;
    const placement = raw.placement;
    return {
      courses: Array.isArray(raw.courses) ? raw.courses.filter((id) => typeof id === "string" && courseFromId(id) !== null) : [],
      placement: placement && LANGUAGES.includes(placement.language) && LEVELS.includes(placement.level) ? placement : null,
    };
  } catch {
    return { courses: [], placement: null };
  }
}

function write(saved: Saved) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(saved));
  } catch {
    // Without storage the desk lasts until the page is closed.
  }
}

export const useDesk = create<Desk>((set, get) => ({
  courses: [],
  placement: null,
  load: () => set(read()),
  toggle: (id) => {
    const { courses, placement } = get();
    const next = courses.includes(id) ? courses.filter((course) => course !== id) : [...courses, id];
    write({ courses: next, placement });
    set({ courses: next });
  },
  setPlacement: (placement) => {
    write({ courses: get().courses, placement });
    set({ placement });
  },
}));
