"use client";

import { FormEvent, useState } from "react";
import { trackPublicOrder, type TrackingResult } from "@/lib/tracking";

const labels: Record<string, string> = {
  received: "تم استلام الطلب",
  review: "قيد المراجعة",
  working: "جاري التنفيذ",
  printing: "جاري الطباعة",
  ready: "جاهز",
  delivery: "في التوصيل",
  completed: "تم التسليم",
  cancelled: "ملغي",
};

export default function TrackingClient() {
  const [query, setQuery] = useState("");
  const [phone, setPhone] = useState("");
  const [results, setResults] = useState<TrackingResult[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setResults(null);
    setError("");
    try {
      setResults(await trackPublicOrder(query, phone));
    } catch (err) {
      setError(err instanceof Error && err.message === "429" ? "محاولات كثيرة. أعد المحاولة بعد دقيقة." : "تعذر الاتصال بخدمة التتبع الآن. حاول مرة أخرى.");
      setResults(null);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <form className="trackingForm" onSubmit={submit}>
        <label htmlFor="tracking">رقم الطلب</label>
        <input
          id="tracking"
          name="tracking"
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder="GM-2026-000018 أو GRP-2026-ABCDEFG2"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          required maxLength={17} disabled={loading}
        />
        <label htmlFor="trackingPhone">رقم الهاتف المسجل في الطلب</label>
        <input id="trackingPhone" type="tel" dir="ltr" autoComplete="tel-national"
          value={phone} required maxLength={16} disabled={loading}
          onChange={e => setPhone(e.target.value)} />
        <button type="submit" disabled={loading}>
          {loading ? "جاري البحث…" : "بحث"}
        </button>
      </form>

      <div aria-live="polite">
        {error && <p className="formError">{error}</p>}
        {results?.length === 0 && (
          <p className="emptyState">لم يتم العثور على طلب مطابق.</p>
        )}
        {results && results.length > 0 && (
          <div className="trackingResults">
            {results.map((order) => (
              <article className="trackingResult" key={order.orderNumber}>
                <span className="trackingNumber">{order.orderNumber}</span>
                <strong>{labels[order.status] ?? "حالة الطلب غير معروفة"}</strong>

              </article>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
