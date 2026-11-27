import { NextResponse } from "next/server";
import {
  getPaymentByRazorpayOrderId,
  markPaymentPaid,
} from "@/lib/payment-store";
import { verifyCheckoutSignature } from "@/lib/razorpay";

/**
 * POST /api/verify-payment
 * Verifies Razorpay Checkout signature (Standard Checkout step 3).
 * HMAC-SHA256(order_id + "|" + payment_id, KEY_SECRET)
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

    // Mark local order paid when we have one (student form flow)
    const existing = await getPaymentByRazorpayOrderId(razorpay_order_id);
    if (existing) {
      await markPaymentPaid({
        orderId: existing.orderId,
        razorpayOrderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });
    }

    return NextResponse.json({
      ok: true,
      success: true,
      message: "Payment Successful ✅",
      razorpay_order_id,
      razorpay_payment_id,
      orderId: existing?.orderId ?? null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Verification failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
