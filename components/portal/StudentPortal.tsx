"use client";

import type { Locale } from "@/content/levels";
import { Empty, PageHead } from "@/components/ui/kit";
import type { PortalUser } from "./PortalShell";
import { StudentClasses, StudentClassDetail, StudentNotes, StudentRequests, StudentSchedule } from "./student/Core";
import { StudentDashboard } from "./student/Dashboard";
import { StudentAssignmentDetail, StudentAssignments, StudentMaterials } from "./student/Learning";
import { StudentAttemptRunner, StudentExams } from "./student/Exams";
import { StudentCertificates, StudentFinance, StudentReports, StudentRoadmap } from "./student/More";
import { StudentMessages, StudentNotifications, StudentSettings, StudentSurveys, StudentTickets } from "./student/Inbox";

export function StudentPortal({ locale, section, user }: { locale: Locale; section: string[]; user: PortalUser }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const [head, second, third] = section;

  const wrap = (fa: string, en: string, leadFa: string, leadEn: string, content: React.ReactNode) => (
    <div>
      <PageHead eyebrow={T("پرتال زبان‌آموز", "Student portal")} title={T(fa, en)} lead={T(leadFa, leadEn)} />
      {content}
    </div>
  );

  switch (head) {
    case undefined:
    case "":
      return wrap("داشبورد من", "My dashboard", "خلاصهٔ کلاس‌ها، تکالیف، آزمون‌ها و پیشرفت شما.", "An overview of your classes, assignments, exams and progress.", <StudentDashboard locale={locale} />);
    case "classes":
      if (second) return <StudentClassDetail locale={locale} id={second} />;
      return wrap("کلاس‌ها و دوره‌ها", "Classes & courses", "کلاس‌هایی که در آن‌ها ثبت‌نام کرده‌اید.", "Classes you are enrolled in.", <StudentClasses locale={locale} />);
    case "schedule":
      return wrap("برنامهٔ هفتگی", "Schedule", "جلسه‌های پیش روی کلاس‌های شما.", "Upcoming sessions for your classes.", <StudentSchedule locale={locale} />);
    case "assignments":
      if (second) return <StudentAssignmentDetail locale={locale} id={second} />;
      return wrap("تکالیف", "Assignments", "تکالیف کلاس‌های شما، وضعیت تحویل و نمره‌ها.", "Your class assignments, submission status and grades.", <StudentAssignments locale={locale} />);
    case "exams":
      if (second === "attempt" && third) return <StudentAttemptRunner locale={locale} attemptId={third} />;
      return wrap("آزمون‌ها", "Exams", "آزمون‌های کلاس‌ها و آزمون تعیین سطح؛ پاسخ‌ها در حین آزمون ذخیره می‌شوند.", "Class exams and the placement exam; answers are saved while you take them.", <StudentExams locale={locale} />);
    case "reports":
      return wrap("کارنامه‌ها", "Report cards", "کارنامه‌های منتشرشده، نمرهٔ مهارت‌ها و نظر مدرس.", "Published report cards, skill scores and teacher comments.", <StudentReports locale={locale} />);
    case "roadmap":
      return wrap("مسیر یادگیری", "Learning roadmap", "مسیر شش‌سطحی شما و گام‌های پیشنهادی بعدی.", "Your six-level path and recommended next steps.", <StudentRoadmap locale={locale} />);
    case "materials":
      return wrap("منابع و کتاب‌ها", "Materials & books", "منابع کلاس‌ها و کتاب‌های متناسب با سطح شما.", "Class resources and books matching your level.", <StudentMaterials locale={locale} />);
    case "notes":
      return wrap("دفتر یادداشت", "Notebook", "یادداشت‌های شخصی شما برای مرور واژگان و نکته‌ها.", "Your private notes for vocabulary and revision.", <StudentNotes locale={locale} />);
    case "requests":
      return wrap("درخواست‌ها", "Requests", "ثبت‌نام در دوره، درخواست خدمات آموزشی و آزمون تعیین سطح.", "Course registration, learning service requests and the placement exam.", <StudentRequests locale={locale} />);
    case "finance":
      return wrap("مالی", "Finance", "صورتحساب‌ها، پرداخت‌های ثبت‌شده و کدهای تخفیف.", "Invoices, recorded payments and discount codes.", <StudentFinance locale={locale} />);
    case "certificates":
      return wrap("گواهی‌ها", "Certificates", "گواهی‌های پایان دوره و کد راستی‌آزمایی آن‌ها.", "Your course certificates and verification codes.", <StudentCertificates locale={locale} />);
    case "messages":
      return wrap("گفت‌وگوها", "Messages", "گفت‌وگوهای کلاسی، پیام به مدرسان و پشتیبانی آموزشگاه.", "Class conversations, messages to teachers and academy support.", <StudentMessages locale={locale} />);
    case "tickets":
      return wrap("تیکت‌های پشتیبانی", "Support tickets", "پرسش‌ها و درخواست‌های پشتیبانی شما و پاسخ‌های آموزشگاه.", "Your support questions and the academy's replies.", <StudentTickets locale={locale} />);
    case "notifications":
      return wrap("اعلان‌ها", "Notifications", "اعلان‌های شخصی و اطلاعیه‌های آموزشگاه.", "Personal notifications and academy announcements.", <StudentNotifications locale={locale} />);
    case "surveys":
      return wrap("نظرسنجی‌ها", "Surveys", "نظر شما دربارهٔ کلاس‌ها و خدمات آموزشگاه.", "Share your feedback about classes and services.", <StudentSurveys locale={locale} />);
    case "settings":
      return wrap("تنظیمات", "Settings", "مشخصات، زبان، پوسته و ترجیحات اعلان شما.", "Your profile, language, theme and notification preferences.", <StudentSettings locale={locale} user={user} />);
    default:
      return wrap("بخش پیدا نشد", "Section not found", "", "", <Empty icon="help">{T("این بخش در پرتال زبان‌آموز وجود ندارد.", "This section does not exist in the student portal.")}</Empty>);
  }
}
