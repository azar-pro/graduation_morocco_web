import type { Firestore, Transaction } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { matches, reserve, type Choice } from "@/lib/catalog";
import type { PublicProduct } from "@/lib/order-types";

export async function allocate(db:Firestore, tx:Transaction, product:PublicProduct, draft:Choice,
  number:string, quantity:number, start:number) {
  if(!matches(product,draft,quantity)) throw new Error("المنتج أو الكمية أو الخيارات غير متوفرة.");
  if(draft.orderType==="شراء"){
    tx.update(db.collection("products").doc(product.id),{
      stockQuantity:product.stockQuantity! - quantity, updatedAt:FieldValue.serverTimestamp(),
    });
  } else {
    const ref=db.collection("rental_inventory").doc(product.id);
    const snap=await tx.get(ref);
    const slots=reserve(snap.data()?.slots??{},number,start,quantity,product.rentalCapacity!,Date.now());
    tx.set(ref,{slots,updatedAt:FieldValue.serverTimestamp()});
  }
}
