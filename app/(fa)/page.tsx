export const metadata = { alternates: { canonical: "/", languages: { fa: "/", en: "/en" } } };

import { HomePage } from "@/components/HomePage";

export default function PersianHome() {
  return <HomePage locale="fa" />;
}
