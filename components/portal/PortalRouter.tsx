"use client";
import dynamic from "next/dynamic";


import type { Locale } from "@/content/levels";
import type { PortalRole } from "./nav";
import type { PortalUser } from "./PortalShell";
const StudentPortal = dynamic(() => import("./StudentPortal").then(module => module.StudentPortal));
const TeacherPortal = dynamic(() => import("./TeacherPortal").then(module => module.TeacherPortal));
const AdminPortal = dynamic(() => import("./AdminPortal").then(module => module.AdminPortal));

export function PortalRouter({ locale, role, section, user }: { locale: Locale; role: PortalRole; section: string[]; user: PortalUser }) {
  if (role === "STUDENT") return <StudentPortal locale={locale} section={section} user={user} />;
  if (role === "TEACHER") return <TeacherPortal locale={locale} section={section} user={user} />;
  return <AdminPortal locale={locale} section={section} />;
}
