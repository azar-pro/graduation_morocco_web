import type { Metadata } from "next";
import TrackingClient from "./TrackingClient";
import SiteHeader from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "تتبع الطلب",
  description: "تتبع حالة طلبك لدى Morocco Graduation باستخدام رقم الطلب ورقم الهاتف.",
  robots: { index: false, follow: false },
};

export default function TrackOrderPage() {
  return (
    <div className="orderRoute" dir="rtl">
      <SiteHeader />
      <main className="utilityPage">
      <section className="utilityCard">
        <p className="eyebrow">تتبع الطلب</p>
        <h1>اعرف حالة طلبك</h1>
        <p>
          أدخل رقم الطلب الفردي أو الجماعي ورقم الهاتف المسجل فيه لمعرفة آخر تحديث لحالته. لا تحتاج إلى إنشاء حساب.
        </p>
        <TrackingClient />
      </section>
      </main>
    </div>
  );
}
