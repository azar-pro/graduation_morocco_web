import assert from "node:assert/strict";
import {createRequire} from "node:module";

export async function browserCheck(orderNumber) {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,"127.0.0.1:8080");
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE);
  const browser=await chromium.launch({channel:"chrome",headless:true});
  try {
    for(const width of [390,1366]){
      const page=await browser.newPage({viewport:{width,height:844}});
      page.setDefaultTimeout(15000);
      await page.route("**/*",route=>{
        const url=new URL(route.request().url());
        return url.hostname==="127.0.0.1" ? route.continue() : route.abort();
      });
      page.on("pageerror",e=>console.log("Page error",e.message));
      await page.goto("http://127.0.0.1:3131/order?sku=test-sku");
      await page.waitForFunction(()=>Array.from(document.querySelectorAll("select")).some(s=>s.value==="test-sku"));
      await page.goto("http://127.0.0.1:3131/track-order");
      await page.locator("#tracking").fill(orderNumber);
      await page.locator("#trackingPhone").fill("0612345679");
      await page.locator(".trackingForm button").click();
      await page.locator(".emptyState").waitFor();
      await page.locator("#trackingPhone").fill("0612345678");
      await page.locator(".trackingForm button").click();
      await page.locator(".trackingResult").waitFor();
      assert.equal(await page.locator(".trackingNumber").textContent(),orderNumber);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      console.log("Chrome SKU and verified tracking passed at",width);
      await page.close();
    }
  } finally {await browser.close();}
}
