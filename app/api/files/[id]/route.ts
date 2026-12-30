import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentSession } from "@/lib/auth/session";
import { uploadsDir } from "@/lib/files";
import { errorResponse } from "@/lib/api/core";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

async function canRead(fileId: string, userId: string | null, role: string | null): Promise<boolean> {
  const file = await prisma.fileAsset.findUnique({
    where: { id: fileId },
    include: {
      resources: { select: { class: { select: { teacherId: true } }, classId: true, courseId: true, isApproved: true } },
      questions: { select: { teacherId: true, examLinks: { select: { exam: { select: { classId: true, isPublished: true, kind: true } } } } } },
      messages: { select: { conversation: { select: { participants: { select: { userId: true } } } } } },
      submissions: { select: { submission: { select: { studentId: true, assignment: { select: { class: { select: { teacherId: true } } } } } } } },
    },
  });
  if (!file) return false;
  if (file.visibility === "PUBLIC") return true;
  if (!userId) return false;
  if (file.ownerId === userId) return true;
  if (role === "ADMIN") return true;
  if (role === "TEACHER") {
    if (file.resources.some(r => r.class?.teacherId === userId) || file.questions.some(q=>q.teacherId===userId)) return true;
    if (file.purpose === "speaking") {
      const answer = await prisma.attemptAnswer.findFirst({
        where: {answer:{path:["fileId"],equals:fileId},attempt:{studentId:file.ownerId,status:{not:"IN_PROGRESS"},exam:{OR:[{classId:null,createdById:userId},{class:{teacherId:userId}}]}}},
        select:{id:true}
      });
      return Boolean(answer);
    }
  }
  const classIds = new Set<string>();
  for (const r of file.resources) if (r.isApproved && r.classId) classIds.add(r.classId);
  for (const q of file.questions) for (const link of q.examLinks) if (link.exam.isPublished && link.exam.classId) classIds.add(link.exam.classId);
  for (const s of file.submissions) {
    if (s.submission.studentId === userId) return true;
    if (role === "TEACHER" && s.submission.assignment.class.teacherId === userId) return true;
  }
  for (const m of file.messages) if (m.conversation.participants.some((p) => p.userId === userId)) return true;
  const courses=file.resources.filter(r=>r.isApproved && !r.classId && r.courseId).map(r=>r.courseId!);
  if ((classIds.size > 0 || courses.length) && role === "STUDENT") {
    const enrolled = await prisma.enrollment.findFirst({ where: { studentId: userId, OR: [{classId: { in: Array.from(classIds) }},{class:{courseId:{in:courses}}}], status: { in: ["ACTIVE", "COMPLETED"] } }, select: { id: true } });
    if (enrolled) return true;
  }
  return false;
}

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const session = await getCurrentSession().catch(() => null);
  const allowed = await canRead(id, session?.user.id ?? null, session?.user.role ?? null);
  if (!allowed) return errorResponse(404, "FILE_NOT_FOUND");
  const file = await prisma.fileAsset.findUnique({ where: { id }, select: { storedName: true, mime: true, originalName: true, size: true } });
  if (!file) return errorResponse(404, "FILE_NOT_FOUND");
  try {
    const data = await readFile(path.join(uploadsDir(), path.basename(file.storedName)));
    const asciiName = file.originalName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return new NextResponse(new Uint8Array(data), {
      status: 200,
      headers: {
        "Content-Type": file.mime,
        "Content-Length": String(data.length),
        "Content-Disposition": `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch {
    return errorResponse(404, "FILE_NOT_FOUND");
  }
}
