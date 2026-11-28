import { NextResponse } from "next/server";
import { PAYMENT_CONFIG } from "@/lib/config";
import { isAuthorizedAdmin } from "@/lib/admin-auth";
import { createOrderAccessToken } from "@/lib/order-access";
import {
  createLocalOrderId,
  createPaymentOrder,
} from "@/lib/payment-store";
import {
  amountToPaise,
  createRazorpayOrder,
  getRazorpayConfig,
  RazorpayAuthError,
} from "@/lib/razorpay";

/**
 * POST /api/create-order
 * Public callers: amount ALWAYS from PAYMENT_CONFIG (no client price tampering).
 * Admin (x-admin-secret): may override amount in paise.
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
    const isAdmin = isAuthorizedAdmin(request);

    let amountPaise = amountToPaise(PAYMENT_CONFIG.AMOUNT);
    if (isAdmin && typeof body.amount === "number") {
      amountPaise = Math.round(body.amount);
    }

    if (!Number.isFinite(amountPaise) || amountPaise < 100) {
      return NextResponse.json(
        { ok: false, error: "Amount must be at least 100 paise (₹1)." },
        { status: 400 }
      );
    }

    const orderId = createLocalOrderId();
    const accessToken = createOrderAccessToken(orderId);

    const order = await createRazorpayOrder({
      receipt: orderId,
      amountPaise,
      notes: (body.notes as Record<string, string>) || { orderId },
    });

    const now = new Date().toISOString();
    const record = await createPaymentOrder({
      orderId,
      accessToken,
      razorpayOrderId: order.id,
      amount: amountPaise / 100,
      currency: order.currency,
      status: "created",
      paymentId: null,
      signature: null,
      student: {
        fullName: String(body.fullName || "").trim(),
        username: String(body.username || "")
          .trim()
          .replace(/^@/, "")
          .toLowerCase(),
        email: String(body.email || "").trim().toLowerCase(),
        phone: String(body.phone || "").trim(),
        college: String(body.college || "").trim(),
        courseYear: String(body.courseYear || "").trim(),
        notes: String(body.notesText || body.studentNotes || "").trim(),
      },
      submitted: false,
      createdAt: now,
      updatedAt: now,
      paidAt: null,
    });

    return NextResponse.json({
      ok: true,
      order_id: order.id,
      orderId,
      participantId: record.participantId,
      accessToken,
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
