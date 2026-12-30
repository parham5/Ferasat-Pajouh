import { PwaRegister } from "@/components/site/PwaRegister";
import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import "@fontsource-variable/inter";
import "@fontsource-variable/vazirmatn";
import "../globals.css";
import { COPY } from "@/content/copy";

export const metadata: Metadata = {
  title: COPY.en.meta.title,
  description: COPY.en.meta.description,
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
};

export const viewport: Viewport = { themeColor: "#151412" };

export default async function EnglishLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="icon" href="/icons/favicon-32x32.png" sizes="32x32" type="image/png" />
        <link rel="icon" href="/icons/favicon-16x16.png" sizes="16x16" type="image/png" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" sizes="180x180" type="image/png" />
      </head>
      <body>{children}<PwaRegister locale="en" /></body>
    </html>
  );
}
