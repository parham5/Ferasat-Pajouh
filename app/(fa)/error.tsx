"use client";

import { StatePage } from "@/components/public/pages-core";

export default function PersianError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="surface flex min-h-dvh flex-col items-center justify-center">
      <StatePage locale="fa" kind="error" />
      <button type="button" className="btn" onClick={reset}>
        تلاش دوباره
      </button>
    </div>
  );
}
