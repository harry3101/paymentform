import { NextResponse } from "next/server";
import { PAYMENT_CONFIG } from "@/lib/config";
import {
  createLocalOrderId,
  savePaymentOrder,
  type PaymentOrder,
} from "@/lib/payment-store";
import {
  amountToPaise,
  createRazorpayOrder,
  getRazorpayConfig,
  RazorpayAuthError,
} from "@/lib/razorpay";

/**
 * POST /api/create-order
 * Creates a Razorpay order (Standard Checkout step 1).
 */
export async function POST(request: Request) {
  try {
    const { isConfigured } = getRazorpayConfig();
    if (!isConfigured) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Razorpay is not configured. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.",
        },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const amountPaise =
      typeof body.amount === "number"
        ? Math.round(body.amount)
        : amountToPaise(PAYMENT_CONFIG.AMOUNT);

    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      return NextResponse.json(
        { ok: false, error: "Amount must be at least 100 paise (₹1)." },
        { status: 400 }
      );
    }

    const receipt =
      String(body.receipt || "").trim() || createLocalOrderId();

    const order = await createRazorpayOrder({
      receipt,
      amountPaise,
      notes: (body.notes as Record<string, string>) || {},
    });

    // Keep a lightweight local record when used by the student form
    if (body.fullName && body.email && body.phone) {
      const orderId = receipt.startsWith("ord_") ? receipt : createLocalOrderId();
      const now = new Date().toISOString();
      const record: PaymentOrder = {
        orderId,
        razorpayOrderId: order.id,
        amount: amountPaise / 100,
        currency: order.currency,
        status: "created",
        paymentId: null,
        signature: null,
        student: {
          fullName: String(body.fullName),
          email: String(body.email),
          phone: String(body.phone),
          college: String(body.college || ""),
          courseYear: String(body.courseYear || ""),
          notes: String(body.notesText || body.studentNotes || ""),
        },
        createdAt: now,
        updatedAt: now,
        paidAt: null,
      };
      await savePaymentOrder(record);
    }

    return NextResponse.json({
      ok: true,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      key_id:
        process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID ||
        process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    if (err instanceof RazorpayAuthError) {
      return NextResponse.json(
        { ok: false, error: err.message },
        { status: 401 }
      );
    }
    const message =
      err instanceof Error ? err.message : "Failed to create order";
    console.error("[create-order]", message);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
