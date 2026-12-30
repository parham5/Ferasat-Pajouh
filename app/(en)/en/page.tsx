export const metadata = { alternates: { canonical: "/en", languages: { fa: "/", en: "/en" } } };

import { HomePage } from "@/components/HomePage";

export default function EnglishHome() {
  return <HomePage locale="en" />;
}
