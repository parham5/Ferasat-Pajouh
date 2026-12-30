import {randomUUID} from "node:crypto";
import {expect,vi,test} from "vitest";
import {prisma} from "../../lib/db";
import {deliver,reminders} from "../../lib/services/alerts";
import {publishClosedResults} from "../../lib/services/exam-engine";
import * as push from "web-push";
vi.mock("web-push",()=>({setVapidDetails:vi.fn(),sendNotification:vi.fn()}));

test("delivery leases, retries, expired endpoints and reminder deduplication",async()=>{
  const url=new URL(process.env.DATABASE_URL??"");
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toMatch(/^\/fp_check_[a-f0-9]{32}$/);
  expect(vi.isMockFunction(push.sendNotification)).toBe(true);
  const send=vi.mocked(push.sendNotification);
  const user=await prisma.user.create({data:{role:"STUDENT",firstName:"Test",lastName:"Only",passwordHash:"disabled",notifyPush:true}});
  const session=await prisma.session.create({data:{userId:user.id,tokenHash:randomUUID(),expiresAt:new Date(Date.now()+3600000)}});
  const where={sessionId:session.id};
  const get=()=>prisma.pushDevice.findUnique({where});
  await prisma.pushDevice.create({data:{...where,subscription:{},endpoint:"https://example.invalid/"+session.id,lastSent:new Date(0)}});
  const notify=()=>prisma.notification.create({data:{userId:user.id,titleEn:"private",bodyEn:"private",titleFa:"private",bodyFa:"private"}});
  await notify();
  send.mockRejectedValueOnce({statusCode:503});
  await Promise.all([deliver(),deliver()]);
  expect(send).toHaveBeenCalledTimes(1);
  expect((await get())?.failures).toBe(1);
  expect(send.mock.calls[0][1]).not.toContain("private");
  await deliver();
  expect(send).toHaveBeenCalledTimes(1);
  await prisma.pushDevice.update({where,data:{retryAt:new Date(0)}});
  send.mockResolvedValueOnce({});
  await deliver();
  await deliver();
  expect(send).toHaveBeenCalledTimes(2);
  expect((await get())?.failures).toBe(0);
  await notify();
  send.mockRejectedValueOnce({statusCode:410});
  await deliver();
  expect(await get()).toBeNull();
  const group=await prisma.classGroup.findFirstOrThrow({where:{enrollments:{some:{status:"ACTIVE"}}}});
  const now=new Date();
  const lesson=await prisma.classSession.create({data:{classId:group.id,startsAt:new Date(+now+1800000),endsAt:new Date(+now+3600000)}});
  await Promise.all([reminders(now),reminders(now)]);
  const expected=await prisma.enrollment.count({where:{classId:group.id,status:"ACTIVE",student:{status:"ACTIVE"}}});
  expect(expected).toBeGreaterThan(0);
  expect(await prisma.notification.count({where:{id:{startsWith:"reminder_CLASS_"+lesson.id+"_"}}})).toBe(expected);
},30000);

test("closed quiz releases its result and credits one pass across concurrent sweeps", async () => {
  const url = new URL(process.env.DATABASE_URL ?? "");
  expect(url.hostname).toBe("127.0.0.1");
  expect(url.pathname).toMatch(/^\/fp_check_[a-f0-9]{32}$/);
  const student = await prisma.user.findFirstOrThrow({ where: { role: "STUDENT", student: { isNot: null } } });
  const exam = await prisma.exam.findFirstOrThrow({ where: { kind: "QUIZ", mode: "RANDOMIZED" } });
  await prisma.exam.update({ where: { id: exam.id }, data: { showResults: "AFTER_CLOSE", availableUntil: new Date(Date.now() + 60000) } });
  const attempt = await prisma.examAttempt.create({
    data: { examId: exam.id, studentId: student.id, status: "GRADED", submittedAt: new Date(),
      expiresAt: new Date(), questionsOrder: [], score: 8, maxScore: 10 },
  });
  const where = { refKey: "exam-pass:" + attempt.id };
  await publishClosedResults();
  expect(await prisma.xpTransaction.count({ where })).toBe(0);
  await prisma.exam.update({ where: { id: exam.id }, data: { availableUntil: new Date(Date.now() - 1000) } });
  await Promise.all([publishClosedResults(), publishClosedResults()]);
  expect((await prisma.examAttempt.findUniqueOrThrow({ where: { id: attempt.id } })).resultsPublished).toBe(true);
  expect(await prisma.xpTransaction.count({ where })).toBe(1);
}, 30000);
