import AxeBuilder from "@axe-core/playwright";
import {expect,test} from "@playwright/test";

for(const [role,id] of [["admin",1],["teacher",2],["student",3]] as const){
  test(role+" bilingual keyboard, mobile reflow and reduced motion",async({page,baseURL})=>{
    test.setTimeout(120000);
    const response=await page.request.post("/api/v1/auth/login",{
      headers:{origin:baseURL!},
      data:{identifier:"0914000000"+id,password:process.env["SEED_" + role.toUpperCase() + "_PASSWORD"]!},
    });
    await expect(response).toBeOK();
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.setViewportSize({width:320,height:680});
    for(const prefix of ["","/en"]){
      await page.goto(prefix+"/"+role,{waitUntil:"domcontentloaded"});
      await expect(page.locator("html")).toHaveAttribute("dir",prefix?"ltr":"rtl");
      const menu=page.getByRole("button",{name:prefix?"Open menu":"باز کردن منو"});
      await expect(menu).toBeEnabled();
      await page.evaluate(()=>document.fonts.ready);
      await page.keyboard.press("Tab");
      await expect(page.locator('a[href="#portal-main"]')).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(menu).toBeFocused();
      await page.keyboard.press("Enter");
      const dialog=page.getByRole("dialog");
      await expect(dialog).toBeVisible();
      await page.keyboard.press("Tab");
      await expect(dialog.locator(":focus")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(menu).toBeFocused();
      await expect(dialog).toHaveCount(0);
      await expect(page.locator("#portal-main h1").first()).toBeVisible();
      await expect(page.locator("#portal-main .card").first()).toBeVisible();
      await expect(page.locator("#portal-main [role=status] .spin")).toHaveCount(0);
      expect.soft(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),role+prefix).toBe(0);
      const audit=await new AxeBuilder({page}).withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]).analyze();
      expect.soft(audit.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]),role+prefix).toEqual([]);
    }
  });
}
