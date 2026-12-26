import assert from "node:assert/strict";
import {matches,reserve,visible,available} from "../lib/catalog.ts";
const p={id:"a",productType:"fullOutfit",stockQuantity:5,rentalCapacity:2,catalogColors:["بيج"],catalogFabrics:["ساتان"],catalogSizes:["M"]};
const d={catalogProductId:"a",orderType:"شراء",productType:p.productType,fabric:"ساتان",shawlColor:"بيج",size:"M"};
assert(matches(p,d,5));
for(const patch of [{active:false},{availabilityStatus:"archived"},{availabilityStatus:"comingSoon"},{stockQuantity:0},{purchaseAvailable:false},{stockQuantity:null},{id:"b"}])assert(!matches({...p,...patch},d,1));
for(const patch of [{shawlColor:"أسود"},{size:"L"},{fabric:"موبرة"}])assert(!matches(p,{...d,...patch},1));
assert(!visible({...p,active:false}));
assert(!available(p,"كراء",3));
assert(!matches(p,d,6));
const day=86400000;
const first=reserve({},"order1",day,2,2,0);
assert.throws(()=>reserve(first,"order2",day+1,1,2,0));
const next=reserve(first,"order2",2*day,2,2,0);
assert.equal(Object.keys(reserve(next,"order3",day+10,1,3,0)).length,3);
console.log("catalog and interval checks passed");
const {deliveryCities}=await import("../lib/catalog.ts");
assert.deepEqual(deliveryCities([{id:"fes",data:()=>({active:false,price:20})}]),[]);
assert.equal(deliveryCities([{id:"fes",data:()=>({price:23})}])[0].price,23);

import {parseRoster} from "../lib/group-file-upload.ts";
assert.deepEqual(parseRoster("أ\r\nب\r\n",2),["أ","ب"]);
assert.equal(parseRoster("a\tb\nc",2),null);
assert.equal(parseRoster("a\n\nb",3),null);
assert.equal(parseRoster("a",2),null);

import {stagingConfig,verifyServiceProject} from "../lib/staging.ts";
const stage="gm-test-staging";
const config=stagingConfig(stage,"test-key","1:123:web:abc");
assert.equal(config.authDomain,"gm-test-staging.firebaseapp.com");
for (const id of [undefined,"demo-gm-staging","graduation-morocco-app","wrong.project-staging"]) {
  assert.throws(()=>stagingConfig(id,"test-key","1:123:web:abc"));
}
assert.throws(()=>stagingConfig(stage,"","1:123:web:abc"));
verifyServiceProject(stage,stage,"test@"+stage+".iam.gserviceaccount.com");
assert.throws(()=>verifyServiceProject(stage,"graduation-morocco-app","test@"+stage+".iam.gserviceaccount.com"));
assert.throws(()=>verifyServiceProject(stage,stage,"test@graduation-morocco-app.iam.gserviceaccount.com"));
console.log("Staging separation tests passed");
