import { chromium, expect, test } from "@playwright/test";

for (const gpu of [false,true]) {
  test(gpu ? "reduced-motion academy court" : "academy fallback map",async ({baseURL})=>{
    test.setTimeout(120000);
    const browser=await chromium.launch({channel:"chrome",args:[gpu?"--enable-unsafe-swiftshader":"--disable-webgl"]});
    try {
      const page=await browser.newPage({baseURL,reducedMotion:"reduce",viewport:{width:1160,height:840}});
      const errors:string[]=[];
      page.on("pageerror",error=>errors.push(error.message));
      await page.goto("/en/virtual-academy",{waitUntil:"domcontentloaded"});
      const view=page.locator(gpu?'[aria-label="3D court of the virtual academy"] canvas':'[aria-label="2D academy map"]');
      await expect(view.first()).toBeVisible({timeout:45000});
      if(gpu) await expect.poll(()=>view.first().evaluate(el=>(el as HTMLCanvasElement).width)).toBeGreaterThan(300);
      await view.first().scrollIntoViewIfNeeded();
      await page.evaluate(()=>document.fonts.ready);
      if(gpu) for(const code of ["A1","A2","B1","B2","C1","C2","Reading","Writing","Listening","Speaking","Six-level path","Certificate gallery","Achievement hall","Mission center","Reward shop"]) await expect(view.first().locator("xpath=ancestor::section[1]").getByText(code,{exact:true}).first()).toBeVisible();
      await page.screenshot({path:"cache/academy-"+(gpu?"court":"map")+".png"});
      expect(errors).toEqual([]);
    } finally {await browser.close()}
  });
}
