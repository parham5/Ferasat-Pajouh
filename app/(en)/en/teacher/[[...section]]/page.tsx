import type { Metadata } from "next";
import { renderPortal } from "@/components/portal/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teacher portal | Ferasat Pajouh", robots: { index: false, follow: false } };

type Params = Promise<{ section?: string[] }>;

export default async function TeacherPortalPage({ params }: { params: Params }) {
  const { section } = await params;
  return renderPortal("en", "TEACHER", section ?? []);
}
