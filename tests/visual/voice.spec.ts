import {expect,test} from "@playwright/test";
import {student} from "../e2e/helpers";

test.use({launchOptions:{args:["--use-fake-device-for-media-stream"]}});
test("voice messages require consent, preview locally, persist and stay private",async({page,context,baseURL,request})=>{
  test.setTimeout(90000);
  const headers={origin:baseURL!};
  await expect(await page.request.post("/api/v1/auth/login",{headers,data:{identifier:student.mobile,password:student.password}})).toBeOK();
  const conversations=await (await page.request.get("/api/v1/student/conversations")).json();
  const group=conversations.conversations.find((c:{type:string})=>c.type==="GROUP");
  expect(group).toBeTruthy();
  const target="/en/student/messages?conversation="+group.id;
  await context.grantPermissions([],{origin:baseURL!});
  await page.goto(target,{waitUntil:"domcontentloaded"});
  const record=page.getByRole("button",{name:"Record voice message"});
  await record.click();
  await expect(page.getByText(/Could not record/)).toBeVisible();
  await expect(page.locator('input[type="file"]')).toBeEnabled();
  await context.grantPermissions(["microphone"],{origin:baseURL!});
  await record.click();
  const stop=page.getByRole("button",{name:"Stop recording"});
  await expect(stop).toBeVisible();
  await page.waitForTimeout(1000);
  await stop.click();
  const draft=page.locator('audio[aria-label="Preview message"]');
  await expect(draft).toHaveAttribute("src",/^blob:/);
  await page.locator("#msg-body").fill("Simulated microphone sample");
  await expect.poll(()=>draft.evaluate(el=>(el as HTMLAudioElement).textTracks[0].cues?.length)).toBe(1);
  const sent=page.waitForResponse(r=>r.request().method()==="POST" && r.url().endsWith("/"+group.id+"/messages"));
  await page.locator("form").filter({has:draft}).getByRole("button",{name:"Send",exact:true}).click();
  const result=await sent;
  expect(result.status()).toBe(201);
  const {message}=await result.json();
  expect(message.file.mime).toMatch(/^audio\//);
  const path="/api/files/"+message.file.id;
  await page.reload({waitUntil:"domcontentloaded"});
  const player=page.locator('audio[src="'+path+'"]');
  await expect(player).toBeVisible();
  await expect.poll(()=>player.evaluate(el=>((el as HTMLAudioElement).textTracks[0].cues?.[0] as VTTCue)?.text)).toBe("Simulated microphone sample");
  await player.evaluate(el=>(el as HTMLAudioElement).play());
  await expect.poll(()=>player.evaluate(el=>(el as HTMLAudioElement).currentTime)).toBeGreaterThan(0);
  const file=await page.request.get(path);
  expect(file.headers()["cache-control"]).toContain("no-store");
  // Unauthorized access is indistinguishable from a file that never existed.
  const guest=await request.get(path);
  const missing=await request.get("/api/files/not-a-real-file");
  expect(guest.status()).toBe(404);
  expect(await guest.json()).toEqual(await missing.json());
  await expect(await request.post("/api/v1/auth/register",{headers,data:{
    mobile:"093"+String(Math.floor(10000000+Math.random()*89999999)),firstName:"Private",lastName:"Learner",password:process.env.SEED_STUDENT_PASSWORD! + "registration",acceptTerms:true,ageGroup:"ADULTS",
  }})).toBeOK();
  expect((await request.get(path)).status()).toBe(404);
});
