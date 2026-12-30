import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicMetadata, renderPublicPage } from "@/components/public/dispatch";

type Params = Promise<{ slug: string[] }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  return publicMetadata("en", slug);
}

export default async function EnglishCatchAll({ params }: { params: Params }) {
  const { slug } = await params;
  const page = await renderPublicPage("en", slug);
  if (!page) notFound();
  return page;
}
