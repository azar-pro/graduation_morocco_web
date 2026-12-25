export const fabrics = ["ساتان","موبرة"];
export const colors = ["أسود","أزرق ملكي","كرونة","بيج"];
export const prices = ["purchaseSatin","purchaseMoubara","rentalSatin","rentalMoubara"] as const;
export type CatalogFields = {
  availabilityStatus?: string; stockQuantity?: number|null; rentalCapacity?: number|null;
  catalogFabrics?: string[]; catalogColors?: string[]; catalogSizes?: string[];
  purchaseAvailable?: boolean; rentalAvailable?: boolean; descriptionAr?: string;
  descriptionEn?: string; imageUrls?: string[]; imageUrl?: string; sortOrder?: number;
  restockDay?: string; category?: string;
};
type Item = CatalogFields & { active?:boolean; productType?:string; id:string };
export type Choice = {catalogProductId?: string; productType:string; orderType:string; fabric:string; shawlColor:string; size?:string};
export function visible(p:Item) {
  return (p.active === undefined || p.active === true) && p.availabilityStatus !== "archived";
}
export function available(p:Item,mode:string,n:number) {
  const sale = mode === "شراء";
  const count = sale ? p.stockQuantity : p.rentalCapacity;
  const enabled = sale ? p.purchaseAvailable : p.rentalAvailable;
  return visible(p) && (p.availabilityStatus === undefined || p.availabilityStatus === "available")
    && (sale || mode === "كراء") && (enabled === undefined || enabled === true)
    && Number.isSafeInteger(n) && n > 0 && typeof count === "number" && Number.isSafeInteger(count) && count >= n;
}
export function matches(p:Item,d:Choice,n:number) {
  return p.id === d.catalogProductId && p.productType === d.productType && available(p,d.orderType,n)
    && fabrics.includes(d.fabric) && typeof d.shawlColor === "string" && !!d.shawlColor.trim()
    && (p.catalogFabrics === undefined || (Array.isArray(p.catalogFabrics) && p.catalogFabrics.includes(d.fabric)))
    && (p.catalogColors === undefined || (Array.isArray(p.catalogColors) && p.catalogColors.includes(d.shawlColor)))
    && (p.catalogSizes === undefined || (Array.isArray(p.catalogSizes) && !p.catalogSizes.length)
        ? !d.size : Array.isArray(p.catalogSizes) && typeof d.size === "string" && p.catalogSizes.includes(d.size));
}
export type Slot = {start:number;end:number;quantity:number};
export function reserve(existing:Record<string,Slot>,key:string,start:number,quantity:number,capacity:number,now:number){
  const end=start+86400000;
  if (![start,end,quantity,capacity,now].every(Number.isSafeInteger) || quantity<1 || capacity<quantity || start<now)
    throw new Error("الكمية أو موعد الكراء غير متاح.");
  const slots:Record<string,Slot>={};
  const changes:[number,number][]=[];
  for(const [id,s] of Object.entries(existing)){
    if(![s.start,s.end,s.quantity].every(Number.isSafeInteger)||s.end<=s.start||s.quantity<1)
      throw new Error("تعذر التحقق من سجل الكراء.");
    if(s.end<=now) continue;
    slots[id]=s;
    if(s.start<end&&s.end>start) changes.push([Math.max(start,s.start),s.quantity],[Math.min(end,s.end),-s.quantity]);
  }
  let used=quantity;
  for(const [,delta] of changes.sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
    used+=delta;
    if(used>capacity) throw new Error("الكمية محجوزة في هذا الموعد. اختاري موعداً آخر.");
  }
  return {...slots,[key]:{start,end,quantity}};
}

export function deliveryCities(docs:{id:string;data:()=>Record<string,unknown>}[]){
  return docs.flatMap(doc=>{
    const d=doc.data();
    const name=doc.id==="fes"?"Fes":String(d.name??"").trim();
    if((doc.id!=="fes" && (d.type!=="city"||name==="Fes")) || !name ||
      (d.active!==undefined&&d.active!==true) || typeof d.price!=="number" || !Number.isSafeInteger(d.price)||d.price<0)return [];
    return [{id:doc.id,name,price:d.price,active:true}];
  });
}
