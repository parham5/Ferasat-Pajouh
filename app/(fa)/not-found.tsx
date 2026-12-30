import { StatePage } from "@/components/public/pages-core";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

export default function PersianNotFound() {
  return (
    <div className="surface flex min-h-dvh flex-col">
      <SiteHeader locale="fa" user={null} />
      <main id="main" className="grow">
        <StatePage locale="fa" kind="notFound" />
      </main>
      <SiteFooter locale="fa" />
    </div>
  );
}
