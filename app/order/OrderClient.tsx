"use client";
import { available, fabrics } from "@/lib/catalog";
import { CatalogPicker } from "@/components/CatalogPicker";

import { FormEvent, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { DateTime } from "luxon";
import {
  DEFAULT_CITIES,
  DEFAULT_RULES,
  DEFAULT_SHOP,
  loadDeliveryCities,
  loadOrderRules,
  loadProducts,
  loadShopSettings,
} from "@/lib/public-data";
import type { DeliveryCity, OrderRules, PublicProduct, ShopSettings } from "@/lib/order-types";
import { quoteOrder, submitOrder, type OrderDraft, type PrintingOption } from "@/lib/order-service";
import { uploadGraduationImage } from "@/lib/image-upload";

const TIMES = Array.from({ length: 13 }, (_, i) => `${String(i + 9).padStart(2, "0")}:00`);

function StepHeading({ number, children }: { number: number; children: ReactNode }) {
  return (
    <h2 className="formStepTitle">
      <span className="formStepNumber" aria-hidden="true">{number}</span>
      <span>{children}</span>
    </h2>
  );
}

const initialDraft: OrderDraft = {
  orderType: "شراء",
  productType: "fullOutfit",
  gender: "ذكر",
  fabric: "ساتان",
  shawlColor: "ذهبي",
  fullName: "",
  phoneNumber: "",
  city: "Fes",
  address: "",
  deliveryMethod: "homeDelivery",
  deliveryDate: "",
  deliveryTime: "12:00",
  paymentMethod: "bank_transfer",
  bankTransferPlan: "deposit",
  paymentProvider: "",
  notes: "",
  deliveryNotes: "",
  rightShawl: { enabled: false, type: "", text: "", logoPath: null },
  leftShawl: { enabled: false, type: "", text: "", logoPath: null },
  backShawl: { enabled: false, type: "", text: "", logoPath: null },
  cap: { enabled: false, type: "", text: "", logoPath: null },
  referenceImages: [],
};

export default function OrderClient() {
  const [draft, setDraft] = useState<OrderDraft>(initialDraft);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [cities, setCities] = useState<DeliveryCity[]>(DEFAULT_CITIES);
  const [shop, setShop] = useState<ShopSettings>(DEFAULT_SHOP);
  const [rules, setRules] = useState<OrderRules>(DEFAULT_RULES);
  const [loadingData, setLoadingData] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [expandedPrinting, setExpandedPrinting] = useState<"rightShawl" | "leftShawl" | "backShawl" | "cap" | null>(null);
  const submissionRef = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    Promise.all([loadProducts(), loadDeliveryCities(), loadShopSettings(), loadOrderRules()])
      .then(([p, c, s, r]) => {
        setProducts(p);
        setCities(c);
        setShop(s);
        const sku = new URLSearchParams(window.location.search).get("sku");
        const item = p.find(product => product.id === sku);
        const sale = item && s.purchaseEnabled && available(item, "شراء", 1);
        const rental = item && s.rentalEnabled && available(item, "كراء", 1);
        const picked = sale || rental ? item : undefined;
        if (sku && !picked) setMessage("المنتج المطلوب غير متوفر حالياً. يمكنك اختيار منتج آخر.");
        const mode = picked ? (sale ? "شراء" : "كراء") : s.purchaseEnabled ? "شراء" : "كراء";
        setDraft(d=>({...d, orderType: mode,
          ...(picked ? {
            catalogProductId: picked.id, productType: picked.productType,
            fabric: (picked.catalogFabrics?.[0] ?? fabrics[0]) as OrderDraft["fabric"],
            size: picked.catalogSizes?.[0] ?? "", shawlColor: picked.catalogColors?.[0] ?? ""
          } : {}),
          paymentMethod:s.bankTransferEnabled?"bank_transfer":s.cashTransferAgencyEnabled?"cash_transfer_agency":"cash_at_store",
          bankTransferPlan:mode==="كراء"?"":s.depositPaymentEnabled?"deposit":s.fullPaymentEnabled?"full":""}));
        setRules(r);
      })
      .catch(() => setMessage("تعذر تحميل إعدادات الطلب الحالية."))
      .finally(() => setLoadingData(false));
  }, []);

  const quote = useMemo(() => {
    try {
      return products.length ? quoteOrder(products, cities, draft, shop) : null;
    } catch {
      return null;
    }
  }, [products, cities, draft, shop]);

  const minDate = useMemo(() => {
    const now = DateTime.now().setZone("Africa/Casablanca");
    const min = draft.orderType === "شراء"
      ? now.plus({ days: rules.purchasePreparationDays })
      : now.plus({ hours: rules.rentalAdvanceHours });
    return min.toFormat("yyyy-MM-dd");
  }, [draft.orderType, rules]);

  function patch<K extends keyof OrderDraft>(key: K, value: OrderDraft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
    setMessage("");
  }

  function patchPrinting(key: "rightShawl" | "leftShawl" | "backShawl" | "cap", next: Partial<PrintingOption>) {
    setDraft((d) => ({ ...d, [key]: { ...d[key], ...next } }));
    setMessage("");
  }

  async function uploadLogo(key: "rightShawl" | "leftShawl" | "backShawl" | "cap", file?: File) {
    if (!file) return;
    setUploading(true);
    setMessage("");
    try {
      const url = await uploadGraduationImage(file);
      patchPrinting(key, { logoPath: url });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر رفع الشعار.");
    } finally {
      setUploading(false);
    }
  }

  async function addReference(file?: File) {
    if (!file || draft.referenceImages.length >= 4) return;
    setUploading(true);
    setMessage("");
    try {
      const url = await uploadGraduationImage(file);
      setDraft((d) => ({ ...d, referenceImages: [...d.referenceImages, url].slice(0, 4) }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر رفع الصورة.");
    } finally {
      setUploading(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    try {
      const fingerprint = JSON.stringify(draft);
      if (!submissionRef.current || submissionRef.current.fingerprint !== fingerprint) {
        submissionRef.current = { fingerprint, key: crypto.randomUUID() };
      }
      const result = await submitOrder({
        draft, products, cities, shop, rules,
        idempotencyKey: submissionRef.current.key,
      });
      setSuccess(result.orderNumber);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إرسال الطلب.");
    } finally {
      setSubmitting(false);
    }
  }

  if (success) {
    return (
      <div className="orderSuccess" role="status">
        <span className="successMark">✓</span>
        <h2>تم استلام طلبك</h2>
        <p>احتفظ برقم الطلب لتتبعه لاحقًا.</p>
        <strong dir="ltr">{success}</strong>
        <a className="primaryButton" href="/track-order">تتبع الطلب</a>
      </div>
    );
  }

  return (
    <form className="orderForm" onSubmit={onSubmit}>
      {!loadingData && (!shop.acceptingOrders || shop.maintenanceMode) && <p role="status">استقبال الطلبات متوقف مؤقتًا.</p>}
      {loadingData && <p className="formNotice">جاري تحميل المنتجات والأسعار الحالية…</p>}
      {message && <p className="formError">{message}</p>}

      <section className="formSection">
        <StepHeading number={1}>نوع الطلب</StepHeading>
        <div className="choiceGrid">
          {(["شراء", "كراء"] as const).map((value) => (
            <button type="button" key={value} disabled={value==="شراء"?!shop.purchaseEnabled:!shop.rentalEnabled}
              className={draft.orderType === value ? "choice active" : "choice"}
              onClick={() => {
                if(draft.orderType===value)return;
                patch("orderType", value);
                patch("bankTransferPlan",value==="كراء"?"":shop.depositPaymentEnabled?"deposit":shop.fullPaymentEnabled?"full":"");
                patch("catalogProductId","");
                if (value === "كراء") {
                  setDraft((d) => ({
                    ...d,
                    orderType: value,
                    rightShawl: { enabled: false, type: "", text: "", logoPath: null },
                    leftShawl: { enabled: false, type: "", text: "", logoPath: null },
                    backShawl: { enabled: false, type: "", text: "", logoPath: null },
                    cap: { enabled: false, type: "", text: "", logoPath: null },
                    referenceImages: [],
                  }));
                }
              }}>{value}</button>
          ))}
        </div>
      </section>

      <section className="formSection">
        <StepHeading number={2}>المنتج</StepHeading>
        <div className="fieldGrid">
          <CatalogPicker products={products} draft={draft} quantity={1}
            onChange={(p,fabric,shawlColor,size)=>setDraft(d=>({...d,catalogProductId:p.id,
              productType:p.productType,fabric:fabric as OrderDraft["fabric"],shawlColor,size}))}/>
          {draft.productType !== "shawlOnly" && (
            <label>الجنس
              <select value={draft.gender} onChange={(e) => patch("gender", e.target.value as OrderDraft["gender"])}>
                <option value="ذكر">ذكر</option>
                <option value="أنثى">أنثى</option>
              </select>
            </label>
          )}
        </div>
      </section>


      {draft.orderType === "شراء" && (
        <section className="formSection">
          <StepHeading number={3}>الطباعة والتخصيص</StepHeading>
          <p className="sectionHint">الطباعة اختيارية. طباعة الوشاح تضيف 40 درهم، وطباعة القبعة تضيف 40 درهم.</p>
          <div className="printingGrid">
            {([
              ["rightShawl", "الجهة اليمنى من الوشاح"],
              ["leftShawl", "الجهة اليسرى من الوشاح"],
              ["backShawl", "ظهر الوشاح"],
              ...(draft.productType === "shawlOnly"
                ? []
                : ([["cap", "القبعة"]] as const)),
            ] satisfies ReadonlyArray<readonly [
              "rightShawl" | "leftShawl" | "backShawl" | "cap",
              string
            ]>).map(([key, label]) => {
              const option = draft[key];
              return (
                <article className={option.enabled ? "printingCard isActive" : "printingCard"} key={key}>
                  <div className="printingHead">
                    <label className="toggleRow">
                      <input className="toggleInput" type="checkbox" checked={option.enabled}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          patchPrinting(key, enabled
                            ? { enabled: true, type: option.type || "text" }
                            : { enabled: false, type: "", text: "", logoPath: null });
                          setExpandedPrinting(enabled ? key : (expandedPrinting === key ? null : expandedPrinting));
                        }} />
                      <span className="toggleVisual" aria-hidden="true"><span /></span>
                      <strong>{label}</strong>
                    </label>
                    {option.enabled && (
                      <button className="printingExpand" type="button"
                        aria-expanded={expandedPrinting === key}
                        onClick={() => setExpandedPrinting((current) => current === key ? null : key)}>
                        {expandedPrinting === key ? "إغلاق" : "تعديل"}
                      </button>
                    )}
                  </div>
                  {option.enabled && expandedPrinting !== key && (
                    <p className="printingSummary">
                      {option.type === "text" ? "نص" : option.type === "logo" ? "شعار" : "نص + شعار"}
                      {option.text ? ` · ${option.text.slice(0, 28)}${option.text.length > 28 ? "…" : ""}` : ""}
                      {option.logoPath ? " · تم رفع الشعار" : ""}
                    </p>
                  )}
                  {option.enabled && expandedPrinting === key && (
                    <div className="printingDetails">
                      <label>نوع الطباعة
                        <select value={option.type} onChange={(e) => patchPrinting(key, { type: e.target.value as PrintingOption["type"] })}>
                          <option value="text">نص</option>
                          <option value="logo">شعار</option>
                          <option value="both">نص + شعار</option>
                        </select>
                      </label>
                      {(option.type === "text" || option.type === "both") && (
                        <label>النص المطلوب
                          <input maxLength={500} value={option.text}
                            onChange={(e) => patchPrinting(key, { text: e.target.value })} />
                        </label>
                      )}
                      {(option.type === "logo" || option.type === "both") && (
                        <div className="uploadField">
                          <span className="uploadLabel">رفع الشعار</span>
                          <label className={uploading ? "customUpload isDisabled" : "customUpload"}>
                            <input type="file" accept="image/*" disabled={uploading}
                              onChange={(e) => uploadLogo(key, e.target.files?.[0])} />
                            <span className="uploadIcon" aria-hidden="true">↑</span>
                            <span>{uploading ? "جاري الرفع…" : option.logoPath ? "استبدال الشعار" : "اختر صورة الشعار"}</span>
                          </label>
                          {option.logoPath && <span className="uploadDone">تم رفع الشعار ✓</span>}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <div className="referenceBox">
            <h3>صور مرجعية</h3>
            <p>يمكنك رفع حتى 4 صور للتصميم المطلوب.</p>
            <label className={(uploading || draft.referenceImages.length >= 4) ? "customUpload referenceUpload isDisabled" : "customUpload referenceUpload"}>
              <input type="file" accept="image/*" disabled={uploading || draft.referenceImages.length >= 4}
                onChange={(e) => addReference(e.target.files?.[0])} />
              <span className="uploadIcon" aria-hidden="true">↑</span>
              <span>{uploading ? "جاري رفع الصورة…" : draft.referenceImages.length >= 4 ? "تم رفع الحد الأقصى" : "اختر صورة"}</span>
              <strong>{draft.referenceImages.length}/4</strong>
            </label>
            {draft.referenceImages.length > 0 && (
              <div className="referenceList">
                {draft.referenceImages.map((url, index) => (
                  <button type="button" key={url}
                    onClick={() => setDraft((d) => ({ ...d, referenceImages: d.referenceImages.filter((_, i) => i !== index) }))}>
                    صورة {index + 1} ×
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}


      <section className="formSection">
        <StepHeading number={draft.orderType === "شراء" ? 4 : 3}>بياناتك</StepHeading>
        <div className="fieldGrid">
          <label>الاسم الكامل
            <input value={draft.fullName} onChange={(e) => patch("fullName", e.target.value)} maxLength={120} required />
          </label>
          <label>رقم الهاتف
            <input value={draft.phoneNumber} onChange={(e) => patch("phoneNumber", e.target.value)}
              inputMode="tel" placeholder="06XXXXXXXX" maxLength={10} required dir="ltr" />
          </label>
        </div>
      </section>

      <section className="formSection">
        <StepHeading number={draft.orderType === "شراء" ? 5 : 4}>الاستلام والتوصيل</StepHeading>
        <div className="choiceGrid">
          <button type="button" className={draft.deliveryMethod === "homeDelivery" ? "choice active" : "choice"}
            onClick={() => patch("deliveryMethod", "homeDelivery")}>توصيل للمنزل</button>
          <button type="button" className={draft.deliveryMethod === "pickup" ? "choice active" : "choice"}
            onClick={() => { patch("deliveryMethod", "pickup"); patch("city", "Fes"); }}>الاستلام</button>
        </div>
        <div className="fieldGrid">
          <label>المدينة
            <select required value={draft.deliveryMethod==="pickup"||cities.some(c=>c.name===draft.city)?draft.city:""} disabled={draft.deliveryMethod === "pickup"} onChange={(e) => patch("city", e.target.value)}>
              {draft.deliveryMethod==="pickup"?<option value="Fes">Fes</option>:<option value="" disabled>اختاري مدينة</option>}
              {draft.deliveryMethod!=="pickup" && cities.filter((c) => c.active).map((city) => <option key={city.name} value={city.name}>{city.name}</option>)}
            </select>
          </label>
          {draft.deliveryMethod === "homeDelivery" && (
            <label>العنوان
              <input value={draft.address} onChange={(e) => patch("address", e.target.value)} maxLength={500} required />
            </label>
          )}
          <label>التاريخ
            <input type="date" min={minDate} value={draft.deliveryDate} onChange={(e) => patch("deliveryDate", e.target.value)} required />
          </label>
          <label>الوقت
            <select value={draft.deliveryTime} onChange={(e) => patch("deliveryTime", e.target.value)}>
              {TIMES.map((time) => <option key={time} value={time}>{time}</option>)}
            </select>
          </label>
        </div>
        {draft.orderType === "كراء" && (
          <div className="formNotice" role="status">
            <strong>موعد إرجاع الكراء</strong>
            {draft.deliveryDate ? (
              <p>
                {DateTime.fromISO(`${draft.deliveryDate}T${draft.deliveryTime}`, { zone: "Africa/Casablanca" })
                  .plus({ hours: 24 }).toFormat("dd/MM/yyyy")} — الساعة{" "}
                {DateTime.fromISO(`${draft.deliveryDate}T${draft.deliveryTime}`, { zone: "Africa/Casablanca" })
                  .plus({ hours: 24 }).toFormat("HH:mm")}
              </p>
            ) : <p>اختر تاريخ ووقت الاستلام لعرض موعد الإرجاع.</p>}
            <p>مدة الكراء 24 ساعة كاملة من وقت الاستلام. سيتم حفظ الموعد الظاهر أعلاه في طلبك.</p>
          </div>
        )}
      </section>

      <section className="formSection">
        <StepHeading number={draft.orderType === "شراء" ? 6 : 5}>الدفع</StepHeading>
        <div className="fieldGrid">
          <label>طريقة الدفع
            <select required value={draft.paymentMethod==="cash_at_store"&&draft.deliveryMethod!=="pickup"?"":draft.paymentMethod} onChange={(e) => {
              const value = e.target.value as OrderDraft["paymentMethod"];
              patch("paymentMethod", value);
              if(value!=="cash_at_store"&&draft.orderType==="شراء"&&!draft.bankTransferPlan)
                patch("bankTransferPlan",shop.depositPaymentEnabled?"deposit":shop.fullPaymentEnabled?"full":"");
              if (value === "cash_at_store") {
                patch("bankTransferPlan", "");
                patch("paymentProvider", "");
              }
            }}>
              <option value="" disabled>اختاري طريقة الدفع</option>
              {shop.bankTransferEnabled && <option value="bank_transfer">تحويل بنكي</option>}
              {shop.cashTransferAgencyEnabled && <option value="cash_transfer_agency">تحويل عبر وكالة</option>}
              {shop.cashAtStoreEnabled && draft.deliveryMethod === "pickup" && <option value="cash_at_store">نقدًا عند الاستلام</option>}
            </select>
          </label>
          {draft.orderType === "كراء" && (
            <div className="formNotice">
              <strong>ضمان الكراء</strong>
              <p>مبلغ الضمان المطلوب: {quote?.rentalSecurityDeposit ?? "—"} درهم. يُخصم منه سعر الكراء بعد إعادة البدلة، ثم يُعاد المتبقي بعد احتساب أي ضرر إن وجد.</p>
              <p>لا يُطبق التسبيق بالنسبة المئوية على الكراء؛ يُدفع مبلغ الضمان كاملًا.</p>
            </div>
          )}
          {draft.paymentMethod !== "cash_at_store" && draft.orderType !== "كراء" && (
            <label>المبلغ
              <select value={draft.bankTransferPlan} onChange={(e) => patch("bankTransferPlan", e.target.value as OrderDraft["bankTransferPlan"])}>
                {shop.depositPaymentEnabled && <option value="deposit">تسبيق {shop.depositPercentage}%</option>}
                {shop.fullPaymentEnabled && <option value="full">الدفع الكامل</option>}
              </select>
            </label>
          )}
          {draft.paymentMethod === "cash_transfer_agency" && (
            <label>الوكالة
              <select value={draft.paymentProvider} onChange={(e) => patch("paymentProvider", e.target.value as OrderDraft["paymentProvider"])} required>
                <option value="">اختر الوكالة</option><option value="cash_plus">Cash Plus</option>
                <option value="wafacash">Wafacash</option><option value="western_union">Western Union</option>
                <option value="other">أخرى</option>
              </select>
            </label>
          )}
        </div>
      </section>

      <section className="formSection">
        <StepHeading number={draft.orderType === "شراء" ? 7 : 6}>ملاحظات</StepHeading>
        <label>ملاحظات الطلب
          <textarea value={draft.notes} onChange={(e) => patch("notes", e.target.value)} maxLength={1000} rows={3} />
        </label>
        <label>ملاحظات التوصيل
          <textarea value={draft.deliveryNotes} onChange={(e) => patch("deliveryNotes", e.target.value)} maxLength={1000} rows={3} />
        </label>
      </section>

      <aside className="orderSummary">
        {draft.orderType === "كراء" ? (
          <>
            <div><span>سعر الكراء (يُخصم من الضمان)</span><strong>{quote?.productPrice ?? "—"} درهم</strong></div>
            <div><span>ضمان الكراء المسترد قبل الخصومات</span><strong>{quote?.rentalSecurityDeposit ?? "—"} درهم</strong></div>
            <div><span>التوصيل</span><strong>{quote?.deliveryFee ?? "—"} درهم</strong></div>
            <div className="summaryTotal"><span>المبلغ المطلوب الآن</span><strong>{quote?.amountDueNow ?? "—"} درهم</strong></div>
            <p className="privacyNote">بعد إرجاع البدلة، يُخصم سعر الكراء وأي تعويض عن الضرر من الضمان، ويُعاد المبلغ المتبقي.</p>
          </>
        ) : (
          <>
            <div><span>المنتج</span><strong>{quote?.productPrice ?? "—"} درهم</strong></div>
            <div><span>التوصيل</span><strong>{quote?.deliveryFee ?? "—"} درهم</strong></div>
            <div className="summaryTotal"><span>المجموع</span><strong>{quote?.total ?? "—"} درهم</strong></div>
          </>
        )}
      </aside>

      <button className="submitOrder" type="submit" disabled={submitting || loadingData || uploading || !quote || !shop.acceptingOrders || shop.maintenanceMode}>
        {submitting ? "جاري إرسال الطلب…" : "تأكيد وإرسال الطلب"}
      </button>
      <p className="privacyNote">لا تحتاج إلى حساب. تُستخدم بياناتك لمعالجة الطلب والتواصل معك فقط.</p>
    </form>
  );
}
