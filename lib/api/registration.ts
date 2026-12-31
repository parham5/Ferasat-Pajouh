import type {
	Prisma,
	RegistrationRequest,
	RegistrationStatus,
} from "@prisma/client";
import { z } from "zod";
import { ApiError } from "./core";
import { reserveSeat } from "./enrollment";
import { createInvoice, lockInvoice } from "@/lib/services/finance";
import { registrationCopy } from "@/content/copy";

type Tx = Prisma.TransactionClient;
export const openRequests: RegistrationStatus[] = [
	"PENDING",
	"COORDINATION",
	"AWAITING_PAYMENT",
];
export const decision = z.object({
	action: z.enum(["COORDINATE", "INVOICE", "INSTALLMENT", "REJECT", "APPROVE"]),
	classId: z.string().max(60).optional(),
	amountRial: z.number().int().positive().max(2147483647).optional(),
	exceptionNote: z.string().trim().max(600).optional(),
	adminNote: z.string().trim().max(800).optional(),
	installmentReason: z.string().trim().min(3).max(600).optional(),
});

export async function guardRequest(
	tx: Tx,
	studentId: string,
	courseId: string,
	limit = true,
) {
	// Serialize the open-request limit and the direct admin path for this student.
	await tx.$queryRaw`SELECT id FROM "User" WHERE id=${studentId} FOR UPDATE`;
	const open = await tx.registrationRequest.findMany({
		where: { studentId, status: { in: openRequests } },
		select: { courseId: true },
	});
	if (open.some((r) => r.courseId === courseId))
		throw new ApiError(409, "DUPLICATE_REGISTRATION");
	if (limit && open.length >= 5)
		throw new ApiError(409, "TOO_MANY_PENDING_REQUESTS");
	if (
		await tx.enrollment.findFirst({
			where: { studentId, status: "ACTIVE", class: { courseId } },
		})
	)
		throw new ApiError(409, "ALREADY_ENROLLED");
}

export async function announce(
	tx: Tx,
	r: RegistrationRequest,
	actorId: string,
	ip?: string,
	admin = true,
) {
	const course = r.courseId
		? await tx.course.findUnique({
				where: { id: r.courseId },
				select: { titleFa: true, titleEn: true },
			})
		: null;
	const title =
		registrationCopy.states[r.status as keyof typeof registrationCopy.states];
	const message = {
		type: "CLASS" as const,
		titleFa: title.fa,
		titleEn: title.en,
		bodyFa: course?.titleFa ?? r.levelCode,
		bodyEn: course?.titleEn ?? r.levelCode,
	};
	if (!admin) {
		const staff = await tx.user.findMany({
			where: { role: "ADMIN", status: "ACTIVE" },
			select: { id: true },
		});
		await tx.notification.createMany({
			data: staff.map(({ id }) => ({
				...message,
				userId: id,
				link: "/admin/requests",
			})),
		});
	}
	await tx.notification.create({
		data: { ...message, userId: r.studentId, link: "/student/requests" },
	});
	await tx.auditLog.create({
		data: {
			actorId,
			actorRole: admin ? "ADMIN" : "STUDENT",
			ip,
			action: "REGISTRATION_" + r.status,
			entityType: "RegistrationRequest",
			entityId: r.id,
			metadata: {
				classId: r.classId,
				invoiceId: r.invoiceId,
				installmentReason: r.installmentReason,
				exceptionNote: r.exceptionNote,
				adminNote: r.adminNote,
			},
		},
	});
}

// All finance mutations lock the invoice before the request. Never grant access on invoice issue.
export async function settleRequest(
	tx: Tx,
	invoiceId: string,
	actorId: string,
	ip?: string,
	reason?: string,
) {
	const request = await tx.registrationRequest.findUnique({
		where: { invoiceId },
	});
	if (!request || request.status !== "AWAITING_PAYMENT") return;
	const invoice = await tx.invoice.findUniqueOrThrow({
		where: { id: invoiceId },
	});
	if (invoice.studentId !== request.studentId)
		throw new ApiError(409, "INVOICE_MISMATCH");
	const handled = { handledAt: new Date(), handledBy: actorId };
	if (invoice.status === "CANCELLED") {
		const cancelled = await tx.registrationRequest.update({
			where: { id: request.id },
			data: { ...handled, status: "CANCELLED" },
		});
		await announce(tx, cancelled, actorId, ip);
		return;
	}
	if (invoice.status !== "PAID" && !reason) return;
	if (reason && reason.trim().length < 3)
		throw new ApiError(400, "REASON_REQUIRED");
	const classId = request.classId!;
	const cls = await tx.classGroup.findUnique({
		where: { id: classId },
		include: { course: true },
	});
	if (!cls || cls.courseId !== request.courseId)
		throw new ApiError(409, "CLASS_LEVEL_MISMATCH");
	const { existing, missingPrereqs } = await reserveSeat(
		tx,
		cls,
		request.studentId,
		request.exceptionNote ?? undefined,
	);
	const data = {
		studentId: request.studentId,
		classId,
		status: "ACTIVE" as const,
		enrolledAt: new Date(),
		completedAt: null,
		exceptionNote: request.exceptionNote,
	};
	const enrollment = existing
		? await tx.enrollment.update({ where: { id: existing.id }, data })
		: await tx.enrollment.create({ data });
	await tx.invoice.update({
		where: { id: invoiceId },
		data: { enrollmentId: enrollment.id },
	});
	const conversation = await tx.conversation.upsert({
		where: { classId },
		update: {},
		create: {
			type: "GROUP",
			classId,
			title: cls.course.titleEn + " — " + cls.code,
			participants: { create: [{ userId: cls.teacherId }] },
		},
	});
	const member = { conversationId: conversation.id, userId: request.studentId };
	await tx.conversationParticipant.upsert({
		where: { conversationId_userId: member },
		create: member,
		update: {},
	});
	const updated = await tx.registrationRequest.update({
		where: { id: request.id },
		data: {
			...handled,
			status: "CONFIRMED",
			installmentReason: reason ?? null,
		},
	});
	await announce(tx, updated, actorId, ip);
	return { request: updated, enrollment, invoiceId, missingPrereqs };
}

export async function decide(
	tx: Tx,
	id: string,
	input: z.infer<typeof decision>,
	actorId: string,
	ip: string,
) {
	if (input.action === "INSTALLMENT") {
		if (!input.installmentReason) throw new ApiError(400, "REASON_REQUIRED");
		const row = await tx.registrationRequest.findUnique({ where: { id } });
		if (!row?.invoiceId) throw new ApiError(409, "INVOICE_REQUIRED");
		await lockInvoice(tx, row.invoiceId);
		const confirmed = await settleRequest(
			tx,
			row.invoiceId,
			actorId,
			ip,
			input.installmentReason,
		);
		if (!confirmed) throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
		return confirmed;
	}
	await tx.$queryRaw`SELECT id FROM "RegistrationRequest" WHERE id=${id} FOR UPDATE`;
	const r = await tx.registrationRequest.findUnique({ where: { id } });
	if (!r) throw new ApiError(404, "REQUEST_NOT_FOUND");
	if (!["PENDING", "COORDINATION"].includes(r.status))
		throw new ApiError(409, "REQUEST_ALREADY_HANDLED");
	const handled = {
		handledAt: new Date(),
		handledBy: actorId,
		adminNote: input.adminNote || r.adminNote,
	};
	if (input.action === "REJECT") {
		const request = await tx.registrationRequest.update({
			where: { id },
			data: { ...handled, status: "REJECTED" },
		});
		await announce(tx, request, actorId, ip);
		return { request };
	}
	const classId = input.classId || r.classId;
	if (!classId && input.action !== "COORDINATE")
		throw new ApiError(400, "CLASS_REQUIRED");
	const cls = classId
		? await tx.classGroup.findUnique({
				where: { id: classId },
				include: { course: true },
			})
		: null;
	if (
		classId &&
		(!cls ||
			cls.courseId !== r.courseId ||
			!["PLANNED", "ACTIVE"].includes(cls.status))
	)
		throw new ApiError(409, "CLASS_LEVEL_MISMATCH");
	if (input.action === "COORDINATE") {
		const request = await tx.registrationRequest.update({
			where: { id },
			data: { ...handled, status: "COORDINATION", classId },
		});
		await announce(tx, request, actorId, ip);
		return { request };
	}
	if (!cls) throw new ApiError(400, "CLASS_REQUIRED");
	await reserveSeat(tx, cls, r.studentId, input.exceptionNote);
	const amount = input.amountRial ?? cls.course.tuitionRial;
	if (!amount) throw new ApiError(400, "AMOUNT_REQUIRED");
	const { invoice } = await createInvoice(tx, {
		studentId: r.studentId,
		title: cls.course.titleFa + " · " + cls.code,
		amount,
		dueDate: new Date(Date.now() + 604800000),
		termId: cls.termId,
		createdBy: actorId,
	});
	const request = await tx.registrationRequest.update({
		where: { id },
		data: {
			...handled,
			status: "AWAITING_PAYMENT",
			classId,
			invoiceId: invoice.id,
			exceptionNote: input.exceptionNote || null,
		},
	});
	await announce(tx, request, actorId, ip);
	return { request, invoiceId: invoice.id };
}
