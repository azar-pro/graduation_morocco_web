"use client";

import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
} from "firebase/firestore";
import { visible,prices,deliveryCities } from "./catalog";
import { db } from "@/lib/firebase";
import type {
  DeliveryCity,
  OrderRules,
  PublicProduct,
  ShopSettings,
} from "@/lib/order-types";

export const DEFAULT_SHOP: ShopSettings = {
  acceptingOrders: false,
  purchaseEnabled: false,
  rentalEnabled: false,
  maintenanceMode: false,
  cashAtStoreEnabled: false,
  bankTransferEnabled: false,
  cashTransferAgencyEnabled: false,
  depositPaymentEnabled: false,
  fullPaymentEnabled: false,
  paymentDeadlineHours: 48,
  depositPercentage: 50,
  rentalSecurityDepositSatin: 250,
  rentalSecurityDepositMoubara: 300,
};

export const DEFAULT_RULES: OrderRules = {
  purchasePreparationDays: 2,
  rentalAdvanceHours: 24,
  urgentOrdersEnabled: false,
  urgentMinimumHours: 12,
};

export const DEFAULT_CITIES: DeliveryCity[] = [];

const bool = (value: unknown, fallback: boolean) =>
  typeof value === "boolean" ? value : fallback;
const integer = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;

export async function loadShopSettings(): Promise<ShopSettings> {
  const snap = await getDocFromServer(doc(db, "settings", "shop"));
  if (!snap.exists()) return DEFAULT_SHOP;
  const d = snap.data();
  return {
    acceptingOrders: bool(d.acceptingOrders, false),
    purchaseEnabled: bool(d.purchaseEnabled, false),
    rentalEnabled: bool(d.rentalEnabled, false),
    maintenanceMode: bool(d.maintenanceMode, true),
    cashAtStoreEnabled: bool(d.cashAtStoreEnabled, false),
    bankTransferEnabled: bool(d.bankTransferEnabled, false),
    cashTransferAgencyEnabled: bool(d.cashTransferAgencyEnabled, false),
    depositPaymentEnabled: bool(d.depositPaymentEnabled, false),
    fullPaymentEnabled: bool(d.fullPaymentEnabled, false),
    paymentDeadlineHours: integer(d.paymentDeadlineHours, 48),
    depositPercentage: integer(d.depositPercentage, 50),
    rentalSecurityDepositSatin: Math.max(0, integer(d.rentalSecurityDepositSatin, 250)),
    rentalSecurityDepositMoubara: Math.max(0, integer(d.rentalSecurityDepositMoubara, 300)),
  };
}

export async function loadOrderRules(): Promise<OrderRules> {
  const snap = await getDocFromServer(doc(db, "settings", "order_rules"));
  if (!snap.exists()) return DEFAULT_RULES;
  const d = snap.data();
  return {
    purchasePreparationDays: integer(d.purchasePreparationDays, 2),
    rentalAdvanceHours: integer(d.rentalAdvanceHours, 24),
    urgentOrdersEnabled: bool(d.urgentOrdersEnabled, false),
    urgentMinimumHours: integer(d.urgentMinimumHours, 12),
  };
}

export async function loadProducts(): Promise<PublicProduct[]> {
  const snap = await getDocsFromServer(collection(db, "products"));
  return snap.docs.map(doc=>{
    const x=doc.data();
    return {...x, id:doc.id, nameAr:String(x.nameAr??x.name??""),
      restockDay:x.restockDate?.toDate?.().toISOString().slice(0,10),
      imageUrls:Array.isArray(x.imageUrls)?x.imageUrls:(x.imageUrl?[x.imageUrl]:[])
    } as PublicProduct;
  }).filter(p=>visible(p) && ["fullOutfit","shawlAndCap","shawlOnly"].includes(p.productType)
    && prices.every(k=>Number.isSafeInteger(p[k]) && p[k]>=0))
    .sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0));
}

export async function loadDeliveryCities(): Promise<DeliveryCity[]> {
  return deliveryCities((await getDocsFromServer(collection(db,"delivery_settings"))).docs);
}
