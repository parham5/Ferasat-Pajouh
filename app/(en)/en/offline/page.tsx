import { publicMetadata } from "@/components/public/dispatch";
export const generateMetadata = () => publicMetadata("en", ["offline"]);
import { StatePage } from "@/components/public/pages-core";
import { SiteFooter } from "@/components/site/SiteFooter";
import { SiteHeader } from "@/components/site/SiteHeader";

export default function EnglishOffline() {
  return (
    <div className="surface flex min-h-dvh flex-col">
      <SiteHeader locale="en" user={null} />
      <main id="main" className="grow">
        <StatePage locale="en" kind="offline" />
      </main>
      <SiteFooter locale="en" />
    </div>
  );
}
