"use client";
import Image from "next/image";
import type {PublicProduct} from "@/lib/order-types";
import {available,fabrics,type Choice} from "@/lib/catalog";

export function CatalogPicker({products,draft,quantity,group=false,onChange}:{
  products:PublicProduct[]; draft:Choice; quantity:number; group?:boolean;
  onChange:(p:PublicProduct, fabric:string,color:string,size:string)=>void;
}){
  const items=products.filter(p=>!group || p.productType==="fullOutfit" || (draft.orderType==="شراء"&&p.productType==="shawlAndCap"));
  const selected=items.find(p=>p.id===draft.catalogProductId);
  const options=selected?.catalogFabrics??fabrics;
  return <>
    <label>المنتج
      <select required value={selected?.id??""} onChange={e=>{
        const p=items.find(x=>x.id===e.target.value);
        if(p) onChange(p,(p.catalogFabrics??fabrics)[0],p.catalogColors?.[0]??"",p.catalogSizes?.[0]??"");
      }}>
        <option value="" disabled>اختاري المنتج</option>
        {items.map(p=><option key={p.id} value={p.id} disabled={!available(p,draft.orderType,quantity)}>{p.nameAr}</option>)}
      </select>
    </label>
    {items.filter(p=>!available(p,draft.orderType,quantity)).map(p=><p key={p.id} className="sectionHint">
      {p.nameAr} — {p.availabilityStatus==="comingSoon"?"قريباً":"غير متوفر لهذا الطلب"} {p.restockDay && " · التوفر المتوقع "+p.restockDay}
    </p>)}
    {!items.length && <p role="status">لا توجد منتجات متاحة حالياً.</p>}
    {selected && <>
      <div><p>{selected.descriptionAr}</p>
        {selected.imageUrls?.filter(url=>typeof url==="string"&&url.startsWith("https://")).map(url=>
          <Image unoptimized key={url} src={url} width={96} height={96} alt={selected.nameAr} style={{objectFit:"contain"}}/>)}
      </div>
      <label>القماش<select value={draft.fabric} onChange={e=>onChange(selected,e.target.value,draft.shawlColor,draft.size??"")}>
        {options.map(v=><option key={v}>{v}</option>)}</select></label>
      <label>لون الوشاح{selected.catalogColors ?
        <select required value={draft.shawlColor} onChange={e=>onChange(selected,draft.fabric,e.target.value,draft.size??"")}>
          {selected.catalogColors.map(v=><option key={v}>{v}</option>)}</select> :
        <input required maxLength={80} value={draft.shawlColor} onChange={e=>onChange(selected,draft.fabric,e.target.value,draft.size??"")}/>}</label>
      {!!selected.catalogSizes?.length && <label>المقاس<select required value={draft.size} onChange={e=>onChange(selected,draft.fabric,draft.shawlColor,e.target.value)}>
        {selected.catalogSizes.map(v=><option key={v}>{v}</option>)}</select></label>}
    </>}
  </>;
}
