import { getAdminFirestore } from "@/lib/firebase-admin";
import { enforceRateLimit, RequestProtectionError } from "@/lib/request-protection";

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply([], 415);
  const input = await request.json().catch(() => null);
  const number = input?.orderNumber;
  const phone = input?.phone;
  if (typeof number !== "string" || !/^(GM-\d{4}-\d{6}|GRP-\d{4}-[A-HJ-NP-Z2-9]{8})$/.test(number)
      || typeof phone !== "string" || !/^0[567]\d{8}$/.test(phone)) return reply([]);
  try {
    const db = getAdminFirestore();
    await enforceRateLimit(db, request, "tracking", 15, 60000);
    const collection = number.startsWith("GRP-") ? "group_orders" : "orders";
    const data = (await db.collection(collection).doc(number).get()).data();
    if (!data || data.phoneNumber !== phone || typeof data.status !== "string") return reply([]);
    return reply([{ orderNumber: number, status: data.status }]);
  } catch (err) {
    return reply([], err instanceof RequestProtectionError ? err.status : 503);
  }
}
