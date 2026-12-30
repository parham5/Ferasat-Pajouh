import {z} from "zod";
import {getCurrentSession} from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { ApiError, json, route, parseWith, rateLimit } from "@/lib/api/core";

const anyRole = ["STUDENT", "TEACHER", "ADMIN"] as const;

/** Shared in-app notification inbox for every signed-in role (refreshed by portal events). */
route("GET", "notifications", {
  auth: [...anyRole],
  handler: async ({ user }) => {
    const [notifications, unread] = await Promise.all([
      prisma.notification.findMany({ where: { userId: user!.id }, orderBy: { createdAt: "desc" }, take: 40 }),
      prisma.notification.count({ where: { userId: user!.id, readAt: null } }),
    ]);
    return json({ notifications, unread: user!.notifyInApp ? unread : 0 });
  },
});

route("POST", "notifications/:id/read", {
  auth: [...anyRole],
  handler: async ({ user, params }) => {
    const row = await prisma.notification.findUnique({ where: { id: params.id } });
    if (!row) throw new ApiError(404, "NOTIFICATION_NOT_FOUND");
    if (row.userId !== user!.id) throw new ApiError(403, "FORBIDDEN");
    await prisma.notification.update({ where: { id: row.id }, data: { readAt: row.readAt ?? new Date() } });
    return json({ ok: true });
  },
});

route("POST", "notifications/read-all", {
  auth: [...anyRole],
  handler: async ({ user }) => {
    await prisma.notification.updateMany({ where: { userId: user!.id, readAt: null }, data: { readAt: new Date() } });
    return json({ ok: true });
  },
});

function publicKey(){
  return process.env.VAPID_PRIVATE_KEY && process.env.VAPID_CONTACT ? process.env.VAPID_PUBLIC_KEY || process.env.NEXT_PUBLIC_VAPID_KEY || null : null;
}

route("GET","notifications/push",{
  auth:[...anyRole],
  handler:async({user})=>{
    const session=await getCurrentSession();
    if(!session || session.user.id!==user!.id) throw new ApiError(401,"UNAUTHENTICATED");
    const device=await prisma.pushDevice.findUnique({where:{sessionId:session.sessionId},select:{endpoint:true}});
    return json({key:publicKey(),active:!!device && user!.notifyPush});
  }
});

for(const path of ["student/push","notifications/push"]) route("POST", path, {
  auth: path==="student/push"?["STUDENT"]:[...anyRole],
  handler: async ({user,body}) => {

    const session = await getCurrentSession();
    if (!session || session.user.id !== user!.id) throw new ApiError(401,"UNAUTHENTICATED");
    await rateLimit(`push:${user!.id}`, 10, 600);
    if (z.object({disable:z.literal(true)}).safeParse(body).success) {
      await prisma.pushDevice.deleteMany({where:{sessionId:session.sessionId}});
      return json({ok:true});
    }
    const subscription = parseWith(z.object({
      endpoint: z.string().max(2048).url().refine(value=>{
        if (!URL.canParse(value) || value.includes("#")) return false;
        const url = new URL(value);
        return url.protocol === "https:" && !url.port && !url.username && !url.password &&
          (["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"].includes(url.hostname) ||
           url.hostname.endsWith(".notify.windows.com"));
      }),
      keys:z.object({auth:z.string().regex(/^[\w-]{22}$/),p256dh:z.string().regex(/^[\w-]{87}$/)})
    }),body);
    if(!publicKey())throw new ApiError(503,"PUSH_DISABLED");
    const data={endpoint:subscription.endpoint,subscription,lastSent:new Date(),failures:0,retryAt:null};
    await prisma.$transaction([
      prisma.user.update({where:{id:user!.id},data:{notifyPush:true}}),
      prisma.pushDevice.deleteMany({where:{endpoint:data.endpoint,sessionId:{not:session.sessionId},session:{userId:user!.id}}}),
      prisma.pushDevice.upsert({where:{sessionId:session.sessionId},create:{...data,sessionId:session.sessionId},update:data})
    ]);
    return json({ok:true});
  }
});
