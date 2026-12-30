import { prisma } from "../db";
import { pushCopy } from "../../content/copy";
import * as push from "web-push";

export async function reminders(now = new Date()) {
	const range = { gt: now, lte: new Date(now.getTime() + 3600000) };
	const include = {
		class: {
			select: {
				enrollments: {
					where: {
						status: "ACTIVE" as const,
						student: { status: "ACTIVE" as const },
					},
					select: { studentId: true },
				},
			},
		},
	};
	const groups = await Promise.all([
		prisma.classSession.findMany({
			where: { startsAt: range, status: "SCHEDULED" },
			include,
		}),
		prisma.exam.findMany({
			where: {
				availableFrom: range,
				isPublished: true,
				classId: { not: null },
			},
			include,
		}),
		prisma.assignment.findMany({
			where: { dueAt: range, isPublished: true },
			include,
		}),
	]);
	const rows = groups.flatMap((events, i) =>
		events.flatMap((event) => {
			const type = (["CLASS", "EXAM", "ASSIGNMENT"] as const)[i];
			const title = "title" in event ? event.title : pushCopy.en.title;
			return (event.class?.enrollments ?? []).map(({ studentId: userId }) => ({
				id: ["reminder", type, event.id, userId].join("_"),
				userId,
				type,
				titleEn: title,
				titleFa: i ? title : pushCopy.fa.title,
				bodyFa: pushCopy.fa.reminders[i],
				bodyEn: pushCopy.en.reminders[i],
				link: ["/student/schedule", "/student/exams", "/student/assignments"][
					i
				],
			}));
		}),
	);
	if (rows.length)
		await prisma.notification.createMany({ data: rows, skipDuplicates: true });
}

export async function deliver() {
  const { VAPID_PRIVATE_KEY:key, VAPID_CONTACT:contact }=process.env;
  const pub=process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_KEY;
  if (!key || !pub || !contact || process.argv.includes("--once")) return;
  push.setVapidDetails(contact,pub,key);
  const devices=await prisma.$queryRaw<{
    sessionId:string;subscription:unknown;locale:string;failures:number;role:string;retryAt:Date;latest:Date;
  }[]>`
    WITH due AS (
      SELECT d."sessionId",u.locale,u.role,n.latest
      FROM "PushDevice" d JOIN "Session" s ON d."sessionId"=s.id JOIN "User" u ON u.id=s."userId"
      CROSS JOIN LATERAL (
        SELECT max("createdAt") AT TIME ZONE 'UTC' latest FROM "Notification" WHERE "userId"=u.id AND "readAt" IS NULL AND "createdAt">(d."lastSent" AT TIME ZONE 'UTC')
      ) n
      WHERE s."revokedAt" IS NULL AND s."expiresAt">(now() AT TIME ZONE 'UTC') AND u.status='ACTIVE' AND u."notifyPush"
        AND (d."retryAt" IS NULL OR d."retryAt"<=now()) AND n.latest IS NOT NULL
      ORDER BY d."lastSent" LIMIT 20 FOR UPDATE OF d SKIP LOCKED
    )
    UPDATE "PushDevice" d SET "retryAt"=date_trunc('milliseconds',now())+interval '2 minutes'
    FROM due WHERE d."sessionId"=due."sessionId"
    RETURNING d."sessionId",d.subscription,d.failures,d."retryAt",due.locale,due.role,due.latest`;
  await Promise.all(devices.map(async d=>{
    const where={sessionId:d.sessionId,retryAt:d.retryAt};
    const {title,body}=pushCopy[d.locale==="EN"?"en":"fa"];
    const path=(d.locale==="EN"?"/en":"")+"/"+d.role.toLowerCase();
    try {
      await push.sendNotification(d.subscription,JSON.stringify({title,body,path}),{TTL:300,timeout:5000});
    } catch (error) {
      const status=(error as {statusCode?:number}).statusCode;
      if(status===404 || status===410) await prisma.pushDevice.deleteMany({where});
      else {
        const delay=Math.min(3600,30*2**Math.min(d.failures,7));
        await prisma.pushDevice.updateMany({where,data:{failures:{increment:1},retryAt:new Date(Date.now()+delay*1000)}});
      }
      return;
    }
    await prisma.pushDevice.updateMany({where,data:{lastSent:d.latest,retryAt:null,failures:0}});
  }));
}
