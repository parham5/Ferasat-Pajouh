"use client";

import type { Locale } from "@/content/levels";

const nameOf = (stop: number, locale: Locale) => (stop === 0 ? `stop-0-${locale}` : `stop-${stop}`);

/** Still views of the passage: the Lightweight experience, and the poster while 3D loads. */
export function Plates({ stop, locale, posterOnly }: { stop: number; locale: Locale; posterOnly: boolean }) {
  const shown = posterOnly ? [stop] : Array.from({ length: 8 }, (_, i) => i).filter((i) => Math.abs(i - stop) <= 1);
  return (
    <div className="absolute inset-0" aria-hidden="true">
      {shown.map((i) => (
        <picture key={i}>
          <source media="(max-aspect-ratio: 9/10)" srcSet={`/plates/${nameOf(i, locale)}-tall.webp`} />
          {/* A plain img keeps the art-directed sources; the files are already sized and compressed. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/plates/${nameOf(i, locale)}-wide.webp`}
            alt=""
            fetchPriority={i === 0 ? "high" : "auto"}
            className="plate absolute inset-0 size-full object-cover"
            style={{ opacity: i === stop ? 1 : 0 }}
          />
        </picture>
      ))}
    </div>
  );
}
