import { randomInt,createECDH,randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

test("live inbox stays private and refreshes after a committed notification", async ({
	page,
	baseURL,
}, info) => {
	const dbUrl = new URL(process.env.DATABASE_URL ?? "");
	expect(dbUrl.hostname).toBe("127.0.0.1");
	expect(dbUrl.pathname).toMatch(/^\/fp_check_[a-f0-9]{32}$/);
	const db = new PrismaClient();
	try {
		expect((await page.request.get("/api/live")).status()).toBe(204);
		const mobile = "093" + randomInt(10000000, 99999999);
		const headers = { origin: baseURL! };
		const res = await page.request.post("/api/v1/auth/register", {
			headers,
			data: {
				mobile,
				firstName: "Live",
				lastName: "Learner",
				password: process.env.SEED_STUDENT_PASSWORD! + "registration",
				acceptTerms: true,
				ageGroup: "ADULTS",
			},
		});
		expect(res.status()).toBe(201);
		const bad = await page.request.post("/api/v1/student/push", {
			headers,
			data: {
				endpoint: "https://example.org/",
				keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) },
			},
		});
		expect(bad.status()).toBe(400);
    const settings = async () => (await page.request.get("/api/v1/notifications/push")).json();
    const device = {
      endpoint: "https://fcm.googleapis.com/fcm/send/isolated-"+mobile,
      keys:{auth:randomBytes(16).toString("base64url"),p256dh:createECDH("prime256v1").generateKeys().toString("base64url")},
    };
    const subscribe=()=>page.request.post("/api/v1/notifications/push",{headers,data:device});
    expect(await settings()).toMatchObject({active:false,key:process.env.VAPID_PUBLIC_KEY});
    await expect(await subscribe()).toBeOK();
    await expect(await subscribe()).toBeOK();
    expect((await settings()).active).toBe(true);
    await expect(await page.request.post("/api/v1/notifications/push",{headers,data:{disable:true}})).toBeOK();
    expect((await settings()).active).toBe(false);
    const fake=await page.request.post("/api/v1/student/events/track",{headers,data:{eventType:"NOTE_CREATED"}});
    expect(fake.status()).toBe(400);
    const denied=await page.request.post("/api/v1/student/events/track",{headers,data:{resourceId:"missing"}});
    expect(denied.status()).toBe(404);
    const game=await (await page.request.get("/api/v1/student/gamification")).json();
    expect(game.leaderboard.me.isMe).toBe(true);
    expect(game.leaderboard.rows.length).toBeGreaterThan(0);
    for(const row of game.leaderboard.rows) expect(Object.keys(row).sort()).toEqual(["isMe","level","rank","xp"]);
    expect(await db.rankingSnapshot.count({where:{scope:{startsWith:"CLASS:"}}})).toBeGreaterThan(0);
    const stream = page.waitForResponse((r) => r.url().endsWith("/api/live"));
		await page.goto("/en/student", { waitUntil: "domcontentloaded" });
		expect((await stream).headers()["cache-control"]).toContain("no-store");
		await expect(
			page.getByRole("button", { name: "0 unread notifications" }),
		).toBeVisible();
		const user = await db.user.findUniqueOrThrow({ where: { mobile } });
		await db.notification.create({
			data: {
				userId: user.id,
				titleEn: "Live update",
				titleFa: "اعلان",
				bodyEn: "Inbox refreshed",
				bodyFa: "اعلان جدید",
			},
		});
		const bell = page.getByRole("button", { name: "1 unread notifications" });
		await bell.click();
		await expect(page.getByText("Inbox refreshed").first()).toBeVisible();
		await page.screenshot({ path: "cache/bell-" + info.project.name + ".png" });
		await page.keyboard.press("Escape");
		await expect(bell).toBeFocused();
		const peer = await db.user.findFirstOrThrow({
			where: { role: "TEACHER", status: "ACTIVE" },
		});
		const thread = await db.conversation.create({
			data: {
				type: "DIRECT",
				participants: { create: [{ userId: user.id }, { userId: peer.id }] },
			},
		});
		const path = "/api/v1/student/conversations/" + thread.id + "/messages";
		await db.message.create({
			data: { conversationId: thread.id, senderId: peer.id, body: "Question" },
		});
		const initial = await (await page.request.get(path)).json();
		expect(initial.messages[0].mine).toBe(false);
		const sent = await page.request.post(path, {
			headers,
			data: { body: "Answer" },
		});
		expect(sent.status()).toBe(201);
		const link = "/teacher/messages?conversation=" + thread.id;
		expect(
			await db.notification.count({ where: { userId: peer.id, link } }),
		).toBe(1);
		const before = await (await page.request.get(path)).json();
		expect(before.messages[1]).toMatchObject({ mine: true, read: false });
		await db.conversationParticipant.updateMany({
			where: { conversationId: thread.id, userId: peer.id },
			data: { lastReadAt: new Date() },
		});
		const after = await (await page.request.get(path)).json();
		expect(after.messages[1].read).toBe(true);
		expect(
			await db.rankingSnapshot.count({
				where: { periodKey: new Date().toISOString().slice(0, 10) },
			}),
		).toBeGreaterThan(0);
    await expect(await subscribe()).toBeOK();
    await expect(await page.request.post("/api/v1/auth/logout",{headers,data:{}})).toBeOK();
    expect(await db.pushDevice.count({where:{endpoint:device.endpoint}})).toBe(0);
  } finally {
		await db.$disconnect();
	}
});
