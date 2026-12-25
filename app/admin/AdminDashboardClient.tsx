"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import RentalCalendar from "./RentalCalendar";
import AdminGuard from "./AdminGuard";
import type { AdminProfile } from "@/lib/admin-auth";
import { signOutAdmin } from "@/lib/admin-auth";
import {
  loadAdminGroupOrders,
  loadAdminOrders,
  updateGroupOrderStatus,
  updateOrderStatus,
  type AdminGroupOrder,
  type AdminOrder,
} from "@/lib/admin-data";

const statusLabels: Record<string, string> = {
  received: "تم الاستلام",
  review: "قيد المراجعة",
  working: "جاري التنفيذ",
  printing: "جاري الطباعة",
  ready: "جاهز",
  delivery: "في التوصيل",
  completed: "تم التسليم",
  cancelled: "ملغي",
};

const statuses = Object.keys(statusLabels);
const money = (value: number) => `${value.toFixed(0)} درهم`;

function AdminDashboardContent({ profile }: { profile: AdminProfile }) {
  const router = useRouter();
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [groups, setGroups] = useState<AdminGroupOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const [o, g] = await Promise.all([loadAdminOrders(), loadAdminGroupOrders()]);
      setOrders(o);
      setGroups(g);
    } catch {
      setMessage("تعذر تحميل بيانات لوحة الإدارة.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadAdminOrders(), loadAdminGroupOrders()])
      .then(([o, g]) => {
        if (!active) return;
        setOrders(o);
        setGroups(g);
      })
      .catch(() => {
        if (active) setMessage("تعذر تحميل بيانات لوحة الإدارة.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) =>
      [order.orderNumber, order.fullName, order.phoneNumber,order.city,order.catalogProductNameAr,order.productType,order.deliveryDate,statusLabels[String(order.status)]]
        .some((value) => String(value ?? "").toLowerCase().includes(q)),
    );
  }, [orders, search]);

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((order) =>
      [order.groupOrderNumber, order.responsibleName, order.phoneNumber,order.city,order.catalogProductNameAr,order.productType,order.deliveryDate,statusLabels[String(order.status)]]
        .some((value) => String(value ?? "").toLowerCase().includes(q)),
    );
  }, [groups, search]);

  // Financial totals deliberately exclude cancelled orders, matching the
  // Android StatisticsService. Collected and outstanding are not order value.
  const activeOrders = orders.filter((order) => order.status !== "cancelled");
  const activeOrderValue = activeOrders.reduce(
    (sum, order) => sum + Math.max(0, Number(order.totalPrice ?? 0) || 0),
    0,
  );
  const amountPaid = activeOrders.reduce((sum, order) => {
    const total = Math.max(0, Number(order.totalPrice ?? 0) || 0);
    if (order.orderType === "كراء") {
      return sum + (order.rentalReturnStatus === "returned" ? total : 0);
    }
    return sum + Math.min(total, Math.max(0, Number(order.amountPaid ?? 0) || 0));
  }, 0);
  const remainingAmount = activeOrders.reduce((sum, order) => {
    if (order.orderType === "كراء") return sum;
    const total = Math.max(0, Number(order.totalPrice ?? 0) || 0);
    const paid = Math.min(total, Math.max(0, Number(order.amountPaid ?? 0) || 0));
    const stored = order.remainingAmount;
    const remaining = typeof stored === "number" && Number.isFinite(stored)
      ? Math.min(total, Math.max(0, stored))
      : Math.max(0, total - paid);
    return sum + remaining;
  }, 0);
  const rentalDepositsHeld = activeOrders.reduce((sum, order) => {
    if (order.orderType !== "كراء" || order.rentalDepositStatus !== "collected" || order.rentalReturnStatus === "returned") return sum;
    return sum + Math.max(0, Number(order.rentalDepositCollectedAmount ?? 0) || 0);
  }, 0);
  const rentalDepositsPending = activeOrders.reduce((sum, order) => {
    if (order.orderType !== "كراء" || order.rentalDepositStatus === "collected" || order.rentalReturnStatus === "returned") return sum;
    return sum + Math.max(0, Number(order.rentalSecurityDepositAmount ?? 0) || 0);
  }, 0);

  // Group orders are shown separately: their purchase payments are not yet
  // tracked by the group-order workflow, so never count them as collected.
  const activeGroups = groups.filter((order) => order.status !== "cancelled");
  const activeGroupOrderValue = activeGroups.reduce(
    (sum, order) => sum + Math.max(0, Number(order.totalPriceEstimate ?? 0) || 0),
    0,
  );
  const groupRentalDepositsHeld = activeGroups.reduce((sum, order) => {
    if (order.orderType !== "كراء" || order.rentalDepositStatus !== "collected" || order.rentalReturnStatus === "returned") return sum;
    return sum + Math.max(0, Number(order.rentalDepositCollectedAmount ?? 0) || 0);
  }, 0);
  const groupRentalDepositsPending = activeGroups.reduce((sum, order) => {
    if (order.orderType !== "كراء" || order.rentalDepositStatus === "collected" || order.rentalReturnStatus === "returned") return sum;
    return sum + Math.max(0, Number(order.rentalSecurityDepositAmount ?? 0) || 0);
  }, 0);

  return (
    <div className="adminShell">
          <aside className="adminSidebar">
            <div>
              <p className="eyebrow">MOROCCO GRADUATION</p>
              <h2>الإدارة</h2>
            </div>
            <nav>
              <a href="#overview">نظرة عامة</a>
              <a href="#rentals">تقويم الكراء</a>
              <a href="#orders">الطلبات</a>
              <a href="#groups">الطلبات الجماعية</a>
              <a href="/admin/products">المنتجات</a>
              <a href="/admin/delivery">التوصيل</a>
              <a href="/admin/settings">الإعدادات</a>
            </nav>
            <div className="adminProfile">
              <strong>{profile.fullName || "Admin"}</strong>
              <small>{profile.email}</small>
              <button type="button" onClick={async () => {
                await signOutAdmin();
                router.replace("/admin/login");
              }}>تسجيل الخروج</button>
            </div>
          </aside>

          <main className="adminMain">
            <header className="adminTopbar">
              <div>
                <p className="eyebrow">Dashboard</p>
                <h1>لوحة إدارة الطلبات</h1>
              </div>
              <button type="button" onClick={() => void refresh()}>تحديث</button>
            </header>

            {message && <p className="formError">{message}</p>}
            {loading && <p className="formNotice">جاري تحميل البيانات…</p>}

            <section id="overview" className="adminStats">
              <article><span>إجمالي الطلبات</span><strong>{orders.length}</strong></article>
              <article><span>طلبات جماعية</span><strong>{groups.length}</strong></article>
              <article><span>قيد التنفيذ</span><strong>{orders.filter((x) => !["completed", "cancelled"].includes(String(x.status))).length}</strong></article>
              <article><span>قيمة الطلبات النشطة</span><strong>{money(activeOrderValue)}</strong></article>
              <article><span>قيمة الطلبات الجماعية النشطة</span><strong>{money(activeGroupOrderValue)}</strong></article>
              <article><span>المبلغ المحصّل</span><strong>{money(amountPaid)}</strong></article>
              <article><span>المبلغ المتبقي للشراء</span><strong>{money(remainingAmount)}</strong></article>
              <article><span>ضمانات كراء مستلمة</span><strong>{money(rentalDepositsHeld)}</strong></article>
              <article><span>ضمانات كراء بانتظار التحصيل</span><strong>{money(rentalDepositsPending)}</strong></article>
              <article><span>ضمانات المجموعات المستلمة</span><strong>{money(groupRentalDepositsHeld)}</strong></article>
              <article><span>ضمانات المجموعات بانتظار التحصيل</span><strong>{money(groupRentalDepositsPending)}</strong></article>
            </section>

            <RentalCalendar/>
            <p>الإحصائيات والبحث يشملان آخر 100 طلب من كل نوع.</p>
            <div className="adminSearch">
              <input
                type="search"
                placeholder="ابحث برقم الطلب، الاسم، الهاتف، المدينة، المنتج أو الحالة"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <section id="orders" className="adminSection">
              <div className="adminSectionHead">
                <h2>الطلبات الفردية</h2>
                <span>{filteredOrders.length}</span>
              </div>
              <div className="adminTableWrap">
                <table className="adminTable">
                  <thead>
                    <tr><th>الطلب</th><th>العميل</th><th>الهاتف</th><th>النوع</th><th>المبلغ</th><th>الحالة</th></tr>
                  </thead>
                  <tbody>
                    {filteredOrders.map((order) => (
                      <tr key={order.id}>
                        <td dir="ltr"><a className="adminOrderLink" href={`/admin/orders/${encodeURIComponent(String(order.orderNumber ?? order.id))}`}>{String(order.orderNumber ?? order.id)}</a></td>
                        <td>{String(order.fullName ?? "—")}</td>
                        <td dir="ltr">{String(order.phoneNumber ?? "—")}</td>
                        <td>{String(order.orderType ?? "—")}</td>
                        <td>{money(Math.max(0, Number(order.totalPrice ?? 0) || 0))}</td>
                        <td>
                          <select
                            value={String(order.status ?? "received")}
                            onChange={async (e) => {
                              const status = e.target.value;
                              try { await updateOrderStatus(String(order.orderNumber ?? order.id), status); } catch { setMessage("تعذّر تغيير الحالة. تحققي من حالة الطلب والمخزون."); return; }
                              setOrders((items) => items.map((item) =>
                                item.id === order.id ? { ...item, status } : item
                              ));
                            }}
                          >
                            {statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section id="groups" className="adminSection">
              <div className="adminSectionHead">
                <h2>الطلبات الجماعية</h2>
                <span>{filteredGroups.length}</span>
              </div>
              <div className="adminTableWrap">
                <table className="adminTable">
                  <thead>
                    <tr><th>الطلب</th><th>المسؤول</th><th>الهاتف</th><th>النوع</th><th>العدد</th><th>الحالة</th></tr>
                  </thead>
                  <tbody>
                    {filteredGroups.map((order) => (
                      <tr key={order.id}>
                        <td dir="ltr"><a className="adminOrderLink" href={`/admin/group-orders/${encodeURIComponent(String(order.groupOrderNumber ?? order.id))}`}>{String(order.groupOrderNumber ?? order.id)}</a></td>
                        <td>{String(order.responsibleName ?? "—")}</td>
                        <td dir="ltr">{String(order.phoneNumber ?? "—")}</td>
                        <td>{String(order.orderType ?? "—")}</td>
                        <td>{Number(order.quantity ?? 0)}</td>
                        <td>
                          <select
                            value={String(order.status ?? "received")}
                            onChange={async (e) => {
                              const status = e.target.value;
                              try { await updateGroupOrderStatus(String(order.groupOrderNumber ?? order.id), status); } catch { setMessage("تعذّر تغيير الحالة. تحققي من حالة الطلب والمخزون."); return; }
                              setGroups((items) => items.map((item) =>
                                item.id === order.id ? { ...item, status } : item
                              ));
                            }}
                          >
                            {statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </main>
    </div>
  );
}

export default function AdminDashboardClient() {
  return <AdminGuard>{(profile) => <AdminDashboardContent profile={profile} />}</AdminGuard>;
}
