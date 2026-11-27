import { NextResponse } from "next/server";
import { PAYMENT_CONFIG } from "@/lib/config";
import {
  createLocalOrderId,
  savePaymentOrder,
  type PaymentOrder,
} from "@/lib/payment-store";
import {
  createRazorpayOrder,
  getRazorpayConfig,
  RazorpayAuthError,
} from "@/lib/razorpay";
import { isValidIndianPhone, normalizeIndianPhone } from "@/lib/upi";

/**
 * Student-form create order (validates student fields, then Razorpay order).
 * Also available as POST /api/create-order for generic Standard Checkout.
 */
export async function POST(request: Request) {
  try {
    const { isConfigured } = getRazorpayConfig();
    if (!isConfigured) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env",
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const fullName = String(body.fullName ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const college = String(body.college ?? "").trim();
    const courseYear = String(body.courseYear ?? "").trim();
    const notes = String(body.notes ?? "").trim();

    if (!fullName || !email || !phone || !college || !courseYear) {
      return NextResponse.json(
        { ok: false, error: "Missing required student fields" },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Invalid email" },
        { status: 400 }
      );
    }

    if (!isValidIndianPhone(phone)) {
      return NextResponse.json(
        { ok: false, error: "Invalid Indian phone number" },
        { status: 400 }
      );
    }

    const orderId = createLocalOrderId();
    const rzpOrder = await createRazorpayOrder({
      receipt: orderId,
      amountInr: PAYMENT_CONFIG.AMOUNT,
      notes: {
        orderId,
        fullName,
        email,
        phone: normalizeIndianPhone(phone),
        college,
      },
    });

    const now = new Date().toISOString();
    const record: PaymentOrder = {
      orderId,
      razorpayOrderId: rzpOrder.id,
      amount: PAYMENT_CONFIG.AMOUNT,
      currency: PAYMENT_CONFIG.CURRENCY,
      status: "created",
      paymentId: null,
      signature: null,
      student: {
        fullName,
        email,
        phone: normalizeIndianPhone(phone),
        college,
        courseYear,
        notes,
      },
      createdAt: now,
      updatedAt: now,
      paidAt: null,
    };

    await savePaymentOrder(record);

    return NextResponse.json({
      ok: true,
      orderId,
      order_id: rzpOrder.id,
      razorpayOrderId: rzpOrder.id,
      amount: rzpOrder.amount,
      currency: rzpOrder.currency,
      key_id:
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        process.env.RAZORPAY_KEY_ID,
      student: { fullName, email, phone: normalizeIndianPhone(phone) },
    });
  } catch (err) {
    if (err instanceof RazorpayAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 401 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to create payment";
    console.error("[payment/create]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
