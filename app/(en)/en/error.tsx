"use client";

import { StatePage } from "@/components/public/pages-core";

export default function EnglishError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="surface flex min-h-dvh flex-col items-center justify-center">
      <StatePage locale="en" kind="error" />
      <button type="button" className="btn" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
