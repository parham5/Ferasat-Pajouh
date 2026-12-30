import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicMetadata, renderPublicPage } from "@/components/public/dispatch";

type Params = Promise<{ slug: string[] }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  return publicMetadata("fa", slug);
}

export default async function PersianCatchAll({ params }: { params: Params }) {
  const { slug } = await params;
  const page = await renderPublicPage("fa", slug);
  if (!page) notFound();
  return page;
}
