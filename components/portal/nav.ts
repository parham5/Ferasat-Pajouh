import type { Locale } from "@/content/levels";
import { portalHref } from "@/components/site/paths";

export type PortalRole = "STUDENT" | "TEACHER" | "ADMIN";

export type NavItem = { key: string; icon: string; fa: string; en: string; end?: boolean };

const STUDENT: NavItem[] = [
  { key: "", icon: "home", fa: "داشبورد", en: "Dashboard", end: true },
  { key: "classes", icon: "book", fa: "کلاس‌ها و دوره‌ها", en: "Classes & courses" },
  { key: "schedule", icon: "calendar", fa: "برنامهٔ هفتگی", en: "Schedule" },
  { key: "assignments", icon: "task", fa: "تکالیف", en: "Assignments" },
  { key: "exams", icon: "exam", fa: "آزمون‌ها", en: "Exams" },
  { key: "reports", icon: "chart", fa: "کارنامه‌ها", en: "Report cards" },
  { key: "roadmap", icon: "roadmap", fa: "مسیر یادگیری", en: "Learning roadmap" },
  { key: "materials", icon: "folder", fa: "منابع و کتاب‌ها", en: "Materials & books" },
  { key: "notes", icon: "edit", fa: "دفتر یادداشت", en: "Notebook" },
  { key: "requests", icon: "send", fa: "درخواست‌ها", en: "Requests" },
  { key: "finance", icon: "wallet", fa: "مالی", en: "Finance" },
  { key: "certificates", icon: "certificate", fa: "گواهی‌ها", en: "Certificates" },
  { key: "messages", icon: "chat", fa: "گفت‌وگوها", en: "Messages" },
  { key: "tickets", icon: "ticket", fa: "پشتیبانی", en: "Support tickets" },
  { key: "notifications", icon: "bell", fa: "اعلان‌ها", en: "Notifications" },
  { key: "surveys", icon: "help", fa: "نظرسنجی‌ها", en: "Surveys" },
  { key: "settings", icon: "gear", fa: "تنظیمات", en: "Settings" },
];

const TEACHER: NavItem[] = [
  { key: "", icon: "home", fa: "داشبورد", en: "Dashboard", end: true },
  { key: "classes", icon: "book", fa: "کلاس‌های من", en: "My classes" },
  { key: "schedule", icon: "calendar", fa: "برنامهٔ کلاس‌ها", en: "Schedule" },
  { key: "availability", icon: "clock", fa: "زمان‌های در دسترس", en: "Availability" },
  { key: "assignments", icon: "task", fa: "تکالیف و پاسخ‌ها", en: "Assignments & grading" },
  { key: "questions", icon: "help", fa: "بانک سؤال", en: "Question bank" },
  { key: "exams", icon: "exam", fa: "آزمون‌ها", en: "Exams" },
  { key: "report-cards", icon: "chart", fa: "کارنامه‌ها", en: "Report cards" },
  { key: "reviews", icon: "flag", fa: "درخواست‌های بازبینی", en: "Grade reviews" },
  { key: "resources", icon: "folder", fa: "منابع کلاس", en: "Class resources" },
  { key: "books", icon: "book", fa: "کتاب‌ها", en: "Books" },
  { key: "messages", icon: "chat", fa: "گفت‌وگوها", en: "Messages" },
  { key: "notifications", icon: "bell", fa: "اعلان‌ها", en: "Notifications" },
  { key: "settings", icon: "gear", fa: "تنظیمات", en: "Settings" },
];

const ADMIN: NavItem[] = [
  { key: "", icon: "home", fa: "داشبورد", en: "Dashboard", end: true },
  { key: "requests", icon: "send", fa: "درخواست‌ها و سرنخ‌ها", en: "Requests & leads" },
  { key: "users", icon: "users", fa: "کاربران", en: "Users" },
  { key: "academic", icon: "building", fa: "مدیریت آموزشی", en: "Academic management" },
  { key: "evaluation", icon: "chart", fa: "ارزشیابی و گواهی‌ها", en: "Evaluation & certificates" },
  { key: "finance", icon: "wallet", fa: "مالی", en: "Finance" },
  { key: "tickets", icon: "ticket", fa: "تیکت‌های پشتیبانی", en: "Support tickets" },
  { key: "messages", icon: "chat", fa: "گفت‌وگوها", en: "Conversations" },
  { key: "announcements", icon: "megaphone", fa: "اطلاعیه‌ها", en: "Announcements" },
  { key: "gamification", icon: "spark", fa: "بازی‌وارسازی", en: "Gamification" },
  { key: "notifications", icon: "bell", fa: "ارسال اعلان", en: "Send notifications" },
  { key: "surveys", icon: "help", fa: "نظرسنجی‌ها", en: "Surveys" },
  { key: "recoveries", icon: "lock", fa: "بازیابی رمز", en: "Password recovery" },
  { key: "audit", icon: "shield", fa: "گزارش رویدادها", en: "Audit log" },
  { key: "settings", icon: "gear", fa: "تنظیمات سامانه", en: "System settings" },
];

export const NAV: Record<PortalRole, NavItem[]> = { STUDENT, TEACHER, ADMIN };

export const ROLE_LABEL: Record<PortalRole, [string, string]> = {
  STUDENT: ["پرتال زبان‌آموز", "Student portal"],
  TEACHER: ["پرتال مدرس", "Teacher portal"],
  ADMIN: ["پرتال مدیریت", "Admin portal"],
};

export function navHref(locale: Locale, role: PortalRole, key: string): string {
  return portalHref(locale, role, key || undefined);
}

/** Whether a nav item is active for the current section path. */
export function isNavActive(item: NavItem, pathname: string, locale: Locale, role: PortalRole): boolean {
  const target = navHref(locale, role, item.key);
  if (item.end || item.key === "") return pathname === target || pathname === `${target}/`;
  return pathname === target || pathname.startsWith(`${target}/`);
}
