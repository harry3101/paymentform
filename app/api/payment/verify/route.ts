import { NextResponse } from "next/server";
import { assertOrderAccess, notFoundResponse } from "@/lib/order-access";
import {
  getPaymentByOrderId,
  getPaymentByRazorpayOrderId,
  markPaymentPaid,
} from "@/lib/payment-store";
import { verifyCheckoutSignature } from "@/lib/razorpay";

/**
 * POST /api/payment/verify — student-form verify.
 * Requires accessToken + valid Razorpay checkout signature.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const orderId = String(body.orderId || "").trim();
    const accessToken = String(
      body.accessToken ||
        request.headers.get("x-order-access-token") ||
        ""
    ).trim();
    const razorpayOrderId = String(body.razorpay_order_id || "").trim();
    const paymentId = String(body.razorpay_payment_id || "").trim();
    const signature = String(body.razorpay_signature || "").trim();

    if (!razorpayOrderId || !paymentId || !signature) {
      return NextResponse.json(
        { ok: false, error: "Missing payment verification fields." },
        { status: 400 }
      );
    }

    if (!accessToken) {
      return notFoundResponse() as unknown as NextResponse;
    }

    const valid = verifyCheckoutSignature({
      orderId: razorpayOrderId,
      paymentId,
      signature,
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
      (await getPaymentByRazorpayOrderId(razorpayOrderId));

    if (!existing || !assertOrderAccess(existing, accessToken)) {
      return notFoundResponse() as unknown as NextResponse;
    }

    if (
      existing.razorpayOrderId &&
      existing.razorpayOrderId !== razorpayOrderId
    ) {
      return NextResponse.json(
        { ok: false, error: "Order mismatch." },
        { status: 400 }
      );
    }

    const updated = await markPaymentPaid({
      orderId: existing.orderId,
      razorpayOrderId,
      paymentId,
      signature,
    });

    return NextResponse.json({
      ok: true,
      success: true,
      status: "paid",
      orderId: updated?.orderId,
      participantId: updated?.participantId,
      paymentId,
      message: "Payment Successful ✅",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Verification failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
