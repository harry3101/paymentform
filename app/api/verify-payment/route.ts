import { NextResponse } from "next/server";
import {
  assertOrderAccess,
  notFoundResponse,
} from "@/lib/order-access";
import {
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
  markPaymentPaid,
} from "@/lib/payment-store";
import { verifyCheckoutSignature } from "@/lib/razorpay";

/**
 * POST /api/verify-payment
 * Requires accessToken for the local order (object-level access).
 * Razorpay HMAC proves payment authenticity; accessToken proves the
 * caller is the order creator (prevents attaching a stolen receipt
 * to probe/update arbitrary local orders).
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json(
        { ok: false, error: "Invalid JSON body" },
        { status: 400 }
      );
    }

    const orderId = String(body.orderId || "").trim();
    const accessToken = String(
      body.accessToken ||
        request.headers.get("x-order-access-token") ||
        ""
    ).trim();
    const razorpay_order_id = String(
      body.razorpay_order_id || body.order_id || ""
    ).trim();
    const razorpay_payment_id = String(
      body.razorpay_payment_id || body.payment_id || ""
    ).trim();
    const razorpay_signature = String(
      body.razorpay_signature || body.signature || ""
    ).trim();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Missing fields: razorpay_order_id, razorpay_payment_id, razorpay_signature",
        },
        { status: 400 }
      );
    }

    if (!accessToken) {
      return notFoundResponse() as unknown as NextResponse;
    }

    const valid = verifyCheckoutSignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    if (!valid) {
      return NextResponse.json(
        {
          ok: false,
          error: "Signature mismatch. Payment not marked as paid.",
        },
        { status: 400 }
      );
    }

    const existing =
      (orderId ? await getPaymentByOrderId(orderId) : null) ||
      (await getPaymentByRazorpayOrderId(razorpay_order_id));

    if (!existing || !assertOrderAccess(existing, accessToken)) {
      return notFoundResponse() as unknown as NextResponse;
    }

    if (
      existing.razorpayOrderId &&
      existing.razorpayOrderId !== razorpay_order_id
    ) {
      return NextResponse.json(
        { ok: false, error: "Order mismatch." },
        { status: 400 }
      );
    }

    const updated = await markPaymentPaid({
      orderId: existing.orderId,
      razorpayOrderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
    });

    return NextResponse.json({
      ok: true,
      success: true,
      message: "Payment Successful ✅",
      razorpay_order_id,
      razorpay_payment_id,
      orderId: existing.orderId,
      participantId: updated?.participantId || existing.participantId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Verification failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
