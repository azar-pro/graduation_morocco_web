import {spawn} from "node:child_process";
import {setTimeout as wait} from "node:timers/promises";
import {randomUUID} from "node:crypto";
import assert from "node:assert/strict";
import {initializeApp,deleteApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
const projectId="demo-graduation-morocco";
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,"127.0.0.1:8080");
const app=initializeApp({projectId});
const db=getFirestore(app);
const origin="http://127.0.0.1:3131";
const server=spawn(process.execPath,["node_modules/next/dist/bin/next","start","-H","127.0.0.1","-p","3131"],{
  env:{...process.env,GCLOUD_PROJECT:projectId,FIREBASE_SERVICE_ACCOUNT_JSON:""},stdio:"inherit"
});
const date=n=>new Date(Date.now()+n*86400000).toISOString().slice(0,10);
const draft={orderType:"شراء",catalogProductId:"test-sku",productType:"fullOutfit",gender:"ذكر",
  fullName:"Test Customer",responsibleName:"Test Customer",phoneNumber:"0612345678",
  city:"Fes",deliveryMethod:"pickup",deliveryDate:date(6),deliveryTime:"12:00",
  paymentMethod:"cash_at_store",bankTransferPlan:"",shawlColor:"بيج",fabric:"ساتان",size:"M",
  quantity:5,members:["a","b","c","d","e"],totalPrice:1};
let serial=0;
async function submit(change={},key=randomUUID(),group=false){
  const res=await fetch(origin+"/api/"+(group?"group-orders":"orders"),{method:"POST",
    headers:{origin,"content-type":"application/json","idempotency-key":key,"x-nf-client-connection-ip":"192.0.2."+(++serial)},
    body:JSON.stringify({draft:{...draft,...change}})});
  const data=await res.json();
  console.log(res.status,data.error??"ok");
  return {status:res.status,data};
}
try{
  for(let i=0;i<60;i++){
    if(await fetch(origin+"/robots.txt").then(r=>r.ok).catch(()=>false)) break;
    await wait(500);
  }
  const product=db.doc("products/test-sku");
  await product.set({nameAr:"تجربة",productType:"fullOutfit",active:true,stockQuantity:1,rentalCapacity:5,
    catalogSizes:["M"],catalogColors:["بيج"],purchaseSatin:150,purchaseMoubara:180,rentalSatin:60,rentalMoubara:75});
  const shop=db.doc("settings/shop");
  assert.equal((await submit()).status,400);
  assert.equal((await submit({orderType:"كراء"},randomUUID(),true)).status,400);
  await shop.set({acceptingOrders:true,purchaseEnabled:true,rentalEnabled:true,maintenanceMode:true,
    cashAtStoreEnabled:true,bankTransferEnabled:true,depositPaymentEnabled:true,fullPaymentEnabled:true,
    rentalSecurityDepositSatin:250,rentalSecurityDepositMoubara:300,depositPercentage:50,paymentDeadlineHours:48});
  assert.equal((await submit()).status,400);
  assert.equal((await submit({orderType:"كراء"},randomUUID(),true)).status,400);
  await shop.update({maintenanceMode:false});
  const year=new Intl.DateTimeFormat("en",{timeZone:"Africa/Casablanca",year:"numeric"}).format(new Date());
  await db.doc("order_number_counters/"+year).set({lastNumber:29});
  const legacy=db.doc("orders/GM-"+year+"-000030");
  const oldTracking=db.doc("order_tracking/GM-"+year+"-000031");
  await legacy.create({status:"completed"});
  await oldTracking.create({status:"completed"});
  const previousCount=(await db.collection("orders").get()).size;
  const keys=[randomUUID(),randomUUID()];
  const pair=await Promise.all(keys.map(key=>submit({},key)));
  assert.deepEqual(pair.map(r=>r.status).sort(),[201,400]);
  const i=pair.findIndex(r=>r.status===201);
  assert.equal(pair[i].data.quote.total,150);
  const replay=await submit({},keys[i]);
  assert.equal(replay.status,200);
  assert.equal(replay.data.orderNumber,pair[i].data.orderNumber);
  assert.equal((await product.get()).get("stockQuantity"),0);
  assert.equal((await db.collection("orders").get()).size,previousCount+1);
  assert.equal(replay.data.orderNumber,"GM-"+year+"-000032");
  assert.deepEqual((await legacy.get()).data(),{status:"completed"});
  assert.deepEqual((await oldTracking.get()).data(),{status:"completed"});
  if(process.env.PLAYWRIGHT_CORE) await (await import("./browser.mjs")).browserCheck(replay.data.orderNumber,db);
  const rent={orderType:"كراء"};
  const race=await Promise.all([submit(rent,randomUUID(),true),submit(rent,randomUUID(),true)]);
  assert.deepEqual(race.map(r=>r.status).sort(),[201,400]);
  for (const orderNumber of [replay.data.orderNumber, race.find(r=>r.status===201).data.groupOrderNumber]) {
    for (const phone of ["0612345679",draft.phoneNumber]) {
      const result=await fetch(origin+"/api/track",{method:"POST",headers:{"content-type":"application/json"},
        body:JSON.stringify({orderNumber,phone})});
      assert.equal(result.status,200);
      assert.deepEqual(await result.json(),phone===draft.phoneNumber ? [{orderNumber,status:"received"}] : []);
    }
  }
  assert.equal((await submit(rent)).status,400);
  assert.equal((await submit({...rent,deliveryDate:date(7)})).status,201);
  assert.equal((await submit({...rent,deliveryDate:date(9),paymentMethod:"bank_transfer",bankTransferPlan:""})).status,201);
  await product.update({stockQuantity:5});
  assert.equal((await submit({expectedTotal:1})).status,400);
  assert.equal((await submit({size:"XL"})).status,400);
  assert.equal((await submit({deliveryMethod:"homeDelivery",address:"Test street"})).status,400);
  await db.doc("delivery_settings/fes").set({price:23,active:true});
  assert.equal((await submit({deliveryMethod:"homeDelivery",address:"Test street",paymentMethod:"bank_transfer",bankTransferPlan:"deposit"})).data.quote.total,173);
  await product.update({stockQuantity:5});
  assert.equal((await submit({membersExcelUrl:"https://example.org/list.xlsx"},randomUUID(),true)).status,400);
  assert.equal((await submit({},randomUUID(),true)).status,201);
  assert.equal((await product.get()).get("stockQuantity"),0);
  await product.update({availabilityStatus:"archived",stockQuantity:4});
  assert.equal((await submit()).status,400);
  console.log("Checkout integration passed");
}finally{server.kill();await deleteApp(app);}
