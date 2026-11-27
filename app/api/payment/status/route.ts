import { NextResponse } from "next/server";
import {
  assertOrderAccess,
  notFoundResponse,
} from "@/lib/order-access";
import {
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
} from "@/lib/payment-store";

/**
 * GET /api/payment/status
 * Requires orderId + accessToken (object-level access).
 * Read-only — does NOT mark paid (that would be an IDOR write).
 * Paid state comes only from verify signature or signed webhook.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get("orderId")?.trim() || "";
    const razorpayOrderId = searchParams.get("razorpayOrderId")?.trim() || "";
    const accessToken =
      searchParams.get("accessToken")?.trim() ||
      request.headers.get("x-order-access-token")?.trim() ||
      "";

    if (!orderId && !razorpayOrderId) {
      return NextResponse.json(
        { ok: false, error: "Missing orderId" },
        { status: 400 }
      );
    }

    if (!accessToken) {
      return notFoundResponse() as unknown as NextResponse;
    }

    const local =
      (orderId ? await getPaymentByOrderId(orderId) : null) ||
      (razorpayOrderId
        ? await getPaymentByRazorpayOrderId(razorpayOrderId)
        : null);

    // Uniform 404 — no existence oracle
    if (!local || !assertOrderAccess(local, accessToken)) {
      return notFoundResponse() as unknown as NextResponse;
    }

    return NextResponse.json({
      ok: true,
      orderId: local.orderId,
      status: local.status,
      paid: local.status === "paid",
      // Do not leak student PII or full paymentId on status poll
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Status failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
