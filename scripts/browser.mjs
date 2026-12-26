import assert from "node:assert/strict";
import {createRequire} from "node:module";

export async function browserCheck(orderNumber,db) {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST,"127.0.0.1:8080");
  const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE);
  const browser=await chromium.launch({...(process.env.CHROME_PATH ? {executablePath:process.env.CHROME_PATH} : {channel:"chrome"}),headless:true});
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
    await checkAdmin(browser,db);
  } finally {await browser.close();}
}

async function checkAdmin(browser,db) {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,"127.0.0.1:9099");
  const email="catalog@example.test",password=crypto.randomUUID();
  const signup=await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key",{
    method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email,password,returnSecureToken:true})
  });
  assert.equal(signup.status,200);
  const {localId}=await signup.json();
  await db.collection("users").doc(localId).set({role:"admin",active:true});
  const page=await browser.newPage();
  page.setDefaultTimeout(15000);
  await page.route("**/*",route=>new URL(route.request().url()).hostname==="127.0.0.1"?route.continue():route.abort());
  page.on("pageerror",e=>console.log("Admin page error",e.message));
  const base="http://127.0.0.1:3131/admin";
  await page.goto(base+"/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(base);
  await page.goto(base+"/products");
  await page.getByText("إضافة منتج",{exact:true}).click();
  const card=page.locator(".adminProductCard").first();
  const id=await card.locator("small").first().innerText();
  const ref=db.collection("products").doc(id);
  const name=card.getByLabel("الاسم بالعربية");
  const active=card.locator(".productCardHead input");
  const status=card.getByLabel("الحالة");
  await name.fill("تجربة");
  for(const label of ["شراء ساتان","شراء موبرة","كراء ساتان","كراء موبرة","الكمية المتبقية للبيع","عدد قطع الكراء"]){
    await card.getByLabel(label).fill("5");
  }
  async function save(expected){
    await card.locator("button.submitOrder").click();
    await page.getByText("تم حفظ المنتج.",{exact:true}).waitFor();
    const snap=await ref.get();
    for(const [key,value] of Object.entries(expected))assert.equal(snap.get(key),value);
  }
  await save({active:false,nameAr:"تجربة",stockQuantity:5,rentalCapacity:5});
  await name.fill("تعديل");
  await active.check();
  await save({active:true,nameAr:"تعديل"});
  await active.uncheck();
  await save({active:false});
  await status.selectOption("archived");
  await save({active:false,availabilityStatus:"archived"});
  await status.selectOption("available");
  await active.check();
  await save({active:true,availabilityStatus:"available"});
  console.log("Admin product creation, edit, hide, archive and restore passed");
}
