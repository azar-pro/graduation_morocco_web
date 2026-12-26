import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {initializeApp,deleteApp} from "firebase-admin/app";
import {getFirestore} from "firebase-admin/firestore";
import {getAuth} from "firebase-admin/auth";

const projectId="demo-graduation-morocco";
assert.equal(process.env.GCLOUD_PROJECT,projectId);
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,"127.0.0.1:8080");
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,"127.0.0.1:9099");
const app=initializeApp({projectId});
try {
  const db=getFirestore(app);
  const email="demo-"+randomUUID()+"@example.test";
  const password=randomUUID();
  const user=await getAuth(app).createUser({email,password});
  const batch=db.batch();
  batch.create(db.doc("users/"+user.uid),{role:"admin",active:true});
  batch.create(db.doc("products/demo-only"),{nameAr:"بدلة تجريبية",nameEn:"Demo gown",
    productType:"fullOutfit",active:true,availabilityStatus:"available",stockQuantity:2,rentalCapacity:1,
    catalogSizes:["M"],catalogColors:["بيج"],purchaseSatin:150,purchaseMoubara:180,rentalSatin:60,rentalMoubara:75});
  batch.create(db.doc("settings/shop"),{acceptingOrders:true,maintenanceMode:false,purchaseEnabled:true,
    rentalEnabled:true,cashAtStoreEnabled:true,bankTransferEnabled:false,cashTransferAgencyEnabled:false,
    depositPaymentEnabled:false,fullPaymentEnabled:true,rentalSecurityDepositSatin:250,rentalSecurityDepositMoubara:300});
  try {await batch.commit();} catch(err){await getAuth(app).deleteUser(user.uid);throw err;}
  if (process.stdout.isTTY) console.log("Local demo only",email,password);
  else console.log("Local seed verified. Credentials suppressed outside interactive sessions.");
} finally {await deleteApp(app);}
