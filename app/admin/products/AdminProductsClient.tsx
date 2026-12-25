"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { colors,fabrics } from "@/lib/catalog";
import { uploadGraduationImage } from "@/lib/image-upload";
import AdminGuard from "../AdminGuard";
import { newProduct,loadAdminProducts, saveAdminProduct, type AdminProduct } from "@/lib/admin-data";

function AdminProductsContent() {
  const [products,setProducts] = useState<AdminProduct[]>([]);
  const [loading,setLoading] = useState(true);
  const [message,setMessage] = useState("");
  const [saving,setSaving] = useState("");

  useEffect(() => {
    loadAdminProducts()
      .then(setProducts)
      .catch(() => setMessage("تعذر تحميل المنتجات."))
      .finally(() => setLoading(false));
  },[]);

  function patch(id:string,key:keyof AdminProduct,value:unknown){
    setProducts(items => items.map(item => item.id === id ? {...item,[key]:value} : item));
  }

  async function save(product:AdminProduct){
    setSaving(product.id);
    setMessage("");
    try{
      const saved=await saveAdminProduct(product);
      setProducts(items=>items.map(x=>x.id===saved.id?saved:x));
      setMessage("تم حفظ المنتج.");
    }catch(error){
      setMessage(error instanceof Error && /^[\u0600-\u06ff]/.test(error.message)?error.message:"تعذر حفظ المنتج.");
    }finally{
      setSaving("");
    }
  }

  return (
        <main className="adminDetailPage">
          <div className="adminDetailTop">
            <a className="adminBackLink" href="/admin">العودة للوحة</a>
            <div>
              <p className="eyebrow">PRODUCTS</p>
              <h1>إدارة المنتجات والأسعار</h1>
            </div>
          </div>

          {loading && <p className="formNotice">جاري تحميل المنتجات…</p>}
          {message && <p className={message.startsWith("تم ") ? "formNotice" : "formError"}>{message}</p>}

          <button type="button" className="submitOrder" disabled={loading||!!saving} onClick={()=>{
            const product=newProduct();setProducts(items=>[product,...items]);
          }}>إضافة منتج</button>
          <div className="adminProductGrid">
            {products.map(product => (
              <fieldset style={{minWidth:0}} disabled={!!saving} className="adminProductCard" key={product.id}>
                <div className="productCardHead">
                  <div>
                    <small dir="ltr">{product.id}</small>
                    <h2>{String(product.nameAr ?? product.id)}</h2>
                  </div>
                  <label className="switchLine">
                    <input type="checkbox" checked={product.active !== false}
                      onChange={e => patch(product.id,"active",e.target.checked)} />
                    نشط
                  </label>
                </div>

                <div className="fieldGrid">
                  <label>الاسم بالعربية
                    <input value={String(product.nameAr ?? "")}
                      onChange={e => patch(product.id,"nameAr",e.target.value)} />
                  </label>
                  <label>الاسم بالإنجليزية
                    <input value={String(product.nameEn ?? "")}
                      onChange={e => patch(product.id,"nameEn",e.target.value)} />
                  </label>
                  <label>نوع المنتج<select value={product.productType??""} onChange={e=>patch(product.id,"productType",e.target.value)}>
                    <option value="fullOutfit">بدلة كاملة</option><option value="shawlAndCap">وشاح وقبعة</option><option value="shawlOnly">وشاح فقط</option>
                  </select></label>
                  <label>الفئة<input value={product.category??""} onChange={e=>patch(product.id,"category",e.target.value)}/></label>
                  <label>الوصف بالعربية<textarea value={product.descriptionAr??""} onChange={e=>patch(product.id,"descriptionAr",e.target.value)}/></label>
                  <label>الوصف بالإنجليزية<textarea dir="ltr" value={product.descriptionEn??""} onChange={e=>patch(product.id,"descriptionEn",e.target.value)}/></label>
                  <label>الحالة<select value={product.availabilityStatus??"available"} onChange={e=>{
                    patch(product.id,"availabilityStatus",e.target.value);if(e.target.value==="archived")patch(product.id,"active",false);
                  }}>
                    <option value="available">متوفر</option><option value="outOfStock">نفد المخزون</option>
                    <option value="comingSoon">قريباً</option><option value="archived">أرشفة وإخفاء</option>
                  </select></label>
                  <label>موعد التوفر المتوقع<input type="date" value={product.restockDay??""} onChange={e=>patch(product.id,"restockDay",e.target.value)}/></label>
                  {(["stockQuantity","rentalCapacity","sortOrder"] as const).map((key,i)=><label key={key}>
                    {["الكمية المتبقية للبيع","عدد قطع الكراء","ترتيب الظهور"][i]}
                    <input type="number" min="0" value={product[key]??""} onChange={e=>patch(product.id,key,e.target.value===""?undefined:e.target.valueAsNumber)}/>
                  </label>)}
                  {(["purchaseAvailable","rentalAvailable"] as const).map((key,i)=><label key={key}>
                    <input type="checkbox" checked={product[key]!==false} onChange={e=>patch(product.id,key,e.target.checked)}/>{i?"متاح للكراء":"متاح للبيع"}
                  </label>)}
                  <label>المقاسات مفصولة بفواصل<input key={product.id} defaultValue={product.catalogSizes?.join(", ")} onChange={e=>patch(product.id,"catalogSizes",e.target.value.split(/[,،]/).map(v=>v.trim()).filter(Boolean))}/></label>
                  {(["catalogFabrics","catalogColors"] as const).map((key,i)=>{
                    const choices=i?colors:fabrics;
                    const chosen=product[key]??choices;
                    return <div key={key}>{i?"الألوان":"الأقمشة"}{choices.map(v=><label key={v} className="switchLine">
                      <input type="checkbox" checked={chosen.includes(v)} onChange={e=>patch(product.id,key,e.target.checked?[...chosen,v]:chosen.filter(x=>x!==v))}/>{v}
                    </label>)}</div>;
                  })}
                  <label>شراء ساتان
                    <input type="number" min="0" value={product.purchaseSatin ?? ""}
                      onChange={e => patch(product.id,"purchaseSatin",e.target.value===""?undefined:e.target.valueAsNumber)} />
                  </label>
                  <label>شراء موبرة
                    <input type="number" min="0" value={product.purchaseMoubara ?? ""}
                      onChange={e => patch(product.id,"purchaseMoubara",e.target.value===""?undefined:e.target.valueAsNumber)} />
                  </label>
                  <label>كراء ساتان
                    <input type="number" min="0" value={product.rentalSatin ?? ""}
                      onChange={e => patch(product.id,"rentalSatin",e.target.value===""?undefined:e.target.valueAsNumber)} />
                  </label>
                  <label>كراء موبرة
                    <input type="number" min="0" value={product.rentalMoubara ?? ""}
                      onChange={e => patch(product.id,"rentalMoubara",e.target.value===""?undefined:e.target.valueAsNumber)} />
                  </label>
                </div>

                <p>الصورة الأولى هي الغلاف. الحد الأقصى 6 صور.</p>
                {product.imageUrls?.map((url,i)=><div key={url}>
                  <Image unoptimized src={url} alt={product.nameAr??""} width={90} height={90}/>
                  <button type="button" disabled={!i} onClick={()=>{
                    const list=[...product.imageUrls!];list.splice(i,1);list.splice(i-1,0,url);patch(product.id,"imageUrls",list);
                  }}>تقديم</button>
                  <button type="button" onClick={()=>patch(product.id,"imageUrls",product.imageUrls?.filter(x=>x!==url))}>إزالة</button>
                </div>)}
                <input aria-label="إضافة صورة" type="file" accept="image/jpeg,image/png,image/webp" disabled={(product.imageUrls?.length??0)>=6}
                  onChange={async e=>{
                    const file=e.target.files?.[0];if(!file)return;
                    e.target.value="";setSaving(product.id);
                    try{const url=await uploadGraduationImage(file);patch(product.id,"imageUrls",[...new Set([...(product.imageUrls??[]),url])]);}
                    catch{setMessage("تعذر رفع الصورة.");}finally{setSaving("");}
                  }}/>
                {product.stockQuantity!==undefined&&product.stockQuantity!==null&&product.stockQuantity<=1&&<p role="status">مخزون البيع منخفض</p>}
                <button className="submitOrder" type="button" disabled={saving === product.id}
                  onClick={() => void save(product)}>
                  {saving === product.id ? "جارٍ الحفظ…" : "حفظ المنتج"}
                </button>
              </fieldset>
            ))}
          </div>
        </main>
  );
}

export default function AdminProductsClient() {
  return <AdminGuard>{() => <AdminProductsContent />}</AdminGuard>;
}
