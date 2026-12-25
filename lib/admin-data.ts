"use client";

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  updateDoc,
  setDoc,
  serverTimestamp,
  runTransaction,
  Timestamp,
  type Transaction,
} from "firebase/firestore";
import { prices,type CatalogFields } from "./catalog";
import { auth, db } from "@/lib/firebase";

export type AdminOrder = Record<string, unknown> & {
  id: string;
  orderNumber?: string;
  status?: string;
  fullName?: string;
  phoneNumber?: string;
  orderType?: string;
  totalPrice?: number;
};

export type AdminGroupOrder = Record<string, unknown> & {
  id: string;
  groupOrderNumber?: string;
  status?: string;
  responsibleName?: string;
  phoneNumber?: string;
  orderType?: string;
  quantity?: number;
};

export async function loadAdminOrders(max = 100): Promise<AdminOrder[]> {
  const snap = await getDocs(query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(max)));
  return snap.docs.map((x) => ({ id: x.id, ...x.data() }));
}

export async function loadAdminGroupOrders(max = 100): Promise<AdminGroupOrder[]> {
  const snap = await getDocs(query(collection(db, "group_orders"), orderBy("createdAt", "desc"), limit(max)));
  return snap.docs.map((x) => ({ id: x.id, ...x.data() }));
}

async function changeStatus(collectionName:string,id:string,status:string){
  if(!["received","review","working","printing","ready","delivery","completed","cancelled"].includes(status))
    throw new Error("حالة غير صالحة.");
  const ref=doc(db,collectionName,id);
  await runTransaction(db,async tx=>{
    const order=(await tx.get(ref)).data();
    if(!order) throw new Error("الطلب غير موجود.");
    if(order.status===status) return;
    if(order.inventoryVersion===1){
      if(["cancelled","completed"].includes(order.status)) throw new Error("الطلب مغلق.");
      if(status==="cancelled"){
        if(order.rentalReturnStatus==="returned"||order.rentalDepositStatus==="collected"||Number(order.amountPaid)>0)
          throw new Error("راجعي المبالغ المستلمة والإرجاع قبل الإلغاء.");
        const sale=order.orderType==="شراء";
        const target=doc(db,sale?"products":"rental_inventory",order.catalogProductId);
        const record=(await tx.get(target)).data();
        if(!record) throw new Error("تعذر التحقق من المخزون.");
        if(sale){
          const n=collectionName==="orders"?1:order.quantity;
          if(!Number.isSafeInteger(n)||n<1||!Number.isSafeInteger(record.stockQuantity)||!Number.isSafeInteger(record.stockQuantity+n))
            throw new Error("تعذر إرجاع الكمية.");
          tx.update(target,{stockQuantity:record.stockQuantity+n,updatedAt:serverTimestamp()});
        }else{
          const slots={...record.slots}; delete slots[id];
          tx.update(target,{slots,updatedAt:serverTimestamp()});
        }
      }
    }
    const update={status,updatedAt:serverTimestamp()};
    tx.update(ref,update);
    tx.update(doc(db,"order_tracking",id),update);
    tx.set(doc(collection(ref,"history")),{...update,previous:order.status??null,actor:auth.currentUser?.uid??null});
  });
}
export const updateOrderStatus=(id:string,status:string)=>changeStatus("orders",id,status);
export const updateGroupOrderStatus=(id:string,status:string)=>changeStatus("group_orders",id,status);

export async function confirmGroupRentalDepositReceived(groupOrderNumber: string) {
  const ref = doc(db, "group_orders", groupOrderNumber);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("الطلب الجماعي غير موجود.");
    const order = snap.data();
    if(order.status==="cancelled")throw new Error("الطلب ملغى.");
    if (order.orderType !== "كراء") throw new Error("هذا الطلب ليس طلب كراء.");
    if (order.rentalDepositStatus === "collected") throw new Error("تم تسجيل استلام الضمان مسبقًا.");
    const deposit = Number(order.rentalSecurityDepositAmount ?? 0);
    const deliveryFee = Number(order.deliveryFeeApplied ?? 0);
    if (!Number.isSafeInteger(deposit) || deposit <= 0) throw new Error("قيمة ضمان الكراء غير صالحة.");
    if (!Number.isSafeInteger(deliveryFee) || deliveryFee < 0) throw new Error("قيمة التوصيل غير صالحة.");
    transaction.update(ref, {
      rentalDepositCollectedAmount: deposit,
      rentalDepositStatus: "collected",
      rentalDepositCollectedAt: serverTimestamp(),
      rentalDeliveryFeeCollectedAmount: deliveryFee,
      rentalAmountCollectedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

async function releaseRental(tx:Transaction,order:Record<string,unknown>,id:string){
  if(order.inventoryVersion!==1)return;
  const ref=doc(db,"rental_inventory",String(order.catalogProductId));
  const slots={...(await tx.get(ref)).data()?.slots};
  if(Object.hasOwn(slots,id)){
    delete slots[id];
    tx.update(ref,{slots,updatedAt:serverTimestamp()});
  }
}

export async function settleGroupRentalReturn(args: { groupOrderNumber: string; damageDeduction: number }) {
  const damage = Number(args.damageDeduction);
  if (!Number.isSafeInteger(damage) || damage < 0) throw new Error("قيمة خصم الضرر يجب أن تكون عددًا صحيحًا موجبًا أو صفرًا.");
  const ref = doc(db, "group_orders", args.groupOrderNumber);
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("الطلب الجماعي غير موجود.");
    const order = snap.data();
    if(order.status==="cancelled")throw new Error("الطلب ملغى.");
    if (order.orderType !== "كراء") throw new Error("هذا الطلب ليس طلب كراء.");
    if (order.rentalDepositStatus !== "collected") throw new Error("سجّل استلام الضمان أولًا.");
    if (order.rentalReturnStatus === "returned") throw new Error("تمت تسوية إرجاع هذه المجموعة مسبقًا.");
    const deposit = Number(order.rentalDepositCollectedAmount ?? order.rentalSecurityDepositAmount ?? 0);
    const rentalFee = Number(order.rentalFeeAmount ?? order.productTotalEstimate ?? 0);
    if (!Number.isSafeInteger(deposit) || deposit < 0 || !Number.isSafeInteger(rentalFee) || rentalFee < 0) {
      throw new Error("بيانات مبالغ الكراء غير صالحة؛ راجع الطلب قبل التسوية.");
    }
    const deductions = rentalFee + damage;
    if (!Number.isSafeInteger(deductions)) {
      throw new Error("إجمالي الكراء والضرر خارج النطاق المسموح.");
    }
    const refund = Math.max(0, deposit - deductions);
    const additionalDue = Math.max(0, deductions - deposit);
    await releaseRental(transaction,order,ref.id);
    transaction.update(ref, {
      rentalReturnStatus: "returned",
      rentalReturnedAt: serverTimestamp(),
      rentalDamageDeduction: damage,
      rentalRefundAmount: refund,
      rentalAdditionalDamageDue: additionalDue,
      rentalSettlementStatus: "settled",
      updatedAt: serverTimestamp(),
    });
    return { deposit, rentalFee, damage, refund, additionalDue };
  });
}

export async function loadAdminOrder(orderNumber: string): Promise<AdminOrder | null> {
  const snap = await getDoc(doc(db, "orders", orderNumber));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as AdminOrder) : null;
}

export async function confirmRentalDepositReceived(orderNumber: string) {
  const ref = doc(db, "orders", orderNumber);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("الطلب غير موجود.");
    const order = snap.data();
    if(order.status==="cancelled")throw new Error("الطلب ملغى.");
    if (order.orderType !== "كراء") throw new Error("هذا الطلب ليس طلب كراء.");
    if (order.rentalDepositStatus === "collected") throw new Error("تم تسجيل استلام الضمان مسبقًا.");
    const deposit = Number(order.rentalSecurityDepositAmount ?? 0);
    const deliveryFee = Number(order.deliveryFeeApplied ?? order.deliveryFee ?? 0);
    if (!Number.isSafeInteger(deposit) || deposit <= 0) throw new Error("قيمة ضمان الكراء غير صالحة.");
    if (!Number.isSafeInteger(deliveryFee) || deliveryFee < 0) throw new Error("قيمة التوصيل غير صالحة.");
    transaction.update(ref, {
      rentalDepositCollectedAmount: deposit,
      rentalDepositStatus: "collected",
      rentalDepositCollectedAt: serverTimestamp(),
      rentalDeliveryFeeCollectedAmount: deliveryFee,
      rentalAmountCollectedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}

export async function settleRentalReturn(args: { orderNumber: string; damageDeduction: number }) {
  const damage = Number(args.damageDeduction);
  if (!Number.isSafeInteger(damage) || damage < 0) throw new Error("قيمة خصم الضرر يجب أن تكون عددًا صحيحًا موجبًا أو صفرًا.");
  const ref = doc(db, "orders", args.orderNumber);
  return runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("الطلب غير موجود.");
    const order = snap.data();
    if(order.status==="cancelled")throw new Error("الطلب ملغى.");
    if (order.orderType !== "كراء") throw new Error("هذا الطلب ليس طلب كراء.");
    if (order.rentalDepositStatus !== "collected") throw new Error("سجّل استلام الضمان أولًا.");
    if (order.rentalReturnStatus === "returned") throw new Error("تمت تسوية إرجاع هذه البدلة مسبقًا.");

    const deposit = Number(order.rentalDepositCollectedAmount ?? order.rentalSecurityDepositAmount ?? 0);
    const rentalFee = Number(order.rentalFeeAmount ?? 0);
    const totalPrice = Number(order.totalPrice ?? 0);
    if (!Number.isSafeInteger(deposit) || deposit < 0
      || !Number.isSafeInteger(rentalFee) || rentalFee < 0
      || !Number.isSafeInteger(totalPrice) || totalPrice < 0) {
      throw new Error("بيانات مبالغ الكراء غير صالحة؛ راجع الطلب قبل التسوية.");
    }
    const deductions = rentalFee + damage;
    if (!Number.isSafeInteger(deductions)) {
      throw new Error("إجمالي الكراء والضرر خارج النطاق المسموح.");
    }
    const refund = Math.max(0, deposit - deductions);
    const additionalDue = Math.max(0, deductions - deposit);

    await releaseRental(transaction,order,ref.id);
    transaction.update(ref, {
      rentalReturnStatus: "returned",
      rentalReturnedAt: serverTimestamp(),
      rentalDamageDeduction: damage,
      rentalRefundAmount: refund,
      rentalAdditionalDamageDue: additionalDue,
      rentalSettlementStatus: "settled",
      paymentStatus: "paid",
      amountPaid: totalPrice,
      remainingAmount: 0,
      paymentUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { deposit, rentalFee, damage, refund, additionalDue };
  });
}

export async function updateOrderPayment(args: {
  orderNumber: string;
  paymentMethod: string;
  paymentStatus: "pending" | "partial" | "paid";
  amountPaid: number;
  totalPrice: number;
}) {
  const amountPaid = Number(args.amountPaid);
  if (!Number.isSafeInteger(amountPaid) || amountPaid < 0) {
    throw new Error("المبلغ المحصل يجب أن يكون عددًا صحيحًا موجبًا أو صفرًا.");
  }

  const ref = doc(db, "orders", args.orderNumber);
  await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(ref);
    if (!snap.exists()) throw new Error("الطلب غير موجود.");
    const order = snap.data();
    if(order.status==="cancelled")throw new Error("الطلب ملغى.");
    if (order.orderType === "كراء") throw new Error("لا يمكن تعديل دفعات طلب الكراء من هذه الشاشة.");
    const total = Number(order.totalPrice);
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new Error("إجمالي الطلب غير صالح؛ راجع بيانات الطلب.");
    }
    if (amountPaid > total) throw new Error("المبلغ المحصل لا يمكن أن يتجاوز إجمالي الطلب.");

    const paymentStatus = amountPaid === 0 ? "pending" : amountPaid === total ? "paid" : "partial";
    transaction.update(ref, {
      paymentMethod: args.paymentMethod,
      paymentStatus,
      amountPaid,
      remainingAmount: total - amountPaid,
      paymentUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}


export type AdminProduct = CatalogFields & {
  id:string; nameAr?:string; nameEn?:string; productType?:string; active?:boolean;
  purchaseSatin?:number; purchaseMoubara?:number; rentalSatin?:number; rentalMoubara?:number;
  revision?:Timestamp; fresh?:boolean;
};
export function newProduct():AdminProduct{
  return {id:doc(collection(db,"products")).id, fresh:true, active:false,productType:"fullOutfit",
    availabilityStatus:"available",stockQuantity:0,rentalCapacity:0,imageUrls:[]};
}
export async function loadAdminProducts():Promise<AdminProduct[]>{
  const snap=await getDocs(collection(db,"products"));
  return snap.docs.map(x=>{
    const d=x.data();
    return {...d,id:x.id,revision:d.updatedAt??null,fresh:false,
      restockDay:d.restockDate?.toDate?.().toISOString().slice(0,10)??"",
      imageUrls:d.imageUrls??(d.imageUrl?[d.imageUrl]:[])} as AdminProduct;
  });
}
export async function saveAdminProduct(p:AdminProduct){
  const ref=doc(db,"products",p.id);
  const status=p.availabilityStatus??"available";
  const images=p.imageUrls??[];
  const type=p.productType??"";
  if(!p.nameAr?.trim()||!["fullOutfit","shawlAndCap","shawlOnly"].includes(type)
    || prices.some(k=>!Number.isSafeInteger(p[k])||p[k]!<0)
    || [p.stockQuantity,p.rentalCapacity,p.sortOrder??0].some(v=>!Number.isSafeInteger(v)||v!<0)
    || images.length>6||images.some(url=>!url.startsWith("https://"))
    || p.catalogColors?.length===0||p.catalogFabrics?.length===0)
    throw new Error("راجعي الاسم والأسعار وكميتي البيع والكراء والألوان والأقمشة.");
  const data={
    nameAr:p.nameAr.trim(),nameEn:p.nameEn?.trim()??"",descriptionAr:p.descriptionAr??"",descriptionEn:p.descriptionEn??"",
    productType:type,routeType:type==="fullOutfit"?"full":type==="shawlOnly"?"shawl":"shawl_cap",
    active:status!=="archived"&&p.active!==false,availabilityStatus:status,sortOrder:p.sortOrder??0,
    stockQuantity:p.stockQuantity,rentalCapacity:p.rentalCapacity,category:p.category??"",
    purchaseAvailable:p.purchaseAvailable!==false,rentalAvailable:p.rentalAvailable!==false,
    ...(p.catalogColors?{catalogColors:p.catalogColors}:{}),...(p.catalogFabrics?{catalogFabrics:p.catalogFabrics}:{}),
    catalogSizes:p.catalogSizes??[],imageUrl:images[0]??"",imageUrls:images,
    restockDate:p.restockDay?Timestamp.fromDate(new Date(p.restockDay+"T00:00:00Z")):null,
    purchaseSatin:p.purchaseSatin,purchaseMoubara:p.purchaseMoubara,rentalSatin:p.rentalSatin,rentalMoubara:p.rentalMoubara,
    updatedAt:serverTimestamp(),
  };
  await runTransaction(db,async tx=>{
    const current=await tx.get(ref);
    const revision=current.data()?.updatedAt;
    if(p.fresh ? current.exists() : !current.exists() || (revision ? !p.revision || !revision.isEqual(p.revision) : !!p.revision))
      throw new Error("تغيّر المنتج أو المخزون. أعيدي تحميل الصفحة قبل التعديل.");
    if(p.fresh)tx.set(ref,{...data,createdAt:serverTimestamp()});else tx.update(ref,data);
  });
  const saved=await getDoc(ref);
  return {...saved.data(),id:ref.id,fresh:false,revision:saved.data()?.updatedAt,restockDay:p.restockDay} as AdminProduct;
}

export type AdminDeliveryCity = {
  id: string;
  name: string;
  type?: string;
  price: number;
  active: boolean;
};

export async function loadAdminDelivery(): Promise<AdminDeliveryCity[]> {
  const snap = await getDocs(collection(db, "delivery_settings"));
  return snap.docs.map((x) => ({
    id: x.id,
    name: String(x.data().name ?? (x.id === "fes" ? "Fes" : "")),
    type: String(x.data().type ?? ""),
    price: Number(x.data().price ?? (x.id === "fes" ? 20 : 60)),
    active: x.data().active !== false,
  }));
}

export async function saveAdminDeliveryCity(city: AdminDeliveryCity) {
  await updateDoc(doc(db, "delivery_settings", city.id), {
    name: city.name,
    price: Math.max(0, Math.round(city.price)),
    active: city.active,
    updatedAt: serverTimestamp(),
  });
}

export async function loadShopAdminSettings() {
  const snap = await getDoc(doc(db, "settings", "shop"));
  return snap.exists() ? snap.data() : {};
}

export async function saveShopAdminSettings(data: Record<string, unknown>) {
  await setDoc(doc(db, "settings", "shop"), {
    ...data,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}


export async function loadAdminGroupOrder(groupOrderNumber: string): Promise<AdminGroupOrder | null> {
  const snap = await getDoc(doc(db, "group_orders", groupOrderNumber));
  return snap.exists() ? ({ id: snap.id, ...snap.data() } as AdminGroupOrder) : null;
}
