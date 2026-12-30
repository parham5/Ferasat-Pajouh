import { visibleGrade } from "./results";
import { prisma } from "@/lib/db";
import { getAcademicPolicy } from "@/lib/services/settings";

export const SKILLS = ["reading", "writing", "speaking", "listening"] as const;
export type SkillName = (typeof SKILLS)[number];
export type Recommendation = {
  id: string;
  type: "SKILL_PRACTICE" | "NEXT_COURSE" | "PENDING_ASSIGNMENT" | "EXAM_PREP" | "MISSION" | "CERTIFICATE" | "PLACEMENT";
  priority: "HIGH" | "MEDIUM" | "LOW";
  titleFa: string;
  titleEn: string;
  reasonFa: string;
  reasonEn: string;
  href: string;
  rule: string;
};

export type RoadmapInput = {
  languageCode: string | null;
  currentLevel: string | null;
  completedLevels: string[];
  skills: Record<SkillName, number> | null;
  pendingAssignments: number;
  examAverage: number | null;
  examsTaken: number;
  hasCertificateForCompletedLevel: boolean;
  passScore: number;
};

export const LEVEL_SEQUENCE = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

export function nextLevel(level: string | null): string | null {
  if (!level) return "A1";
  const index = LEVEL_SEQUENCE.indexOf(level as (typeof LEVEL_SEQUENCE)[number]);
  if (index < 0 || index >= LEVEL_SEQUENCE.length - 1) return null;
  return LEVEL_SEQUENCE[index + 1];
}

/**
 * Transparent rule-based recommendation engine. Every recommendation carries the rule that produced it,
 * so students can see exactly why it was suggested. No machine learning or opaque model is involved.
 */
export function buildRecommendations(input: RoadmapInput): Recommendation[] {
  const recommendations: Recommendation[] = [];
  const passScore = input.passScore;

  if (!input.currentLevel) {
    recommendations.push({
      id: "placement",
      type: "PLACEMENT",
      priority: "HIGH",
      titleFa: "تعیین سطح آنلاین را انجام دهید",
      titleEn: "Take the online placement",
      reasonFa: "هنوز سطح تأییدشده‌ای در پروندهٔ شما ثبت نشده است.",
      reasonEn: "No confirmed level is recorded on your profile yet.",
      href: "/student/exams?placement=1",
      rule: "PLACEMENT_MISSING",
    });
  }

  if (input.skills) {
    for (const skill of SKILLS) {
      const score = input.skills[skill];
      if (score < 60) {
        const labels = { reading: ["خواندن", "Reading"], writing: ["نوشتن", "Writing"], speaking: ["گفتار", "Speaking"], listening: ["شنیدن", "Listening"] }[skill];
        recommendations.push({
          id: `skill-${skill}`,
          type: "SKILL_PRACTICE",
          priority: "HIGH",
          titleFa: `تمرین هدفمند ${labels[0]}`,
          titleEn: `Focused ${labels[1].toLowerCase()} practice`,
          reasonFa: `نمرهٔ آخرین کارنامه در مهارت ${labels[0]} ${score} از ۱۰۰ است؛ تمرین بیشتر این شکاف را می‌بندد.`,
          reasonEn: `Your latest report card score for ${labels[1].toLowerCase()} is ${score}/100; extra practice targets this gap.`,
          href: `/student/materials?skill=${skill}`,
          rule: `SKILL_BELOW_60:${skill}:${score}`,
        });
      } else if (score >= 85) {
        const labels = { reading: ["خواندن", "Reading"], writing: ["نوشتن", "Writing"], speaking: ["گفتار", "Speaking"], listening: ["شنیدن", "Listening"] }[skill];
        recommendations.push({
          id: `skill-strength-${skill}`,
          type: "SKILL_PRACTICE",
          priority: "LOW",
          titleFa: `چالش پیشرفتهٔ ${labels[0]}`,
          titleEn: `Advanced ${labels[1].toLowerCase()} challenge`,
          reasonFa: `نمرهٔ ${labels[0]} شما ${score} از ۱۰۰ است؛ یک فعالیت چالشی شما را جلو می‌اندازد.`,
          reasonEn: `Your ${labels[1].toLowerCase()} score is ${score}/100; a stretch activity keeps you moving forward.`,
          href: `/student/materials?skill=${skill}`,
          rule: `SKILL_ABOVE_85:${skill}:${score}`,
        });
      }
    }
  }

  if (input.pendingAssignments > 0) {
    recommendations.push({
      id: "pending-assignments",
      type: "PENDING_ASSIGNMENT",
      priority: "HIGH",
      titleFa: `${input.pendingAssignments} تکلیف باز دارید`,
      titleEn: `You have ${input.pendingAssignments} open assignment${input.pendingAssignments === 1 ? "" : "s"}`,
      reasonFa: "تکالیف تحویل‌نشده پیش از مهلت باید ثبت شوند.",
      reasonEn: "Assignments must be submitted before their deadlines.",
      href: "/student/assignments",
      rule: "PENDING_ASSIGNMENTS",
    });
  }

  if (input.examAverage !== null && input.examAverage < passScore) {
    recommendations.push({
      id: "exam-prep",
      type: "EXAM_PREP",
      priority: "MEDIUM",
      titleFa: "مرور آزمون‌های اخیر",
      titleEn: "Review your recent exams",
      reasonFa: `میانگین آزمون‌های شما ${input.examAverage} از ۱۰۰ و کمتر از حد قبولی (${passScore}) است.`,
      reasonEn: `Your exam average is ${input.examAverage}/100, below the passing mark (${passScore}).`,
      href: "/student/exams",
      rule: "EXAM_AVERAGE_BELOW_PASS",
    });
  }

  const next = nextLevel(input.currentLevel);
  if (input.currentLevel && next) {
    const weakest = input.skills ? Math.min(...SKILLS.map((s) => input.skills![s])) : 100;
    const ready = input.skills !== null && weakest >= passScore;
    if (ready && input.completedLevels.includes(input.currentLevel) && !recommendations.some((r) => r.priority === "HIGH" && r.type === "SKILL_PRACTICE")) {
      recommendations.push({
        id: `next-course-${next}`,
        type: "NEXT_COURSE",
        priority: "HIGH",
        titleFa: `گام بعدی: سطح ${next}`,
        titleEn: `Next step: level ${next}`,
        reasonFa: `سطح ${input.currentLevel} را گذرانده‌اید و هر چهار مهارت دست‌کم ${passScore} است.`,
        reasonEn: `You completed ${input.currentLevel} and all four skills are at least ${passScore}.`,
        href: `/courses?level=${next}${input.languageCode ? `&language=${input.languageCode}` : ""}`,
        rule: "COMPLETED_LEVEL_AND_PASSING_SKILLS",
      });
    } else if (!input.completedLevels.includes(input.currentLevel)) {
      recommendations.push({
        id: `current-course-${input.currentLevel}`,
        type: "NEXT_COURSE",
        priority: "MEDIUM",
        titleFa: `دوره‌های سطح ${input.currentLevel}`,
        titleEn: `Courses at level ${input.currentLevel}`,
        reasonFa: `سطح ثبت‌شدهٔ شما ${input.currentLevel} است؛ دوره‌های همین سطح را ببینید.`,
        reasonEn: `Your recorded level is ${input.currentLevel}; explore courses at this level.`,
        href: `/courses?level=${input.currentLevel}${input.languageCode ? `&language=${input.languageCode}` : ""}`,
        rule: "CURRENT_LEVEL_COURSES",
      });
    }
  }

  if (input.examsTaken === 0) {
    recommendations.push({
      id: "first-exam",
      type: "MISSION",
      priority: "MEDIUM",
      titleFa: "نخستین آزمون خود را بدهید",
      titleEn: "Take your first exam",
      reasonFa: "هنوز آزمونی در پروندهٔ شما ثبت نشده است؛ آزمون تعیین سطح یا آزمون کلاس را شروع کنید.",
      reasonEn: "You have no exam attempts yet; start a placement test or a class quiz.",
      href: "/student/exams",
      rule: "NO_EXAMS_TAKEN",
    });
  }

  if (input.completedLevels.length > 0 && !input.hasCertificateForCompletedLevel) {
    recommendations.push({
      id: "certificate",
      type: "CERTIFICATE",
      priority: "LOW",
      titleFa: "گواهی پایان دورهٔ خود را ببینید",
      titleEn: "View your course certificate",
      reasonFa: "دورهٔ شما تکمیل شده و گواهی دیجیتال آمادهٔ مشاهده است.",
      reasonEn: "Your course is complete and a digital certificate is ready to view.",
      href: "/student/certificates",
      rule: "COMPLETED_WITHOUT_CERTIFICATE",
    });
  }

  const order = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return recommendations.sort((a, b) => order[a.priority] - order[b.priority]);
}

export type SkillTreeNode = {
  level: string;
  status: "COMPLETED" | "CURRENT" | "LOCKED";
  prerequisiteMet: boolean;
  coursesHref: string;
};

export function buildSkillTree(languageCode: string, currentLevel: string | null, completedLevels: string[]): SkillTreeNode[] {
  const currentIndex = currentLevel ? LEVEL_SEQUENCE.indexOf(currentLevel as (typeof LEVEL_SEQUENCE)[number]) : 0;
  return LEVEL_SEQUENCE.map((level, index) => {
    const completed = completedLevels.includes(level);
    const prerequisiteMet = index === 0 || completedLevels.includes(LEVEL_SEQUENCE[index - 1]);
    let status: SkillTreeNode["status"] = "LOCKED";
    if (completed) status = "COMPLETED";
    else if (index === currentIndex) status = "CURRENT";
    else if (currentIndex > index && prerequisiteMet) status = "COMPLETED";
    return { level, status, prerequisiteMet, coursesHref: `/courses?language=${languageCode}&level=${level}` };
  });
}

export async function getStudentRoadmap(studentId: string, basePath = "") {
  const link = (path: string) => `${basePath}${path}`;
  const policy = await getAcademicPolicy();
  const [enrollments, reports, graded, certificates, placement] = await Promise.all([
    prisma.enrollment.findMany({ where: { studentId, status: { in: ["ACTIVE", "COMPLETED"] } }, orderBy: { enrolledAt: "desc" }, include: { class: { include: { course: { include: { level: true } } } } } }),
    prisma.reportCard.findMany({ where: { studentId, status: "PUBLISHED" }, orderBy: { publishedAt: "desc" } }),
    prisma.examAttempt.findMany({ where: { studentId, status: "GRADED", score: { not: null }, maxScore: { gt: 0 } }, include: { exam: true } }),
    prisma.certificate.findMany({ where: { studentId, status: "VALID" } }),
    prisma.placementResult.findFirst({ where: { userId: studentId, status: "CONFIRMED" }, orderBy: { createdAt: "desc" } }),
  ]);
  const activeClass = enrollments.find((e) => e.status === "ACTIVE");
  const lastCourse = activeClass?.class.course ?? enrollments[0]?.class.course;
  const languageCode = lastCourse?.languageCode ?? placement?.languageCode ?? "en";
  const attempts = graded.filter((a) => visibleGrade(a) && a.exam.languageCode === languageCode);
  const completedLevels = Array.from(new Set(enrollments.filter((e) => e.status === "COMPLETED" && e.passed && e.class.course.languageCode === languageCode).map((e) => e.class.course.levelCode))).sort();
  const currentLevel = activeClass?.class.course.levelCode ?? (placement?.languageCode === languageCode ? placement.levelCode : null) ?? completedLevels[completedLevels.length - 1] ?? null;
  // Open assignments: published assignments for active classes with no submission from this student.
  const activeClassIds = enrollments.filter((e) => e.status === "ACTIVE").map((e) => e.classId);
  const pendingAssignments = activeClassIds.length
    ? await prisma.assignment.count({ where: { classId: { in: activeClassIds }, isPublished: true, dueAt: { gte: new Date() }, submissions: { none: { studentId } } } })
    : 0;
  const latest = reports.find((r) => enrollments.some((e) => e.classId === r.classId && e.class.course.languageCode === languageCode));
  const skills: Record<SkillName, number> | null = latest ? { reading: latest.reading, writing: latest.writing, speaking: latest.speaking, listening: latest.listening } : null;
  const examAverage = attempts.length ? Math.round(attempts.reduce((sum, a) => sum + ((a.score ?? 0) / (a.maxScore || 1)) * 100, 0) / attempts.length) : null;
  const input: RoadmapInput = {
    languageCode,
    currentLevel,
    completedLevels,
    skills,
    pendingAssignments,
    examAverage,
    examsTaken: attempts.length,
    hasCertificateForCompletedLevel: certificates.some((c) => c.languageCode === languageCode && completedLevels.includes(c.levelCode)),
    passScore: policy.passScore,
  };
  const recommendations = buildRecommendations(input).map((r) => ({ ...r, href: link(r.href) }));
  const tree = buildSkillTree(languageCode, currentLevel, completedLevels).map((t) => ({ ...t, coursesHref: link(t.coursesHref) }));
  const avgSkill = skills ? Math.round(SKILLS.reduce((s, k) => s + skills[k], 0) / 4) : 0;
  return { input, recommendations, skillTree: tree, progress: { xpAverage: avgSkill, cefrIndex: currentLevel ? LEVEL_SEQUENCE.indexOf(currentLevel as (typeof LEVEL_SEQUENCE)[number]) + 1 : 0, total: 6 }, latestReport: latest ?? null };
}
