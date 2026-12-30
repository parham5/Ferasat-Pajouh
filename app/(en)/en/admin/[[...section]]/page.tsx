import type { Metadata } from "next";
import { renderPortal } from "@/components/portal/server";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin portal | Ferasat Pajouh", robots: { index: false, follow: false } };

type Params = Promise<{ section?: string[] }>;

export default async function AdminPortalPage({ params }: { params: Params }) {
  const { section } = await params;
  return renderPortal("en", "ADMIN", section ?? []);
}
