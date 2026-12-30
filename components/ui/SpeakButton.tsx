"use client";

import { useState } from "react";
import { COPY } from "@/content/copy";
import type { Language, Locale } from "@/content/levels";
import { pronounce } from "@/lib/speech";

type Props = { word: string; language: Language; locale: Locale; onNotice: (notice: string) => void };

export function SpeakButton({ word, language, locale, onNotice }: Props) {
  const t = COPY[locale];
  const [speaking, setSpeaking] = useState(false);
  return (
    <button
      type="button"
      aria-label={t.passage.pronounce(word)}
      disabled={speaking}
      className="grid size-11 shrink-0 place-items-center text-ivory/80 transition-colors hover:text-orange disabled:text-orange"
      onClick={async () => {
        setSpeaking(true);
        onNotice("");
        const outcome = await pronounce(word, language);
        setSpeaking(false);
        if (outcome === "no-voice") onNotice(t.passage.noVoice(t.languages[language]));
        if (outcome === "failed") onNotice(t.passage.voiceFailed);
      }}
    >
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-[1.8]" aria-hidden="true">
        <path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" />
      </svg>
    </button>
  );
}
