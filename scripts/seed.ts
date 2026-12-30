/* Development seed. Safe demonstration data only — never real student information. */
import fs from "node:fs";
import path from "node:path";
import { PrismaClient, type AgeGroup, type ClassFormat, type Difficulty, type QuestionType, type Skill } from "@prisma/client";
import { hashPassword } from "../lib/auth/password";
import { periodKeyFor, xpForLevel } from "../lib/services/gamification";

const prisma = new PrismaClient();
const TEHRAN_OFFSET = 210;
const now = new Date();
const addDays = (days: number, from = now) => new Date(from.getTime() + days * 86400000);

function tehranInstant(date: string, minute: number) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0) - TEHRAN_OFFSET * 60000 + minute * 60000);
}
function tehranDate(offsetDays: number) {
  const shifted = new Date(Date.now() + TEHRAN_OFFSET * 60000 + offsetDays * 86400000);
  return shifted.toISOString().slice(0, 10);
}
function weekdayOf(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
function sessionDates(centerOffset: number, from: number, to: number, weekdays: number[], minute: number, durationMin: number) {
  const rows: { startsAt: Date; endsAt: Date }[] = [];
  for (let offset = from; offset <= to; offset++) {
    const date = tehranDate(centerOffset + offset);
    if (!weekdays.includes(weekdayOf(date))) continue;
    const startsAt = tehranInstant(date, minute);
    rows.push({ startsAt, endsAt: new Date(startsAt.getTime() + durationMin * 60000) });
  }
  return rows;
}
const minuteOf = (h: number, m = 0) => h * 60 + m;

const LEVELS = [
  { code: "A1", order: 1, nameFa: "نخستین واژه‌ها", nameEn: "First words", canFa: "سلام کردن، معرفی خود و پرسش‌های ساده", canEn: "Greet people, introduce yourself, ask simple questions" },
  { code: "A2", order: 2, nameFa: "گفت‌وگوی روزمره", nameEn: "Everyday talk", canFa: "صحبت دربارهٔ خانواده، خرید و کارهای هر روز", canEn: "Talk about family, shopping and daily routines" },
  { code: "B1", order: 3, nameFa: "استقلال در زبان", nameEn: "On your own", canFa: "سفر، تعریف خاطره و بیان نظر شخصی", canEn: "Travel, tell a story and give your opinion" },
  { code: "B2", order: 4, nameFa: "گفت‌وگوی آزاد", nameEn: "Free conversation", canFa: "بحث روان دربارهٔ موضوع‌های آشنا و تازه", canEn: "Discuss familiar and new subjects with ease" },
  { code: "C1", order: 5, nameFa: "بیان دقیق", nameEn: "Precise expression", canFa: "نوشتن و سخن گفتن سنجیده در کار و دانشگاه", canEn: "Write and speak with care at work or university" },
  { code: "C2", order: 6, nameFa: "چیرگی", nameEn: "Mastery", canFa: "درک ظرافت‌ها و بیان هر معنا با لحن دلخواه", canEn: "Catch every nuance and choose your own tone" },
] as const;

const AGE_LABEL: Record<AgeGroup, { fa: string; en: string; maxLevel: number }> = {
  CHILDREN: { fa: "کودکان", en: "Children", maxLevel: 3 },
  TEENAGERS: { fa: "نوجوانان", en: "Teenagers", maxLevel: 5 },
  ADULTS: { fa: "بزرگسالان", en: "Adults", maxLevel: 6 },
};
const FORMAT_LABEL: Record<ClassFormat, { fa: string; en: string }> = {
  GROUP: { fa: "گروهی حضوری", en: "In-person group" },
  PRIVATE: { fa: "خصوصی حضوری", en: "In-person private" },
  ONLINE: { fa: "آنلاین زنده", en: "Live online" },
  IN_PERSON: { fa: "حضوری", en: "In person" },
};

async function clearAll() {
  const tables = [
    "SubmissionAttachment", "AssignmentSubmission", "Assignment", "Resource", "AttemptAnswer", "GradeReviewRequest", "ReportCard", "Certificate",
    "ProgressionRecord", "ExamAttempt", "ExamQuestion", "Exam", "Question", "ClassSession", "Enrollment", "RegistrationRequest", "ServiceRequest",
    "ClassGroup", "TeacherAvailability", "Classroom", "CoursePrerequisite", "Book", "Course", "AcademicTerm", "Invoice", "Payment",
    "FinancialAdjustment", "DiscountRedemption", "DiscountCode", "StudentInventory", "GameItem", "XpTransaction", "CoinTransaction", "MissionProgress",
    "Mission", "StudentAchievement", "Achievement", "RankingSnapshot", "SeasonalEvent", "SurveyResponse", "Survey", "NotebookNote",
    "TicketReply", "SupportTicket", "ConversationParticipant", "Message", "Conversation", "FileAsset", "Notification", "Announcement", "PlacementResult",
    "PlacementAppointment", "ConsultationRequest", "ContactMessage", "PasswordRecoveryRequest", "Session", "AuditLog", "RateLimitBucket",
    "SystemSetting", "StudentProfile", "TeacherProfile", "User", "Language", "Level",
  ];
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables.map((t) => `"${t}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

function ensureDemoFiles() {
  const dir = process.env.UPLOAD_DIR || path.join(process.cwd(), "storage", "uploads");
  fs.mkdirSync(dir, { recursive: true });
  const listening = path.join(dir, "demo-listening.wav");
  if (!fs.existsSync(listening)) fs.copyFileSync(path.resolve("tests/fixtures/demo-listening.wav"), listening, fs.constants.COPYFILE_EXCL);
  const notes = "Ferasat Pajouh — Demo study notes (English A2)\n\nThese notes are demonstration material for local evaluation.\n1. Use the present simple for routines: She goes to school every day.\n2. Use since with a starting point: I have lived here since 2019.\n3. Practise listening every day for ten minutes.\n";
  fs.writeFileSync(path.join(dir, "demo-a2-study-notes.txt"), notes, "utf8");
  const pdf = `%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 92>>stream\nBT /F1 20 Tf 60 760 Td (Ferasat Pajouh - Demo Vocabulary List A2) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`;
  fs.writeFileSync(path.join(dir, "demo-a2-vocabulary.pdf"), pdf, "latin1");
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "yes") {
    throw new Error("Refusing to reset demo data in production. Set SEED_ALLOW_PRODUCTION=yes only for a disposable demo environment.");
  }
  const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
  const reset = process.env.SEED_CONFIRM_DATABASE === database;
  if (!reset && await prisma.user.count()) throw new Error("Use a fresh demo database or explicitly set SEED_CONFIRM_DATABASE to the disposable database name.");
  const { SEED_ADMIN_PASSWORD: adminPassword, SEED_TEACHER_PASSWORD: teacherPassword, SEED_STUDENT_PASSWORD: studentPassword } = process.env;
  if (!adminPassword || !teacherPassword || !studentPassword || new Set([adminPassword, teacherPassword, studentPassword]).size !== 3) throw new Error("Provide three distinct seed passwords.");
  ensureDemoFiles();
  if (reset) await clearAll();


  // Settings
  await prisma.systemSetting.createMany({
    data: [
      { key: "academy.contact", value: { phone: "09144102354", email: null, addressFa: null, addressEn: null, hoursFa: null, hoursEn: null, location: "Tabriz, Iran" } },
      { key: "academic.policy", value: { passScore: 60, minAttendanceNote: "Attendance is outside this platform's scope.", allowAdminException: true, requirePrerequisite: true, autoPublishResults: false } },
      { key: "exam.policy", value: { defaultPassScore: 60, maxIntegrityEventsBeforeNote: 3, graceSecondsOnSubmit: 5, allowAnswerReviewAfterClose: true, placementLevelBands: { A1: 20, A2: 35, B1: 50, B2: 65, C1: 80, C2: 92 } } },
      { key: "gamification.config", value: { xpPerExamPass: 120, xpPerAssignment: 40, xpPerMissionBonus: 10, coinsPerLevelUp: 25, leaderboardEnabled: true, leaderboardScope: "ACADEMY", chestRewards: [{ coins: 15, itemChance: 0.5 }, { coins: 30, itemChance: 0.35 }, { coins: 50, itemChance: 0.15 }] } },
    ],
  });

  // Catalogue
  await prisma.language.createMany({
    data: [
      { code: "en", nameFa: "انگلیسی", nameEn: "English" },
      { code: "tr", nameFa: "ترکی استانبولی", nameEn: "Istanbul Turkish" },
    ],
  });
  await prisma.level.createMany({ data: LEVELS.map((l) => ({ ...l })) });

  const courseSpecs: { lang: "en" | "tr"; level: string; age: AgeGroup; format: ClassFormat }[] = [];
  for (const lang of ["en", "tr"] as const) {
    for (const level of LEVELS) {
      courseSpecs.push({ lang, level: level.code, age: "ADULTS", format: "GROUP" });
      courseSpecs.push({ lang, level: level.code, age: "ADULTS", format: "ONLINE" });
      if (level.order <= 5) courseSpecs.push({ lang, level: level.code, age: "TEENAGERS", format: "GROUP" });
      if (level.order <= 3) courseSpecs.push({ lang, level: level.code, age: "CHILDREN", format: "GROUP" });
    }
  }
  const courses = new Map<string, { id: string }>();
  for (const spec of courseSpecs) {
    const langName = spec.lang === "en" ? { fa: "انگلیسی", en: "English" } : { fa: "ترکی استانبولی", en: "Istanbul Turkish" };
    const levelInfo = LEVELS.find((l) => l.code === spec.level)!;
    const formatName = FORMAT_LABEL[spec.format];
    const ageName = AGE_LABEL[spec.age];
    const slug = `${spec.lang}-${spec.level.toLowerCase()}-${spec.age.toLowerCase()}-${spec.format.toLowerCase()}`;
    const course = await prisma.course.create({
      data: {
        slug,
        languageCode: spec.lang,
        levelCode: spec.level,
        ageGroup: spec.age,
        format: spec.format,
        titleFa: `دورهٔ ${langName.fa} ${spec.level} — ${formatName.fa} ${ageName.fa}`,
        titleEn: `${langName.en} ${spec.level} — ${formatName.en} for ${ageName.en}`,
        summaryFa: `دورهٔ سطح ${spec.level} (${levelInfo.nameFa}) برای ${ageName.fa} در قالب ${formatName.fa}. توانایی پایان دوره: ${levelInfo.canFa}`,
        summaryEn: `Level ${spec.level} (${levelInfo.nameEn}) for ${ageName.en} in a ${formatName.en.toLowerCase()} format. Exit ability: ${levelInfo.canEn}`,
        durationSessions: spec.level === "A1" || spec.level === "A2" ? 16 : 20,
        capacity: spec.format === "ONLINE" ? 14 : 10,
        tuitionRial: null,
        isPublished: true,
      },
    });
    courses.set(slug, course);
    if (levelInfo.order > 1) {
      await prisma.coursePrerequisite.create({ data: { courseId: course.id, requiredCode: LEVELS[levelInfo.order - 2].code } });
    }
  }
  await prisma.book.createMany({
    data: (["en", "tr"] as const).flatMap((lang) =>
      LEVELS.map((level) => ({
        titleFa: `کتاب دورهٔ ${lang === "en" ? "انگلیسی" : "ترکی استانبولی"} ${level.code} (نسخهٔ آزمایشی)`,
        titleEn: `${lang === "en" ? "English" : "Turkish"} ${level.code} Course Book (starter edition)`,
        languageCode: lang,
        levelCode: level.code,
        descriptionFa: "منبع درسی پایه هم‌راستا با چارچوب CEFR؛ محتوای نهایی توسط آموزشگاه تأیید می‌شود.",
        descriptionEn: "A CEFR-aligned core resource; final content is confirmed by the academy.",
      })),
    ),
  });

  const term = await prisma.academicTerm.create({
    data: { nameFa: "ترم نمایشی — بهار ۱۴۰۵", nameEn: "Demo Term — Spring 1405", startDate: addDays(-45), endDate: addDays(75), isActive: true },
  });
  const pastTerm = await prisma.academicTerm.create({
    data: { nameFa: "ترم نمایشی — زمستان ۱۴۰۴", nameEn: "Demo Term — Winter 1404", startDate: addDays(-140), endDate: addDays(-46), isActive: false },
  });
  const room1 = await prisma.classroom.create({ data: { name: "Room 1 (Demo)", capacity: 12 } });
  const room2 = await prisma.classroom.create({ data: { name: "Room 2 (Demo)", capacity: 8 } });

  // Accounts
  const admin = await prisma.user.create({
    data: { role: "ADMIN", firstName: "Demo", lastName: "Administrator", mobile: "09140000001", email: "admin@demo.ferasat.local", passwordHash: hashPassword(adminPassword), locale: "FA" },
  });
  const teacher1 = await prisma.user.create({
    data: {
      role: "TEACHER", firstName: "Sample", lastName: "Teacher", mobile: "09140000002", email: "teacher@demo.ferasat.local", passwordHash: hashPassword(teacherPassword), locale: "FA",
      teacher: { create: { bioFa: "این نمایه یک حساب نمایشی برای ارزیابی محلی سامانه است و معرف مدرس واقعی آموزشگاه نیست.", bioEn: "This is a demonstration account for local evaluation and does not represent a real academy teacher.", specialties: ["ENGLISH", "ADULTS", "ONLINE"], languages: ["en"] } },
    },
  });
  const teacher2 = await prisma.user.create({
    data: {
      role: "TEACHER", firstName: "Sample", lastName: "Instructor", mobile: "09140000004", email: "teacher2@demo.ferasat.local", passwordHash: hashPassword(teacherPassword), locale: "FA",
      teacher: { create: { bioFa: "حساب نمایشی برای ارزیابی سامانه؛ معرف مدرس واقعی نیست.", bioEn: "Demonstration account for system evaluation; not a real teacher profile.", specialties: ["TURKISH", "CHILDREN"], languages: ["tr", "en"] } },
    },
  });
  const student = await prisma.user.create({
    data: {
      role: "STUDENT", firstName: "Sample", lastName: "Student", mobile: "09140000003", nationalId: "0010000003", email: "student@demo.ferasat.local", passwordHash: hashPassword(studentPassword), locale: "FA",
      student: { create: { ageGroup: "ADULTS", xp: 360, coins: 90, level: 3, equipped: { THEME: "theme-ivory", HAIR: "hair-classic", OUTFIT: "outfit-basic" } } },
    },
  });
  const otherStudents = [] as { id: string; firstName: string; lastName: string }[];
  for (let i = 1; i <= 5; i++) {
    const u = await prisma.user.create({
      data: {
        role: "STUDENT", firstName: `Demo${i}`, lastName: `Learner${i}`, mobile: `0914000010${i}`, email: `learner${i}@demo.ferasat.local`, passwordHash: hashPassword(studentPassword), locale: "FA",
        student: { create: { ageGroup: "ADULTS", xp: [520, 280, 190, 110, 70][i - 1], level: [4, 2, 2, 1, 1][i - 1], coins: 30, equipped: { THEME: "theme-ivory", HAIR: "hair-classic", OUTFIT: "outfit-basic" } } },
      },
      select: { id: true, firstName: true, lastName: true },
    });
    otherStudents.push(u);
  }

  // Availability (weekday: 0 Sun, 1 Mon, ... 6 Sat)
  await prisma.teacherAvailability.createMany({
    data: [6, 1, 0, 2, 3].flatMap((weekday) => [
      { teacherId: teacher1.id, weekday, startMinute: minuteOf(16), endMinute: minuteOf(21) },
      { teacherId: teacher2.id, weekday, startMinute: minuteOf(16), endMinute: minuteOf(21) },
    ]),
  });

  // Classes
  const pastClass = await prisma.classGroup.create({
    data: {
      code: "EN-A1-ADULTS-GRP-DEMO", courseId: courses.get("en-a1-adults-group")!.id, termId: pastTerm.id, teacherId: teacher2.id, classroomId: room1.id, capacity: 10, mode: "GROUP",
      status: "COMPLETED", startDate: addDays(-135), endDate: addDays(-48),
    },
  });
  const class1 = await prisma.classGroup.create({
    data: {
      code: "EN-A2-ADULTS-GRP-01", courseId: courses.get("en-a2-adults-group")!.id, termId: term.id, teacherId: teacher1.id, classroomId: room1.id, capacity: 10, mode: "GROUP",
      status: "ACTIVE", startDate: addDays(-28), endDate: addDays(62),
    },
  });
  const class2 = await prisma.classGroup.create({
    data: {
      code: "EN-A2-ADULTS-ONL-01", courseId: courses.get("en-a2-adults-online")!.id, termId: term.id, teacherId: teacher1.id, capacity: 14, mode: "ONLINE",
      status: "ACTIVE", startDate: addDays(-20), endDate: addDays(70),
    },
  });
  const class3 = await prisma.classGroup.create({
    data: {
      code: "TR-A1-ADULTS-GRP-01", courseId: courses.get("tr-a1-adults-group")!.id, termId: term.id, teacherId: teacher2.id, classroomId: room2.id, capacity: 8, mode: "GROUP",
      status: "ACTIVE", startDate: addDays(-14), endDate: addDays(80),
    },
  });

  const sessions: { classId: string; startsAt: Date; endsAt: Date; kind: "REGULAR" | "EXAM"; roomName: string | null }[] = [];
  for (const s of sessionDates(0, -70, -52, [6, 1], minuteOf(17), 90)) sessions.push({ classId: pastClass.id, ...s, kind: "REGULAR", roomName: room1.name });
  for (const s of sessionDates(0, -27, 62, [6, 1], minuteOf(17), 90)) sessions.push({ classId: class1.id, ...s, kind: "REGULAR", roomName: room1.name });
  for (const s of sessionDates(0, -19, 70, [0, 2], minuteOf(18), 90)) sessions.push({ classId: class2.id, ...s, kind: "REGULAR", roomName: null });
  for (const s of sessionDates(0, -13, 80, [6, 3], minuteOf(19), 90)) sessions.push({ classId: class3.id, ...s, kind: "REGULAR", roomName: room2.name });
  // Exam session for class1 in two days at 17:00 Tehran.
  const examSessionStart = tehranInstant(tehranDate(2), minuteOf(17));
  sessions.push({ classId: class1.id, startsAt: examSessionStart, endsAt: new Date(examSessionStart.getTime() + 60 * 60000), kind: "EXAM", roomName: room1.name });
  await prisma.classSession.createMany({ data: sessions });

  // Enrollments
  await prisma.enrollment.createMany({
    data: [
      { studentId: student.id, classId: pastClass.id, status: "COMPLETED", completedAt: addDays(-48), finalGrade: 84, passed: true },
      { studentId: student.id, classId: class1.id, status: "ACTIVE", enrolledAt: addDays(-28) },
      { studentId: student.id, classId: class2.id, status: "ACTIVE", enrolledAt: addDays(-20) },
      ...otherStudents.slice(0, 4).map((u, i) => ({ studentId: u.id, classId: i < 2 ? class1.id : class2.id, status: "ACTIVE" as const, enrolledAt: addDays(-20) })),
    ],
  });

  // Directories and files used by resources/questions
  const uploads = process.env.UPLOAD_DIR || path.join(process.cwd(), "storage", "uploads");
  const wavPath = path.join(uploads, "demo-listening.wav");
  const audioFile = await prisma.fileAsset.create({
    data: { ownerId: teacher1.id, originalName: "demo-listening.wav", storedName: "demo-listening.wav", mime: "audio/wav", size: fs.statSync(wavPath).size, purpose: "question_audio", visibility: "PUBLIC" },
  });
  const notesFile = await prisma.fileAsset.create({
    data: { ownerId: teacher1.id, originalName: "Demo A2 Study Notes.txt", storedName: "demo-a2-study-notes.txt", mime: "text/plain; charset=utf-8", size: fs.statSync(path.join(uploads, "demo-a2-study-notes.txt")).size, purpose: "resource", visibility: "CLASS" },
  });
  const pdfFile = await prisma.fileAsset.create({
    data: { ownerId: teacher1.id, originalName: "Demo A2 Vocabulary List.pdf", storedName: "demo-a2-vocabulary.pdf", mime: "application/pdf", size: fs.statSync(path.join(uploads, "demo-a2-vocabulary.pdf")).size, purpose: "resource", visibility: "CLASS" },
  });

  // Resources: current and permanent historical archive
  await prisma.resource.createMany({
    data: [
      { classId: class1.id, titleFa: "یادداشت‌های مطالعهٔ واحد ۲", titleEn: "Unit 2 study notes", descriptionFa: "فایل متنی نمونه برای مرور گرامر و واژه‌ها.", descriptionEn: "Sample text file for reviewing grammar and vocabulary.", kind: "DOCUMENT", fileId: notesFile.id, uploadedBy: teacher1.id, createdAt: addDays(-7) },
      { classId: class1.id, titleFa: "فهرست واژگان A2 (نمونه)", titleEn: "A2 vocabulary list (demo)", descriptionFa: "فایل PDF نمونه.", descriptionEn: "Sample PDF file.", kind: "DOCUMENT", fileId: pdfFile.id, uploadedBy: teacher1.id, createdAt: addDays(-4) },
      { classId: class1.id, titleFa: "تمرین شنیداری روزانه", titleEn: "Daily listening practice", descriptionFa: "فایل صوتی نمونه برای تمرین شنیدن.", descriptionEn: "Sample audio file for listening practice.", kind: "AUDIO", fileId: audioFile.id, uploadedBy: teacher1.id, createdAt: addDays(-2) },
      { classId: pastClass.id, titleFa: "بایگانی الفبای انگلیسی A1", titleEn: "English A1 alphabet archive", descriptionFa: "منبع آرشیوی دورهٔ گذشته.", descriptionEn: "Archived resource from your previous course.", kind: "LINK", url: "/courses/english", uploadedBy: teacher2.id, createdAt: addDays(-100) },
    ],
  });

  // Assignments
  const assignmentGraded = await prisma.assignment.create({
    data: { classId: class1.id, teacherId: teacher1.id, title: "Unit 2 writing task", description: "Write five sentences about your daily routine using the present simple.", dueAt: addDays(-5), maxScore: 100, isPublished: true, createdAt: addDays(-12) },
  });
  await prisma.assignment.create({
    data: { classId: class1.id, teacherId: teacher1.id, title: "Plan a short trip", description: "Write a short travel plan (80–120 words). Use at least five words from the Unit 2 vocabulary list. Attach a photo or document if you wish.", dueAt: addDays(4), maxScore: 100, allowFile: true, isPublished: true, createdAt: addDays(-1) },
  });
  await prisma.assignment.create({
    data: { classId: class1.id, teacherId: teacher1.id, title: "Listening journal", description: "Listen to the daily practice audio and write three sentences about what you heard.", dueAt: addDays(6), maxScore: 50, allowFile: false, isPublished: true, createdAt: addDays(-1) },
  });
  const gradedSubmission = await prisma.assignmentSubmission.create({
    data: { assignmentId: assignmentGraded.id, studentId: student.id, text: "I wake up at seven. I eat breakfast with my family. I go to work by bus. I study English in the evening. I sleep at eleven.", status: "GRADED", submittedAt: addDays(-6), grade: 86, feedback: "Clear sentences and good use of the present simple. Watch the third-person -s in the next task.", gradedAt: addDays(-5), gradedBy: teacher1.id },
  });
  void gradedSubmission;
  await prisma.assignment.create({
    data: { classId: class2.id, teacherId: teacher1.id, title: "Introduce your hometown", description: "Record a one-minute audio message or write a paragraph introducing your city.", dueAt: addDays(6), maxScore: 100, allowFile: true, isPublished: true, createdAt: addDays(-2) },
  });

  // Conversations & messages
  const conv1 = await prisma.conversation.create({
    data: { type: "GROUP", classId: class1.id, title: "English A2 — Adults (Group)", participants: { create: [{ userId: teacher1.id }, { userId: student.id }, { userId: otherStudents[0].id }, { userId: otherStudents[1].id }] } },
  });
  await prisma.conversation.create({
    data: { type: "GROUP", classId: class2.id, title: "English A2 — Online", participants: { create: [{ userId: teacher1.id }, { userId: student.id }, { userId: otherStudents[2].id }] } },
  });
  const convSupport = await prisma.conversation.create({
    data: { type: "DIRECT", title: "Academy support", participants: { create: [{ userId: student.id }, { userId: admin.id }] } },
  });
  await prisma.message.createMany({
    data: [
      { conversationId: conv1.id, senderId: teacher1.id, body: "Welcome to the A2 group. Please read the Unit 2 study notes before Saturday's class.", createdAt: addDays(-3) },
      { conversationId: conv1.id, senderId: teacher1.id, body: "Reminder: our unit check covers reading, listening, grammar and a short writing task.", createdAt: addDays(-1) },
      { conversationId: convSupport.id, senderId: student.id, body: "Hello, I have a question about my invoice.", createdAt: addDays(-2) },
      { conversationId: convSupport.id, senderId: admin.id, body: "Hello Sample. Your invoice is visible in the finance section of your portal. Let us know if anything is unclear.", createdAt: addDays(-2) },
    ],
  });
  await prisma.conversation.update({ where: { id: convSupport.id }, data: { lastMessageAt: addDays(-2) } });

  // Ticket
  const ticket = await prisma.supportTicket.create({
    data: { userId: student.id, subject: "Question about online class link", body: "Where can I find the link for the online class?", category: "CLASSES", status: "ANSWERED", priority: "NORMAL", createdAt: addDays(-3) },
  });
  await prisma.ticketReply.create({ data: { ticketId: ticket.id, authorId: admin.id, body: "The link is shown on the class page under Online classroom access.", createdAt: addDays(-2) } });

  // Questions — teacher 1 (English A2 / placement)
  const makeQuestion = (data: { teacherId: string; languageCode: string; levelCode: string; skill: Skill; type: QuestionType; difficulty: Difficulty; prompt: string; promptFa?: string; options?: object; correctAnswer: object | string | string[]; explanation?: string; audioFileId?: string; audioText?: string; points?: number }) =>
    prisma.question.create({ data: { ...data, options: data.options, correctAnswer: data.correctAnswer, promptFa: data.promptFa, explanation: data.explanation, points: data.points ?? 10 } });

  const qGrammar = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "GRAMMAR", type: "MCQ", difficulty: "EASY", prompt: "She ___ to school every day.", promptFa: "او هر روز ___ به مدرسه می‌رود.", options: { choices: ["go", "goes", "going", "gone"] }, correctAnswer: "goes", explanation: "With he/she/it in the present simple, add -es to go." });
  const qVocabMulti = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "VOCABULARY", type: "MULTI", difficulty: "MEDIUM", prompt: "Which two words are vegetables?", promptFa: "کدام دو واژه سبزیجات هستند؟", options: { choices: ["carrot", "apple", "potato", "bread"] }, correctAnswer: ["carrot", "potato"], explanation: "Carrot and potato are vegetables; apple is a fruit and bread is a grain food." });
  const qTrueFalse = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "READING", type: "TRUE_FALSE", difficulty: "EASY", prompt: "Read: “Tom wakes up at seven o'clock every morning.” Tom wakes up at seven.", promptFa: "بخوانید: «تام هر روز ساعت هفت بیدار می‌شود.» تام ساعت هفت بیدار می‌شود.", options: { choices: ["true", "false"] }, correctAnswer: "true", explanation: "The text says Tom wakes up at seven." });
  const qMatching = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "VOCABULARY", type: "MATCHING", difficulty: "MEDIUM", prompt: "Match each English word with its Persian meaning.", promptFa: "هر واژهٔ انگلیسی را با معنای فارسی آن جفت کنید.", options: { left: [{ id: "l1", text: "book" }, { id: "l2", text: "water" }, { id: "l3", text: "friend" }], right: [{ id: "r1", text: "آب" }, { id: "r2", text: "دوست" }, { id: "r3", text: "کتاب" }] }, correctAnswer: { l1: "r3", l2: "r1", l3: "r2" }, explanation: "book = کتاب، water = آب، friend = دوست" });
  const qFill = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "GRAMMAR", type: "FILL_BLANK", difficulty: "HARD", prompt: "I have lived in Tabriz ___ 2019. (Write one word.)", promptFa: "من از سال ۲۰۱۹ در تبریز زندگی می‌کنم. (یک واژه بنویسید.)", correctAnswer: ["since"], explanation: "Use since with a point in time when something started." });
  const qShort = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "WRITING", type: "SHORT_ANSWER", difficulty: "MEDIUM", prompt: "Write one correct sentence about your favourite season.", promptFa: "یک جملهٔ درست دربارهٔ فصل مورد علاقه‌تان بنویسید.", correctAnswer: "Teacher graded", explanation: "A complete sentence with a subject and verb." });
  const qEssay = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "WRITING", type: "ESSAY", difficulty: "MEDIUM", prompt: "Write 60–80 words about a memorable day. Use the past simple.", promptFa: "۶۰ تا ۸۰ واژه دربارهٔ یک روز به‌یادماندنی بنویسید و گذشتهٔ ساده را به کار ببرید.", correctAnswer: "Teacher graded" });
  const qSpeaking = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "SPEAKING", type: "SPEAKING", difficulty: "MEDIUM", prompt: "Record a 30-second answer: What did you do last weekend?", promptFa: "پاسخ ۳۰ ثانیه‌ای ضبط کنید: آخر هفتهٔ گذشته چه کردید؟", correctAnswer: "Teacher graded" });
  const qListening = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "LISTENING", type: "MCQ", difficulty: "MEDIUM", prompt: "Listen to the announcement. When does the library open?", promptFa: "اعلان را بشنوید. کتابخانه چه ساعتی باز می‌شود؟", options: { choices: ["At 7:00", "At 8:00", "At 9:00", "At 6:00"] }, correctAnswer: "At 8:00", explanation: "The speaker says the library opens at eight in the morning.", audioFileId: audioFile.id, audioText: "Hello and welcome. Listen carefully. The school library opens at eight in the morning and closes at six in the evening." });
  const qHardGrammar = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: "A2", skill: "GRAMMAR", type: "MCQ", difficulty: "HARD", prompt: "By the time we arrived, the film ___.", promptFa: "وقتی رسیدیم، فیلم ___.", options: { choices: ["started", "had already started", "has started", "was starting"] }, correctAnswer: "had already started", explanation: "Use the past perfect for an action completed before another past action." });

  // A1 diagnostic questions (teacher 2)
  const a1q1 = await makeQuestion({ teacherId: teacher2.id, languageCode: "en", levelCode: "A1", skill: "GRAMMAR", type: "MCQ", difficulty: "EASY", prompt: "My name ___ Sara.", options: { choices: ["am", "is", "are", "be"] }, correctAnswer: "is", explanation: "Use is with he/she/it and singular names." });
  const a1q2 = await makeQuestion({ teacherId: teacher2.id, languageCode: "en", levelCode: "A1", skill: "VOCABULARY", type: "MCQ", difficulty: "EASY", prompt: "Which word is a colour?", options: { choices: ["table", "blue", "run", "happy"] }, correctAnswer: "blue", explanation: "Blue is a colour." });
  const a1q3 = await makeQuestion({ teacherId: teacher2.id, languageCode: "en", levelCode: "A1", skill: "READING", type: "TRUE_FALSE", difficulty: "EASY", prompt: "Read: “Ali has a red bicycle.” Ali has a bicycle.", options: { choices: ["true", "false"] }, correctAnswer: "true", explanation: "The sentence says Ali has a red bicycle." });
  const a1q4 = await makeQuestion({ teacherId: teacher2.id, languageCode: "en", levelCode: "A1", skill: "GRAMMAR", type: "FILL_BLANK", difficulty: "EASY", prompt: "I ___ a student. (am / is / are)", correctAnswer: ["am"], explanation: "Use am with I." });

  // Placement pool: A1..C1 MCQ (owned by teacher1 for demo simplicity)
  const placementSpecs: { level: string; difficulty: Difficulty; prompt: string; promptFa: string; choices: string[]; answer: string; explanation: string }[] = [
    { level: "A1", difficulty: "EASY", prompt: "Choose the correct word: I ___ from Iran.", promptFa: "واژهٔ درست را انتخاب کنید: I ___ from Iran.", choices: ["am", "is", "are", "be"], answer: "am", explanation: "Use am with I." },
    { level: "A1", difficulty: "EASY", prompt: "What is the plural of “child”?", promptFa: "جمع واژهٔ child چیست؟", choices: ["childs", "childes", "children", "childrens"], answer: "children", explanation: "Child has the irregular plural children." },
    { level: "A2", difficulty: "MEDIUM", prompt: "Yesterday I ___ a new book.", promptFa: "دیروز یک کتاب تازه ___.", choices: ["buy", "bought", "buying", "buys"], answer: "bought", explanation: "Yesterday needs the past simple bought." },
    { level: "A2", difficulty: "MEDIUM", prompt: "There isn't ___ milk in the fridge.", promptFa: "شیر در یخچال نیست.", choices: ["some", "any", "many", "a"], answer: "any", explanation: "Use any in negative sentences." },
    { level: "B1", difficulty: "MEDIUM", prompt: "If it rains tomorrow, we ___ at home.", promptFa: "اگر فردا باران بیاید، ما در خانه ___.", choices: ["stay", "will stay", "stayed", "would stay"], answer: "will stay", explanation: "First conditional: if + present simple, will + verb." },
    { level: "B1", difficulty: "HARD", prompt: "She has been working here ___ 2018.", promptFa: "او از سال ۲۰۱۸ اینجا کار می‌کند.", choices: ["for", "since", "from", "during"], answer: "since", explanation: "Use since with a starting point." },
    { level: "B2", difficulty: "HARD", prompt: "The report ___ by the end of the week.", promptFa: "گزارش تا پایان هفته ___ .", choices: ["will finish", "will be finished", "finishes", "is finishing"], answer: "will be finished", explanation: "Future passive: will be + past participle." },
    { level: "C1", difficulty: "HARD", prompt: "Choose the best word: Her argument was so ___ that everyone agreed.", promptFa: "بهترین واژه را انتخاب کنید: استدلال او آن‌قدر ___ بود که همه موافقت کردند.", choices: ["persuasive", "persuaded", "persuasion", "persuasively"], answer: "persuasive", explanation: "An adjective is needed after “so”." },
  ];
  const placementQuestions = [] as { id: string; level: string }[];
  for (const spec of placementSpecs) {
    const q = await makeQuestion({ teacherId: teacher1.id, languageCode: "en", levelCode: spec.level, skill: "GRAMMAR", type: "MCQ", difficulty: spec.difficulty, prompt: spec.prompt, promptFa: spec.promptFa, options: { choices: spec.choices }, correctAnswer: spec.answer, explanation: spec.explanation, points: 10 });
    placementQuestions.push({ id: q.id, level: spec.level });
  }

  // Exams
  const diagnosticExam = await prisma.exam.create({
    data: { title: "English A1 — Diagnostic (Demo)", description: "A short diagnostic from the completed A1 demo term.", languageCode: "en", levelCode: "A1", kind: "QUIZ", mode: "FIXED", classId: pastClass.id, createdById: teacher2.id, durationMinutes: 20, passScore: 60, availableFrom: addDays(-100), availableUntil: addDays(-55), maxAttempts: 1, showResults: "IMMEDIATELY", isPublished: true },
  });
  await prisma.examQuestion.createMany({ data: [a1q1, a1q2, a1q3, a1q4].map((q, i) => ({ examId: diagnosticExam.id, questionId: q.id, order: i + 1 })) });

  const grammarExam = await prisma.exam.create({
    data: { title: "English A2 — Grammar & Vocabulary Check", description: "Objective check with automatic grading. You may review your answers immediately after submitting.", languageCode: "en", levelCode: "A2", kind: "QUIZ", mode: "FIXED", classId: class1.id, createdById: teacher1.id, durationMinutes: 15, passScore: 60, availableFrom: addDays(-1), availableUntil: addDays(8), maxAttempts: 3, shuffleQuestions: false, shuffleOptions: true, showResults: "IMMEDIATELY", isPublished: true },
  });
  await prisma.examQuestion.createMany({ data: [qGrammar, qVocabMulti, qTrueFalse, qFill, qListening].map((q, i) => ({ examId: grammarExam.id, questionId: q.id, order: i + 1 })) });

  const unitExam = await prisma.exam.create({
    data: { title: "English A2 — Unit Check (with writing)", description: "Reading, grammar, vocabulary, writing and speaking. Manual answers are graded by your teacher.", languageCode: "en", levelCode: "A2", kind: "QUIZ", mode: "RANDOMIZED", classId: class1.id, createdById: teacher1.id, durationMinutes: 30, passScore: 60, questionCount: 6, availableFrom: addDays(-1), availableUntil: addDays(9), maxAttempts: 2, shuffleQuestions: true, shuffleOptions: true, showResults: "MANUAL", isPublished: true },
  });
  await prisma.examQuestion.createMany({ data: [qGrammar, qVocabMulti, qShort, qEssay, qHardGrammar, qMatching, qSpeaking].map((q, i) => ({ examId: unitExam.id, questionId: q.id, order: i + 1 })) });

  const placementExam = await prisma.exam.create({
    data: { title: "Online English Placement", description: "A rule-based adaptive placement test. Each answer selects the next question's difficulty. You will see a suggested level at the end; the academy confirms it.", languageCode: "en", levelCode: "A1", kind: "PLACEMENT", mode: "ADAPTIVE", createdById: teacher1.id, durationMinutes: 12, passScore: 50, questionCount: 6, availableFrom: addDays(-30), availableUntil: addDays(180), maxAttempts: 10, showResults: "IMMEDIATELY", adaptiveRules: { upOnCorrect: true, downOnWrong: true, startDifficulty: "MEDIUM" }, isPublished: true },
  });
  await prisma.examQuestion.createMany({ data: placementQuestions.map((q, i) => ({ examId: placementExam.id, questionId: q.id, order: i + 1 })) });

  // Past graded attempt for demo student
  const pastAttempt = await prisma.examAttempt.create({
    data: {
      examId: diagnosticExam.id, studentId: student.id, status: "GRADED", attemptNumber: 1, startedAt: addDays(-58), expiresAt: addDays(-58, new Date(Date.now() + 20 * 60000)), submittedAt: addDays(-58, new Date(Date.now() + 12 * 60000)),
      questionsOrder: [a1q1.id, a1q2.id, a1q3.id, a1q4.id], questionPoints: { [a1q1.id]: 10, [a1q2.id]: 10, [a1q3.id]: 10, [a1q4.id]: 10 }, score: 40, maxScore: 40, manualPending: false, resultsPublished: true, gradedAt: addDays(-58), integrityEvents: [],
    },
  });
  await prisma.attemptAnswer.createMany({
    data: [
      { attemptId: pastAttempt.id, questionId: a1q1.id, answer: "is", autoScore: 10 },
      { attemptId: pastAttempt.id, questionId: a1q2.id, answer: "blue", autoScore: 10 },
      { attemptId: pastAttempt.id, questionId: a1q3.id, answer: "true", autoScore: 10 },
      { attemptId: pastAttempt.id, questionId: a1q4.id, answer: "am", autoScore: 10 },
    ],
  });

  // Report cards
  await prisma.reportCard.create({
    data: { studentId: student.id, classId: pastClass.id, termLabelFa: "ترم نمایشی — زمستان ۱۴۰۴", termLabelEn: "Demo Term — Winter 1404", reading: 88, writing: 80, speaking: 86, listening: 82, grammar: 84, overall: 84, weaknesses: "Use more linking words in longer writing tasks.", teacherComment: "A strong start. You completed A1 with confidence.", status: "PUBLISHED", publishedAt: addDays(-46), createdBy: teacher2.id },
  });
  await prisma.reportCard.create({
    data: { studentId: student.id, classId: class1.id, termLabelFa: "میانی — بهار ۱۴۰۵", termLabelEn: "Midterm — Spring 1405", reading: 80, writing: 72, speaking: 78, listening: 55, grammar: 70, overall: 68, weaknesses: "Listening: short vowel sounds and numbers are still difficult in fast speech.", teacherComment: "Good progress in reading. Add ten minutes of listening practice each day.", status: "PUBLISHED", publishedAt: addDays(-3), createdBy: teacher1.id },
  });

  // Certificate
  await prisma.certificate.create({
    data: { certificateNumber: "FP-1404-A1-0001", verificationCode: "FP-VERIFY-A1-DEMO", studentId: student.id, titleFa: "گواهی پایان دورهٔ انگلیسی A1", titleEn: "English A1 Course Completion Certificate", languageCode: "en", levelCode: "A1", courseTitleFa: "دورهٔ انگلیسی A1 — گروهی بزرگسالان", courseTitleEn: "English A1 — Adults Group", issueDate: addDays(-45), status: "VALID", version: 1, issuedBy: admin.id },
  });
  await prisma.progressionRecord.create({
    data: { studentId: student.id, languageCode: "en", fromLevel: "A1", toLevel: "A2", status: "PASSED", termLabel: "Demo Term — Winter 1404", note: "Completed A1 with an overall grade of 84.", decidedBy: admin.id, createdAt: addDays(-45) },
  });

  // Finance
  const discount = await prisma.discountCode.create({ data: { code: "WELCOME10", description: "Demo 10% welcome discount", type: "PERCENT", value: 10, maxUses: 100, isActive: true } });
  await prisma.discountCode.create({ data: { code: "YALDA50", description: "Demo fixed-amount code", type: "FIXED", value: 500000, maxUses: 50, isActive: true, expiresAt: addDays(60) } });
  const enr1 = await prisma.enrollment.findUniqueOrThrow({ where: { studentId_classId: { studentId: student.id, classId: class1.id } } });
  const inv1 = await prisma.invoice.create({ data: { number: "INV-DEMO-0001", studentId: student.id, termId: pastTerm.id, title: "English A1 — Adults Group (Demo)", amount: 3000000, paidAmount: 3000000, status: "PAID", dueDate: addDays(-110), createdBy: admin.id } });
  await prisma.payment.create({ data: { receiptNumber: "RCP-DEMO-0001", invoiceId: inv1.id, studentId: student.id, amount: 3000000, method: "POS_CARD", paidAt: addDays(-112), recordedBy: admin.id, idempotencyKey: "seed-payment-0001", status: "COMPLETED" } });
  const inv2 = await prisma.invoice.create({ data: { number: "INV-DEMO-0002", studentId: student.id, termId: term.id, enrollmentId: enr1.id, title: "English A2 — Adults Group (Demo)", amount: 4500000, discountAmount: 450000, paidAmount: 2000000, status: "PARTIAL", dueDate: addDays(10), createdBy: admin.id } });
  await prisma.discountRedemption.create({ data: { codeId: discount.id, studentId: student.id, invoiceId: inv2.id } });
  await prisma.discountCode.update({ where: { id: discount.id }, data: { usedCount: 1 } });
  await prisma.payment.create({ data: { receiptNumber: "RCP-DEMO-0002", invoiceId: inv2.id, studentId: student.id, amount: 2000000, method: "CASH", paidAt: addDays(-20), recordedBy: admin.id, idempotencyKey: "seed-payment-0002", status: "COMPLETED", note: "First instalment (demo)" } });
  await prisma.invoice.create({ data: { number: "INV-DEMO-0003", studentId: student.id, termId: term.id, title: "English A2 — Online (Demo)", amount: 3000000, status: "UNPAID", dueDate: addDays(20), createdBy: admin.id } });

  // Gamification catalogue
  const items: { slug: string; nameFa: string; nameEn: string; kind: "AVATAR_ITEM" | "THEME" | "FRAME" | "TITLE" | "CHEST"; slot: "HAIR" | "OUTFIT" | "ACCESSORY" | "HAT" | "BACKGROUND" | "FRAME" | "THEME" | "TITLE" | "CHEST"; rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY"; priceCoins: number | null; cssValue: string; descriptionFa: string; descriptionEn: string; icon?: string }[] = [
    { slug: "theme-ivory", nameFa: "روز روشن", nameEn: "Ivory Daylight", kind: "THEME", slot: "THEME", rarity: "COMMON", priceCoins: null, cssValue: "ivory", descriptionFa: "پوستهٔ روشن پیش‌فرض.", descriptionEn: "The default light theme." },
    { slug: "theme-bazaar-night", nameFa: "شب بازار", nameEn: "Bazaar Night", kind: "THEME", slot: "THEME", rarity: "RARE", priceCoins: 120, cssValue: "night", descriptionFa: "پوستهٔ تیره با رنگ‌های بازار تبریز.", descriptionEn: "A dark theme drawn from the bazaar of Tabriz." },
    { slug: "theme-turquoise", nameFa: "فیروزه", nameEn: "Turquoise Tile", kind: "THEME", slot: "THEME", rarity: "COMMON", priceCoins: 80, cssValue: "turquoise", descriptionFa: "پوستهٔ کاشی فیروزه‌ای.", descriptionEn: "A turquoise tile-inspired theme." },
    { slug: "hair-classic", nameFa: "موی کلاسیک", nameEn: "Classic Hair", kind: "AVATAR_ITEM", slot: "HAIR", rarity: "COMMON", priceCoins: null, cssValue: "#2b1d16", descriptionFa: "مدل موی پایه.", descriptionEn: "The starter hairstyle." },
    { slug: "hair-chestnut", nameFa: "موی شاه‌بلوطی", nameEn: "Chestnut Hair", kind: "AVATAR_ITEM", slot: "HAIR", rarity: "COMMON", priceCoins: 45, cssValue: "#6b3e26", descriptionFa: "رنگ موی گرم.", descriptionEn: "A warm hair colour." },
    { slug: "hair-ink", nameFa: "موی سرمه‌ای", nameEn: "Ink-blue Hair", kind: "AVATAR_ITEM", slot: "HAIR", rarity: "RARE", priceCoins: 65, cssValue: "#1d3557", descriptionFa: "رنگ موی سرمه‌ای.", descriptionEn: "A deep ink-blue hair colour." },
    { slug: "outfit-basic", nameFa: "پوشش پایه", nameEn: "Basic Outfit", kind: "AVATAR_ITEM", slot: "OUTFIT", rarity: "COMMON", priceCoins: null, cssValue: "#5c554a", descriptionFa: "پوشش شروع.", descriptionEn: "The starter outfit." },
    { slug: "outfit-indigo", nameFa: "پوشش نیلی", nameEn: "Indigo Outfit", kind: "AVATAR_ITEM", slot: "OUTFIT", rarity: "COMMON", priceCoins: 100, cssValue: "#274690", descriptionFa: "پوشش نیلی.", descriptionEn: "An indigo outfit." },
    { slug: "outfit-saffron", nameFa: "پوشش زعفرانی", nameEn: "Saffron Outfit", kind: "AVATAR_ITEM", slot: "OUTFIT", rarity: "RARE", priceCoins: 110, cssValue: "#d98e04", descriptionFa: "پوشش زعفرانی.", descriptionEn: "A saffron outfit." },
    { slug: "outfit-bazaar", nameFa: "پوشش بازار", nameEn: "Bazaar Merchant Outfit", kind: "AVATAR_ITEM", slot: "OUTFIT", rarity: "EPIC", priceCoins: 200, cssValue: "#7d4229", descriptionFa: "پوشش ویژه با الهام از بازار.", descriptionEn: "A special outfit inspired by the bazaar." },
    { slug: "hat-cap", nameFa: "کلاه نقاب‌دار", nameEn: "Study Cap", kind: "AVATAR_ITEM", slot: "HAT", rarity: "COMMON", priceCoins: 60, cssValue: "#167d78", descriptionFa: "کلاه سادهٔ مطالعه.", descriptionEn: "A simple study cap." },
    { slug: "hat-turban", nameFa: "دستار فیروزه‌ای", nameEn: "Turquoise Turban", kind: "AVATAR_ITEM", slot: "HAT", rarity: "RARE", priceCoins: 130, cssValue: "#167d78", descriptionFa: "دستار با رنگ فیروزه‌ای.", descriptionEn: "A turquoise head-wrap." },
    { slug: "hat-traditional", nameFa: "کلاه سنتی تبریز", nameEn: "Traditional Tabriz Hat", kind: "AVATAR_ITEM", slot: "HAT", rarity: "LEGENDARY", priceCoins: 250, cssValue: "#a65f3e", descriptionFa: "کلاه کمیاب با الهام از معماری آجری.", descriptionEn: "A rare hat inspired by brick architecture." },
    { slug: "accessory-scarf", nameFa: "شال گردن زعفرانی", nameEn: "Saffron Scarf", kind: "AVATAR_ITEM", slot: "ACCESSORY", rarity: "COMMON", priceCoins: 70, cssValue: "#e9b872", descriptionFa: "شال گردن گرم.", descriptionEn: "A warm scarf." },
    { slug: "accessory-satchel", nameFa: "کیف کتاب", nameEn: "Book Satchel", kind: "AVATAR_ITEM", slot: "ACCESSORY", rarity: "RARE", priceCoins: 95, cssValue: "#8a5a24", descriptionFa: "کیف چرمی کتاب.", descriptionEn: "A leather book satchel." },
    { slug: "frame-gold", nameFa: "قاب طلایی", nameEn: "Golden Frame", kind: "FRAME", slot: "FRAME", rarity: "RARE", priceCoins: 160, cssValue: "#e9b872", descriptionFa: "قاب طلایی برای تصویر نمایه.", descriptionEn: "A gold frame for your avatar." },
    { slug: "title-pathfinder", nameFa: "رهروی زبان", nameEn: "Language Pathfinder", kind: "TITLE", slot: "TITLE", rarity: "RARE", priceCoins: 100, cssValue: "pathfinder", descriptionFa: "عنوان نمایشی کنار نام شما.", descriptionEn: "A display title beside your name." },
    { slug: "chest-welcome", nameFa: "صندوق خوش‌آمدگویی", nameEn: "Welcome Chest", kind: "CHEST", slot: "CHEST", rarity: "COMMON", priceCoins: null, cssValue: "welcome", descriptionFa: "هدیهٔ آغاز مسیر؛ رایگان باز می‌شود.", descriptionEn: "A free gift to start your journey.", icon: "chest" },
    { slug: "chest-season", nameFa: "صندوق فصل", nameEn: "Season Chest", kind: "CHEST", slot: "CHEST", rarity: "RARE", priceCoins: null, cssValue: "season", descriptionFa: "جایزهٔ رویداد فصلی؛ با سکه خریدنی نیست.", descriptionEn: "A seasonal event reward; not for sale.", icon: "chest" },
  ];
  for (const item of items) await prisma.gameItem.create({ data: item });
  const gameItems = await prisma.gameItem.findMany();
  const itemBySlug = new Map(gameItems.map((i) => [i.slug, i]));
  await prisma.studentInventory.createMany({
    data: [
      { userId: student.id, itemId: itemBySlug.get("theme-ivory")!.id },
      { userId: student.id, itemId: itemBySlug.get("hair-classic")!.id },
      { userId: student.id, itemId: itemBySlug.get("outfit-basic")!.id },
      { userId: student.id, itemId: itemBySlug.get("chest-welcome")!.id },
    ],
  });

  // XP & coin ledgers consistent with profile balances (360 XP, 90 coins)
  await prisma.xpTransaction.createMany({
    data: [
      { userId: student.id, amount: 100, reason: "Completed A1 demo course", refKey: "seed-xp-1", createdAt: addDays(-46) },
      { userId: student.id, amount: 140, reason: "A1 diagnostic exam", refKey: "seed-xp-2", createdAt: addDays(-58) },
      { userId: student.id, amount: 120, reason: "Midterm report card", refKey: "seed-xp-3", createdAt: addDays(-3) },
    ],
  });
  await prisma.coinTransaction.createMany({
    data: [
      { userId: student.id, amount: 95, reason: "Level rewards", refKey: "seed-coin-1", createdAt: addDays(-40) },
      { userId: student.id, amount: 25, reason: "Level 3 reward", refKey: `level:${student.id}:3`, createdAt: addDays(-3) },
      { userId: student.id, amount: -30, reason: "Demo purchase", refKey: "seed-coin-2", createdAt: addDays(-2) },
    ],
  });
  for (const [i, u] of otherStudents.entries()) {
    const xp = [520, 280, 190, 110, 70][i];
    await prisma.xpTransaction.create({ data: { userId: u.id, amount: xp, reason: "Demo seed XP", refKey: `seed-other-xp-${i}`, createdAt: addDays(-10 - i) } });
  }

  // Missions & progress
  const dailyKey = periodKeyFor("DAILY");
  const weeklyKey = periodKeyFor("WEEKLY");
  const missions = await Promise.all([
    prisma.mission.create({ data: { code: "DAILY_LOGIN", titleFa: "هر روز یک قدم", titleEn: "A step every day", descriptionFa: "امروز وارد میز کار خود شوید.", descriptionEn: "Sign in to your portal today.", period: "DAILY", eventType: "DAILY_LOGIN", target: 1, rewardXp: 10, rewardCoins: 5 } }),
    prisma.mission.create({ data: { code: "DAILY_ASSIGNMENT", titleFa: "تحویل یک تکلیف", titleEn: "Submit one assignment", descriptionFa: "امروز یک تکلیف را تحویل دهید.", descriptionEn: "Submit one assignment today.", period: "DAILY", eventType: "ASSIGNMENT_SUBMIT", target: 1, rewardXp: 30, rewardCoins: 10 } }),
    prisma.mission.create({ data: { code: "WEEKLY_EXAMS", titleFa: "دو آزمون در هفته", titleEn: "Two exams this week", descriptionFa: "در این هفته دو آزمون را تکمیل کنید.", descriptionEn: "Complete two exams this week.", period: "WEEKLY", eventType: "EXAM_SUBMIT", target: 2, rewardXp: 60, rewardCoins: 15 } }),
    prisma.mission.create({ data: { code: "SEASONAL_LISTENING", titleFa: "گوش‌سپاری پاییزی", titleEn: "Autumn listening", descriptionFa: "در فصل جاری سه تمرین شنیداری را کامل کنید.", descriptionEn: "Complete three listening activities this season.", period: "SEASONAL", eventType: "LISTENING_PRACTICE", target: 3, rewardXp: 80, rewardCoins: 25, startsAt: addDays(-20), endsAt: addDays(40) } }),
    prisma.mission.create({ data: { code: "ONBOARDING_PROFILE", titleFa: "آشنایی با میز کار", titleEn: "Tour your portal", descriptionFa: "تور آشنایی میز کار را کامل کنید.", descriptionEn: "Finish the portal onboarding tour.", period: "ONBOARDING", eventType: "ONBOARDING_DONE", target: 1, rewardXp: 20, rewardCoins: 10 } }),
  ]);
  await prisma.missionProgress.createMany({
    data: [
      { userId: student.id, missionId: missions[0].id, periodKey: dailyKey, progress: 1, target: 1, completedAt: addDays(-1) },
      { userId: student.id, missionId: missions[1].id, periodKey: dailyKey, progress: 1, target: 1, completedAt: now },
      { userId: student.id, missionId: missions[2].id, periodKey: weeklyKey, progress: 1, target: 2 },
    ],
  });

  // Achievements
  const achievements = await Promise.all([
    prisma.achievement.create({ data: { code: "FIRST_STEPS", titleFa: "نخستین گام‌ها", titleEn: "First steps", descriptionFa: "۵۰ امتیاز تجربه کسب کنید.", descriptionEn: "Earn 50 XP.", icon: "footsteps", xpReward: 15, coinReward: 5, conditionType: "XP_TOTAL", threshold: 50 } }),
    prisma.achievement.create({ data: { code: "EXAM_ACE", titleFa: "آزمون‌آشنا", titleEn: "Exam ready", descriptionFa: "دست‌کم یک آزمون را با قبولی پشت سر بگذارید.", descriptionEn: "Pass at least one exam.", icon: "scroll", xpReward: 40, coinReward: 15, conditionType: "EXAMS_PASSED", threshold: 1 } }),
    prisma.achievement.create({ data: { code: "TASK_KEEPER", titleFa: "تحویل‌دهندهٔ منظم", titleEn: "Task keeper", descriptionFa: "دست‌کم یک تکلیف را تحویل دهید.", descriptionEn: "Submit at least one assignment.", icon: "quill", xpReward: 25, coinReward: 10, conditionType: "ASSIGNMENTS_SUBMITTED", threshold: 1 } }),
    prisma.achievement.create({ data: { code: "MISSION_TAMER", titleFa: "مأموریت‌شناس", titleEn: "Mission tamer", descriptionFa: "نخستین جایزهٔ مأموریت را دریافت کنید.", descriptionEn: "Claim your first mission reward.", icon: "flag", xpReward: 20, coinReward: 10, conditionType: "MISSIONS_COMPLETED", threshold: 1 } }),
    prisma.achievement.create({ data: { code: "QUIET_WATCHER", titleFa: "ستارهٔ پنهان", titleEn: "Hidden star", descriptionFa: "دستاورد پنهان: با ثبات قدم به سطح ۵ برسید.", descriptionEn: "Hidden achievement: reach level 5 with steady effort.", icon: "star", xpReward: 50, coinReward: 30, isHidden: true, conditionType: "LEVEL", threshold: 5 } }),
  ]);
  await prisma.studentAchievement.createMany({ data: [{ userId: student.id, achievementId: achievements[0].id, unlockedAt: addDays(-58) }, { userId: student.id, achievementId: achievements[1].id, unlockedAt: addDays(-58) }, { userId: student.id, achievementId: achievements[2].id, unlockedAt: addDays(-6) }] });

  // Events, snapshot, survey
  const season = await prisma.seasonalEvent.create({ data: { slug: "autumn-words-1405", titleFa: "جشنوارهٔ پاییز واژه‌ها", titleEn: "Autumn of Words Festival", descriptionFa: "رویداد فصلی تمرین شنیداری و مأموریت‌های ویژه. جوایز مجازی هستند و ارزش مالی ندارند.", descriptionEn: "A seasonal listening event with special missions. Rewards are virtual and have no monetary value.", theme: "autumn", startsAt: addDays(-20), endsAt: addDays(40), isActive: true } });
  await prisma.rankingSnapshot.createMany({ data: [{ periodKey: weeklyKey, scope: "ACADEMY", userId: otherStudents[0].id, xp: 520, rank: 1 }, { periodKey: weeklyKey, scope: "ACADEMY", userId: student.id, xp: 360, rank: 2 }, { periodKey: weeklyKey, scope: "ACADEMY", userId: otherStudents[1].id, xp: 280, rank: 3 }] });
  await prisma.survey.create({ data: { titleFa: "نظرسنجی تجربهٔ میز کار", titleEn: "Portal experience survey", descriptionFa: "نظر شما به بهتر شدن میز کار کمک می‌کند. پاسخ‌ها محرمانه است.", descriptionEn: "Your feedback helps improve the portal. Responses are private.", questions: [{ id: "q1", type: "RATING", promptFa: "میز کار چقدر آسان است؟", promptEn: "How easy is the portal to use?", min: 1, max: 5 }, { id: "q2", type: "CHOICE", promptFa: "کدام بخش را بیشتر استفاده می‌کنید؟", promptEn: "Which area do you use most?", options: ["Classes", "Exams", "Materials", "Gamification"] }, { id: "q3", type: "TEXT", promptFa: "چه چیزی را بهتر کنیم؟", promptEn: "What should we improve?" }], isActive: true, createdBy: admin.id } });

  // Announcements & notifications
  await prisma.announcement.createMany({
    data: [
      { titleFa: "ثبت‌نام دوره‌های تازه از طریق میز کار", titleEn: "Request new courses from your portal", bodyFa: "دانش‌آموزان می‌توانند از بخش «درخواست‌ها» در میز کار، درخواست ثبت‌نام دورهٔ دلخواه خود را ثبت کنند. کارشناسان آموزشگاه درخواست را بررسی می‌کنند.", bodyEn: "Students can submit a course registration request from the Requests area of their portal. Academy staff review each request.", audience: "ALL", isPublished: true, pinned: true, publishedAt: addDays(-6), createdBy: admin.id },
      { titleFa: "آزمون تعیین سطح آنلاین در دسترس است", titleEn: "Online placement test is available", bodyFa: "آزمون تعیین سطح انگلیسی به‌صورت تطبیقی و بر پایهٔ قوانین طراحی شده است. نتیجه پیشنهادی است و سطح نهایی را آموزشگاه تأیید می‌کند.", bodyEn: "The English placement test is adaptive and rule-based. Its result is a suggestion; the academy confirms the final level.", audience: "ALL", isPublished: true, pinned: false, publishedAt: addDays(-3), createdBy: admin.id },
    ],
  });
  await prisma.notification.createMany({
    data: [
      { userId: student.id, type: "GRADE", titleFa: "کارنامهٔ میانی منتشر شد", titleEn: "Midterm report card published", bodyFa: "نمرهٔ شنیداری ۵۵ از ۱۰۰ است؛ تمرین روزانه پیشنهاد می‌شود.", bodyEn: "Your listening score is 55/100; daily practice is recommended.", link: "/student/report-cards", createdAt: addDays(-3) },
      { userId: student.id, type: "ASSIGNMENT", titleFa: "تکلیف تازه: برنامهٔ سفر", titleEn: "New assignment: Plan a short trip", bodyFa: "مهلت تحویل تا ۴ روز دیگر است.", bodyEn: "The deadline is in 4 days.", link: "/student/assignments", createdAt: addDays(-1) },
      { userId: student.id, type: "EXAM", titleFa: "آزمون Grammar & Vocabulary آماده است", titleEn: "Grammar & Vocabulary Check is open", bodyFa: "تا ۸ روز فرصت دارید و سه تلاش مجاز است.", bodyEn: "You have 8 days and up to three attempts.", link: "/student/exams", createdAt: addDays(-1) },
    ],
  });

  // Requests, leads, placements
  await prisma.consultationRequest.createMany({
    data: [
      { fullName: "Demo Visitor", mobile: "09140000201", languageCode: "en", ageGroup: "ADULTS", message: "I would like to know which English course fits my level.", status: "NEW", createdAt: addDays(-1) },
      { fullName: "Demo Parent", mobile: "09140000202", languageCode: "tr", ageGroup: "CHILDREN", message: "Is there a Turkish group class for children?", status: "CONTACTED", adminNote: "Called; invited to placement appointment.", createdAt: addDays(-3) },
    ],
  });
  await prisma.contactMessage.createMany({ data: [{ fullName: "Demo Contact", mobile: "09140000203", email: "demo.contact@example.invalid", subject: "Question about classes", message: "How can I book a placement appointment?", status: "NEW", createdAt: addDays(-2) }] });
  await prisma.placementAppointment.createMany({ data: [{ fullName: "Demo Applicant", mobile: "09140000204", languageCode: "en", ageGroup: "TEENAGERS", preferredDate: addDays(3), note: "Afternoon is better.", status: "NEW", createdAt: addDays(-1) }] });
  const regReq = await prisma.registrationRequest.create({ data: { studentId: student.id, courseId: courses.get("en-b1-adults-group")!.id, languageCode: "en", levelCode: "B1", ageGroup: "ADULTS", format: "GROUP", preferredDay: "Saturday", note: "I finished A1 and want to start B1 after A2.", status: "PENDING", createdAt: addDays(-1) } });
  await prisma.serviceRequest.createMany({
    data: [
      { studentId: student.id, kind: "PRIVATE_CLASS", details: "I would like two private speaking sessions before the term exam.", status: "PENDING", createdAt: addDays(-2) },
      { studentId: student.id, kind: "MAKEUP_CLASS", classId: class1.id, details: "I missed the session about countable nouns.", preferredAt: addDays(5), status: "PENDING", createdAt: addDays(-1) },
    ],
  });
  await prisma.placementResult.create({ data: { userId: student.id, languageCode: "en", levelCode: "A2", score: 3, source: "SELF_ASSESSMENT", status: "CONFIRMED", confirmedBy: admin.id, createdAt: addDays(-30) } });
  await prisma.notebookNote.create({ data: { userId: student.id, title: "Listening tip", body: "Listen to the demo audio twice: first for the general idea, then for numbers and times.", color: "gold" } });

  await prisma.auditLog.create({ data: { actorId: admin.id, actorRole: "ADMIN", action: "DEMO_SEED_CREATED", entityType: "System", metadata: { note: "Development demonstration data", registrationRequestId: regReq.id } } });

  console.log("Demo data seeded successfully.");
  console.log("For local sign-in see README.md. Seed password overrides are private.");
  console.log(`  Certificate verification code: FP-VERIFY-A1-DEMO`);
  console.log(`  Certificate verification URL : /verify?code=FP-VERIFY-A1-DEMO`);
  void season;
  void xpForLevel;
}

main()
  .catch((error) => {
    console.error("Demo seed failed", error instanceof Error ? error.name : "Unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
