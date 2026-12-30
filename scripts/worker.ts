import { prisma } from "../lib/db";
import { expireOverdueAttempts, publishClosedResults } from "../lib/services/exam-engine";

import { reminders, deliver } from "../lib/services/alerts";
import { getGamificationConfig } from "../lib/services/settings";
let snapshotDay = "";
async function snapshot() {
	const day = new Date().toISOString().slice(0, 10);
	if (day === snapshotDay) return;
	const config = await getGamificationConfig();
	if (!config.leaderboardEnabled) return;
  await prisma.$executeRaw`
    INSERT INTO "RankingSnapshot" (id,"periodKey",scope,"userId",xp,rank)
    SELECT concat('class:',${day}::text,':',e.id),${day},concat('CLASS:',e."classId"),u.id,p.xp,
      row_number() OVER (PARTITION BY e."classId" ORDER BY p.xp DESC,u."createdAt",u.id)
    FROM "Enrollment" e JOIN "User" u ON u.id=e."studentId" JOIN "StudentProfile" p ON p."userId"=u.id
    WHERE e.status='ACTIVE' AND u.status='ACTIVE' AND u.role='STUDENT'
    AND NOT EXISTS (SELECT 1 FROM "RankingSnapshot" WHERE "periodKey"=${day} AND scope=concat('CLASS:',e."classId"))
    ON CONFLICT DO NOTHING`;
  if (config.leaderboardScope === "ACADEMY") await prisma.$executeRaw`
    INSERT INTO "RankingSnapshot" (id,"periodKey",scope,"userId",xp,rank)
    SELECT concat('daily:',${day}::text,':',u.id),${day},'ACADEMY',u.id,p.xp,
      row_number() OVER (ORDER BY p.xp DESC,u."createdAt",u.id)
    FROM "StudentProfile" p JOIN "User" u ON u.id=p."userId"
    WHERE u.role='STUDENT' AND u.status='ACTIVE'
    AND NOT EXISTS (SELECT 1 FROM "RankingSnapshot" WHERE "periodKey"=${day} AND scope='ACADEMY')
    ON CONFLICT DO NOTHING`;
	snapshotDay = day;
}
let nextReminder = 0;
let stopping = false;
let timer: ReturnType<typeof setTimeout> | undefined;
async function sweep() {
	timer = undefined;
	try {
		await expireOverdueAttempts(50);
		await publishClosedResults();
		if (Date.now() >= nextReminder) {
      await prisma.pushDevice.deleteMany({where:{session:{OR:[{revokedAt:{not:null}},{expiresAt:{lte:new Date()}}]}}});
      await reminders();
			await snapshot();
			nextReminder = Date.now() + 300000;
		}
		await deliver();
		process.exitCode = 0;
	} catch {
		console.error("Worker sweep failed");
		process.exitCode = 1;
	}
	if (stopping || process.argv.includes("--once")) await prisma.$disconnect();
	else timer = setTimeout(sweep, 15000);
}
function stop() {
	stopping = true;
	if (timer) {
		clearTimeout(timer);
		void prisma.$disconnect();
	}
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
void sweep();
