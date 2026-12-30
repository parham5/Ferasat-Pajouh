"use client";

import dynamic from "next/dynamic";
import type { Locale } from "@/content/levels";

// The virtual academy (and behind it three.js) is only downloaded when this page is opened.
const VirtualAcademy = dynamic(() => import("./VirtualAcademy"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-[60vh] place-items-center bg-charcoal text-ivory" role="status">
      <span className="inline-flex items-center gap-2 text-sm">
        <span className="spin inline-block size-4 rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
        در حال بارگذاری آکادمی مجازی… / Loading the virtual academy…
      </span>
    </div>
  ),
});

export function VirtualAcademyLoader({ locale }: { locale: Locale }) {
  return <VirtualAcademy locale={locale} />;
}
