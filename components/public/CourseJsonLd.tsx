import { headers } from "next/headers";
import type { Locale } from "@/content/levels";

/** Structured data for course pages (schema.org Course). Purely derived from database content. */
export async function CourseJsonLd({ locale, course }: { locale: Locale; course: { name: string; description: string; slug: string } }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const data = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: course.name,
    description: course.description,
    inLanguage: locale === "fa" ? "fa" : "en",
    url: `${locale === "en" ? "/en" : ""}/courses/${course.slug}`,
    provider: { "@type": "EducationalOrganization", name: locale === "fa" ? "آموزشگاه زبان فراست‌پژوه" : "Ferasat Pajouh Language Academy", telephone: "+989144102354" },
  };
  // Escape "<" so the JSON can never close the script element early.
  return <script type="application/ld+json" nonce={nonce}>{JSON.stringify(data).replace(/</g, "\\u003c")}</script>;
}
