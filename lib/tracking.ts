"use client";

export type TrackingResult = { orderNumber: string; status: string };

export async function trackPublicOrder(search: string, phone: string): Promise<TrackingResult[]> {
  const result = await fetch("/api/track", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ orderNumber: search.trim().toUpperCase(), phone: phone.replace(/\s/g, "") }),
    cache: "no-store",
  });
  if (!result.ok) throw new Error(String(result.status));
  return result.json();
}
