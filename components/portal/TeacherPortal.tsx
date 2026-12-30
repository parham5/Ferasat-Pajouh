"use client";

import type { Locale } from "@/content/levels";
import { Empty, PageHead } from "@/components/ui/kit";
import type { PortalUser } from "./PortalShell";
import { Messenger } from "./Messenger";
import { TeacherDashboard } from "./teacher/dashboard";
import { TeacherClasses } from "./teacher/classes";
import { TeacherClassDetail } from "./teacher/class_detail";
import { TeacherSchedule } from "./teacher/schedule";
import { TeacherAvailability } from "./teacher/availability";
import { TeacherBooks } from "./teacher/books";
import { TeacherResources } from "./teacher/resources";
import { TeacherAssignments } from "./teacher/assignments";
import { TeacherAssignmentDetail } from "./teacher/assignment_detail";
import { TeacherQuestions } from "./teacher/questions";
import { StudentNotifications } from "./student/Inbox";
import { StudentRecord } from "./teacher/StudentRecord";
import { AttemptReview } from "./teacher/AttemptReview";
import { TeacherExams } from "./teacher/exams";
import { TeacherExamDetail } from "./teacher/exam_detail";
import { TeacherReportCards } from "./teacher/report_cards";
import { TeacherReviews } from "./teacher/reviews";
import { TeacherAnnouncements } from "./teacher/announcements";
import { TeacherSettings } from "./teacher/settings";

export function TeacherPortal({ locale, section, user }: { locale: Locale; section: string[]; user: PortalUser }) {
  const T = (fa: string, en: string) => (locale === "fa" ? fa : en);
  const [head, second, third] = section;

  const wrap = (fa: string, en: string, leadFa: string, leadEn: string, content: React.ReactNode) => (
    <div>
      <PageHead eyebrow={T("پرتال مدرس", "Teacher portal")} title={T(fa, en)} lead={T(leadFa, leadEn)} />
      {content}
    </div>
  );

  switch (head) {
    case undefined:
    case "":
      return wrap("داشبورد من", "My dashboard", "خلاصهٔ کلاس‌ها، تکالیف در انتظار نمره‌دهی و جلسات پیش رو.", "An overview of your classes, submissions awaiting grading and upcoming sessions.", <TeacherDashboard locale={locale} />);
    case "students":
      if(second) return <StudentRecord id={second} locale={locale}/>;
      return <TeacherClasses locale={locale}/>;
    case "classes":
      if (second) return <><TeacherClassDetail locale={locale} id={second} /><TeacherAnnouncements locale={locale} id={second} /></>;
      return wrap("کلاس‌های من", "My classes", "کلاس‌هایی که تدریس می‌کنید.", "Classes you teach.", <TeacherClasses locale={locale} />);
    case "schedule":
      return wrap("برنامهٔ کلاس‌ها", "Schedule", "جلسات کلاس‌های شما در بازهٔ زمانی انتخاب‌شده.", "Your class sessions in the selected time window.", <TeacherSchedule locale={locale} />);
    case "availability":
      return wrap("زمان‌های در دسترس", "Availability", "ساعت‌های مشاوره و حضور شما برای برنامه‌ریزی کلاس.", "Your availability windows for class scheduling.", <TeacherAvailability locale={locale} />);
    case "assignments":
      if (second) return <TeacherAssignmentDetail locale={locale} id={second} />;
      return wrap("تکالیف و پاسخ‌ها", "Assignments & grading", "تکالیف کلاس‌ها و نمره‌دهی به پاسخ‌های زبان‌آموزان.", "Class assignments and grading student submissions.", <TeacherAssignments locale={locale} />);
    case "questions":
      return wrap("بانک سؤال", "Question bank", "سوال‌های خود برای تدوین آزمون بسازید و مدیریت کنید.", "Create and manage your questions for building exams.", <TeacherQuestions locale={locale} />);
    case "exams":
      if (second === "attempt" && third) {
        return <AttemptReview locale={locale} id={third} />;
      }
      if (second) return <TeacherExamDetail locale={locale} id={second} />;
      return wrap("آزمون‌ها", "Exams", "آزمون‌های کلاس‌ها، انتشار و نمایش نتایج.", "Class exams, publication and results.", <TeacherExams locale={locale} />);
    case "report-cards":
      return wrap("کارنامه‌ها", "Report cards", "مرور و انتشار کارنامه‌های زبان‌آموزان کلاس‌های شما.", "Review and publish report cards for your classes.", <TeacherReportCards locale={locale} />);
    case "reviews":
      return wrap("درخواست‌های بازبینی", "Grade reviews", "درخواست‌های بازبینی نمره زبان‌آموزان را بررسی و پاسخ دهید.", "Review and respond to student grade review requests.", <TeacherReviews locale={locale} />);
    case "resources":
      return wrap("منابع کلاس", "Class resources", "منابع آموزشی کلاس‌های شما را منتشر و مدیریت کنید.", "Publish and manage learning resources for your classes.", <TeacherResources locale={locale} />);
    case "books":
      return wrap("کتاب‌ها", "Books", "کتاب‌های دوره‌ای را ثبت و مدیریت کنید.", "Register and manage course books.", <TeacherBooks locale={locale} />);
    case "messages":
      return <Messenger locale={locale} listPath="teacher/conversations" messagesPath={(id: string) => `teacher/conversations/${id}/messages`} sendPath={(id: string) => `teacher/conversations/${id}/messages`} titleFa="گفت‌وگوها" titleEn="Messages" />;
    case "notifications":
      return wrap("اعلان‌ها", "Notifications", "اعلان‌های دریافتی و ارسال اعلان به زبان‌آموزان.", "Received notifications and sending announcements to students.", <StudentNotifications locale={locale} />);
    case "settings":
      return wrap("تنظیمات", "Settings", "مشخصات، زبان، پوسته و ترجیحات اعلان شما.", "Your profile, language, theme and notification preferences.", <TeacherSettings locale={locale} user={user} />);
    default:
      return wrap("بخش پیدا نشد", "Section not found", "", "", <Empty icon="help">{T("این بخش در پرتال مدرس وجود ندارد.", "This section does not exist in the teacher portal.")}</Empty>);
  }
}
