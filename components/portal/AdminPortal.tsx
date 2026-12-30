"use client";

import type { Locale } from "@/content/levels";
import { Empty, PageHead } from "@/components/ui/kit";
import { AdminDashboard } from "./admin/dashboard";
import { AdminRequests } from "./admin/requests";
import { AdminUsers } from "./admin/users";
import { AdminAcademic } from "./admin/academic";
import { AdminEvaluation } from "./admin/evaluation";
import { AdminFinance } from "./admin/finance";
import { AdminTickets } from "./admin/tickets";
import { AdminConversations } from "./admin/conversations";
import { AdminAnnouncements } from "./admin/announcements";
import { AdminGamification } from "./admin/gamification";
import { AdminNotifications } from "./admin/notifications";
import { AdminSurveys } from "./admin/surveys";
import { AdminRecoveries } from "./admin/recoveries";
import { AdminAudit } from "./admin/audit";
import { AdminSettings } from "./admin/settings";

export function AdminPortal({ locale, section }: { locale: Locale; section: string[] }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const [head] = section;

  const wrap = (fa: string, en: string, leadFa: string, leadEn: string, content: React.ReactNode) => (
    <div>
      <PageHead eyebrow={T("پرتال مدیریت", "Admin portal")} title={T(fa, en)} lead={T(leadFa, leadEn)} />
      {content}
    </div>
  );

  switch (head) {
    case undefined:
    case "":
      return wrap("داشبورد مدیریت", "Admin dashboard", "خلاصهٔ درخواست‌ها، کاربران و وضعیت سامانه.", "Overview of requests, users and system status.", <AdminDashboard locale={locale} />);
    case "requests":
      return wrap("درخواست‌ها و سرنخ‌ها", "Requests & leads", "درخواست‌های ثبت‌نام، خدمات و سرنخ‌های تماس را مدیریت کنید.", "Manage registration requests, service requests and leads.", <AdminRequests locale={locale} />);
    case "users":
      return wrap("کاربران", "Users", "حساب‌های زبان‌آموزان و کارکنان را مدیریت کنید.", "Manage student and staff accounts.", <AdminUsers locale={locale} />);
    case "academic":
      return wrap("مدیریت آموزشی", "Academic management", "دوره‌ها، ترم‌ها، کلاس‌ها و کلاس‌های تحصیلی را مدیریت کنید.", "Manage courses, terms, classes and classrooms.", <AdminAcademic locale={locale} />);
    case "evaluation":
      return wrap("ارزشیابی و گواهی‌ها", "Evaluation & certificates", "کارنامه‌ها، درخواست‌های بازبینی و گواهی‌ها را مدیریت کنید.", "Manage report cards, grade reviews and certificates.", <AdminEvaluation locale={locale} />);
    case "finance":
      return wrap("مالی", "Finance", "صورتحساب‌ها، پرداخت‌ها، تخفیفات و بازپرداخت‌ها را مدیریت کنید.", "Manage invoices, payments, discounts and reversals.", <AdminFinance locale={locale} />);
    case "tickets":
      return wrap("تیکت‌های پشتیبانی", "Support tickets", "تیکت‌های کاربران را بررسی و پاسخ دهید.", "Review and respond to user support tickets.", <AdminTickets locale={locale} />);
    case "messages":
      return <AdminConversations locale={locale} />;
    case "announcements":
      return wrap("اطلاعیه‌ها", "Announcements", "اطلاعیه‌های عمومی و کلاس‌بندی را منتشر و مدیریت کنید.", "Publish and manage general and class announcements.", <AdminAnnouncements locale={locale} />);
    case "gamification":
      return wrap("بازی‌وارسازی", "Gamification", "مأموریت‌ها، دستاوردها، آیتم‌ها، رویدادها و اعلان‌ها را مدیریت کنید.", "Manage missions, achievements, items, events and notifications.", <AdminGamification locale={locale} />);
    case "notifications":
      return wrap("ارسال اعلان", "Send notifications", "اعلان را به گروهی از کاربران یا همه ارسال کنید.", "Send notifications to a user group or all users.", <AdminNotifications locale={locale} />);
    case "surveys":
      return wrap("نظرسنجی‌ها", "Surveys", "نظرسنجی‌های فعال را مدیریت کنید و پاسخ‌ها را مرور کنید.", "Manage active surveys and review responses.", <AdminSurveys locale={locale} />);
    case "recoveries":
      return wrap("بازیابی رمز", "Password recovery", "درخواست‌های بازیابی گذرواژه را تأیید یا رد کنید.", "Approve or reject password recovery requests.", <AdminRecoveries locale={locale} />);
    case "audit":
      return wrap("گزارش رویدادها", "Audit log", "رویدادهای سیستم و عملیات اصلی را مرور کنید.", "Review system events and key operations.", <AdminAudit locale={locale} />);
    case "settings":
      return wrap("تنظیمات سامانه", "System settings", "تنظیمات آموزشی، آزمون، بازی‌وارسازی، تماس و سایت را مدیریت کنید.", "Manage academic, exam, gamification, contact and site settings.", <AdminSettings locale={locale} />);
    default:
      return wrap("بخش پیدا نشد", "Section not found", "", "", <Empty icon="help">{T("این بخش در پرتال مدیریت وجود ندارد.", "This section does not exist in the admin portal.")}</Empty>);
  }
}
